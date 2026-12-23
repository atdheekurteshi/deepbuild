import assert from 'node:assert/strict';
import { test, mock, beforeEach, afterEach } from 'node:test';
import { fetchGreenhouseJobs } from '../.test-build/greenhouse.mjs';
import { fetchLeverJobs } from '../.test-build/lever.mjs';
import { fetchAshbyJobs } from '../.test-build/ashby.mjs';

// Synthetic payloads matching the adapters' current expected fields. No captured
// customer data or live source requests. Any fetch must hit the local stub.
beforeEach(() => { mock.method(console, 'info', () => {}); });
afterEach(() => { mock.restoreAll(); });

const date = '2026-11-01T12:00:00.000Z';
const url = 'https://example.test/apply/role-1';
const providers = [
  { name:'Greenhouse', fetchJobs:fetchGreenhouseJobs,
    endpoint:'https://boards-api.greenhouse.io/v1/boards/fixture/jobs?content=true',
    payload:{jobs:[{id:123,title:'C++ Developer',location:{name:'Vienna'},content:'German is required.',absolute_url:url,updated_at:date}]},
    externalId:'123', description:'German is required.' },
  { name:'Lever', fetchJobs:fetchLeverJobs,
    endpoint:'https://api.lever.co/v0/postings/fixture?mode=json',
    payload:[{id:'lever-123',text:'C++ Developer',categories:{location:'Vienna'},description:'English team.',
      lists:[{text:'Requirements',content:'German is optional.'}],applyUrl:url,createdAt:Date.parse(date)}],
    externalId:'lever-123', description:'English team. Requirements: German is optional.' },
  { name:'Ashby', fetchJobs:fetchAshbyJobs,
    endpoint:'https://api.ashbyhq.com/posting-api/job-board/fixture',
    payload:{jobs:[{id:'ashby-123',title:'C++ Developer',location:'Vienna',jobDescriptionHtml:'English working language.',jobBoardUrl:url,publishedAt:date}]},
    externalId:'ashby-123', description:'English working language.' },
];

for (const provider of providers) {
  test(`${provider.name}: maps a source response to stable normalized job fields`, async () => {
    const controller = new AbortController();
    let calls = 0;
    const stub = mock.method(globalThis,'fetch',async (endpoint,options) => {
      calls++;
      assert.equal(endpoint,provider.endpoint);
      assert.notEqual(options.signal,controller.signal);
      assert.equal(options.signal.aborted,false);
      return Response.json(provider.payload);
    });
    try {
      const [job, extra] = await provider.fetchJobs('fixture',controller.signal);
      assert.equal(calls,1);
      assert.equal(extra,undefined);
      assert.equal(job.externalId,provider.externalId);
      assert.equal(job.id,`fixture_${provider.externalId}`);
      assert.equal(job.title,'C++ Developer');
      assert.equal(job.company,'fixture');
      assert.equal(job.location,'Vienna');
      assert.equal(job.description,provider.description);
      assert.equal(job.applyUrl,url);
      assert.equal(job.canonicalUrl,url);
      assert.equal(job.datePosted,date);
      assert.equal(job.applyLinkQuality,'direct_company_apply');
      assert.equal(job.status,'active');
      assert.equal(job.curationStatus,'pending');
    } finally { stub.mock.restore(); }
  });

  test(`${provider.name}: rejects unsuccessful HTTP bodies even when they resemble valid jobs`, async () => {
    let parsed = false, cancelled = false;
    const stub = mock.method(globalThis,'fetch',async () => ({
      ok:false, status:503, body:{async cancel() { cancelled=true; }}, async json() { parsed=true; return provider.payload; },
    }));
    try {
      assert.deepEqual(await provider.fetchJobs('fixture'),[]);
      assert.equal(parsed,false,'must check status before parsing an error response');
      assert.equal(cancelled,true,'release the unused error response body');
    } finally { stub.mock.restore(); }
  });

  test(`${provider.name}: contains malformed JSON, unexpected shapes and transport aborts`, async () => {
    const cases = [
      async () => new Response('{broken', {headers:{'content-type':'application/json'}}),
      async () => Response.json({unexpected:'shape'}),
      async () => { throw new DOMException('Fixture aborted','AbortError'); },
    ];
    // Existing adapters deliberately log and return []. Suppress only expected
    // local fixture errors; restore logging and fetch after each case.
    for (const response of cases) {
      const stub = mock.method(globalThis,'fetch',response);
      const logs = mock.method(console,'error',() => {});
      try { assert.deepEqual(await provider.fetchJobs('fixture'),[]); }
      finally { stub.mock.restore(); logs.mock.restore(); }
    }
  });
}

for (const provider of providers) {
  const pack = items => provider.name === 'Lever' ? items : {jobs:items};
  const entry = () => structuredClone(provider.name === 'Lever' ? provider.payload[0] : provider.payload.jobs[0]);
  const fields = provider.name === 'Lever'
    ? {title:'text',url:'applyUrl',date:'createdAt'}
    : provider.name === 'Greenhouse'
      ? {title:'title',url:'absolute_url',date:'updated_at'}
      : {title:'title',url:'jobBoardUrl',date:'publishedAt'};

  test(`${provider.name}: one malformed listing does not discard valid neighbors`, async () => {
    const invalid = [null,42,[],{},
      {...entry(),[fields.title]:'  '}, {...entry(),[fields.title]:{nested:'bad'}},
      {...entry(),[fields.url]:'javascript:alert(1)'}, {...entry(),[fields.url]:'not a URL'},
      {...entry(),[fields.url]:'https://user:secret@example.test/job'},
      {...entry(),id:{nested:'bad'}}, {...entry(),[fields.date]:'bad-date'}];
    if (provider.name === 'Lever') invalid.push(
      {...entry(),lists:{not:'array'}}, {...entry(),description:{not:'text'}},
      {...entry(),lists:[{text:{not:'text'},content:'valid'}]},
      {...entry(),createdAt:null}, {...entry(),categories:'not-object'});
    if (provider.name === 'Greenhouse') invalid.push({...entry(),location:'not-object'});
    const good = entry(), last = {...entry(),id:'last-valid'};
    const stub = mock.method(globalThis,'fetch',async () => Response.json(pack([good,...invalid,last])));
    const logs = mock.method(console,'error',() => {});
    try {
      const jobs = await provider.fetchJobs('fixture');
      assert.deepEqual(jobs.map(job => job.externalId),[provider.externalId,'last-valid']);
      assert.ok(jobs.every(job => job.title === 'C++ Developer' && job.applyUrl === url));
    } finally {stub.mock.restore();logs.mock.restore();}
  });

  test(`${provider.name}: invalid collections return no jobs and missing optional location remains supported`, async () => {
    for (const payload of [null,pack('not-array'),pack([null,{},false])]) {
      const stub = mock.method(globalThis,'fetch',async () => Response.json(payload));
      try { assert.deepEqual(await provider.fetchJobs('fixture'),[]); }
      finally {stub.mock.restore();}
    }
    const optional = entry();
    delete optional.location;
    if (provider.name === 'Lever') delete optional.categories;
    const stub = mock.method(globalThis,'fetch',async () => Response.json(pack([optional])));
    try {
      const [job] = await provider.fetchJobs('fixture');
      assert.equal(job.location,'Remote');
      assert.equal(job.externalId,provider.externalId);
    } finally {stub.mock.restore();}
  });
}
