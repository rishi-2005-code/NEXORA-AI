import { createServer } from 'node:http';
import {createImpactOperations} from './impact-operations.mjs';
import {powerQuality,forecastBacktest,spareParts} from './pilot-analytics.mjs';
import {historianQuery} from './pilot-historian.mjs';
import {hospitalTwin} from './industrial-engine.mjs';
import {authorizeIndustrial,engines} from './industrial-engine.mjs';
import {createIndustrialTelemetry} from './industrial-telemetry.mjs';
import {coordinateAgents,guardian,gramCare,equipmentTwin,pharmacyForecast,ecoHealth,saasDraft} from './next-platform.mjs';
import {normalizeWearableFixture,emergencyPassport} from './priority-tools.mjs';
import { readFile } from 'node:fs/promises';
import { hospitalInbox,createExchange } from './interoperability.mjs';
import { createEvidenceReview,medicationReconciliation } from './evidence-review.mjs';
import { advancedOperations } from './advanced-operations.mjs';
import { industrialQuality } from './industrial-quality.mjs';
import { communityAccess } from './community-access.mjs';
import { society } from './society.mjs';
import { createAuditAnchor,verifyAuditAnchor } from './audit-anchor.mjs';
import { createMetrics,metricsAuthorized,openReadinessPool } from './observability.mjs';
import { preflightIndiaDocument,smartDiscovery } from './india-interop.mjs';
import { openRedisLimiter } from './redis-limits.mjs';
import { createPartnerSandbox } from './partner-sandbox.mjs';
import { createDeliveryOtp } from './delivery-otp.mjs';
import { googleFlow } from './google-auth.mjs';
import { personalRecords } from './personal-records.mjs';
import { hospitalWorkflows } from './hospital-workflows.mjs';
import { fileURLToPath } from 'node:url';
import { openStore, requireThat, HttpError } from './core.mjs';
import { searchKnowledge } from './knowledge.mjs';
import { createMedicalChat } from './medical-chat.mjs';
import { createHealthModules, SNAKE_GUIDANCE } from './health-modules.mjs';

const publicRoot = new URL('./public/',import.meta.url);
export function makeServer(store,{origin='http://127.0.0.1:8080',secure=false,medicalChat=createMedicalChat(),healthModules=createHealthModules(),evidenceReview=createEvidenceReview(),deliveryOptions={},exchangeOptions={},readiness=null,metricsToken=process.env.NEXORA_METRICS_TOKEN,distributedLimiter=null}={}){
  const personal=personalRecords(store.db), hospital=hospitalWorkflows(store), advanced=advancedOperations(store), community=communityAccess(store), social=society(store), quality=industrialQuality(store);
  const google=googleFlow({origin}), partners=createPartnerSandbox(), delivery=createDeliveryOtp(store,deliveryOptions), inbox=hospitalInbox(store),exchange=createExchange(exchangeOptions);
  const metrics=createMetrics(),industrial3=createIndustrialTelemetry(store),impact=createImpactOperations(store);
  const attempts=new Map();
  const chatAttempts=new Map(), activeChats=new Set();
  const cookie=(token,maxAge)=>'nexora_session='+token+'; Path=/; HttpOnly; SameSite=Strict; Max-Age='+maxAge+(secure?'; Secure':'');
  const getCookie=(req,name)=>(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(name+'='))?.slice(name.length+1);
  const oauthCookie=(name,value,maxAge)=>name+'='+value+'; Path=/; HttpOnly; SameSite=Lax; Secure; Max-Age='+maxAge;
  const token=req=>(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('nexora_session='))?.slice(15);
  const send=(res,status,value)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(value));};
  const readJsonBody=async req=>{
    requireThat(req.headers['content-type']?.split(';')[0]==='application/json',415,'JSON required');
    let size=0;const chunks=[];for await(const part of req){size+=part.length;requireThat(size<=32768,413,'Request too large');chunks.push(part);}
    return Buffer.concat(chunks).toString('utf8');
  };
  const parse=async req=>{
    let b;try{b=JSON.parse(await readJsonBody(req));}catch(e){if(e instanceof HttpError)throw e;throw new HttpError(400,'Invalid JSON');}
    requireThat(b&&typeof b==='object'&&!Array.isArray(b),400,'JSON object required');return b;
  };
  const actions={
    '/api/patients':'addPatient','/api/beds':'addBed','/api/admissions':'admit','/api/discharge':'discharge','/api/transfer':'transfer',
    '/api/consent':'setConsent','/api/vitals':'addVital','/api/incidents':'addIncident','/api/incidents/advance':'advanceIncident','/api/inventory':'saveStock','/api/devices':'registerDevice','/api/devices/disable':'disableDevice','/api/fhir/export':'exportFhir','/api/migration/fixture':'importFixture','/api/queue':'createQueue','/api/queue/advance':'advanceQueue'
  };
  return createServer(async(req,res)=>{
    const started=performance.now();res.once('finish',()=>metrics.observe(res.statusCode,performance.now()-started));
    res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=()');
    if(secure)res.setHeader('Strict-Transport-Security','max-age=31536000');
    res.setHeader('X-Frame-Options','DENY');res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'");
    try{
      const path=new URL(req.url,origin).pathname;
      if(req.method==='GET'&&['/app/manifest.webmanifest','/app/icon.svg'].includes(path)){
        const file=path.endsWith('.svg')?'icon.svg':'manifest.webmanifest';
        const content=await readFile(new URL(file,publicRoot));res.writeHead(200,{'Content-Type':file.endsWith('.svg')?'image/svg+xml':'application/manifest+json','Cache-Control':'no-store'});return res.end(content);
      }
      if(req.method==='GET'&&(path==='/app'||path.startsWith('/app/'))){
        const isAsset=/^\/app\/assets\/[A-Za-z0-9_.-]+$/.test(path);
        const relative=isAsset?path.slice(5):'index.html';
        if(!isAsset&&path.startsWith('/app/assets/'))return send(res,404,{error:'Asset not found'});
        let content;try{content=await readFile(new URL('../dist/'+relative,import.meta.url));}catch{return send(res,404,{error:'React app not built. Run npm run build.'});}
        const mime=relative.endsWith('.js')?'text/javascript':relative.endsWith('.css')?'text/css':relative.endsWith('.svg')?'image/svg+xml':relative.endsWith('.woff2')?'font/woff2':relative.endsWith('.png')?'image/png':'text/html';
        res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'");
        res.writeHead(200,{'Content-Type':mime,'Cache-Control':isAsset?'public, max-age=31536000, immutable':'no-store'});return res.end(content);
      }
      if(req.method==='GET'&&path==='/accessibility'){res.writeHead(302,{Location:'/accessibility/','Cache-Control':'no-store'});return res.end();}
      if(req.method==='GET'&&['/accessibility/','/accessibility/centre.js','/accessibility/centre.css','/accessibility/tools.mjs'].includes(path)){
        const name={'/accessibility/':'accessibility.html','/accessibility/centre.js':'accessibility.js','/accessibility/centre.css':'accessibility.css','/accessibility/tools.mjs':'accessibility-tools.mjs'}[path];
        if(path==='/accessibility/')res.setHeader('Permissions-Policy','camera=(), microphone=(self), geolocation=(), on-device-speech-recognition=(self)');
        const content=await readFile(new URL(name,publicRoot));res.writeHead(200,{'Content-Type':name.endsWith('.css')?'text/css; charset=utf-8':name.endsWith('.html')?'text/html; charset=utf-8':'text/javascript; charset=utf-8','Cache-Control':'no-store'});return res.end(content);
      }
      if(req.method==='GET'&&['/society-guide/','/society-guide/guide.js','/society-guide/sw.js','/society-guide/guide.css'].includes(path)){
        const name={'/society-guide/':'society-guide.html','/society-guide/guide.js':'society-guide.js','/society-guide/sw.js':'society-sw.js','/society-guide/guide.css':'society-guide.css'}[path];
        res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; worker-src 'self'; base-uri 'none'; frame-ancestors 'none'");
        const content=await readFile(new URL(name,publicRoot));res.writeHead(200,{'Content-Type':name.endsWith('.js')?'text/javascript; charset=utf-8':name.endsWith('.css')?'text/css; charset=utf-8':'text/html; charset=utf-8','Cache-Control':'no-cache'});return res.end(content);
      }
      if(req.method==='GET'&&['/impact-pilot','/impact-pilot.js','/impact-pilot.css'].includes(path)){
        const name=path==='/impact-pilot'?'impact-pilot.html':path.slice(1);
        const content=await readFile(new URL(name,publicRoot));res.writeHead(200,{'Content-Type':name.endsWith('.js')?'text/javascript; charset=utf-8':name.endsWith('.css')?'text/css; charset=utf-8':'text/html; charset=utf-8','Cache-Control':'no-store'});return res.end(content);
      }
      if(req.method==='GET'&&['/industrial-workbench','/industrial-workbench.js','/industrial-workbench.css'].includes(path)){
        const name=path==='/industrial-workbench'?'industrial-workbench.html':path.slice(1);
        const content=await readFile(new URL(name,publicRoot));res.writeHead(200,{'Content-Type':name.endsWith('.js')?'text/javascript; charset=utf-8':name.endsWith('.css')?'text/css; charset=utf-8':'text/html; charset=utf-8','Cache-Control':'no-store'});return res.end(content);
      }
      if(req.method==='GET'&&['/nexora-next','/nexora-next.js','/gesture-lab','/gesture-lab.js'].includes(path)){
        const name=path.endsWith('.js')?path.slice(1):path.slice(1)+'.html';
        if(path==='/gesture-lab'){
          res.setHeader('Permissions-Policy','camera=(self), microphone=(), geolocation=()');
          res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self'; style-src 'self'; media-src 'self' blob:; base-uri 'none'; form-action 'self'; frame-ancestors 'none'");
        }
        const content=await readFile(new URL(name,publicRoot));res.writeHead(200,{'Content-Type':name.endsWith('.js')?'text/javascript; charset=utf-8':'text/html; charset=utf-8','Cache-Control':'no-store'});return res.end(content);
      }
      if(req.method==='GET'&&['/priority-tools','/priority-tools.js'].includes(path)){
        const name=path.endsWith('.js')?'priority-tools.js':'priority-tools.html';
        const content=await readFile(new URL(name,publicRoot));res.writeHead(200,{'Content-Type':name.endsWith('.js')?'text/javascript; charset=utf-8':'text/html; charset=utf-8','Cache-Control':'no-store'});return res.end(content);
      }
      if(req.method==='GET'&&['/','/app.js','/style.css','/chat','/chat.js','/modules','/modules.js','/community'].includes(path)){
        const name=path==='/'?'index.html':path==='/chat'?'chat.html':path==='/modules'?'modules.html':path==='/community'?'community.html':path.slice(1);
        const content=await readFile(new URL(name,publicRoot));
        res.writeHead(200,{'Content-Type':name.endsWith('.html')?'text/html; charset=utf-8':name.endsWith('.js')?'text/javascript; charset=utf-8':'text/css; charset=utf-8','Cache-Control':'no-store'});return res.end(content);
      }
      if(req.method==='GET'&&path==='/metrics'){requireThat(metricsAuthorized(req.headers.authorization,metricsToken),404,'Not found');res.writeHead(200,{'Content-Type':'text/plain; version=0.0.4','Cache-Control':'no-store'});return res.end(metrics.render());}
      if(req.method==='GET'&&path==='/readyz'){try{const ok=readiness?await readiness.check():Boolean(store.db.prepare('SELECT 1').get());return send(res,ok?200:503,{ready:ok});}catch{return send(res,503,{ready:false});}}
      if(req.method==='GET'&&path==='/healthz'){store.db.prepare('SELECT 1').get();return send(res,200,{status:'ok',mode:'independent-demo'});}
      if(req.method==='GET'&&path==='/api/snakebite/first-aid')return send(res,200,SNAKE_GUIDANCE);
      if(req.method==='POST'&&path==='/api/device/readings')return send(res,200,store.ingestDevice(await readJsonBody(req),req.headers['x-nexora-timestamp'],req.headers['x-nexora-signature']));
      if(req.method==='POST')requireThat(req.headers.origin===origin,403,'Origin rejected');
      if(req.method==='GET'&&path==='/api/auth/options')return send(res,200,{google:google.enabled,delivery:delivery.options()});
      if(req.method==='POST'&&['/api/login','/api/auth/delivery/start'].includes(path)&&distributedLimiter)await distributedLimiter.check('login',req.socket.remoteAddress||'unknown',8,60000);
      if(req.method==='POST'&&path==='/api/auth/delivery/start'){
        const ip=req.socket.remoteAddress||'unknown',time=Date.now();for(const [k,v] of attempts)if(time-v.start>60000)attempts.delete(k);const bucket=attempts.get(ip)||{start:time,count:0};bucket.count++;attempts.set(ip,bucket);requireThat(bucket.count<=8,429,'Too many sign-in attempts');
        return send(res,200,await delivery.start(await parse(req)));
      }
      if(req.method==='POST'&&path==='/api/auth/delivery/finish'){const session=delivery.finish(await parse(req));res.setHeader('Set-Cookie',cookie(session,28800));return send(res,200,{ok:true});}
      if(req.method==='GET'&&path==='/api/auth/google/start'){const flow=google.begin();res.writeHead(302,{'Set-Cookie':oauthCookie('nexora_oauth',flow.state,300),'Location':flow.url,'Cache-Control':'no-store'});return res.end();}
      if(req.method==='GET'&&path==='/api/auth/google/callback'){const q=new URL(req.url,origin).searchParams;try{const challenge=await google.callback({state:q.get('state'),code:q.get('code'),cookie:getCookie(req,'nexora_oauth')});res.writeHead(302,{'Set-Cookie':[oauthCookie('nexora_oauth','',0),oauthCookie('nexora_google_challenge',challenge,180)],Location:'/app/login?google=otp','Cache-Control':'no-store'});}catch{res.writeHead(302,{'Set-Cookie':oauthCookie('nexora_oauth','',0),Location:'/app/login?google=error','Cache-Control':'no-store'});}return res.end();}
      if(req.method==='POST'&&path==='/api/auth/google/finish'){const b=await parse(req),session=google.finish(getCookie(req,'nexora_google_challenge'),b.otp,store);res.setHeader('Set-Cookie',[cookie(session,28800),oauthCookie('nexora_google_challenge','',0)]);return send(res,200,{ok:true});}
      if(req.method==='POST'&&path==='/api/login'){
        const ip=req.socket.remoteAddress||'unknown', time=Date.now();
        for(const [k,v] of attempts)if(time-v.start>60000)attempts.delete(k);
        const a=attempts.get(ip)||{start:time,count:0};a.count++;attempts.set(ip,a);
        requireThat(a.count<=8,429,'Too many sign-in attempts');
        const b=await parse(req), session=store.login(b.email,b.password,b.otp);
        res.setHeader('Set-Cookie',cookie(session,28800));return send(res,200,{ok:true});
      }
      if(req.method==='POST'&&path==='/api/logout'){store.logout(token(req));res.setHeader('Set-Cookie',cookie('',0));return send(res,200,{ok:true});}
      const actor=store.actor(token(req));
      if(req.method==='GET'&&path==='/api/me')return send(res,200,actor);
      if(req.method==='GET'&&path==='/api/personal/export')return send(res,200,personal.exportMine(actor));
      const personalActions={'/api/personal/list':'list','/api/personal/create':'create','/api/personal/update':'update','/api/personal/delete':'remove','/api/personal/import':'importMine'};
      if(req.method==='POST'&&Object.hasOwn(personalActions,path))return send(res,200,personal[personalActions[path]](actor,await parse(req)));
      if(req.method==='GET'&&path==='/api/workspace')return send(res,200,{...store.snapshot(actor),...hospital.snapshot(actor)});
      if(req.method==='POST'&&path==='/api/audit/anchor')return send(res,200,createAuditAnchor(store,actor,process.env.NEXORA_AUDIT_ANCHOR_KEY));
      if(req.method==='POST'&&path==='/api/audit/anchor/verify')return send(res,200,{valid:verifyAuditAnchor(store,actor,await parse(req),process.env.NEXORA_AUDIT_ANCHOR_KEY)});
      if(req.method==='GET'&&path==='/api/audit/verify')return send(res,200,{valid:store.verifyAudit(actor)});
      if(req.method==='GET'&&path==='/api/advanced/dashboard')return send(res,200,advanced.dashboard(actor));
      if(req.method==='GET'&&path==='/api/community/mine')return send(res,200,community.list(actor));
      if(req.method==='GET'&&path==='/api/community/queue')return send(res,200,community.queue(actor));
      const communityRoutes={'/api/community/create':'create','/api/community/withdraw':'withdraw','/api/community/respond':'respond','/api/community/complete':'complete'};
      if(req.method==='POST'&&Object.hasOwn(communityRoutes,path))return send(res,200,community[communityRoutes[path]](actor,await parse(req)));
      if(req.method==='GET'&&path==='/api/society/snapshot')return send(res,200,social.snapshot(actor));
      const socialRoutes={'/api/society/reminder/propose':'proposeReminder','/api/society/reminder/review':'reviewReminder','/api/society/reminder/finish':'finishReminder','/api/society/checkin':'checkin','/api/society/partner/add':'addPartner','/api/society/partner/review':'reviewPartner','/api/society/referral/request':'requestHelp','/api/society/referral/guide':'guideHelp','/api/society/referral/finish':'finishHelp','/api/society/weekly/record':'recordWeek'};
      if(req.method==='POST'&&Object.hasOwn(socialRoutes,path))return send(res,200,social[socialRoutes[path]](actor,await parse(req)));
      if(req.method==='GET'&&path==='/api/quality/dashboard')return send(res,200,quality.dashboard(actor));
      if(req.method==='GET'&&path==='/api/quality/operators')return send(res,200,quality.operators(actor));
      const qualityRoutes={'/api/quality/create':'create','/api/quality/advance':'advance','/api/quality/list':'list','/api/quality/history':'history'};
      if(req.method==='POST'&&Object.hasOwn(qualityRoutes,path))return send(res,200,quality[qualityRoutes[path]](actor,await parse(req)));
      const advancedRoutes={'/api/advanced/save':'save','/api/advanced/list':'list','/api/advanced/drill':'drill','/api/advanced/timeline':'timeline','/api/advanced/pharmacy/recall':'recallBatch'};
      if(req.method==='POST'&&Object.hasOwn(advancedRoutes,path))return send(res,200,advanced[advancedRoutes[path]](actor,await parse(req)));
      if(req.method==='POST'&&path==='/api/interop/india/preflight')return send(res,200,preflightIndiaDocument(actor,await parse(req)));
      if(req.method==='POST'&&path==='/api/interop/smart/discover')return send(res,200,await smartDiscovery(actor,await parse(req)));
      if(req.method==='GET'&&path==='/api/interop/inbox')return send(res,200,inbox.list(actor));
      if(req.method==='POST'&&path==='/api/interop/stage')return send(res,200,inbox.stage(actor,await parse(req)));
      if(req.method==='POST'&&path==='/api/interop/review')return send(res,200,inbox.review(actor,await parse(req)));
      if(req.method==='POST'&&path==='/api/interop/fhir/transaction')return send(res,200,await exchange.transaction(actor,await parse(req)));
      if(req.method==='POST'&&path==='/api/interop/dicom/qido')return send(res,200,await exchange.qido(actor,await parse(req)));
      const partnerActions={'/api/partners/fhir/capability':'capability','/api/partners/hl7/preview':'hl7','/api/partners/dicom/preview':'dicom'};
      if(req.method==='POST'&&Object.hasOwn(partnerActions,path))return send(res,200,await partners[partnerActions[path]](actor,await parse(req)));
      const hospitalActions={'/api/hospital/note':'createNote','/api/hospital/note/sign':'signNote','/api/hospital/diagnostic':'createDiagnostic','/api/hospital/diagnostic/advance':'advanceDiagnostic','/api/hospital/invoice':'createInvoice','/api/hospital/payment':'pay','/api/hospital/claim':'createClaim','/api/hospital/claim/advance':'advanceClaim'};
      if(req.method==='POST'&&Object.hasOwn(hospitalActions,path))return send(res,200,hospital[hospitalActions[path]](actor,await parse(req)));
      if(req.method==='POST'&&path==='/api/advanced/medication-reconcile'){requireThat(['admin','clinician','pharmacist'].includes(actor.role),403,'Clinical role required');return send(res,200,medicationReconciliation(await parse(req)));}
      const aiRoutes={'/api/next/agent':b=>coordinateAgents(actor,b,evidenceReview),'/api/advanced/evidence':b=>evidenceReview.evidence(actor,b),'/api/advanced/scribe':b=>evidenceReview.scribe(actor,b),'/api/medical/chat':medicalChat,'/api/ayush':healthModules.ayush,'/api/snakebite':healthModules.snakebite,'/api/health-review':healthModules.healthReview};
      if(req.method==='POST'&&Object.hasOwn(aiRoutes,path)){
        if(distributedLimiter)await distributedLimiter.check('ai',actor.id,6,60000);
        const time=Date.now();for(const [k,v] of chatAttempts)if(time-v.start>=60000)chatAttempts.delete(k);
        const bucket=chatAttempts.get(actor.id)||{start:time,count:0};
        requireThat(bucket.count<6&&!activeChats.has(actor.id),429,'Chat rate limit reached.');
        requireThat(activeChats.size<8,503,'Chat capacity reached.');
        const b=await parse(req);
        requireThat(!activeChats.has(actor.id)&&activeChats.size<8&&bucket.count<6,429,'Chat rate limit reached.');
        bucket.count++;chatAttempts.set(actor.id,bucket);activeChats.add(actor.id);
        try{return send(res,200,await aiRoutes[path](b));}finally{activeChats.delete(actor.id);}
      }
      if(req.method==='POST'&&path==='/api/knowledge'){const b=await parse(req);requireThat(typeof b.query==='string'&&b.query.length<=200,400,'Invalid query');return send(res,200,await searchKnowledge(b.query,{model:process.env.NEXORA_OLLAMA_MODEL||''}));}
      if(req.method==='POST'&&path.startsWith('/api/impact/')){
        const kind=path.slice('/api/impact/'.length),b=await parse(req);
        if(Object.hasOwn(impact,kind))return send(res,200,impact[kind](actor,b));
        authorizeIndustrial(actor,b);
        const analytics={power:powerQuality,forecast:forecastBacktest,spares:spareParts,twin:hospitalTwin};
        if(Object.hasOwn(analytics,kind))return send(res,200,analytics[kind](b));
        if(kind==='history'){
          const args=historianQuery(actor,b);
          if(readiness?.pilotHistorian)return send(res,200,await readiness.pilotHistorian.history(actor,b));
          const events=store.db.prepare('SELECT event_id,observed_at,value,unit,source FROM industrial_telemetry WHERE org=? AND asset=? AND metric=? ORDER BY observed_at DESC,event_id LIMIT ?').all(...args);
          return send(res,200,{events,control:false,source:'local_synthetic_history'});
        }
        return send(res,404,{error:'Unknown pilot tool'});
      }
      if(req.method==='POST'&&path.startsWith('/api/industrial3/')){
        const kind=path.slice('/api/industrial3/'.length);requireThat(Object.hasOwn(engines,kind)||Object.hasOwn(industrial3,kind),404,'Unknown industrial tool');
        const b=await parse(req);authorizeIndustrial(actor,b);
        return send(res,200,Object.hasOwn(engines,kind)?engines[kind](b):industrial3[kind](actor,b));
      }
      const nextRoutes={'/api/next/guardian':guardian,'/api/next/gramcare':gramCare,'/api/next/ecohealth':ecoHealth,'/api/next/equipment':b=>equipmentTwin(actor,b),'/api/next/pharmacy':b=>pharmacyForecast(actor,b),'/api/next/saas':b=>saasDraft(actor,b),'/api/next/india':b=>preflightIndiaDocument(actor,b)};
      if(req.method==='POST'&&Object.hasOwn(nextRoutes,path))return send(res,200,nextRoutes[path](await parse(req)));
      if(req.method==='POST'&&['/api/next/saas-save','/api/next/saas-list'].includes(path)){
        requireThat(actor.role==='admin',403,'Administrator required');
        const b=await parse(req);requireThat(b.synthetic===true&&b.consent===true,400,'Fictional consent required');
        requireThat(readiness?.nextStore,503,'Encrypted PostgreSQL staging not configured');
        return send(res,200,path.endsWith('-save')?await readiness.nextStore.save(actor,b):await readiness.nextStore.list(actor));
      }
      if(req.method==='POST'&&path==='/api/priority/wearable')return send(res,200,normalizeWearableFixture(await parse(req)));
      if(req.method==='POST'&&path==='/api/priority/passport')return send(res,200,emergencyPassport(await parse(req)));
      if(req.method==='GET'&&path==='/api/priority/tenant-counts'){requireThat(['admin','operations','clinician'].includes(actor.role),403,'Staff organization required');requireThat(readiness?.counts,503,'Pooled staging read unavailable');return send(res,200,await readiness.counts(actor));}
      if(req.method==='POST'&&Object.hasOwn(actions,path))return send(res,200,store[actions[path]](actor,await parse(req)));
      return send(res,404,{error:'Not implemented'});
    }catch(e){
      const status=e instanceof HttpError?e.status:String(e.code||'').startsWith('ERR_SQLITE_CONSTRAINT')?409:500;
      return send(res,status,{error:status===500?'Internal error':status===409?'Conflicting record':e.message});
    }
  });
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  const database=process.env.DATABASE_URL?(await import('./postgres.mjs')).openPostgres(process.env.DATABASE_URL,{allowLocal:process.env.NEXORA_PG_LOCAL==='1'}):null;
  const store=openStore(process.env.NEXORA_DB||'nexora-demo.sqlite',database);
  if(process.argv[2]==='create-user'){
    const {NEXORA_ORG:org,NEXORA_EMAIL:email,NEXORA_PASSWORD:password,NEXORA_ROLE:role='admin'}=process.env;
    store.createUser({org,email,password,role});console.log('Account created');store.db.close();
  }else if(process.argv[2]==='configure-delivery-otp'){
    createDeliveryOtp(store).configure(process.env.NEXORA_EMAIL,process.env.NEXORA_OTP_CHANNEL,process.env.NEXORA_OTP_DESTINATION);console.log('Delivery verification configured');store.db.close();
  }else if(process.argv[2]==='enroll-mfa'){
    console.log(store.enrollMfa(process.env.NEXORA_EMAIL));store.db.close();
  }else if(process.argv[2]==='link-google'){
    store.linkGoogle(process.env.NEXORA_EMAIL,process.env.NEXORA_GOOGLE_SUB);console.log('Google subject linked');store.db.close();
  }else if(process.argv[2]==='reset-password'){
    store.resetPassword(process.env.NEXORA_EMAIL,process.env.NEXORA_PASSWORD);console.log('Password reset and sessions revoked');store.db.close();
  }else{
    const port=Number(process.env.PORT||8080),origin=process.env.NEXORA_ORIGIN||'http://127.0.0.1:'+port;
    if(process.env.NEXORA_LIVE_PATIENT_DATA==='1')throw Error('Live patient-data mode is not supported by this engineering preview');
    const readiness=process.env.DATABASE_URL?await openReadinessPool(process.env.DATABASE_URL,{allowLocal:process.env.NEXORA_PG_LOCAL==='1'}):null;
    const distributedLimiter=process.env.REDIS_URL?await openRedisLimiter(process.env.REDIS_URL,{allowLocal:process.env.NEXORA_REDIS_LOCAL==='1'}):null;
    const server=makeServer(store,{origin,secure:origin.startsWith('https:'),readiness,distributedLimiter});
    server.once('close',()=>{readiness?.close().catch(()=>{});distributedLimiter?.close().catch(()=>{});});
    server.requestTimeout=30000;server.headersTimeout=10000;server.keepAliveTimeout=5000;server.maxHeadersCount=64;
    server.listen(port,process.env.NEXORA_HOST||'127.0.0.1',()=>console.log('Independent synthetic-data workspace listening on '+port));
  }
}
