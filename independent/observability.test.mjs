import test from 'node:test';
import assert from 'node:assert/strict';
import {createMetrics} from './observability.mjs';
test('invalid metric samples cannot corrupt counters or create arbitrary labels',()=>{
 const m=createMetrics();
 for(const [status,ms] of [[NaN,1],[200,NaN],[200,Infinity],[200,-1],[600,5],['200',5],[200.5,5],[200,null]])m.observe(status,ms);
 m.observe(200,50);
 const output=m.render();
 assert.match(output,/nexora_http_responses_total\{status_class="2xx"\} 1\n/);
 assert.match(output,/nexora_http_response_duration_seconds_sum\{status_class="2xx"\} 0\.05\n/);
 assert.doesNotMatch(output,/NaN|Infinity|6xx/);
});
