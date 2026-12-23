import {test} from 'node:test';import assert from 'node:assert/strict';import {createConfirmedClipboard,COPY_ERROR} from '../.test-build/confirmedClipboard.mjs';
function deferred(){let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return{promise,resolve,reject};}
test('pending OS acknowledgement never publishes success early; exact multiline Unicode copied once',async()=>{const wait=deferred(),states=[],copied=[];const op=createConfirmedClipboard();const task=op.copy('Draft ünicode 🟢\nLine 2',text=>{copied.push(text);return wait.promise;},()=>true,s=>states.push(s));assert.deepEqual(states.map(s=>s.kind),['pending']);wait.resolve();await task;assert.deepEqual(states.map(s=>s.kind),['pending','success']);assert.deepEqual(copied,['Draft ünicode 🟢\nLine 2']);});
test('rejection shows safe error without success, explicit retry can succeed',async()=>{const op=createConfirmedClipboard(),states=[];let calls=0;await op.copy('draft',async()=>{calls++;throw Error('private permission detail');},()=>true,s=>states.push(s));assert.equal(states.at(-1).message,COPY_ERROR);assert.equal(states.some(s=>s.kind==='success'),false);assert.equal(calls,1);await op.copy('draft',async()=>{calls++;},()=>true,s=>states.push(s));assert.equal(states.at(-1).kind,'success');assert.equal(calls,2);});
test('synchronous writer failure is caught without unhandled rejection',async()=>{const states=[];await createConfirmedClipboard().copy('draft',()=>{throw Error('sync');},()=>true,s=>states.push(s));assert.equal(states.at(-1).kind,'error');});
test('missing clipboard and empty text show failure without invoking writer',async()=>{let calls=0;for(const [text,write]of [['draft',undefined],['   ',async()=>{calls++;}]]){const states=[];await createConfirmedClipboard().copy(text,write,()=>true,s=>states.push(s));assert.deepEqual(states.map(s=>s.kind),['error']);}assert.equal(calls,0);});
test('duplicate click while pending cannot start another OS write',async()=>{const op=createConfirmedClipboard(),wait=deferred();let calls=0;const writer=()=>{calls++;return wait.promise;};const first=op.copy('draft',writer,()=>true,()=>{});await op.copy('draft',writer,()=>true,()=>{});assert.equal(calls,1);wait.resolve();await first;});
test('stale account rejects new copy and suppresses late acknowledgement/error',async()=>{for(const rejects of [false,true]){const op=createConfirmedClipboard(),wait=deferred(),states=[];let current=true,calls=0;const first=op.copy('old',()=>{calls++;return wait.promise;},()=>current,s=>states.push(s));current=false;await op.copy('new',async()=>{calls++;},()=>current,s=>states.push(s));rejects?wait.reject(Error('denied')):wait.resolve();await first;assert.deepEqual(states.map(s=>s.kind),['pending']);assert.equal(calls,1);}});
test('view invalidation suppresses the old receipt while the same control waits for settlement', async () => {
 const op=createConfirmedClipboard(),held=deferred(),states=[],writes=[];
 const old=op.copy('old',text=>{writes.push(text);return held.promise;},()=>true,s=>states.push('old-'+s.kind));
 op.invalidate();
 const copyNew=()=>op.copy('new',async text=>{writes.push(text);},()=>true,s=>states.push('new-'+s.kind));
 await copyNew();
 assert.deepEqual(writes,['old']);
 held.resolve();
 await old;
 await copyNew();
 assert.deepEqual(writes,['old','new']);
 assert.deepEqual(states,['old-pending','new-error','new-pending','new-success']);
});

for (const outcome of ['resolve','reject']) {
 test(`a stalled copy restores feedback and ignores late ${outcome} while retaining its physical reservation`, {timeout:1000}, async () => {
  const op=createConfirmedClipboard(10);
  const held=deferred();
  const writes=[],states=[],retry=[];
  await op.copy('Old draft',text=>{writes.push(text);return held.promise;},()=>true,state=>states.push(state));
  assert.deepEqual(states.map(state=>state.kind),['pending','error']);
  assert.equal(states[1].message,COPY_ERROR);
  op.invalidate();
  await op.copy('New draft',async text=>{writes.push(text);},()=>true,state=>retry.push(state));
  assert.equal(retry.at(-1).kind,'error');
  assert.match(retry.at(-1).message,/earlier clipboard request/i);
  assert.deepEqual(writes,['Old draft']);
  held[outcome](Error('private stale detail'));
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(states.map(state=>state.kind),['pending','error']);
  await op.copy('New draft',async text=>{writes.push(text);},()=>true,state=>retry.push(state));
  assert.deepEqual(writes,['Old draft','New draft']);
  assert.deepEqual(retry.map(state=>state.kind),['error','pending','success']);
 });
}
