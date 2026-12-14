import {createHmac,timingSafeEqual} from 'node:crypto';
import {requireThat} from './core.mjs';
export function createAuditAnchor(store,a,key){
 requireThat(a?.role==='admin'&&typeof key==='string'&&/^[0-9a-f]{64}$/i.test(key),403,'Admin and separate audit anchor key required');
 requireThat(store.verifyAudit(a),409,'Audit chain failed verification');
 const head=store.db.prepare('SELECT seq,hash FROM audit WHERE org=? ORDER BY seq DESC LIMIT 1').get(a.org);
 const payload={org:a.org,seq:head?.seq??0,hash:head?.hash??'genesis',createdAt:new Date().toISOString()};
 return {...payload,signature:createHmac('sha256',Buffer.from(key,'hex')).update(JSON.stringify(payload)).digest('hex')};
}
export function verifyAuditAnchor(store,a,anchor,key){
 if(a?.role!=='admin'||anchor?.org!==a.org||typeof key!=='string'||! /^[0-9a-f]{64}$/i.test(key)||! /^[0-9a-f]{64}$/.test(anchor?.signature||''))return false;
 const {org,seq,hash,createdAt,signature}=anchor,expected=createHmac('sha256',Buffer.from(key,'hex')).update(JSON.stringify({org,seq,hash,createdAt})).digest();
 if(!timingSafeEqual(expected,Buffer.from(signature,'hex'))||!store.verifyAudit(a))return false;
 if(seq===0)return hash==='genesis';
 return store.db.prepare('SELECT hash FROM audit WHERE org=? AND seq=?').get(a.org,seq)?.hash===hash;
}
