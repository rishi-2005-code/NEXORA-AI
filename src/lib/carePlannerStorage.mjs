import { seal, unseal } from './healthVault.mjs';
import { normalizePlan } from './carePlanner.mjs';
function keyFor(account){
  if(typeof account!=='string'||!account.trim()||account.length>256)throw new Error('An authenticated account is required.');
  return 'nexora-care-plan:v1:'+encodeURIComponent(account);
}
export function hasSavedPlan(account,storage=globalThis.localStorage){return storage.getItem(keyFor(account))!==null;}
export async function savePlan(account,plan,pass,storage=globalThis.localStorage,api=globalThis.crypto){
  const envelope=await seal({type:'care-plan',owner:account,plan:normalizePlan(plan)},pass,api);
  storage.setItem(keyFor(account),JSON.stringify(envelope));
}
export async function loadPlan(account,pass,storage=globalThis.localStorage,api=globalThis.crypto){
  const raw=storage.getItem(keyFor(account));
  if(!raw)throw new Error('No saved care plan for this account.');
  if(raw.length>9000000)throw new Error('Saved care plan is too large.');
  const value=await unseal(JSON.parse(raw),pass,api);
  if(value?.type!=='care-plan'||value.owner!==account)throw new Error('Saved care plan does not belong to this account.');
  return normalizePlan(value.plan);
}
export function deletePlan(account,storage=globalThis.localStorage){storage.removeItem(keyFor(account));}
