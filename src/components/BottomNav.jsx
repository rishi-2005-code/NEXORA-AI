import {NavLink} from 'react-router-dom';
import {Home,MessageCircle,CalendarDays,HandHeart,Hospital} from 'lucide-react';
import {useAuth} from '@/lib/AuthContext';
export default function BottomNav(){
 const {user}=useAuth(),role=user?.role;
 const tabs=[{to:'/',label:'Home',icon:Home,end:true},{to:'/consult',label:'AI help',icon:MessageCircle},{to:'/care-planner',label:'Care plan',icon:CalendarDays}];
 if(['member','admin','operations','clinician'].includes(role))tabs.push({to:'/society',label:'Society',icon:HandHeart});
 if(role&&role!=='member')tabs.push({to:'/enterprise',label:'Hospital',icon:Hospital});
 return <nav aria-label="Primary navigation" className="shrink-0 bg-slate-950 border-t border-slate-800" style={{paddingBottom:'env(safe-area-inset-bottom)'}}><div className="mx-auto flex max-w-3xl items-stretch justify-around gap-1 px-1 py-1.5">{tabs.map(({to,label,icon:Icon,end})=><NavLink key={to} to={to} end={end} className={({isActive})=>'flex min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-xl px-1 py-2 min-h-12 text-center transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal-300 '+(isActive?'text-teal-200 bg-teal-950':'text-slate-300 hover:bg-slate-800')}><Icon size={21} aria-hidden="true"/><span className="text-xs font-medium leading-tight">{label}</span></NavLink>)}</div></nav>;
}
