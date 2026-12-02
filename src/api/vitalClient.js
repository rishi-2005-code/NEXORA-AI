import { createClient } from '@supabase/supabase-js';
import { ENTITY_NAMES, cleanPayload, unpack, ordered } from './recordContract.mjs';
const url=import.meta.env.VITE_SUPABASE_URL;
const key=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
export const configured=Boolean(url&&key);
let instance;
export function db(){
  if(!configured)throw Error('Configure VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY first.');
  return instance??=createClient(url,key);
}
function check(result){if(result.error)throw result.error;return result.data;}
async function currentUser(){const {user}=check(await db().auth.getUser());if(!user)throw Error('Sign in first.');return user;}
const auth={
  me:currentUser,
  async loginViaEmailPassword(email,password){return check(await db().auth.signInWithPassword({email,password}));},
  async register({email,password}){return check(await db().auth.signUp({email,password,options:{emailRedirectTo:window.location.origin+'/login'}}));},
  async verifyOtp({email,otpCode}){return check(await db().auth.verifyOtp({email,token:otpCode,type:'signup'}));},
  async resendOtp(email){return check(await db().auth.resend({type:'signup',email}));},
  async loginWithProvider(provider,returnTo='/'){return check(await db().auth.signInWithOAuth({provider,options:{redirectTo:window.location.origin+returnTo}}));},
  async resetPasswordRequest(email){return check(await db().auth.resetPasswordForEmail(email,{redirectTo:window.location.origin+'/reset-password'}));},
  async resetPassword({newPassword}){return check(await db().auth.updateUser({password:newPassword}));},
  async deleteAccount(){const result=check(await db().functions.invoke("delete-account",{body:{confirm:"DELETE MY ACCOUNT"}}));if(result?.deleted!==true)throw Error("Account deletion was not confirmed.");},
  async logout(){if(configured)check(await db().auth.signOut());},
  redirectToLogin(){window.location.assign('/login');},
};
function entity(name){
  const table=()=>db().from('vitalkin_records');
  async function list(sort='-created_date',limit=100,filters={}){
    let q=table().select('id,payload,created_date,updated_date').eq('entity',name);
    for(const [k,v] of Object.entries(filters))q=q.contains('payload',{[k]:v});
    const rows=check(await q.order('created_date',{ascending:false}).limit(1000));
    return ordered(rows,sort,limit,filters);
  }
  return {list,filter:(filters,sort,limit)=>list(sort,limit,filters),
    async create(value){const user=await currentUser();return unpack(check(await table().insert({owner_id:user.id,entity:name,payload:cleanPayload(value)}).select().single()));},
    async update(id,value){const row=check(await table().select().eq('entity',name).eq('id',id).single());return unpack(check(await table().update({payload:{...row.payload,...cleanPayload(value)}}).eq('entity',name).eq('id',id).select().single()));},
    async delete(id){check(await table().delete().eq('entity',name).eq('id',id));}
  };
}
const entities=Object.fromEntries(ENTITY_NAMES.map(name=>[name,entity(name)]));
async function uploadFile({file}){
  if(!file||file.size>5*1024*1024||!['image/jpeg','image/png','image/webp'].includes(file.type))throw Error('Choose a JPEG, PNG or WebP up to 5 MB.');
  const user=await currentUser();
  const path=user.id+'/'+crypto.randomUUID();
  check(await db().storage.from('vitalkin-private').upload(path,file,{contentType:file.type,upsert:false}));
  return {file_url:path};
}
export const vitalClient={auth,entities,integrations:{Core:{UploadFile:uploadFile}},functions:{
  async invoke(name,body){
    if(name==='SnakebiteIdentify')throw Error('Automated snake identification is not available. Seek urgent professional care.');
    if(!['AiTriage','AyushConsult'].includes(name))throw Error('Unknown AI feature.');
    const result=check(await db().functions.invoke('care-assistant',{body:{feature:name,...body}}));
    return {data:result};
  }
}};
