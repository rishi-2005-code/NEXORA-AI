import {createHmac,createCipheriv,createDecipheriv,randomBytes,timingSafeEqual} from 'node:crypto';
const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export function base32(bytes){let bits=0,value=0,out='';for(const b of bytes){value=(value<<8)|b;bits+=8;while(bits>=5){out+=alphabet[(value>>>(bits-5))&31];bits-=5;}}if(bits)out+=alphabet[(value<<(5-bits))&31];return out;}
function key(){const hex=process.env.NEXORA_MFA_KEY||'';if(!/^[0-9a-f]{64}$/i.test(hex))throw Error('MFA encryption key not configured');return Buffer.from(hex,'hex');}
export function encryptSecret(secret,userId){const iv=randomBytes(12),c=createCipheriv('aes-256-gcm',key(),iv);c.setAAD(Buffer.from(userId));const enc=Buffer.concat([c.update(secret),c.final()]);return [iv,c.getAuthTag(),enc].map(x=>x.toString('hex')).join('.');}
export function decryptSecret(value,userId){const [iv,tag,enc]=value.split('.').map(x=>Buffer.from(x,'hex'));const d=createDecipheriv('aes-256-gcm',key(),iv);d.setAAD(Buffer.from(userId));d.setAuthTag(tag);return Buffer.concat([d.update(enc),d.final()]);}
export function totp(secret,step){const b=Buffer.alloc(8);b.writeBigUInt64BE(BigInt(step));const h=createHmac('sha1',secret).update(b).digest();const offset=h[h.length-1]&15;return String((h.readUInt32BE(offset)&0x7fffffff)%1000000).padStart(6,'0');}
export function matchStep(secret,code,now=Date.now()){if(typeof code!=='string'||!/^\d{6}$/.test(code))return null;const t=Math.floor(now/30000);for(const step of [t,t-1,t+1])if(step>=0&&timingSafeEqual(Buffer.from(totp(secret,step)),Buffer.from(code)))return step;return null;}
