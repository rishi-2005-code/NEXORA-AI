import { createContext,useContext,useEffect,useCallback,useState } from 'react';
import { nexora } from '@/api/nexoraClient';
import { queryClientInstance } from '@/lib/query-client';
const AuthContext=createContext(null);
export function AuthProvider({children}){
 const [user,setUser]=useState(null),[isLoadingAuth,setLoading]=useState(true),[authChecked,setChecked]=useState(false),[authError,setError]=useState(null);
 const checkUserAuth=useCallback(async()=>{setLoading(true);setError(null);try{const account=await nexora.auth.me();setUser(account);return account;}catch(e){setUser(null);if(e.status!==401)setError({type:'unavailable',message:e.message});return null;}finally{setChecked(true);setLoading(false);}},[]);
 useEffect(()=>{checkUserAuth();},[checkUserAuth]);
 const login=async(email,password,otp)=>{await nexora.auth.login(email,password,otp);queryClientInstance.clear();if(!await checkUserAuth())throw Error('Session could not be verified');};
 const logout=async()=>{await nexora.auth.logout();queryClientInstance.clear();setUser(null);window.location.assign('/app/login');};
 return <AuthContext.Provider value={{user,isAuthenticated:!!user,isLoadingAuth,isLoadingPublicSettings:false,authChecked,authError,checkUserAuth,checkAppState:checkUserAuth,login,logout,navigateToLogin:()=>window.location.assign('/app/login')}}>{children}</AuthContext.Provider>;
}
export function useAuth(){const c=useContext(AuthContext);if(!c)throw Error('Auth provider required');return c;}
