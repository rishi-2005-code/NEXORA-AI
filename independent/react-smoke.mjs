import assert from 'node:assert/strict';import {openStore} from './core.mjs';import {makeServer} from './server.mjs';
const store=openStore();const origin='http://127.0.0.1:8080';const server=makeServer(store,{origin});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const root='http://127.0.0.1:'+server.address().port;
try{for(const path of ['/app/','/app/login','/app/health-intelligence']){const r=await fetch(root+path);assert.equal(r.status,200);const html=await r.text();assert.match(html,/<title>NEXORA AI<\/title>/);const js=html.match(/src="(\/app\/assets\/[^"]+\.js)"/);assert.ok(js);const asset=await fetch(root+js[1]);assert.equal(asset.status,200);assert.match(asset.headers.get('content-type'),/javascript/);}
assert.equal((await fetch(root+'/api/me')).status,401);assert.equal((await fetch(root+'/app/assets/missing.js')).status,404);
console.log('React entry and asset serving smoke test passed');
}finally{await new Promise(resolve=>server.close(resolve));store.db.close();}
