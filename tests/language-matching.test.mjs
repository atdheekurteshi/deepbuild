import assert from 'node:assert/strict';
import { test } from 'node:test';
import { scoreJobMatch } from '../.test-build/matchingEngine.mjs';

const profile = { userId: 'fixture', languages: ['English'], skills: [], seniority: 'mid', employmentType: 'full-time' };
const job = description => ({ id: 'fixture-job', title: 'Software Developer', company: 'Example',
  location: 'Vienna', country: 'Austria', employmentType: 'full-time', description, salaryText: '', status: 'active' });
const rejectedForGerman = match => match.risks.includes('Required language (German) missing in candidate profile');

test('ordinary English words no longer imply a German requirement', () => {
  for (const text of ['We build software together.', 'Commit changes and review code.', 'This is a developer role.']) {
    assert.equal(rejectedForGerman(scoreJobMatch(profile, job(text))), false);
  }
});
test('optional German does not hard-reject an English speaker', () => {
  for (const text of ['German is a plus.', 'English working language. No German required.', 'Deutsch ist optional.']) {
    assert.equal(rejectedForGerman(scoreJobMatch(profile, job(text))), false);
  }
});
test('explicit mandatory German rejects a profile missing that language', () => {
  for (const text of ['German is required.', 'Fluent German.', 'Deutschkenntnisse sind erforderlich.']) {
    assert.equal(rejectedForGerman(scoreJobMatch(profile, job(text))), true);
  }
});
test('a German-speaking profile passes the language gate', () => {
  assert.equal(rejectedForGerman(scoreJobMatch({ ...profile, languages: ['Deutsch'] }, job('German is required.'))), false);
});

test('C++ and C# keywords do not crash matching and still enforce title skills', () => {
  for (const skill of ['C++', 'C#']) {
    const posting = { ...job('English speaking team.'), title: `${skill} Developer` };
    const missing = scoreJobMatch(profile, posting);
    assert.equal(missing.risks.includes('Core required title skill missing'), true);
    const matched = scoreJobMatch({ ...profile, skills: [skill] }, posting);
    assert.equal(matched.risks.includes('Core required title skill missing'), false);
  }
});
