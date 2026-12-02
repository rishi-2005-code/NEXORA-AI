import { createClient } from "npm:@supabase/supabase-js@2";
import { authenticated, cors, reply } from "../_shared/auth.ts";
Deno.serve(async req=>{
 if(req.method==="OPTIONS")return new Response(null,{headers:cors});
 if(req.method!=="POST")return reply({error:"Method not allowed"},405);
 try{
  const auth=await authenticated(req);if(!auth)return reply({error:"Sign in first"},401);
  const body=await req.json();if(body.confirm!=="DELETE MY ACCOUNT")return reply({error:"Confirmation required"},400);
  const url=Deno.env.get("SUPABASE_URL"),key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if(!url||!key)return reply({error:"Account deletion not configured"},503);
  const admin=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
  const bucket=admin.storage.from("vitalkin-private");
  // Files are flat UUIDs beneath the authenticated user's folder.
  for(let round=0;round<100;round++){
   const listed=await bucket.list(auth.user.id,{limit:100});
   if(listed.error)return reply({error:"File deletion failed; retry"},500);
   if(!listed.data.length){
     const result=await admin.auth.admin.deleteUser(auth.user.id);
     return result.error?reply({error:"Account deletion failed; retry"},500):reply({deleted:true});
   }
   const removed=await bucket.remove(listed.data.map(item=>auth.user.id+"/"+item.name));
   if(removed.error)return reply({error:"File deletion failed; retry"},500);
  }
  return reply({error:"Additional files remain; retry"},409);
 }catch{return reply({error:"Account deletion failed"},500);}
});
