import test from 'node:test';
import assert from 'node:assert/strict';
import { safeReturnTo } from '../src/lib/authReturnTo.js';
const redirect = raw => safeReturnTo({origin:'https://example.test', search:new URLSearchParams({returnTo:raw}).toString()});
test('rejects external and ambiguous redirect destinations', () => {
  for (const raw of ['https://other.test/', '//other.test/', '/.//other.test', '/%2fother.test', '/%5cother.test', 'https://u:p@example.test/']) assert.equal(redirect(raw), '/');
});
test('retains normal return paths but drops bootstrap credentials', () => {
  assert.equal(redirect('/appointments?view=week&access_token=secret'), '/appointments?view=week');
  assert.equal(redirect('/search?q=a%2Fb'), '/search?q=a%2Fb');
});
