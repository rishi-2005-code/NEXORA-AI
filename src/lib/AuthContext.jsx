import { createContext, useContext, useEffect, useState } from 'react';
import { db, configured, vitalClient } from '@/api/vitalClient';
const AuthContext=createContext(null);
export function AuthProvider({children}){
 const [user,setUser]=useState(null),[loading,setLoading]=useState(true),[checked,setChecked]=useState(false);
 async function checkUserAuth(){
   setLoading(true);
   try{setUser(await vitalClient.auth.me());}catch{setUser(null);}finally{setChecked(true);setLoading(false);}
 }
 useEffect(()=>{
   if(!configured){setChecked(true);setLoading(false);return;}
   let active=true;
   const {data:{subscription}}=db().auth.onAuthStateChange((_event,session)=>{if(active){setUser(session?.user||null);setChecked(true);setLoading(false);}});
   return ()=>{active=false;subscription.unsubscribe();};
 },[]);
 if(!configured)return <div className="p-6 text-center">VitalKin independent setup: add VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY to .env.local, then restart the app.</div>;
 return <AuthContext.Provider value={{user,isAuthenticated:!!user,isLoadingAuth:loading,isLoadingPublicSettings:false,authError:null,authChecked:checked,checkUserAuth,checkAppState:checkUserAuth,logout:async()=>{await vitalClient.auth.logout();setUser(null);},navigateToLogin:vitalClient.auth.redirectToLogin}}>{children}</AuthContext.Provider>;
}
export const useAuth=()=>useContext(AuthContext);
