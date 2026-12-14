import test from "node:test";
import assert from "node:assert/strict";
import { encryptClinicalPayload, decryptClinicalPayload } from "../src/lib/phiCrypto.mjs";

const key = Buffer.from(Array.from({ length: 32 }, (_, index) => index + 1)).toString("base64");
const context = { organizationId: "org-1", resourceType: "Observation", resourceId: "obs-1" };

test("encrypts and decrypts a clinical payload with its tenant/resource context", async () => {
  const source = { resourceType: "Observation", valueQuantity: { value: 98, unit: "%" } };
  const encrypted = await encryptClinicalPayload(source, key, context);
  assert.equal(encrypted.alg, "A256GCM");
  assert.notEqual(encrypted.ciphertext, JSON.stringify(source));
  assert.deepEqual(await decryptClinicalPayload(encrypted, key, context), source);
});

test("rejects a different tenant context and malformed encryption keys", async () => {
  const encrypted = await encryptClinicalPayload({ secret: true }, key, context);
  await assert.rejects(() => decryptClinicalPayload(encrypted, key, { ...context, organizationId: "org-2" }));
  await assert.rejects(() => encryptClinicalPayload({}, "not-a-key", context), /32 bytes/);
});
