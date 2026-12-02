import { seal, unseal } from './healthVault.mjs';
import { normalizeWorkspace } from './healthIntelligence.mjs';
import { normalizeOpinion } from './healthResearch.mjs';

const DB='nexora-health-vault', STORE='encrypted-workspaces';
function scope(account){
  if(typeof account!=='string'||!account.trim()||account.length>256)throw new Error('An authenticated account is required.');
  return account;
}
function openDb(){
  return new Promise((resolve,reject)=>{
    if(!globalThis.indexedDB){reject(new Error('Device storage is unavailable.'));return;}
    const request=globalThis.indexedDB.open(DB,1);
    request.onupgradeneeded=()=>request.result.createObjectStore(STORE);
    request.onerror=()=>reject(new Error('Cannot open encrypted device storage.'));
    request.onsuccess=()=>resolve(request.result);
  });
}
async function transaction(mode,operation){
  const db=await openDb();
  try{return await new Promise((resolve,reject)=>{
    const tx=db.transaction(STORE,mode);
    const req=operation(tx.objectStore(STORE));
    tx.oncomplete=()=>resolve(req.result);
    tx.onabort=tx.onerror=()=>reject(new Error('Device storage operation failed.'));
  });}finally{db.close();}
}
export async function saveDevice(account,workspace,opinions,pass){
  const owner=scope(account);
  const data=normalizeWorkspace(workspace);
  if(!Array.isArray(opinions)||opinions.length>100)throw new Error('Maximum 100 clinician notes.');
  const encrypted=await seal({type:'device-workspace',owner,data,opinions:opinions.map(normalizeOpinion)},pass);
  await transaction('readwrite',store=>store.put(encrypted,owner));
}
export async function restoreDevice(account,pass){
  const owner=scope(account);
  const encrypted=await transaction('readonly',store=>store.get(owner));
  if(!encrypted)throw new Error('No saved workspace for this account on this device.');
  const payload=await unseal(encrypted,pass);
  if(payload?.type!=='device-workspace'||payload.owner!==owner||!Array.isArray(payload.opinions)||payload.opinions.length>100)throw new Error('Invalid or mismatched device workspace.');
  return {workspace:normalizeWorkspace(payload.data),opinions:payload.opinions.map(normalizeOpinion)};
}
export async function deleteDevice(account){
  const owner=scope(account);
  await transaction('readwrite',store=>store.delete(owner));
}
