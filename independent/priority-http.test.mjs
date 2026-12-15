import test from 'node:test';import assert from 'node:assert/strict';import {openStore} from './core.mjs';import {makeServer} from './server.mjs';
test('priority routes enforce login, origin, role and fictional consent',async()=>{
 const s=openStore(),origin='http://127.0.0.1:8080';
 s.createUser({org:'DEMO-A',email:'member@demo.test',password:'synthetic-only-password',role:'member'});
 const server=makeServer(s,{origin,readiness:{counts:async actor=>{assert.equal(actor.org,'DEMO-A');throw Object.assign(new Error('unexpected member read'),{code:'UNEXPECTED'});}}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port;
 const body=JSON.stringify({synthetic:true,consent:true,alias:'DEMO-Person'});
 const post=(path,data,cookie,withOrigin=true)=>fetch(url+path,{method:'POST',headers:{'Content-Type':'application/json',...(withOrigin?{origin}:{}),...(cookie?{cookie}:{})},body:data});
 try{
 assert.equal((await post('/api/priority/passport',body)).status,401);
 const login=await post('/api/login',JSON.stringify({email:'member@demo.test',password:'synthetic-only-password'}));
 assert.equal(login.status,200);const cookie=login.headers.get('set-cookie').split(';')[0];
 assert.equal((await post('/api/priority/passport',body,cookie,false)).status,403);
 assert.equal((await post('/api/priority/passport',JSON.stringify({alias:'DEMO-Person'}),cookie)).status,400);
 const response=await post('/api/priority/passport',body,cookie);assert.equal(response.status,200);assert.equal((await response.json()).dispatch,false);
 assert.equal((await fetch(url+'/api/priority/tenant-counts',{headers:{cookie}})).status,403);
 assert.equal((await fetch(url+'/priority-tools')).status,200);
 }finally{await new Promise(r=>server.close(r));s.db.close();}
});
