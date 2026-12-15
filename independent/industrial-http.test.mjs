import test from 'node:test';import assert from 'node:assert/strict';import {openStore} from './core.mjs';import {makeServer} from './server.mjs';
test('industrial HTTP routes enforce origin, staff role and consent',async()=>{
 const s=openStore(),origin='http://127.0.0.1:8080';for(const role of ['member','admin'])s.createUser({org:'DEMO-A',email:role+'@example.test',password:'synthetic-only-password',role});
 const server=makeServer(s,{origin});await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
 const post=(path,b,cookie,withOrigin=true)=>fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json',...(withOrigin?{origin}:{}),...(cookie?{cookie}:{})},body:JSON.stringify(b)});
 const login=async role=>{const r=await post('/api/login',{email:role+'@example.test',password:'synthetic-only-password'});assert.equal(r.status,200);return r.headers.get('set-cookie').split(';')[0];};
 try{const b={synthetic:true,consent:true,hours:[{kw:5,solarKw:2}],tariff:3,carbonFactor:.5};
 assert.equal((await post('/api/industrial3/energy',b)).status,401);
 const m=await login('member'),a=await login('admin');
 assert.equal((await post('/api/industrial3/energy',b,m)).status,403);
 assert.equal((await post('/api/industrial3/energy',b,a,false)).status,403);
 assert.equal((await post('/api/industrial3/energy',{...b,consent:false},a)).status,400);
 const r=await post('/api/industrial3/energy',b,a);assert.equal(r.status,200);assert.equal((await r.json()).gridKwh,3);
 assert.equal((await fetch(base+'/industrial-workbench')).status,200);
 }finally{await new Promise(r=>server.close(r));s.db.close();}
});
