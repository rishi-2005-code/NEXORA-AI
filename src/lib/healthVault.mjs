// Web Crypto only. No plaintext is written to browser storage by this module.
const ITERATIONS=600000;
const enc=new TextEncoder(), dec=new TextDecoder();
function bytesToHex(bytes){return Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');}
function hexToBytes(s){if(typeof s!=='string'||s.length%2||!/^[0-9a-f]+$/.test(s))throw new Error('Invalid encrypted file.');return Uint8Array.from(s.match(/../g),x=>parseInt(x,16));}
async function keyFor(api,pass,salt){
  if(typeof pass!=='string'||pass.length<12||pass.length>256)throw new Error('Use a passphrase of 12 to 256 characters.');
  const material=await api.subtle.importKey('raw',enc.encode(pass),'PBKDF2',false,['deriveKey']);
  return api.subtle.deriveKey({name:'PBKDF2',salt,iterations:ITERATIONS,hash:'SHA-256'},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
function cryptoApi(api){if(!api?.subtle||!api?.getRandomValues)throw new Error('Encryption requires a secure browser context.');return api;}
export async function seal(data,pass,provided=globalThis.crypto){
  const api=cryptoApi(provided),salt=api.getRandomValues(new Uint8Array(16)),iv=api.getRandomValues(new Uint8Array(12));
  const plaintext=enc.encode(JSON.stringify(data));
  if(plaintext.length>4000000)throw new Error('File too large.');
  const key=await keyFor(api,pass,salt);
  const cipher=await api.subtle.encrypt({name:'AES-GCM',iv,additionalData:enc.encode('NEXORA-v1')},key,plaintext);
  return {version:1,algorithm:'AES-256-GCM',kdf:'PBKDF2-SHA256',iterations:ITERATIONS,salt:bytesToHex(salt),iv:bytesToHex(iv),ciphertext:bytesToHex(new Uint8Array(cipher))};
}
export async function unseal(data,pass,provided=globalThis.crypto){
  const api=cryptoApi(provided);
  if(!data||data.version!==1||data.algorithm!=='AES-256-GCM'||data.kdf!=='PBKDF2-SHA256'||data.iterations!==ITERATIONS||typeof data.ciphertext!=='string'||data.ciphertext.length>8000032||typeof data.salt!=='string'||data.salt.length!==32||typeof data.iv!=='string'||data.iv.length!==24)throw new Error('Unsupported encrypted file.');
  const salt=hexToBytes(data.salt),iv=hexToBytes(data.iv),cipher=hexToBytes(data.ciphertext);
  const key=await keyFor(api,pass,salt);
  try {return JSON.parse(dec.decode(await api.subtle.decrypt({name:'AES-GCM',iv,additionalData:enc.encode('NEXORA-v1')},key,cipher)));}
  catch {throw new Error('Cannot decrypt: incorrect passphrase or damaged file.');}
}
