import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fetchEmployer, employers } from '../resolver/employers.ts';
import { atsRef } from '../resolver/ats.ts';
import { verifiedJobURL } from '../types.ts';

const samples = [
  ['Mozilla','Greenhouse'],
  ['Sysdig','Lever'],
  ['Supabase','Ashby'],
  ['inDrive','Pinpoint'],
] as const;

test('live industry sources return current, direct employer or ATS job pages', {timeout:90_000}, async () => {
  const results = await Promise.all(samples.map(async ([name,provider]) => {
    const employer = employers.find(row=>row.name===name);
    assert(employer,`${name} is absent from the registry`);
    assert.equal(atsRef(employer.board!)?.provider,provider,name);
    const feed = await fetchEmployer(employer);
    return {name,provider,feed};
  }));
  for (const {name,provider,feed} of results) {
    assert.equal(feed.status,'live',`${name} public source did not load`);
    assert.ok(feed.jobs.length,`${name} has active public job listings`);
    for (const job of feed.jobs) {
      const direct = verifiedJobURL(job);
      const ref = direct && atsRef(direct.href);
      assert.equal(job.company,name);
      assert.equal(job.is_verified,true);
      assert.equal(ref?.provider,provider);
      assert.ok(ref?.id,`${name} must link to a specific requisition`);
    }
  }
});

test('SmartRecruiters is queried only when its current robots policy permits it', {timeout:20_000}, async () => {
  const {robotsAllows} = await import('../resolver/index.ts');
  const policy = await fetch('https://api.smartrecruiters.com/robots.txt',{signal:AbortSignal.timeout(7000)});
  assert.ok(policy.ok);
  const allowed = robotsAllows(await policy.text(),'/v1/companies/CERN/postings?limit=100');
  const employer = employers.find(row=>row.name==='CERN')!;
  if (allowed) {
    const feed = await fetchEmployer(employer);
    assert.equal(feed.status,'live');
  } else {
    await assert.rejects(fetchEmployer(employer),/Robots policy disallows/);
  }
});
