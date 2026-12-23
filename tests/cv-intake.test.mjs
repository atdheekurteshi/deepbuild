import {test} from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import {once} from 'node:events';
import {readFile} from 'node:fs/promises';
import {registerCvRoutes} from '../.test-build/server/cvRoutes.mjs';
import {parsedCv,cvText,cvFileKind} from '../.test-build/src/lib/cvIntake.mjs';
import {scoreJobMatch} from '../.test-build/server/jobSources/matchingEngine.mjs';
const profile={fullName:'Fixture Engineer',email:'fixture@example.invalid',seniority:'mid',skills:['TypeScript'],languages:['English'],experience:[],locationPreference:'Vienna',parsingConfidence:.9};
async function server(fn,deps={enabled:()=>true,parse:async()=>profile}) {
 const app=express();app.use(express.json());registerCvRoutes(app,{parseAccess:(_q,_r,n)=>n(),fileAccess:(_q,_r,n)=>n(),...deps});const s=app.listen(0,'127.0.0.1');await once(s,'listening');
 try{await fn(`http://127.0.0.1:${s.address().port}`);}finally{s.closeAllConnections();await new Promise(r=>s.close(r));}
}
const file=(base,body,name,type='text/plain',consent=true)=>fetch(base+'/api/parse-cv-file',{method:'POST',headers:{'Content-Type':type,'X-File-Name':encodeURIComponent(name),...(consent?{'X-CV-Processing-Consent':'true'}:{})},body});
const parse=(base,body)=>fetch(base+'/api/parse-cv',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
test('actual UTF8 TXT, PDF and DOCX extraction → injected profile parser → deterministic ranked fixtures',async()=>server(async base=>{
 for(const [name,type,body] of [['cv.txt','text/plain',Buffer.from('Fixture Engineer English TypeScript')],['cv.pdf','application/pdf',await readFile(new URL('./fixtures/cv-fixture.pdf',import.meta.url))],['cv.docx','application/vnd.openxmlformats-officedocument.wordprocessingml.document',await readFile(new URL('./fixtures/cv-fixture.docx',import.meta.url))]]){
  const extracted=await file(base,body,name,type);assert.equal(extracted.status,200,name);const {text}=await extracted.json();assert.ok(text.includes('Fixture Engineer'));
  const response=await parse(base,{cvText:text,processingConsent:true});assert.equal(response.status,200);const p={...parsedCv(await response.json()),userId:'fixture',targetCountry:'Austria'};
  const job={id:'direct-1',source:'fixture',sourceType:'ats',title:'TypeScript Engineer',company:'Fixture',country:'Austria',location:'Vienna',description:'TypeScript. English working language. German optional.',applyUrl:'https://example.invalid/job',applyLinkQuality:'direct_company_apply',datePosted:new Date().toISOString(),status:'active',sourceTrustLevel:'high'};
  const ranked=[scoreJobMatch(p,job),scoreJobMatch(p,{...job,id:'mandatory',description:'German is required.'})].sort((a,b)=>b.score-a.score);assert.equal(ranked[0].jobId,'direct-1');assert.equal(ranked[1].score,0);
 }
}));
test('no explicit consent: file and profile requests reject before invoking parser',async()=>{let calls=0;await server(async base=>{assert.equal((await file(base,'Fixture','cv.txt','text/plain',false)).status,400);assert.equal((await parse(base,{cvText:'Fixture'})).status,400);},{enabled:()=>true,parse:async()=>{calls++;return profile;}});assert.equal(calls,0);});
test('disabled provider and invalid text cannot invoke profile parsing',async()=>{let calls=0;await server(async base=>{for(const text of ['Fixture','',{},'x'.repeat(20001)])assert.ok([400,503].includes((await parse(base,{cvText:text,processingConsent:true})).status));},{enabled:()=>false,parse:async()=>{calls++;return profile;}});assert.equal(calls,0);});
test('unknown extension, mismatched signature/MIME, binary and invalid UTF8 files reject without fallback',async()=>server(async base=>{
 for(const [name,type,body] of [['cv.exe','application/octet-stream','text'],['cv.pdf','application/pdf','not a PDF'],['cv.docx','application/vnd.openxmlformats-officedocument.wordprocessingml.document','not a ZIP'],['cv.txt','text/plain',Buffer.from([0xff,0xfe])],['cv.txt','text/plain','binary\0data'],['cv.txt','application/pdf','text']])assert.equal((await file(base,body,name,type)).status,400,name);
}));
test('empty, oversized and excessive extracted text are rejected',async()=>server(async base=>{
 assert.equal((await file(base,'','cv.txt')).status,400);assert.equal((await file(base,'a'.repeat(20001),'cv.txt')).status,400);assert.equal((await file(base,Buffer.alloc(5*1024*1024+1),'cv.txt')).status,413);
}));
test('malformed profile or provider exception never becomes a saved/usable profile',async()=>{
 for(const result of [{}, {...profile,skills:[{}]}, {...profile,seniority:'invented'}, {...profile,parsingConfidence:NaN}, {...profile,experience:[{title:'Incomplete'}]}]){assert.throws(()=>parsedCv(result));await server(async base=>assert.equal((await parse(base,{cvText:'Fixture',processingConsent:true})).status,502),{enabled:()=>true,parse:async()=>result});}
 await server(async base=>assert.equal((await parse(base,{cvText:'Fixture',processingConsent:true})).status,502),{enabled:()=>true,parse:async()=>{throw Error('provider failure');}});
});
test('profile allowlist strips forged ownership/privacy and input boundaries are shared',()=>{
 const clean=parsedCv({...profile,userId:'other',privacySettings:{cvProcessingConsent:false},isAdmin:true});assert.equal('userId' in clean,false);assert.equal('privacySettings' in clean,false);assert.equal('isAdmin' in clean,false);assert.throws(()=>cvText('x'.repeat(20001)));assert.throws(()=>cvFileKind('cv.exe','',4));assert.throws(()=>cvFileKind('cv.pdf','application/pdf',5*1024*1024+1));
});
