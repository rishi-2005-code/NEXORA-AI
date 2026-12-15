import {Link,Outlet,useLocation} from 'react-router-dom';
import {Accessibility,Search,Settings as SettingsIcon,Type} from 'lucide-react';
import BottomNav from '@/components/BottomNav';
import SettingsDialog from '@/components/SettingsDialog';
import TermsDialog from '@/components/TermsDialog';
import {useAuth} from '@/lib/AuthContext';
import {useTheme} from '@/lib/useTheme';
import {useEffect,useRef,useState} from 'react';
const tool='inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-xl border border-slate-700 px-3 text-slate-200 hover:bg-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal-300';
export default function Layout(){
 const {user}=useAuth();
 return <Workspace key={user?.id||'guest'}/>;
}
function Workspace(){
 const [settingsOpen,setSettingsOpen]=useState(false),[favorites,setFavorites]=useState([]),[largeText,setLargeText]=useState(false);
 const location=useLocation(),{theme,toggle}=useTheme(),previousPath=useRef(location.pathname);
 useEffect(()=>{if(previousPath.current!==location.pathname){previousPath.current=location.pathname;if(!location.hash)document.getElementById('workspace-content')?.focus({preventScroll:true});}},[location.pathname,location.hash]);
 useEffect(()=>{document.documentElement.classList.toggle('nexora-large-text',largeText);return()=>document.documentElement.classList.remove('nexora-large-text');},[largeText]);
 return <div className="h-[100dvh] overflow-hidden bg-slate-950 text-slate-100 flex flex-col max-w-[1600px] mx-auto relative">
 <a href="#workspace-content" onClick={e=>{e.preventDefault();document.getElementById('workspace-content')?.focus();}} className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:top-2 focus:left-2 focus:bg-teal-300 focus:text-black focus:p-3">Skip to content</a>
 <header className="z-30 shrink-0 bg-slate-950 border-b border-slate-800 px-3 sm:px-6 py-3" style={{paddingTop:'calc(env(safe-area-inset-top) + 0.75rem)'}}>
 <div className="flex flex-wrap items-center justify-between gap-2"><Link to="/" aria-label="NEXORA home" className="rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal-300"><span className="block text-lg font-bold leading-none tracking-tight">NEXORA <span className="text-teal-300">AI</span></span><span className="block text-xs text-slate-400 mt-1">One Health workspace</span></Link>
 <div className="flex items-center gap-1 sm:gap-2"><a href="/accessibility/" aria-label="Accessibility centre" className={tool}><Accessibility size={19} aria-hidden="true"/></a><Link to="/#service-search" onClick={()=>{if(location.pathname==='/')document.getElementById('service-search')?.focus();}} className={tool} aria-label="Find services"><Search size={19} aria-hidden="true"/><span className="hidden sm:inline text-sm">Find services</span></Link><button type="button" onClick={()=>setLargeText(v=>!v)} aria-label="Larger text" aria-pressed={largeText} className={tool+(largeText?' bg-slate-800 border-teal-300':'')}><Type size={19} aria-hidden="true"/><span className="hidden md:inline text-sm">Text size</span></button><button type="button" onClick={()=>setSettingsOpen(true)} aria-label="Settings" className={tool}><SettingsIcon size={19} aria-hidden="true"/></button></div></div></header>
 <main id="workspace-content" tabIndex={-1} key={location.pathname} className="min-h-0 flex-1 overflow-y-auto pb-6 focus-visible:outline focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-teal-300" aria-label="Workspace content"><Outlet context={{favorites,setFavorites,theme,toggleTheme:toggle}}/></main>
 <div className="shrink-0 border-t border-slate-800 bg-slate-900 px-3 py-1.5 text-xs text-slate-300">Engineering preview · Fictional records only · No emergency dispatch or actual booking.</div>
 <BottomNav/>
 <TermsDialog/>
 <SettingsDialog open={settingsOpen} onClose={()=>setSettingsOpen(false)} theme={theme} toggleTheme={toggle}/>
 </div>;
}
