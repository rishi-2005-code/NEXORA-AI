import { createClient } from "npm:@supabase/supabase-js@2";
export const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Cache-Control":"no-store"};
export function reply(value:unknown,status=200){return Response.json(value,{status,headers:cors});}
export async function authenticated(req:Request){
 const token=req.headers.get("Authorization");
 if(!token?.startsWith("Bearer "))return null;
 const url=Deno.env.get("SUPABASE_URL"),key=Deno.env.get("SUPABASE_ANON_KEY");
 if(!url||!key)throw Error("Server configuration missing");
 const client=createClient(url,key,{global:{headers:{Authorization:token}},auth:{persistSession:false,autoRefreshToken:false}});
 const {data:{user},error}=await client.auth.getUser();
 return error||!user?null:{user,client};
}
