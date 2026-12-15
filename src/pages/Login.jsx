import {useState,useEffect} from 'react';import {useNavigate} from 'react-router-dom';import {useAuth} from '@/lib/AuthContext';import {request} from '@/api/nexoraClient';import AuthLayout from '@/components/AuthLayout';import {LogIn} from 'lucide-react';
export default function Login(){
 const [email,setEmail]=useState(''),[password,setPassword]=useState(''),[otp,setOtp]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false),[options,setOptions]=useState({google:false,delivery:{}}),[channel,setChannel]=useState('authenticator'),[challenge,setChallenge]=useState('');
 const {login,checkUserAuth}=useAuth(),navigate=useNavigate(),mode=new URLSearchParams(location.search).get('google');
 useEffect(()=>{request('auth/options').then(setOptions).catch(()=>{});},[]);
 async function submit(e){e.preventDefault();setBusy(true);setError('');try{
  if(mode==='otp'){await request('auth/google/finish',{otp});if(!await checkUserAuth())throw Error('Session unavailable');}
  else if(challenge){await request('auth/delivery/finish',{challenge,code:otp});if(!await checkUserAuth())throw Error('Session unavailable');}
  else if(channel!=='authenticator'){const result=await request('auth/delivery/start',{email,password,channel});setChallenge(result.challenge);setPassword('');setOtp('');return;}
  else await login(email,password,otp);
  navigate('/',{replace:true});
 }catch(e){setError(e.message);}finally{setBusy(false);}}
 const verify=mode==='otp'||Boolean(challenge);
 return <AuthLayout icon={LogIn} title="NEXORA sign in" subtitle="Independent synthetic-data workspace" footer="Accounts and second-factor enrollment are managed by your administrator."><form className="space-y-4" onSubmit={submit}>
 {!verify&&<><label className="block">Email<input className="w-full border rounded p-2 bg-background" type="email" autoComplete="username" required value={email} onChange={e=>setEmail(e.target.value)}/></label><label className="block">Password<input className="w-full border rounded p-2 bg-background" type="password" autoComplete="current-password" required value={password} onChange={e=>setPassword(e.target.value)}/></label><label className="block">Verification method<select className="w-full border rounded p-2 bg-background" value={channel} onChange={e=>{setChannel(e.target.value);setOtp('');}}><option value="authenticator">Password / enrolled authenticator</option>{options.delivery?.email&&<option value="email">Email code</option>}{options.delivery?.sms&&<option value="sms">SMS code</option>}</select></label></>}
 {challenge&&<p role="status">The provider accepted the code request for your enrolled contact. Delivery is not guaranteed. The code expires in five minutes.</p>}
 {(verify||channel==='authenticator')&&<label className="block">{challenge?'Email / SMS code':'Authenticator code'+(verify?' (required)':' (if enrolled)')}<input className="w-full border rounded p-2 bg-background" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required={verify} value={otp} onChange={e=>setOtp(e.target.value)}/></label>}
 {(error||mode==='error')&&<p role="alert">{error||'Google sign-in failed; restart the flow.'}</p>}
 <button className="bg-primary text-primary-foreground w-full rounded p-3" disabled={busy}>{busy?'Processing…':!verify&&channel!=='authenticator'?'Send verification code':'Sign in'}</button>
 {challenge&&<button type="button" disabled={busy} onClick={()=>{setChallenge('');setOtp('');setError('');}}>Start again</button>}</form>
 {options.google&&mode!=='otp'&&!challenge&&<a className="block text-center mt-4 underline" href="/api/auth/google/start">Continue with linked Google account</a>}<a className="block text-center mt-4 underline" href="/community">Free public healthcare information (no sign-in)</a><a className="block text-center mt-4 underline" href="/accessibility/">Accessibility and Indian Sign Language (no sign-in)</a></AuthLayout>;
}
