import test from 'node:test';import assert from 'node:assert/strict';import {openStore} from './core.mjs';import {makeServer} from './server.mjs';
test('impact API preserves role, origin, consent and tenant boundaries',async()=>{
 const s=openStore(),origin='http://127.0.0.1:8080';s.createUser({org:'DEMO-A',email:'member@example.test',role:'member',password:'synthetic-only-password'});const server=makeServer(s,{origin});await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
 const post=(path,data,cookie,withOrigin=true)=>fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json',...(cookie?{cookie}:{}),...(withOrigin?{origin}:{})},body:JSON.stringify(data)});
 try{const b={synthetic:true,consent:true,ref:'DEMO-REQUEST',kind:'care_navigation',district:'DEMO-NORTH'};
 assert.equal((await post('/api/impact/create',b)).status,401);const login=await post('/api/login',{email:'member@example.test',password:'synthetic-only-password'});assert.equal(login.status,200);const cookie=login.headers.get('set-cookie').split(';')[0];
 assert.equal((await post('/api/impact/create',b,cookie,false)).status,403);assert.equal((await post('/api/impact/create',{...b,consent:false},cookie)).status,400);
 assert.equal((await post('/api/impact/create',b,cookie)).status,200);assert.equal((await (await post('/api/impact/create',b,cookie)).json()).duplicate,true);
 assert.equal((await post('/api/impact/aggregate',b,cookie)).status,403);assert.equal((await post('/api/impact/power',b,cookie)).status,403);assert.equal((await fetch(base+'/impact-pilot')).status,200);
 }finally{await new Promise(r=>server.close(r));s.db.close();}
});
