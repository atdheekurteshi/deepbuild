import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sourceHealthWarning } from '../src/lib/sourceHealth.ts';
const header = overrides => JSON.stringify({coverage:'greenhouse_lever_ashby',status:'partial',attempted:2,successful:1,failed:1,skipped:0,...overrides});
test('partial failures and skipped entries use fixed warning copy', () => {
  assert.match(sourceHealthWarning(header({})),/results may be incomplete/);
  assert.match(sourceHealthWarning(header({successful:2,failed:0,skipped:1})),/results may be incomplete/);
});
test('unavailable warns without hiding results from other sources', () => {
  assert.match(sourceHealthWarning(header({status:'unavailable',successful:0,failed:2})),/other sources may still appear/);
});
test('healthy and cache/no-attempt responses clear the warning', () => {
  assert.equal(sourceHealthWarning(header({status:'ok',successful:2,failed:0})),null);
  assert.equal(sourceHealthWarning(header({status:'not_attempted',attempted:0,successful:0,failed:0})),null);
  assert.equal(sourceHealthWarning(null),null);
});
test('malformed, oversized and inconsistent summaries cannot disrupt results or inject copy', () => {
  for (const value of ['bad','null','[]','x'.repeat(1025),header({attempted:-1}),header({successful:99}),header({failed:'1'}),header({coverage:'unknown'}),header({status:'<script>bad</script>'})]) {
    assert.equal(sourceHealthWarning(value),null);
  }
  assert.ok(!sourceHealthWarning(header({raw:'secret-payload'})).includes('secret-payload'));
});
