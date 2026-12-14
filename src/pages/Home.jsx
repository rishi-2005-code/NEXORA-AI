import {useEffect,useMemo,useRef,useState} from 'react';
import {Link,useLocation,useOutletContext} from 'react-router-dom';
import {useQuery} from '@tanstack/react-query';
import {Accessibility,ArrowUpRight,BookOpen,CalendarDays,Database,Droplets,Globe,HandHeart,HeartHandshake,HeartPulse,Hospital,Languages,Leaf,ListChecks,MessageCircle,PawPrint,Pill,Search,ShieldAlert,ShieldCheck,Star,Users,Watch,WifiOff,RefreshCw,ChevronRight} from 'lucide-react';
import {useAuth} from '@/lib/AuthContext';
import {request} from '@/api/nexoraClient';
import {searchServices,visibleServices,normalizeFavorites} from '@/lib/serviceCatalog.mjs';
const icons={Accessibility,BookOpen,CalendarDays,Database,Droplets,Globe,HandHeart,HeartHandshake,HeartPulse,Hospital,Languages,Leaf,ListChecks,MessageCircle,PawPrint,Pill,ShieldAlert,ShieldCheck,Users,Watch};
const groups=['All','Personal','Society','Enterprise','Account'];
const descriptions={Personal:'Manage care, records and information for your household.',Society:'Find accessible care resources and community support.',Enterprise:'Operate the independent hospital workspace.',Account:'Manage portability of your fictional records.'};
const card='rounded-2xl border border-slate-700/70 bg-slate-900/60';
const focus='focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-300';
const titleFor=role=>role==='member'?'Your care, made simpler':role==='clinician'?'Your clinical workspace':role==='admin'||role==='operations'?'Your healthcare operations workspace':'Your healthcare workspace';
function ServiceLink({service,children,className}){return service.href?<a href={service.href} className={className}>{children}</a>:<Link to={service.to} className={className}>{children}</Link>;}
function ServiceCard({service,pinned,onPin,pinLimit=false}){const Icon=icons[service.icon]||HeartPulse;return <article className={card+' flex min-w-0 items-start gap-1 p-3 sm:p-4 hover:border-teal-500/60 transition-colors'}><ServiceLink service={service} className={'flex min-w-0 flex-1 flex-col gap-2 rounded-lg p-1 '+focus}><span className="flex items-center justify-between gap-2"><span className="grid h-10 w-10 place-items-center rounded-xl bg-teal-950 text-teal-300"><Icon size={21} aria-hidden="true"/></span><ArrowUpRight className="shrink-0 text-slate-400" size={16} aria-hidden="true"/></span><span className="font-semibold leading-snug text-slate-100">{service.title}</span><span className="text-sm leading-relaxed text-slate-300">{service.description}</span></ServiceLink><button type="button" className={'grid h-11 w-11 shrink-0 place-items-center rounded-lg hover:bg-slate-800 '+focus} aria-label={(pinned?'Unpin ':'Pin ')+service.title} aria-pressed={pinned} disabled={!pinned&&pinLimit} title={!pinned&&pinLimit?'Unpin a service to make room':undefined} onClick={()=>onPin(service.id)}><Star size={19} aria-hidden="true" className={pinned?'fill-amber-300 text-amber-300':'text-slate-400'}/></button></article>;}
async function overview(role){
 if(role==='member'){
  const [s,c]=await Promise.allSettled([request('society/snapshot'),request('community/mine')]);
  const tiles=[];
  if(s.status==='fulfilled'){const x=s.value;tiles.push({title:'Due approved reminders',count:x.reminders.filter(r=>r.state==='approved'&&r.due<=x.today).length,to:'/society'},{title:'Open support requests',count:x.referrals.filter(r=>['requested','guided'].includes(r.state)).length,to:'/society'});}
  if(c.status==='fulfilled')tiles.push({title:'Care access requests',count:c.value.filter(r=>['requested','guidance_ready'].includes(r.state)).length,to:'/community-access'});
  return {tiles,partial:s.status==='rejected'||c.status==='rejected'};
 }
 if(role==='admin'||role==='operations'){
  const [q,c,s]=await Promise.allSettled([request('quality/dashboard'),request('community/queue'),request('society/snapshot')]);
  const tiles=[];
  if(q.status==='fulfilled')tiles.push({title:'Open quality work',count:q.value.open,to:'/enterprise'},{title:'Overdue quality work',count:q.value.overdue,to:'/enterprise'});
  if(c.status==='fulfilled')tiles.push({title:'Care access queue',count:c.value.length,to:'/community-access'});
  if(s.status==='fulfilled')tiles.push({title:'Community referrals',count:s.value.referrals.length,to:'/society'});
  return {tiles,partial:[q,c,s].some(r=>r.status==='rejected')};
 }
 if(role==='clinician'){const s=await request('society/snapshot');return {tiles:[{title:'Reminder reviews',count:s.reminders.length,to:'/society'}],partial:false};}
 return {tiles:[],partial:false};
}
function Overview({user,online}){const role=user?.role,supported=['member','admin','operations','clinician'].includes(role);
 const q=useQuery({queryKey:['home-overview',user?.id,role],queryFn:()=>overview(role),enabled:!!user?.id&&supported&&online,staleTime:15000,refetchOnMount:'always',retry:1});
 if(!supported)return null;
 return <section aria-labelledby="overview-title" className="space-y-3"><div className="flex items-center justify-between gap-3"><div><h2 id="overview-title" className="text-lg font-semibold">At a glance</h2><p className="text-sm text-slate-300">Current workspace records, not health risk scores.</p></div><button type="button" aria-label="Refresh overview" onClick={()=>q.refetch()} disabled={!online||q.isFetching} className={'grid h-11 w-11 place-items-center rounded-xl border border-slate-700 disabled:opacity-50 '+focus}><RefreshCw size={18} aria-hidden="true"/></button></div>
 {!online?<p role="status" className="text-sm text-amber-200">Offline: live counts are unavailable.</p>:q.isPending?<p role="status" className="text-sm text-slate-300">Loading your workspace…</p>:null}
 {online&&(q.isError||q.data?.partial)&&<p role="status" className="text-sm text-amber-200">Some information is unavailable. Refresh to try again.</p>}
 {online&&q.data?.tiles.length>0&&<div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{q.data.tiles.map(t=><Link key={t.title} to={t.to} className={card+' p-4 '+focus}><span className="block text-sm text-slate-300">{t.title}</span><span className="mt-2 block text-3xl font-semibold tabular-nums">{t.count}</span></Link>)}</div>}
 {online&&q.data?.tiles.length>0&&<p className="text-xs text-slate-400">Community and reminder counts reflect the latest bounded workspace lists (up to 100 records).</p>}
 </section>;
}
export default function Home(){
 const {user}=useAuth(),{favorites=[],setFavorites=()=>{}}=useOutletContext()||{},location=useLocation();
 const [query,setQuery]=useState(''),[group,setGroup]=useState('All'),[online,setOnline]=useState(()=>navigator.onLine);
 const searchRef=useRef(null);
 useEffect(()=>{const update=()=>setOnline(navigator.onLine);window.addEventListener('online',update);window.addEventListener('offline',update);return()=>{window.removeEventListener('online',update);window.removeEventListener('offline',update);};},[]);
 useEffect(()=>{if(location.hash==='#service-search')searchRef.current?.focus();},[location.hash]);
 const role=user?.role,available=useMemo(()=>visibleServices(role),[role]),visible=useMemo(()=>searchServices(role,query,group),[role,query,group]);
 const pins=normalizeFavorites(favorites,role),pinned=pins.map(id=>available.find(s=>s.id===id)).filter(Boolean);
 const togglePin=id=>setFavorites(old=>{const safe=normalizeFavorites(old,role);return safe.includes(id)?safe.filter(x=>x!==id):safe.length<8?[...safe,id]:safe;});
 const filters=groups.filter(g=>g==='All'||available.some(s=>s.group===g));
 const filtering=Boolean(query.trim())||group!=='All';
 const sections=groups.slice(1).filter(g=>visible.some(s=>s.group===g));
 return <section className="mx-auto max-w-6xl space-y-7 px-4 py-5 text-slate-100 sm:px-7 sm:py-8">
 <header className="rounded-3xl border border-teal-700/50 bg-gradient-to-br from-teal-950 via-slate-900 to-slate-950 p-5 sm:p-8"><div className="flex flex-wrap items-center justify-between gap-3"><span className="rounded-full border border-teal-600/60 px-3 py-1 text-sm font-medium text-teal-200">NEXORA · One Health</span><span className="text-sm text-slate-300">{role?role.charAt(0).toUpperCase()+role.slice(1):'Account'} workspace</span></div><h1 className="mt-5 text-3xl font-semibold tracking-tight sm:text-4xl">{titleFor(role)}</h1><p className="mt-3 max-w-xl leading-relaxed text-slate-300">Find personal healthcare tools, community services and authorized hospital workflows in one place.</p><div className="mt-5 flex flex-wrap gap-3"><Link to="/consult" className={'rounded-xl bg-teal-300 px-4 py-3 font-semibold text-slate-950 '+focus}>Ask about health</Link><a href="/community" className={'rounded-xl border border-slate-500 px-4 py-3 font-medium '+focus}>Explore public resources</a></div></header>
 <div className="rounded-2xl border border-amber-700/50 bg-amber-950/30 p-4 text-sm leading-relaxed text-amber-100"><strong>Emergency?</strong> Contact local emergency services immediately. NEXORA does not dispatch assistance. This is an engineering preview; use fictional records only.</div>
 {!online&&<div role="status" className="flex items-center gap-2 rounded-xl border border-slate-600 p-3 text-sm"><WifiOff size={18}/><span>You're offline. <a href="/society-guide/" className="underline">Open the public offline guide</a> if previously saved.</span></div>}
 <Overview user={user} online={online}/>
 <section aria-labelledby="services-title" className="space-y-4"><div><h2 id="services-title" className="text-xl font-semibold">Find a service</h2><p className="text-sm text-slate-300">Search by what you need, or choose a category.</p></div><div className="flex items-center gap-2 rounded-xl border border-slate-600 bg-slate-900 px-3"><Search size={20} className="text-slate-400" aria-hidden="true"/><input ref={searchRef} id="service-search" type="search" aria-label="Search healthcare services" placeholder="Try blood, reminders, transport…" value={query} onChange={e=>setQuery(e.target.value)} className="min-w-0 flex-1 bg-transparent py-3 text-base outline-none placeholder:text-slate-400 focus-visible:ring-2 focus-visible:ring-teal-300"/>{query&&<button type="button" className={'rounded px-3 py-2 text-sm '+focus} onClick={()=>{setQuery('');searchRef.current?.focus();}}>Clear</button>}</div>
 <div role="group" aria-label="Service categories" className="flex flex-wrap gap-2">{filters.map(g=><button key={g} type="button" aria-pressed={group===g} onClick={()=>setGroup(g)} className={'rounded-full border px-4 py-2 text-sm min-h-11 '+focus+' '+(group===g?'border-teal-300 bg-teal-300 text-slate-950 font-semibold':'border-slate-600 text-slate-200 hover:bg-slate-800')}>{g}</button>)}</div>
 <p role="status" className="text-sm text-slate-400">{visible.length} services{filtering?' matching your filters':''}</p>
 {!filtering&&pinned.length>0&&<section aria-labelledby="pinned-title"><h3 id="pinned-title" className="mb-3 text-lg font-semibold">Pinned for this session</h3><div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">{pinned.map(s=><ServiceCard key={s.id} service={s} pinned onPin={togglePin}/>)}</div></section>}
 {!filtering&&<p className="text-xs text-slate-400">Pin up to eight services using the star. Pins stay in this signed-in workspace session only. {pins.length===8?'Pin limit reached; unpin a service to add another.':''}</p>}
 {visible.length===0&&<div className={card+' p-6 text-center'}><p>No services match your search.</p><button type="button" onClick={()=>{setQuery('');setGroup('All');}} className={'mt-3 rounded-xl border border-slate-500 px-4 py-3 '+focus}>Reset filters</button></div>}
 {sections.map(g=><section key={g} aria-label={g+' services'} className="space-y-3"><div><h3 className="text-lg font-semibold">{g}</h3><p className="text-sm text-slate-300">{descriptions[g]}</p></div><div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">{visible.filter(s=>s.group===g).map(s=><ServiceCard key={s.id} service={s} pinned={pins.includes(s.id)} pinLimit={pins.length>=8} onPin={togglePin}/>)}</div></section>)}
 </section><footer className="flex flex-wrap gap-4 border-t border-slate-700 pt-4 text-sm text-slate-300"><a href="/society-guide/" className="inline-flex items-center gap-1 underline">Offline and regional guide <ChevronRight size={16}/></a><Link to="/migration" className="underline">Data portability</Link></footer>
 </section>;
}
