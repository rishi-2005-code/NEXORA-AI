import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/lib/AuthContext';
import AuthLayout from '@/components/AuthLayout';
import { LogIn } from 'lucide-react';
export default function Login(){
 const [email,setEmail]=useState(''),[password,setPassword]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const {login}=useAuth(),navigate=useNavigate();
 async function submit(e){e.preventDefault();setBusy(true);setError('');try{await login(email,password);navigate('/',{replace:true});}catch(e){setError(e.message);}finally{setBusy(false);}}
 return <AuthLayout icon={LogIn} title="NEXORA sign in" subtitle="Independent synthetic-data workspace" footer="Accounts and password resets are managed by the deployment administrator."><form className="space-y-4" onSubmit={submit}><label className="block">Email<input className="w-full border rounded p-2 bg-background" type="email" autoComplete="username" required value={email} onChange={e=>setEmail(e.target.value)}/></label><label className="block">Password<input className="w-full border rounded p-2 bg-background" type="password" autoComplete="current-password" required value={password} onChange={e=>setPassword(e.target.value)}/></label>{error&&<p role="alert">{error}</p>}<button className="bg-primary text-primary-foreground w-full rounded p-3" disabled={busy}>{busy?'Signing in…':'Sign in'}</button></form></AuthLayout>;
}
