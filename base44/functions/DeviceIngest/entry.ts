import { createClientFromRequest } from "npm:@base44/sdk@0.8.44";

const json = (data, status = 200) => Response.json(data, { status });
const text = (value, max = 160) => typeof value === "string" ? value.trim().slice(0, max) : "";

function bytesToHex(bytes) {
  return Array.from(bytes).map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function hmacHex(secret, value) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return bytesToHex(new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(value))));
}

function constantTimeEqual(left, right) {
  if (left.length !== right.length) return false;
  let mismatch = 0;
  for (let index = 0; index < left.length; index += 1) mismatch |= left.charCodeAt(index) ^ right.charCodeAt(index);
  return mismatch === 0;
}

const limits = {
  heart_rate: { min: 20, max: 250, units: ["bpm"] },
  spo2: { min: 50, max: 100, units: ["%", "percent"] },
  steps: { min: 0, max: 100000, units: ["count", "steps"] },
  glucose: { min: 10, max: 1500, units: ["mg/dL", "mmol/L"] },
  blood_pressure_systolic: { min: 40, max: 300, units: ["mmHg"] },
  blood_pressure_diastolic: { min: 20, max: 200, units: ["mmHg"] },
  temperature: { min: 25, max: 45, units: ["Cel", "C", "°C"] },
  fall: { min: 1, max: 1, units: ["event"] }
};

export default async function(request) {
  try {
    if (request.method !== "POST") return json({ error: "POST required." }, 405);
    const raw = await request.text();
    if (raw.length > 50000) return json({ error: "Payload too large." }, 413);
    const secret = Deno.env.get("NEXORA_DEVICE_INGEST_SECRET") || "";
    if (secret.length < 32) return json({ error: "Device ingestion secret is not configured." }, 503);
    const timestamp = request.headers.get("x-nexora-timestamp") || "";
    const signature = request.headers.get("x-nexora-signature") || "";
    const timestampNumber = Number(timestamp);
    if (!Number.isFinite(timestampNumber) || Math.abs(Date.now() - timestampNumber * 1000) > 5 * 60 * 1000) {
      return json({ error: "Request timestamp is missing, invalid or outside the five-minute replay window." }, 401);
    }
    const expected = "sha256=" + await hmacHex(secret, timestamp + "." + raw);
    if (!constantTimeEqual(expected, signature)) return json({ error: "Invalid device signature." }, 401);

    const body = raw ? JSON.parse(raw) : {};
    const deviceId = text(body.device_id);
    const eventId = text(body.external_event_id, 180);
    const observedAt = text(body.observed_at, 50) || new Date().toISOString();
    const observedTime = Date.parse(observedAt);
    if (!deviceId || !eventId || !Number.isFinite(observedTime) || !Array.isArray(body.readings) || body.readings.length < 1 || body.readings.length > 20) {
      return json({ error: "device_id, external_event_id, a valid observed_at and 1–20 readings are required." }, 400);
    }
    const base44 = createClientFromRequest(request);
    const service = base44.asServiceRole;
    const devices = await service.entities.DeviceConnection.filter({ id: deviceId }, "-created_date", 2);
    const device = devices.find((item) => item.id === deviceId);
    if (!device || !device.organization_id || !device.patient_record_id || ["paused", "retired"].includes(device.status)) {
      return json({ error: "Device is unknown, unassigned, paused or retired." }, 404);
    }
    const patients = await service.entities.PatientRecord.filter({
      id: device.patient_record_id, organization_id: device.organization_id
    }, "-created_date", 2);
    if (!patients.length) return json({ error: "The device patient assignment is invalid." }, 409);
    const consents = await service.entities.PatientConsent.filter({
      organization_id: device.organization_id,
      patient_record_id: device.patient_record_id,
      consent_type: "remote_monitoring",
      status: "active"
    }, "-created_date", 50);
    const consent = consents.find((item) => !item.expires_at || Date.parse(item.expires_at) > Date.now());
    if (!consent) return json({ error: "An active remote-monitoring consent record is required before device readings can be ingested." }, 403);

    let accepted = 0;
    let duplicates = 0;
    for (const reading of body.readings) {
      const type = text(reading?.type, 40);
      const value = Number(reading?.value);
      const unit = text(reading?.unit, 20);
      const rule = limits[type];
      if (!rule || !Number.isFinite(value) || value < rule.min || value > rule.max || !rule.units.includes(unit)) continue;
      const externalId = device.id + ":" + eventId + ":" + type;
      const prior = await service.entities.Vital.filter({
        organization_id: device.organization_id, external_id: externalId
      }, "-created_date", 1);
      if (prior.length) { duplicates += 1; continue; }
      await service.entities.Vital.create({
        organization_id: device.organization_id,
        patient_record_id: device.patient_record_id,
        device_connection_id: device.id,
        external_id: externalId,
        observed_at: new Date(observedTime).toISOString(),
        subject: "human",
        type, value, unit, source: "vendor_api"
      });
      accepted += 1;
    }
    await service.entities.DeviceConnection.update(device.id, {
      status: "connected", last_seen_at: new Date().toISOString()
    });
    await service.entities.AuditEvent.create({
      organization_id: device.organization_id,
      facility_id: device.facility_id || "",
      actor_user_id: "device:" + device.id,
      actor_role: "device_gateway",
      action: "device.readings_ingested",
      resource_type: "DeviceConnection",
      resource_id: device.id,
      occurred_at: new Date().toISOString(),
      metadata: JSON.stringify({ accepted, duplicates, submitted: body.readings.length })
    });
    return json({ accepted, duplicates, rejected: body.readings.length - accepted - duplicates });
  } catch (error) {
    return json({ error: error?.message || "Device ingestion failed." }, 400);
  }
}
