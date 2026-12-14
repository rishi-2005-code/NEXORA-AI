const encoder = new TextEncoder();
const decoder = new TextDecoder();

function decodeBase64(value) {
  if (typeof value !== "string" || !value.trim()) throw new Error("A configured encryption key is required.");
  let binary;
  try { binary = atob(value.trim()); }
  catch { throw new Error("Encryption key must be valid Base64 encoding of exactly 32 bytes."); }
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

function encodeBase64(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function contextBytes(context = {}) {
  const values = [context.organizationId, context.resourceType, context.resourceId];
  if (values.some((value) => typeof value !== "string" || !value.trim())) {
    throw new Error("Organization, resource type and resource ID are required as encryption context.");
  }
  return encoder.encode(values.join("|"));
}

export async function encryptClinicalPayload(value, keyBase64, context, cryptoProvider = globalThis.crypto) {
  if (!cryptoProvider?.subtle) throw new Error("Web Crypto is required for clinical payload encryption.");
  const rawKey = decodeBase64(keyBase64);
  if (rawKey.length !== 32) throw new Error("NEXORA_PHI_ENCRYPTION_KEY must decode to exactly 32 bytes.");
  const key = await cryptoProvider.subtle.importKey("raw", rawKey, { name: "AES-GCM" }, false, ["encrypt"]);
  const iv = cryptoProvider.getRandomValues(new Uint8Array(12));
  const encrypted = await cryptoProvider.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: contextBytes(context), tagLength: 128 },
    key,
    encoder.encode(JSON.stringify(value))
  );
  return {
    alg: "A256GCM",
    key_version: "v1",
    iv: encodeBase64(iv),
    ciphertext: encodeBase64(new Uint8Array(encrypted))
  };
}

export async function decryptClinicalPayload(record, keyBase64, context, cryptoProvider = globalThis.crypto) {
  if (!cryptoProvider?.subtle) throw new Error("Web Crypto is required for clinical payload decryption.");
  if (!record || record.alg !== "A256GCM" || record.key_version !== "v1") {
    throw new Error("Unsupported encrypted clinical payload format.");
  }
  const rawKey = decodeBase64(keyBase64);
  if (rawKey.length !== 32) throw new Error("NEXORA_PHI_ENCRYPTION_KEY must decode to exactly 32 bytes.");
  const key = await cryptoProvider.subtle.importKey("raw", rawKey, { name: "AES-GCM" }, false, ["decrypt"]);
  const clear = await cryptoProvider.subtle.decrypt(
    { name: "AES-GCM", iv: decodeBase64(record.iv), additionalData: contextBytes(context), tagLength: 128 },
    key,
    decodeBase64(record.ciphertext)
  );
  return JSON.parse(decoder.decode(clear));
}
