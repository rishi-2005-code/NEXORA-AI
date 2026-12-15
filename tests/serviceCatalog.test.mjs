import test from 'node:test';
import assert from 'node:assert/strict';
import {services,visibleServices,searchServices,normalizeFavorites} from '../src/lib/serviceCatalog.mjs';
test('catalog IDs are unique and each service has a route or public URL',()=>{
 assert.equal(new Set(services.map(s=>s.id)).size,services.length);
 assert.ok(services.every(s=>Boolean(s.to)!==Boolean(s.href)));
});
test('catalog search supports multiple words and category filters',()=>{
 assert.ok(searchServices('member','blood').some(s=>s.id==='blood'));
 assert.ok(searchServices('member','care transport','Society').some(s=>s.id==='community'));
 assert.equal(searchServices('member','unmatchableXYZ').length,0);
 assert.ok(searchServices('member','offline').some(s=>s.id==='offline'));
 assert.ok(searchServices('member','','Personal').every(s=>s.group==='Personal'));
});
test('navigation and pins follow role restrictions and limits',()=>{
 assert.ok(!visibleServices('member').some(s=>s.id==='enterprise'));
 assert.ok(visibleServices('admin').some(s=>s.id==='enterprise'));
 assert.ok(!visibleServices('billing').some(s=>s.id==='society'));
 assert.deepEqual(normalizeFavorites(['enterprise','human','human','unknown'],'member'),['human']);
 assert.equal(normalizeFavorites(services.map(s=>s.id),'admin').length,8);
 assert.deepEqual(normalizeFavorites(null,'member'),[]);
});

test('search handles accented, full-width and missing input without bypassing role filters',()=> {
 assert.ok(searchServices('member','héalth').some(s=>s.id==='human'));
 assert.ok(searchServices('member','ＢＬＯＯＤ').some(s=>s.id==='blood'));
 assert.deepEqual(searchServices('member',null),visibleServices('member'));
 assert.ok(!searchServices('member','ＨＯＳＰＩＴＡＬ').some(s=>s.id==='enterprise'));
});
