// Native WebViews must use the configured backend, not the bundled localhost.
export function validateNativeConfig(origin, appId) {
  const url = new URL(origin);
  if (url.protocol !== 'https:' || url.username || url.password || url.pathname !== '/' || url.search || url.hash)
    throw new Error('Native backend must be an HTTPS origin');
  if (!/^[a-f0-9]{24}$/i.test(appId || '')) throw new Error('Invalid native app ID');
  return { origin: url.origin, appId };
}
export function apiEndpoint(path, nativeOrigin = '') {
  if (typeof path !== 'string' || !path.startsWith('/api/') || path.includes('\\') || /[\u0000-\u0020]/.test(path))
    throw new Error('Invalid API path');
  const pathname = path.split(/[?#]/, 1)[0];
  // Reject dot segments (including URL-parser encoded dots) and ambiguous separators.
  if (pathname.split('/').some(segment => /^(?:\.|%2e){1,2}$/i.test(segment)) || /%(?:2f|5c|00)/i.test(pathname) || path.includes('#'))
    throw new Error('Invalid API path');
  return nativeOrigin + path;
}
export function decodeHeartRate(value) {
  if (!(value instanceof DataView) || value.byteLength < 2) return null;
  const flags = value.getUint8(0);
  // Reserved bits must be zero for the standard Heart Rate Measurement format.
  if (flags & 0xe0) return null;
  const wide = (flags & 1) !== 0;
  if (wide && value.byteLength < 3) return null;
  // Bluetooth SIG contact supported (bit 2) but no contact detected (bit 1).
  if ((flags & 4) && !(flags & 2)) return null;
  let offset = wide ? 3 : 2;
  // Energy Expended is an optional uint16, followed by zero or more RR
  // intervals (uint16 each). Reject truncated notifications instead of
  // displaying a plausible reading from a malformed packet.
  if (flags & 8) offset += 2;
  if (value.byteLength < offset) return null;
  const remaining = value.byteLength - offset;
  if (flags & 16) {
    if (remaining < 2 || remaining % 2 !== 0) return null;
  } else if (remaining !== 0) return null;
  const bpm = wide ? value.getUint16(1, true) : value.getUint8(1);
  return bpm > 0 && bpm <= 300 ? bpm : null;
}

export function isFreshHeartRate(reading, displayedBpm, deviceId, now) {
  if (!reading || !deviceId || reading.deviceId !== deviceId || reading.bpm !== displayedBpm)
    return false;
  if (!Number.isInteger(displayedBpm) || displayedBpm <= 0 || displayedBpm > 300 ||
      !Number.isFinite(reading.at) || !Number.isFinite(now)) return false;
  const age = now - reading.at;
  return age >= 0 && age <= 15000;
}
