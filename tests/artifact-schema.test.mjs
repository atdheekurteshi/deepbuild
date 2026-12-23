import {test} from 'node:test';import assert from 'node:assert/strict';
import {artifactResult,artifactShapes,parseArtifactText,MAX_ARTIFACT_BYTES,ARTIFACT_SCHEMA_ERROR} from '../.test-build/artifactSchema.mjs';
import {readArtifact} from '../.test-build/readArtifact.mjs';
import {createArtifactOperation} from '../.test-build/artifactOperation.mjs';
export function fixture(shape){return Object.fromEntries(Object.entries(shape).map(([k,v])=>[k,v==='text'?'Draft ünicode 🟢\nSecond line':v==='score'?0:[v.list==='text'?'One':fixture(v.list)]]));}
test('all seven fixture outputs retain every schema field, multiline Unicode/export text, and zero score',()=>{assert.equal(Object.keys(artifactShapes).length,7);for(const [type,shape]of Object.entries(artifactShapes)){const value=fixture(shape);assert.deepEqual(artifactResult(type,value),value);assert.deepEqual(parseArtifactText(type,'```json\n'+JSON.stringify(value)+'\n```'),value);}});
test('missing fields, wrong nested render values, unsupported tool types and inherited fields fail closed',()=>{for(const [type,shape]of Object.entries(artifactShapes)){const v=fixture(shape);for(const key of Object.keys(shape)){const missing={...v};delete missing[key];assert.throws(()=>artifactResult(type,missing),{message:ARTIFACT_SCHEMA_ERROR});assert.throws(()=>artifactResult(type,{...v,[key]:{malformed:'object'}}));}assert.throws(()=>artifactResult(type,Object.create(v)));}for(const type of ['other','__proto__','constructor',null])assert.throws(()=>artifactResult(type,{}));});
test('array item shape/count and string/control/total-byte limits are enforced without coercion',()=>{const v=fixture(artifactShapes.cv_tailored);for(const list of [Array(41).fill('x'),[{}],[null],['']])assert.throws(()=>artifactResult('cv_tailored',{...v,tailoredBullets:list}));for(const summary of ['', '   ','x'.repeat(12001),'bad\u0000value'])assert.throws(()=>artifactResult('cv_tailored',{...v,summary}));assert.throws(()=>parseArtifactText('cv_tailored',' '.repeat(MAX_ARTIFACT_BYTES+1)));assert.throws(()=>artifactResult('cv_tailored',{...v,ignored:'x'.repeat(MAX_ARTIFACT_BYTES)}));});
test('nested roadmap/questions and finite 0..100 score checked; unknown keys projected away',()=>{const v=fixture(artifactShapes.skill_gap);for(const overallMatchScore of [-1,101,'85',null,NaN,Infinity])assert.throws(()=>artifactResult('skill_gap',{...v,overallMatchScore}));assert.throws(()=>artifactResult('skill_gap',{...v,roadmapDays:[]}));assert.throws(()=>artifactResult('interview_prep',{...fixture(artifactShapes.interview_prep),hrQuestions:[{q:'Question',advice:{bad:1}}]}));const clean=artifactResult('skill_gap',{...v,extra:'ignored',roadmapDays:[{...v.roadmapDays[0],__extra:'ignored'}]});assert.equal(clean.extra,undefined);assert.equal(clean.roadmapDays[0].__extra,undefined);});
test('prose/greedy JSON/truncated JSON and content fallback no longer masquerade as success',()=>{for(const raw of ['text','{"content":"fallback"}','{}','{"a":','prefix {} suffix','{}{}'])assert.throws(()=>parseArtifactText('cover_letter',raw));});
test('client stream accepts split Unicode JSON and preserves markup as plain text',async()=>{const v=fixture(artifactShapes.cover_letter);v.fullLetterFormatted='<script>alert(1)</script>\nPlain CV';const bytes=new TextEncoder().encode(JSON.stringify(v));const response=new Response(new ReadableStream({start(c){for(let i=0;i<bytes.length;i+=3)c.enqueue(bytes.slice(i,i+3));c.close();}}));assert.deepEqual(await readArtifact('cover_letter',response),v);});
test('client rejects HTTP failure, declared or streamed overflow and invalid UTF8; cancels unread bytes',async()=>{await assert.rejects(readArtifact('cover_letter',new Response('{}',{status:502})));let cancelled=false;const tooLarge=new Response(new ReadableStream({start(c){c.enqueue(new Uint8Array(MAX_ARTIFACT_BYTES+1));},cancel(){cancelled=true;}}));await assert.rejects(readArtifact('cover_letter',tooLarge));assert.equal(cancelled,true);await assert.rejects(readArtifact('cover_letter',new Response('{}',{headers:{'Content-Length':String(MAX_ARTIFACT_BYTES+1)}})));await assert.rejects(readArtifact('cover_letter',new Response(new Uint8Array([0xff,0xfe]))));});
test('abort cancels a pending body read and cannot publish a result',async()=>{const abort=new AbortController();let cancelled=false;const response=new Response(new ReadableStream({cancel(){cancelled=true;}}));const pending=readArtifact('cover_letter',response,abort.signal);abort.abort();await assert.rejects(pending,{name:'AbortError'});assert.equal(cancelled,true);});
test('malformed-to-explicit-retry flow never publishes an exportable bad draft',async()=>{const op=createArtifactOperation();let data=null,error='',calls=0;const run=()=>op.run(async signal=>{calls++;const v=calls===1?{content:'invalid'}:fixture(artifactShapes.cv_tailored);const out=await readArtifact('cv_tailored',new Response(JSON.stringify(v)),signal);return new Response(JSON.stringify(out));},()=>true,v=>data=v,m=>error=m,()=>{});await run();assert.equal(data,null);assert.ok(error);assert.equal(calls,1);await run();assert.equal(data.atsExportText,fixture(artifactShapes.cv_tailored).atsExportText);assert.equal(calls,2);});


for(const exit of ['declared limit','streamed limit','abort'])test(`artifact ${exit} settles even if underlying cancellation never finishes`,{timeout:1000},async t=>{
 const keepAlive=setInterval(()=>{},100);
 t.after(()=>clearInterval(keepAlive));
 let cancelCalls=0;
 const response=new Response(new ReadableStream({
  start(controller){
   if(exit==='streamed limit')controller.enqueue(new Uint8Array(MAX_ARTIFACT_BYTES+1));
  },
  cancel(){cancelCalls++;return new Promise(()=>{});},
 }),{headers:exit==='declared limit'?{'Content-Length':String(MAX_ARTIFACT_BYTES+1)}:{}});
 const abort=new AbortController();
 const pending=readArtifact('cover_letter',response,abort.signal);
 if(exit==='abort')abort.abort();
 await assert.rejects(pending,exit==='abort'?{name:'AbortError'}:{message:ARTIFACT_SCHEMA_ERROR});
 assert.equal(cancelCalls,1);
 assert.equal(response.body.locked,false);

 const fresh=fixture(artifactShapes.cover_letter);
 assert.deepEqual(await readArtifact('cover_letter',new Response(JSON.stringify(fresh))),fresh);
});

test('a response received after cancellation releases its unread body',async()=>{
 const abort=new AbortController();
 abort.abort();
 let cancelCalls=0;
 const response=new Response(new ReadableStream({
  cancel(){cancelCalls++;return Promise.reject(Error('fixture cleanup was rejected'));},
 }));
 await assert.rejects(readArtifact('cover_letter',response,abort.signal),{name:'AbortError'});
 assert.equal(response.body.locked,false);
 assert.equal(cancelCalls,1);
});
