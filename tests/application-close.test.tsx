// Actual dialog + useConfirmedSave through hook/element doubles; no React DOM/browser/Firebase.
import {test} from 'node:test';import assert from 'node:assert/strict';import {DetailsModal,JobCard,MarkAppliedModal} from '../src/App';import {useConfirmedSave} from '../src/lib/useConfirmedSave';

test('saved timestamp dates display as calendar days without rewriting unedited values', async () => {
 const interviewDate = '2026-11-29T13:00:00.000Z';
 const followUpDate = '2026-11-30T09:00:00.000Z';
 const h = fixture('details', { status: 'applied', interviewDate, followUpDate });
 try {
  assert.equal(h.field('application-details-2').value, '2026-11-29');
  assert.equal(h.field('application-details-3').value, '2026-11-30');
  h.field('application-details-4').onChange({ target: { value: 'Updated notes' } });
  h.render();
  h.submit()();
  await tick();
  assert.equal(h.payloads[0].interviewDate, interviewDate);
  assert.equal(h.payloads[0].followUpDate, followUpDate);
 } finally {
  h.unmount();
 }
});

test('marking an application applied can clear a saved follow-up date', async () => {
 const h = fixture('applied', { status: 'saved', followUpDate: '2026-11-30T09:00:00.000Z' });
 try {
  assert.equal(h.field('application-mark-2').value, '2026-11-30');
  h.field('application-mark-2').onChange({ target: { value: '' } });
  h.render();
  h.submit()();
  await tick();
  assert.equal(h.payloads[0].followUpDate, '');
 } finally {
  h.unmount();
 }
});
const tick=()=>new Promise(setImmediate);
function fixture(kind:string,initial:any={status:'saved',notes:'Retained'}){let cursor=0,tree:any,closed=false,closes=0,calls=0,late=0,payloads:any[]=[],action=async(_data?:any,_baseline?:any)=>{};const slots:any[]=[],effects:any[]=[];(globalThis as any).__appHooks={state(initial:any){const i=cursor++;if(!(i in slots))slots[i]=typeof initial==='function'?initial():initial;return[slots[i],(v:any)=>{if(closed)late++;slots[i]=typeof v==='function'?v(slots[i]):v;}];},ref(initial:any){const i=cursor++;if(!(i in slots))slots[i]={current:initial};return slots[i];},effect(fn:any,deps:any[]){const i=cursor++;if(!(i in slots)){slots[i]=deps;effects.push(fn);}}};const onClose=()=>{closes++;},save=async(data?:any,baseline?:any)=>{calls++;payloads.push(data);await action(data,baseline);};const nodes=(n:any):any[]=>!n||typeof n!=='object'?[]:[n,...(n.props?.children??[]).flatMap(nodes)],text=(n:any):string=>typeof n==='string'?n:(n?.props?.children??[]).map(text).join('');const h={field(id:string){const n=nodes(tree).find(n=>n.props?.id===id);assert.ok(n,id);return n.props;},get payloads(){return payloads;},render(){cursor=0;if(kind==='status'){const guard=useConfirmedSave();tree={type:'button',props:{children:['Status save'],onClick:()=>void guard.run(save,onClose)}};}else if (kind === 'card') tree = JobCard({
 profile: {userId: 'owner'} as any,
 job: {...listing('job'), matchData: initial} as any,
 onUpdateStatus: (jobId, status, baseline) => {
  assert.equal(jobId, 'job');
  return save({status}, baseline);
 },
 onUpdateDetails: async () => assert.fail('Quick status should use the status handler'),
 isTracker: false,
});
else tree=kind==='details'?DetailsModal({matchData:initial,onClose,onSave:save}):MarkAppliedModal({matchData:initial,onClose,onConfirm:save});},button(label:string){const n=nodes(tree).find(n=>n.type==='button'&&(text(n)===label||n.props['aria-label']===label));assert.ok(n,label);return n.props;},component(type: unknown) {
 const component = nodes(tree).find(n => n.type === type);
 assert.ok(component);
 return component.props;
}, selectStatus(status: 'archived' | 'applied') {
 const selector = nodes(tree).find(n => n.type === 'fixture-status-selector');
 assert.ok(selector, 'Status selector');
 selector.props.onStatusChange(status);
}, submit(){return kind==='status'?h.button('Status save').onClick:kind==='details'?h.button('Save Details').onClick:((submit:any)=>()=>submit({preventDefault(){}}))(nodes(tree).find(n=>n.type==='form').props.onSubmit);},setAction(fn:any){action=fn;},text:()=>text(tree),get calls(){return calls;},get closes(){return closes;},get late(){return late;},replayEffects(){cleanups.forEach(fn=>fn?.());setups.forEach((fn,i)=>cleanups[i]=fn());},unmount(){closed=true;cleanups.forEach(fn=>fn?.());}};h.render();const setups=effects.splice(0),cleanups=setups.map(fn=>fn());return h;}
test('actual dialogs reject queued Save after Cancel and after unmount without writes/late UI',async()=>{for(const kind of ['details','applied'])for(const exit of ['cancel','unmount']){const h=fixture(kind),save=h.submit();if(exit==='cancel')h.button('Cancel').onClick();else h.unmount();save();await tick();assert.equal(h.calls,0,kind+exit);assert.equal(h.late,0);if(exit==='cancel'){assert.equal(h.closes,1);h.unmount();}}});
test('actual dialogs reject queued close during save and retire old controls after confirmed closure',async()=>{for(const kind of ['details','applied']){const h=fixture(kind),close=h.button('Cancel').onClick,save=h.submit();let release:any;h.setAction(()=>new Promise(r=>release=r));save();close();assert.equal(h.closes,0,kind);assert.equal(h.calls,1);release();await tick();assert.equal(h.closes,1);save();close();await tick();assert.equal(h.calls,1);assert.equal(h.closes,1);h.unmount();}});
test('actual dialog failure retains draft/error for explicit retry; fresh reopened dialog saves independently',async()=>{for(const kind of ['details','applied']){const h=fixture(kind);h.setAction(async()=>{throw Error('Fixture save failed');});h.submit()();await tick();h.render();assert.match(h.text(),/Your application could not be saved/);assert.equal(h.closes,0);h.setAction(async()=>{});h.submit()();await tick();assert.equal(h.calls,2);assert.equal(h.closes,1);h.unmount();const fresh=fixture(kind);fresh.submit()();await tick();assert.equal(fresh.calls,1);assert.equal(fresh.closes,1);fresh.unmount();}});

test('shared non-dialog confirmed-save hook remains reusable after success and rejects actions after exit',async()=>{const h=fixture('status');h.submit()();await tick();h.render();h.submit()();await tick();assert.equal(h.calls,2);assert.equal(h.closes,2);const old=h.submit();h.unmount();old();await tick();assert.equal(h.calls,2);assert.equal(h.late,0);});

test('old dialog save callbacks reject edited drafts; fresh callbacks submit reviewed text',async()=>{for(const kind of ['details','applied']){const h=fixture(kind),old=h.submit();h.field(kind==='details'?'application-details-4':'application-mark-1').onChange({target:{value:'Reviewed new notes'}});h.render();old();await tick();assert.equal(h.calls,0,kind);h.submit()();await tick();assert.equal(h.calls,1);assert.equal(h.payloads[0].notes,'Reviewed new notes');h.unmount();}});
test('retained fields reject pending save, cancel and unmount; ordinary successive edits retain both fields',async()=>{for(const kind of ['details','applied'])for(const exit of ['pending','cancel','unmount']){const h=fixture(kind),field=h.field(kind==='details'?'application-details-4':'application-mark-1').onChange;let release:any;if(exit==='pending'){h.setAction(()=>new Promise(r=>release=r));h.submit()();}else if(exit==='cancel')h.button('Cancel').onClick();else h.unmount();const late=h.late;field({target:{value:'Late edit'}});assert.equal(h.late,late,kind+exit);if(exit!=='unmount'){h.render();assert.equal(h.field(kind==='details'?'application-details-4':'application-mark-1').value,'Retained',kind+exit);if(release){release();await tick();}h.unmount();}}const h=fixture('details'),notes=h.field('application-details-4').onChange,cv=h.field('application-details-1').onChange;notes({target:{value:'Notes before render'}});cv({target:{value:'CV2'}});h.render();assert.equal(h.field('application-details-4').value,'Notes before render');assert.equal(h.field('application-details-1').value,'CV2');h.unmount();});

const safeSaveError='Your application could not be saved. Your draft is retained. Please try again.';
test('actual dialogs keep platform save paths private and preserve draft until explicit successful retry',async()=>{for(const kind of ['details','applied']){const h=fixture(kind);h.setAction(async()=>{throw Error('private /users/profile/firebase-document path');});h.submit()();await tick();h.render();assert.ok(h.text().includes(safeSaveError));assert.equal(h.text().includes('/users/profile'),false);assert.equal(h.closes,0);assert.equal(h.field(kind==='details'?'application-details-4':'application-mark-1').value,'Retained');h.setAction(async()=>{});h.submit()();await tick();assert.equal(h.calls,2);assert.equal(h.closes,1);h.unmount();}});
test('shared save recovery does not inspect hostile arbitrary message properties and stays retryable',async()=>{let accessed=0;const hostile=Object.defineProperty(Error('hidden'),'message',{get(){accessed++;throw Error('getter secret');}});for(const error of [null,undefined,hostile,{message:'private'},'secret']){const h=fixture('details');h.setAction(async()=>{throw error;});h.submit()();await tick();h.render();assert.equal(accessed,0);assert.ok(h.text().includes(safeSaveError));assert.equal(h.closes,0);h.setAction(async()=>{});h.submit()();await tick();assert.equal(h.closes,1);h.unmount();}});

import {commitApplicationEdit} from '../src/lib/applicationEdits';
test('actual dialog keeps internally created validation guidance while retaining editable draft',async()=>{const h=fixture('details');h.setAction(async()=>{await commitApplicationEdit({userId:'fixture',jobId:'job',details:{status:'unsupported'},isCurrent:()=>true,transact:async()=>assert.fail('validation precedes transaction')});});h.submit()();await tick();h.render();assert.match(h.text(),/Choose a supported application status/);assert.equal(h.closes,0);assert.equal(h.field('application-details-4').value,'Retained');h.setAction(async()=>{});h.submit()();await tick();assert.equal(h.closes,1);h.unmount();});


test('actual dialog retained note field cannot overwrite a newer reviewed draft; fresh Save uses current text',async()=>{for(const kind of ['details','applied']){const h=fixture(kind),id=kind==='details'?'application-details-4':'application-mark-1',old=h.field(id).onChange;h.field(id).onChange({target:{value:'New reviewed notes'}});h.render();old({target:{value:'Queued old notes'}});h.render();assert.equal(h.field(id).value,'New reviewed notes',kind);h.submit()();await tick();assert.equal(h.payloads[0].notes,'New reviewed notes');assert.equal(h.closes,1);h.unmount();}});
test('actual dialog input event consumed once while separate current fields still accept edits before rerender',async()=>{for(const kind of ['details','applied']){const h=fixture(kind),notesId=kind==='details'?'application-details-4':'application-mark-1',otherId=kind==='details'?'application-details-1':'application-mark-2';const notes=h.field(notesId).onChange,other=h.field(otherId).onChange;notes({target:{value:'Once notes'}});other({target:{value:kind==='details'?'CV2':'2026-11-25'}});notes({target:{value:'Replayed notes'}});h.render();assert.equal(h.field(notesId).value,'Once notes');assert.equal(h.field(otherId).value,kind==='details'?'CV2':'2026-11-25');h.submit()();await tick();assert.equal(h.payloads[0].notes,'Once notes');h.unmount();}});


// Real file transactions are a synthetic adapter, not Firebase or browser storage.
import {mkdtempSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';import {join} from 'node:path';import {execFileSync} from 'node:child_process';
import {listing,match} from './fixtures/ranked-listing.mjs';
function fileStore(){const dir=mkdtempSync(join(tmpdir(),'deepbuild-dialog-')),file=join(dir,'record.json');const initial=match('job',91,{notes:'Retained',curationStatus:'rejected',manualScore:7,adminNote:'Reviewed'});writeFileSync(file,JSON.stringify(initial));let writes=0;
 return {initial,get writes(){return writes;},read:()=>JSON.parse(readFileSync(file,'utf8')),reopen:()=>JSON.parse(execFileSync(process.execPath,['-e',"process.stdout.write(require('node:fs').readFileSync(process.argv[1],'utf8'))",file],{encoding:'utf8'})),async save(details:any,baseline:any,lost=false,current=()=>true){return commitApplicationEdit({userId:'owner',jobId:'job',details,baseline,isCurrent:current,now:()=>new Date('2026-11-21T08:00:00Z'),transact:async make=>{const patch=make(JSON.parse(readFileSync(file,'utf8')));writeFileSync(file,JSON.stringify({...JSON.parse(readFileSync(file,'utf8')),...patch}));writes++;if(lost)throw Error('/private/synthetic-lost-ack');return patch;}});},close:()=>rmSync(dir,{recursive:true,force:true})};}
test('actual application dialogs/helper save reviewed fields to file and cold-reopen without changing ranking',async()=>{
 for(const kind of ['details','applied']){const store=fileStore(),h=fixture(kind,store.read());try{h.setAction((data:any,baseline:any)=>store.save(kind==='applied'?{...data,status:'applied'}:data,baseline));const id=kind==='details'?'application-details-4':'application-mark-1';h.field(id).onChange({target:{value:'Reviewed persisted notes'}});h.render();h.submit()();await tick();assert.equal(h.closes,1);assert.equal(store.writes,1);const saved=store.reopen();assert.equal(saved.notes,'Reviewed persisted notes');if(kind==='applied')assert.equal(saved.status,'applied');for(const key of ['score','breakdown','curationStatus','manualScore','adminNote','userId','jobId'])assert.deepEqual(saved[key],(store.initial as any)[key]);h.unmount();const fresh=fixture(kind,saved);assert.equal(fresh.field(id).value,'Reviewed persisted notes');fresh.button('Cancel').onClick();assert.equal(store.writes,1);fresh.unmount();}finally{h.unmount();store.close();}}
});
test('actual dialog uncertain file commit retains draft then conflicts until explicit close/reopen and reviewed retry',async()=>{
 const store=fileStore(),h=fixture('details',store.read());let fresh:any;try{h.field('application-details-4').onChange({target:{value:'Unconfirmed committed notes'}});h.render();h.setAction((data:any,baseline:any)=>store.save(data,baseline,true));h.submit()();await tick();h.render();assert.equal(h.closes,0);assert.equal(store.writes,1);assert.equal(h.field('application-details-4').value,'Unconfirmed committed notes');assert.match(h.text(),/could not be saved/);assert.doesNotMatch(h.text(),/private|synthetic-lost/);assert.equal(store.reopen().notes,'Unconfirmed committed notes');h.setAction((data:any,baseline:any)=>store.save(data,baseline));h.submit()();await tick();h.render();assert.equal(store.writes,1);assert.equal(h.closes,0);assert.match(h.text(),/changed since you opened/);h.button('Cancel').onClick();h.unmount();fresh=fixture('details',store.reopen());assert.equal(fresh.field('application-details-4').value,'Unconfirmed committed notes');fresh.field('application-details-4').onChange({target:{value:'Reopened reviewed notes'}});fresh.render();fresh.setAction((data:any,baseline:any)=>store.save(data,baseline));fresh.submit()();await tick();assert.equal(fresh.closes,1);assert.equal(store.writes,2);assert.equal(store.reopen().notes,'Reopened reviewed notes');}finally{h.unmount();fresh?.unmount();store.close();}
});


test('reattached actual dialogs ignore retired save success and allow fresh reviewed save',async()=>{
 for(const kind of ['details','applied']){const h=fixture(kind);let release:any;h.setAction(()=>new Promise(r=>release=r));h.submit()();assert.equal(h.calls,1);h.replayEffects();h.render();release();await tick();h.render();assert.equal(h.closes,0,kind);assert.equal(h.late,0);assert.equal(h.field(kind==='details'?'application-details-4':'application-mark-1').value,'Retained');h.setAction(async()=>{});h.submit()();await tick();assert.equal(h.calls,2);assert.equal(h.closes,1);h.unmount();}
});
test('retired save error/finalizer cannot replace feedback or unlock a new pending save after effect replay',async()=>{
 for(const rejectOld of [false,true]){const h=fixture('status');let resolveOld:any,reject:any,resolveNew:any;h.setAction(()=>new Promise((r,j)=>{resolveOld=r;reject=j;}));h.submit()();h.replayEffects();h.render();h.setAction(()=>new Promise(r=>resolveNew=r));h.submit()();assert.equal(h.calls,2);if(rejectOld)reject(Error('retired failure'));else resolveOld();await tick();h.render();assert.equal(h.closes,0);assert.doesNotMatch(h.text(),/could not be saved/);h.submit()();assert.equal(h.calls,2,'new pending save keeps ownership');resolveNew();await tick();assert.equal(h.closes,1);h.unmount();}
});

test('actual dialog exit after file commit suppresses late success/error;cold reopen reviews saved record and revoked retry cannot overwrite',async()=>{
 for(const kind of ['details','applied'])for(const lostAck of [false,true]){
  const store=fileStore(),h=fixture(kind,store.read());let fresh:any,entered:any,release:any;const committed=new Promise(r=>entered=r),gate=new Promise(r=>release=r);const id=kind==='details'?'application-details-4':'application-mark-1';
  try{h.field(id).onChange({target:{value:'Committed before exit '+kind}});h.render();h.setAction(async(data:any,baseline:any)=>{await store.save(kind==='applied'?{...data,status:'applied'}:data,baseline);entered();await gate;if(lostAck)throw Error('/private/detached-save-response');});const oldSave=h.submit();oldSave();await committed;assert.equal(store.writes,1);h.unmount();release();await tick();assert.equal(h.closes,0);assert.equal(h.late,0);oldSave();await tick();assert.equal(store.writes,1);assert.equal(h.calls,1);const saved=store.reopen();assert.equal(saved.notes,'Committed before exit '+kind);if(kind==='applied')assert.equal(saved.status,'applied');for(const key of ['score','breakdown','curationStatus','manualScore','adminNote','userId','jobId'])assert.deepEqual(saved[key],(store.initial as any)[key]);
   fresh=fixture(kind,saved);assert.equal(fresh.field(id).value,saved.notes);fresh.field(id).onChange({target:{value:'Fresh reviewed recovery '+kind}});fresh.render();fresh.setAction((data:any,baseline:any)=>store.save(kind==='applied'?{...data,status:'applied'}:data,baseline,false,()=>false));fresh.submit()();await tick();fresh.render();assert.equal(fresh.closes,0);assert.equal(store.writes,1);assert.equal(fresh.field(id).value,'Fresh reviewed recovery '+kind);assert.match(fresh.text(),/Account changed.*Reload your own results/);assert.doesNotMatch(fresh.text(),/private|detached-save-response/);assert.deepEqual(store.reopen(),saved);fresh.setAction((data:any,baseline:any)=>store.save(kind==='applied'?{...data,status:'applied'}:data,baseline));fresh.submit()();await tick();assert.equal(fresh.closes,1);assert.equal(store.writes,2);const final=store.reopen();assert.equal(final.notes,'Fresh reviewed recovery '+kind);for(const key of ['score','breakdown','curationStatus','manualScore','adminNote','userId','jobId'])assert.deepEqual(final[key],saved[key]);
  }finally{release?.();h.unmount();fresh?.unmount();store.close();}
 }
});


test('quick status controls reject a stale application and allow a reviewed retry after reopening', async () => {
 const scenarios: {choose: (card: ReturnType<typeof fixture>) => void; status: string}[] = [
  {choose: card => card.selectStatus('archived'), status: 'archived'},
  {choose: card => card.button('Saved').onClick(), status: 'saved'},
  {choose: card => card.button('Skip').onClick(), status: 'skipped'},
 ];
 for (const {choose, status} of scenarios) {
  const store = fileStore();
  const stale = fixture('card', store.read());
  let reopened: ReturnType<typeof fixture> | undefined;
  try {
   await store.save({status: 'interview_scheduled', interviewDate: '2026-11-29', notes: 'Second tab'}, undefined);
   stale.setAction((data, baseline) => store.save(data, baseline));
   choose(stale);
   await tick();
   stale.render();
   assert.equal(store.writes, 1);
   assert.equal(store.read().status, 'interview_scheduled');
   assert.match(stale.text(), /Reload the page to review the saved application/);
   stale.unmount();

   const saved = store.reopen();
   reopened = fixture('card', saved);
   reopened.setAction((data, baseline) => store.save(data, baseline));
   if (status === 'saved') reopened.button('Save').onClick();
   else choose(reopened);
   await tick();
   assert.equal(store.writes, 2);
   assert.deepEqual(store.reopen(), {...saved, status});
   reopened.render();
   assert.doesNotMatch(reopened.text(), /Reload the page/);
  } finally {
   stale.unmount();
   reopened?.unmount();
   store.close();
  }
 }
});

test('Applied still opens the date and notes dialog before any status write', async () => {
 const card = fixture('card', match('job'));
 try {
  card.selectStatus('applied');
  card.render();
  assert.equal(card.calls, 0);
  assert.equal(card.component(MarkAppliedModal).matchData.status, 'saved');
 } finally {
  card.unmount();
 }
});
