import assert from 'node:assert/strict';
import { test } from 'node:test';
import { normalizeJob } from '../.test-build/normalizeJob.mjs';
import { deduplicateJobs } from '../.test-build/deduplicateJobs.mjs';
import { scoreJobMatch } from '../.test-build/matchingEngine.mjs';

const profile = {
  userId:'offline-candidate', fullName:'Fixture', email:'fixture@example.test',
  skills:['C++'], languages:['English'], seniority:'mid', employmentType:'full-time',
  targetCountry:'Austria', targetCityOrRemote:'Vienna', preferredTitles:['C++ Developer'],
  workModePreference:'any', experience:[], privacySettings:{cvProcessingConsent:false},
};
const raw = overrides => ({
  id:'direct-1', title:'C++ Developer', company:'Example', location:'Vienna',
  country:'Austria', employmentType:'full-time', description:'English working language. German is optional.',
  applyUrl:'https://example.test/jobs/1', datePosted:new Date().toISOString(), ...overrides,
});
const pipeline = (candidate, jobs) => deduplicateJobs(jobs).map(job => scoreJobMatch(candidate, job));
const germanRisk = 'Required language (German) missing in candidate profile';

test('mixed-source pipeline keeps direct application and applies mandatory-language rejection', () => {
  const direct = normalizeJob(raw(), 'company', 'ats');
  const board = normalizeJob(raw({id:'board-1', location:'Vienna, Austria',
    applyUrl:'https://board.example.test/jobs/1', applyLinkQuality:'board_fallback'}), 'board', 'direct_page');
  const mandatory = normalizeJob(raw({id:'direct-2', company:'Other Example',
    description:'German is required.'}), 'company', 'ats');
  const input = [board, mandatory, direct];
  const before = JSON.stringify(input);
  const matches = pipeline(profile, input);
  assert.equal(matches.length, 2);
  assert.equal(JSON.stringify(input), before, 'dedup/scoring must not alter input records');
  const accepted = matches.find(match => match.jobId === direct.id);
  assert.equal(accepted.userId, profile.userId);
  assert.equal(accepted.score, 100);
  assert.equal(accepted.recommendedAction, 'apply now');
  assert.equal(accepted.curationStatus, 'pending');
  assert.ok(!accepted.risks.includes(germanRisk));
  assert.ok(!matches.some(match => match.jobId === board.id));
  const rejected = matches.find(match => match.jobId === mandatory.id);
  assert.equal(rejected.score, 0);
  assert.equal(rejected.recommendedAction, 'skip');
  assert.equal(rejected.curationStatus, 'rejected');
  assert.deepEqual(rejected.risks, [germanRisk]);
});

test('normalized C++ and C# jobs retain skill gates and do not infer German from ordinary words', () => {
  for (const skill of ['C++','C#']) {
    const job = normalizeJob(raw({title:`${skill} Developer`,
      description:'Commit changes and build software together. No German required.'}), 'company','ats');
    const candidate = {...profile, skills:[skill], preferredTitles:[`${skill} Developer`]};
    const [accepted] = pipeline(candidate, [job]);
    assert.equal(accepted.score, 100);
    assert.ok(!accepted.risks.includes(germanRisk));
    const [rejected] = pipeline({...candidate,skills:[]}, [job]);
    assert.equal(rejected.score, 0);
    assert.deepEqual(rejected.risks, ['Core required title skill missing']);
  }
});

test('German-speaking profile clears the language gate through the same pipeline', () => {
  const job = normalizeJob(raw({description:'Deutschkenntnisse sind erforderlich.'}), 'company','ats');
  const [missing] = pipeline(profile,[job]);
  const [speaks] = pipeline({...profile,languages:['English','Deutsch']},[job]);
  assert.equal(missing.score,0);
  assert.equal(speaks.score,100);
  assert.equal(speaks.recommendedAction,'apply now');
  assert.ok(!speaks.risks.includes(germanRisk));
});

test('repeated raw import has stable identity and yields one score tied to the original candidate', () => {
  const posting = raw({id:undefined});
  const first = normalizeJob(posting,'company','manual');
  const again = normalizeJob({...posting},'company','manual');
  assert.equal(first.id,again.id);
  const [match, extra] = pipeline(profile,[first,again]);
  assert.equal(extra,undefined);
  assert.equal(match.jobId,first.id);
  assert.equal(match.userId,profile.userId);
  assert.equal(match.score,100);
});
