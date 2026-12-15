import {DatabaseSync} from 'node:sqlite';
import {normalizeTelemetry} from './industrial-telemetry.mjs';
import {fromMqtt} from './industrial-gateway.mjs';
// Local, synthetic telemetry spool only. Keep file on protected storage.
export function openEdgeSpool(path,{capacity=1000}={}){
 if(typeof path!=='string'||!path||!Number.isSafeInteger(capacity)||capacity<1||capacity>10000)throw Error('Invalid spool configuration');
 const db=new DatabaseSync(path);db.exec('PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS pending(event_id TEXT PRIMARY KEY, payload TEXT NOT NULL);');
 const get=db.prepare('SELECT payload FROM pending WHERE event_id=?'),count=db.prepare('SELECT count(*) AS n FROM pending'),insert=db.prepare('INSERT INTO pending VALUES(?,?)'),remove=db.prepare('DELETE FROM pending WHERE event_id=?');
 function push(packet){const p=normalizeTelemetry(packet),raw=JSON.stringify(p);db.exec('BEGIN IMMEDIATE');try{
 const old=get.get(p.eventId);if(old){if(old.payload!==raw)throw Error('Conflicting replay');db.exec('COMMIT');return false;}
 if(Number(count.get().n)>=capacity)throw Error('Durable spool full');insert.run(p.eventId,raw);db.exec('COMMIT');return true;
 }catch(e){db.exec('ROLLBACK');throw e;}}
 return {push,acceptMqtt:(topic,body)=>push(fromMqtt(topic,body)),peek:()=>db.prepare('SELECT payload FROM pending ORDER BY rowid LIMIT 100').all().map(r=>JSON.parse(r.payload)),size:()=>Number(count.get().n),acknowledge(ids){if(!Array.isArray(ids)||ids.length>100||ids.some(x=>typeof x!=='string'))throw Error('Invalid acknowledgements');db.exec('BEGIN IMMEDIATE');try{for(const id of ids)remove.run(id);db.exec('COMMIT');}catch(e){db.exec('ROLLBACK');throw e;}},close:()=>db.close()};
}
