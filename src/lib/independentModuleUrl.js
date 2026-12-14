export function independentModuleUrl(mode,reviewMode){
  try{
    const raw=import.meta.env.VITE_NEXORA_INDEPENDENT_URL||(import.meta.env.DEV?"http://127.0.0.1:8080":"");
    const url=new URL(raw);
    const local=import.meta.env.DEV&&url.protocol==="http:"&&["127.0.0.1","localhost"].includes(url.hostname);
    if((url.protocol!=="https:"&&!local)||url.username||url.password)return null;
    const target=new URL("/modules",url.origin);target.searchParams.set("mode",mode);
    if(reviewMode)target.searchParams.set("reviewMode",reviewMode);
    return target.href;
  }catch{return null;}
}
