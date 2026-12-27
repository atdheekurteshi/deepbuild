import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {once} from 'node:events';
const require=createRequire(process.env.DEEPBUILD_TEST_DEPS_ROOT?resolve(process.env.DEEPBUILD_TEST_DEPS_ROOT,'package.json'):new URL('../package.json',import.meta.url));
const {chromium}=require('playwright');
const script=readFileSync(new URL('../.test-build/cv-intake-harness.js',import.meta.url));
for(const width of [1100,375])test(`explicit consent, file draft and parse failure/retry at ${width}px`,async()=>{
 let fail=true,fileCalls=0;const s=createServer(async(req,res)=>{
  if(req.url==='/harness.js'){res.setHeader('Content-Type','text/javascript');return res.end(script);}
  if(req.url==='/api/parse-cv-file'){fileCalls++;res.setHeader('Content-Type','application/json');return res.end(JSON.stringify({text:'Fixture Engineer English TypeScript'}));}
  if(req.url==='/api/parse-cv'){res.setHeader('Content-Type','application/json');res.statusCode=fail?503:200;return res.end(JSON.stringify(fail?{error:'Unavailable'}:{fullName:'Fixture Engineer',email:'',seniority:'mid',skills:[],languages:['English'],experience:[],parsingConfidence:.8}));}
  res.end('<!doctype html><div id="root"></div><script src="/harness.js"></script>');
 });s.listen(0,'127.0.0.1');await once(s,'listening');const browser=await chromium.launch({headless:true});
 try{
  const page=await browser.newPage({viewport:{width,height:900}});await page.route('https://**/*',r=>r.abort());await page.goto(`http://127.0.0.1:${s.address().port}`);
  await page.locator('input[type=file]').setInputFiles({name:'cv.txt',mimeType:'text/plain',buffer:Buffer.from('Fixture CV')});await page.getByRole('alert').waitFor();assert.equal(fileCalls,0);
  await page.locator('#gdpr-consent').check();await page.locator('input[type=file]').setInputFiles({name:'cv2.txt',mimeType:'text/plain',buffer:Buffer.from('Fixture CV')});
  await page.getByText('Successfully loaded text',{exact:false}).waitFor();assert.equal(await page.getByPlaceholder('Paste CV text here...').inputValue(),'Fixture Engineer English TypeScript');
  await page.getByRole('button',{name:'Read my CV',exact:true}).click();await page.getByRole('alert').waitFor();assert.equal(await page.getByPlaceholder('Paste CV text here...').inputValue(),'Fixture Engineer English TypeScript');
  fail=false;await page.getByRole('button',{name:'Read my CV',exact:true}).click();await page.getByTestId('result').filter({hasText:'Fixture Engineer'}).waitFor();
 }finally{await browser.close();s.closeAllConnections();await new Promise(r=>s.close(r));}
});
