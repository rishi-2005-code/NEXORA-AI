import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {setTimeout as delay} from 'node:timers/promises';
import {chromium} from 'playwright';
import {openStore} from './core.mjs';
import {makeServer} from './server.mjs';

const origin='http://127.0.0.1:18080';
const store=openStore(),email='demo@example.test',password='synthetic-only-password';
store.createUser({org:'DEMO-HOSPITAL',email,password,role:'admin'});
store.createUser({org:'DEMO-HOSPITAL',email:'member@example.test',password,role:'member'});
const server=makeServer(store,{origin});
await new Promise(r=>server.listen(18080,'127.0.0.1',r));
let browser,context,page,phase='launch';
const failures=[];
async function until(read,expected,label){const deadline=Date.now()+10000;let actual;do{actual=await read();if(actual===expected)return;await delay(50);}while(Date.now()<deadline);assert.equal(actual,expected,label);}
async function step(name,fn){phase=name;console.log('[browser] '+name);await fn();console.log('[passed] '+name);}
async function loginAs(account){
 await page.goto(origin+'/app/login');
 await page.getByLabel('Email',{exact:true}).fill(account);
 await page.getByLabel('Password',{exact:true}).fill(password);
 await page.getByRole('button',{name:'Sign in',exact:true}).click();
 await page.waitForURL(url=>/^\/app\/?$/.test(url.pathname));
 const terms=page.getByRole('dialog',{name:'Terms & Conditions'});
 await terms.waitFor({state:'visible'});
 await terms.getByRole('button',{name:'I Agree & Continue',exact:true}).click();
 await terms.waitFor({state:'hidden'});
 assert.equal(await page.evaluate(()=>localStorage.getItem('nexora_independent_preview_terms_v1')),'1');
 const identity=await page.evaluate(async()=>await (await fetch('/api/me')).json());
 assert.equal(identity.email,account);
}
async function freshContext(){
 if(context){await context.tracing.stop();await context.close();}
 context=await browser.newContext();
 await context.tracing.start({screenshots:true,snapshots:true,sources:true});
 page=await context.newPage();
 page.on('pageerror',e=>failures.push(phase+': '+e.message));
}
try{
 browser=await chromium.launch({headless:true});
 await freshContext();
 await step('Public healthcare guide without authentication',async()=>{
  await page.goto(origin+'/community');
  await page.getByRole('heading',{name:'Community care access / स्वास्थ्य सहायता'}).waitFor();
  assert.equal(await page.getByRole('link',{name:'Official beneficiary portal'}).count(),1);
 });
 await step('Public accessibility centre, ISL and assistive navigation',async()=>{
  const response=await page.goto(origin+'/accessibility/');
  assert.match(response.headers()['permissions-policy'],/microphone=\(self\)/);
  await page.getByRole('heading',{name:'NEXORA Accessibility Centre',exact:true}).waitFor();
  await page.getByRole('link',{name:'Search the official ISL video dictionary'}).waitFor();
  await page.getByRole('link',{name:'Official Video Relay Service information'}).waitFor();
  await page.getByRole('button',{name:'Please arrange a qualified interpreter.',exact:true}).click();
  assert.equal(await page.locator('#display').textContent(),'Please arrange a qualified interpreter.');
  await page.getByLabel('Message language').selectOption('hi-IN');
  await page.getByRole('button',{name:'धन्यवाद।',exact:true}).click();
  assert.equal(await page.locator('#display').getAttribute('lang'),'hi-IN');
  assert.equal(await page.locator('#display').textContent(),'धन्यवाद।');
  await page.getByRole('button',{name:'Clear message',exact:true}).click();
  assert.equal(await page.getByLabel('Your message').inputValue(),'');
  await page.getByRole('button',{name:'High contrast',exact:true}).click();
  assert.equal(await page.locator('html').evaluate(el=>el.classList.contains('high-contrast')),true);
  await page.getByRole('button',{name:'Larger text',exact:true}).click();
  assert.equal(await page.locator('html').evaluate(el=>el.classList.contains('large-text')),true);
  await page.getByLabel('Type a navigation command').fill('open care planner');
  await page.getByRole('button',{name:'Find destination'}).click();
  assert.equal(await page.getByRole('link',{name:'Open Care planner',exact:true}).getAttribute('href'),'/app/care-planner');
  await page.getByLabel('Type a navigation command').fill('submit medical record');
  await page.getByRole('button',{name:'Find destination'}).click();
  await page.getByText('Command not recognized. Choose a listed destination.',{exact:true}).waitFor();
  assert.equal(await page.locator('#open-destination').isVisible(),false);
  // Simulated speech API checks local-only control logic, not real recognition quality.
  await page.evaluate(()=>{
   class LocalSpeech {
    processLocally=false;
    static async available(options){if(options.processLocally!==true)throw Error('Cloud not allowed');return 'available';}
    static async install(){return true;}
    start(){if(this.processLocally!==true)throw Error('Cloud not allowed');setTimeout(()=>{this.onresult?.({results:[[{transcript:'open care planner'}]]});this.onend?.();},30);}
    abort(){}
   }
   Object.defineProperty(window,'SpeechRecognition',{configurable:true,value:LocalSpeech});
  });
  await page.getByRole('button',{name:'Listen for one voice command'}).click();
  await page.getByRole('link',{name:'Open Care planner',exact:true}).waitFor();
  await page.getByRole('button',{name:'Transcribe one phrase'}).click();
  await until(()=>page.locator('#caption').inputValue(),'open care planner','Local speech transcript');
  await page.getByRole('button',{name:'Use transcript on communication board',exact:true}).click();
  assert.equal(await page.locator('#display').textContent(),'open care planner');
  assert.equal(await page.getByLabel('Your message').inputValue(),'open care planner');
  await page.getByRole('button',{name:'Clear message',exact:true}).click();
  await page.getByRole('button',{name:'Clear transcript',exact:true}).click();
  assert.equal(await page.getByLabel('Editable transcript').inputValue(),'');
  await page.evaluate(()=>{Object.defineProperty(window,'SpeechRecognition',{configurable:true,value:undefined});Object.defineProperty(window,'webkitSpeechRecognition',{configurable:true,value:undefined});});
  await page.getByRole('button',{name:'Listen for one voice command'}).click();
  await page.getByText('On-device speech recognition is not supported here.',{exact:false}).waitFor();
  const protectedResponse=await page.goto(origin+'/app/login');
  assert.match(protectedResponse.headers()['permissions-policy'],/microphone=\(\)/);
  await page.getByRole('link',{name:'Accessibility and Indian Sign Language (no sign-in)'}).waitFor();
 });
 await step('Administrator login and first-use terms',()=>loginAs(email));
 await step('Hospital workspace patient creation',async()=>{
  await page.goto(origin+'/');
  await page.getByRole('heading',{name:'Create synthetic patient'}).waitFor();
  const form=page.locator('form').filter({has:page.getByRole('heading',{name:'Create synthetic patient'})});
  await form.getByLabel('Alias').fill('DEMO-BROWSER');
  await form.getByRole('button',{name:'Save'}).click();
  await page.locator('#records').getByText('DEMO-BROWSER',{exact:false}).waitFor();
  const data=await page.evaluate(async()=>await (await fetch('/api/advanced/dashboard')).json());
  assert.equal(data.beds,0);
 });
 await step('Industrial quality work order creation',async()=>{
  const work=page.locator('form').filter({has:page.getByRole('heading',{name:'Create fictional industrial work order'})});
  await work.getByLabel('DEMO reference').fill('DEMO-E2E-WORK');
  await work.getByLabel('Title').fill('Inspect demo equipment');
  await work.getByLabel('Category').selectOption('equipment_maintenance');
  await work.getByLabel('Priority').selectOption('high');
  await work.getByRole('button',{name:'Save'}).click();
  await page.locator('#records').getByText('DEMO-E2E-WORK',{exact:false}).waitFor();
  assert.equal(await page.evaluate(async()=> (await (await fetch('/api/quality/dashboard')).json()).open),1);
 });
 await step('Enterprise metrics, quality queue and audit history',async()=>{
  await page.goto(origin+'/app/enterprise');
  await page.getByRole('heading',{name:'Hospital operations',exact:true}).waitFor();
  await page.getByRole('table',{name:'Current quality work orders'}).getByText('DEMO-E2E-WORK',{exact:true}).waitFor();
  await page.getByRole('button',{name:'View history for DEMO-E2E-WORK'}).click();
  await page.getByRole('heading',{name:'Work order history'}).waitFor();
  await page.getByText('Created',{exact:true}).waitFor();
  await page.goto(origin+'/');
  await page.getByRole('heading',{name:'Create synthetic patient'}).waitFor();
 });
 await step('Administrator logout invalidates session',async()=>{
  await page.getByRole('button',{name:'Sign out',exact:true}).click();
  await page.locator('#login').waitFor({state:'visible'});
  assert.equal(await page.evaluate(async()=> (await fetch('/api/workspace')).status),401);
 });
 await freshContext();
 await step('Member login and first-use terms',()=>loginAs('member@example.test'));
 await step('Member dashboard search, pins and accessible navigation',async()=>{
  await page.setViewportSize({width:390,height:844});
  await page.getByRole('heading',{name:'Your care, made simpler'}).waitFor();
  const search=page.getByRole('searchbox',{name:'Search healthcare services'});
  await page.getByRole('link',{name:'Skip to content',exact:true}).focus();
  await page.keyboard.press('Enter');
  assert.equal(await page.locator('#workspace-content').evaluate(el=>document.activeElement===el),true);
  await search.fill('transport');
  await page.getByRole('link',{name:/Affordable healthcare/}).waitFor();
  assert.equal(await page.getByRole('link',{name:/Hospital operations/}).count(),0);
  // Regression coverage for Unicode input and member-only navigation.
  await search.fill('ＢＬＯＯＤ');
  await page.getByRole('link',{name:/Private donor directory/}).waitFor();
  await search.fill('héalth');
  await page.getByRole('link',{name:/AI health information/}).waitFor();
  await search.fill('ＨＯＳＰＩＴＡＬ');
  await page.getByText('No services match your search.',{exact:true}).waitFor();
  assert.equal(await page.getByRole('link',{name:/Hospital operations/}).count(),0);
  await search.fill('care planner');
  await page.getByRole('button',{name:'Pin Care planner',exact:true}).click();
  await page.getByRole('button',{name:'Clear',exact:true}).click();
  const pinned=page.getByRole('region',{name:'Pinned for this session'});
  await pinned.getByRole('link',{name:/Care planner/}).click();
  await page.getByRole('heading',{name:'One Health Care Planner'}).waitFor();
  await page.getByRole('link',{name:'NEXORA home'}).click();
  await pinned.getByRole('link',{name:/Care planner/}).waitFor();
  const large=page.getByRole('button',{name:'Larger text'});
  await large.click();assert.equal(await page.locator('html').evaluate(el=>el.classList.contains('nexora-large-text')),true);
  await large.click();
  await page.getByRole('link',{name:'Find services'}).click();
  await search.waitFor();
  assert.equal(await search.evaluate(el=>document.activeElement===el),true);
  await search.fill('no-such-service');
  await page.getByText('No services match your search.',{exact:true}).waitFor();
  await page.getByRole('button',{name:'Reset filters'}).click();
  await page.setViewportSize({width:1280,height:800});
 });
 await step('Community consent, submission and withdrawal',async()=>{
  await page.goto(origin+'/app/community-access');
  const form=page.locator('form').filter({has:page.getByRole('heading',{name:'Request non-urgent navigation guidance'})});
  await form.getByRole('heading').waitFor();
  await form.getByLabel('Type of support').selectOption('transport_barrier');
  const consent=form.getByRole('checkbox',{name:/I agree to share this fictional category/});
  const submit=form.getByRole('button',{name:'Submit request',exact:true});
  assert.equal(await submit.isDisabled(),true);
  await consent.check();
  assert.equal(await consent.isChecked(),true);
  await submit.click();
  await page.getByText('Status: requested',{exact:true}).waitFor();
  await page.getByRole('button',{name:'Withdraw request',exact:true}).click();
  await page.getByText('Status: withdrawn',{exact:true}).waitFor();
 });
 await step('ISL interpreter guidance request',async()=>{
  const form=page.locator('form').filter({has:page.getByRole('heading',{name:'Request non-urgent navigation guidance'})});
  await form.getByLabel('Type of support').selectOption('sign_language_interpreter');
  await form.getByRole('checkbox',{name:/I agree to share this fictional category/}).check();
  await form.getByRole('button',{name:'Submit request',exact:true}).click();
  const record=page.locator('article').filter({has:page.getByRole('heading',{name:/Indian Sign Language interpreter guidance/})});
  await record.getByText('Status: requested',{exact:true}).waitFor();
  await record.getByRole('link',{name:'Official ISL resources and interpreter directory'}).waitFor();
 });
 await step('Society reminder review request and daily check-in',async()=>{
  await page.goto(origin+'/app/society');
  await page.getByRole('heading',{name:'NEXORA Society',exact:true}).waitFor();
  const form=page.locator('form').filter({has:page.getByRole('heading',{name:'Maternal, child and preventive care'})});
  await form.getByLabel('Reminder type').selectOption('child_vaccination');
  const due=new Date(Date.now()+86400000).toISOString().slice(0,10);
  await form.getByLabel('Planned date').fill(due);
  await form.getByRole('checkbox',{name:'I consent to fictional date and category review.'}).check();
  await form.getByRole('button',{name:'Request reminder review'}).click();
  await page.getByText('Child vaccination · '+due+' · pending',{exact:true}).waitFor();
  await page.getByRole('button',{name:'Record check-in'}).click();
  await page.getByText(/\(UTC\) · checked in/).waitFor();
 });
 await step('Regional public guide and offline reload',async()=>{
  await page.goto(origin+'/society-guide/');
  await page.getByRole('heading',{name:'Regional read-aloud'}).waitFor();
  await page.getByRole('button',{name:'I need an Indian Sign Language interpreter',exact:true}).click();
  assert.equal(await page.locator('#selected-phrase').textContent(),'I need an Indian Sign Language interpreter');
  await page.getByLabel('Language').selectOption('hi-IN');
  await page.locator('#message[lang="hi-IN"]').waitFor();
  await page.getByRole('button',{name:'Enable offline guide'}).click();
  await page.getByText('Public guide saved for offline use on this browser.',{exact:false}).waitFor();
  await until(()=>page.evaluate(()=>Boolean(navigator.serviceWorker.controller)),true,'Service worker controller');
  await page.context().setOffline(true);
  try{
   await page.reload();
   await page.getByRole('heading',{name:'NEXORA Society',exact:true}).waitFor();
   await page.getByLabel('Language').selectOption('hi-IN');
   await page.locator('#message[lang="hi-IN"]').waitFor();
  }finally{await page.context().setOffline(false);}
 });
 assert.deepEqual(failures,[]);
 await context.tracing.stop();
 console.log('Browser login, workspace, community and society offline guide passed');
}catch(error){
 console.error('[failed phase] '+phase);
 console.error('[page errors]',failures);
 await mkdir('browser-test-artifacts',{recursive:true});
 if(page){console.error('[page URL]',page.url());await page.screenshot({path:'browser-test-artifacts/failure.png',fullPage:true}).catch(()=>{});}
 if(context)await context.tracing.stop({path:'browser-test-artifacts/trace.zip'}).catch(()=>{});
 throw error;
}finally{
 if(browser)await browser.close();
 await new Promise(r=>server.close(r));
 store.db.close();
}
