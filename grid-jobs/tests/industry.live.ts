import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fetchEmployer, employers } from '../backend/resolver/employers.ts';
import { atsRef } from '../backend/resolver/ats.ts';
import { applicationURL, verifiedJobURL } from '../shared/types.ts';

const samples = [
  ['Mozilla','Greenhouse'],
  ['Sysdig','Lever'],
  ['Supabase','Ashby'],
  ['inDrive','Pinpoint'],
  ['Canonical','Greenhouse'],
  ['MEMX','Greenhouse'],
  ['CoreWeave','Greenhouse'],
  ['Dragos','Greenhouse'],
  ['Planet Labs','Greenhouse'],
  ['Epic Games','Greenhouse'],
  ['Lucid Motors','Greenhouse'],
  ['IonQ','Greenhouse'],
  ['Tenstorrent','Greenhouse'],
] as const;

test('live industry sources return current, direct employer or ATS job pages', {timeout:90_000}, async () => {
  for (const [name,provider] of samples) {
    const employer = employers.find(row=>row.name===name);
    assert(employer,`${name} is absent from the registry`);
    assert.equal(atsRef(employer.board!)?.provider,provider,name);
    let feed;
    try { feed=await fetchEmployer(employer); }
    catch(error) { assert.fail(`${name} public source failed: ${error instanceof Error ? error.message : 'unknown error'}`); }
    assert.equal(feed.status,'live',`${name} public source did not load`);
    assert.ok(feed.jobs.length,`${name} has active public job listings`);
    for (const job of feed.jobs) {
      const direct = verifiedJobURL(job);
      const listing = applicationURL('Employer',job.original_url ?? job.url);
      const ref = listing && atsRef(listing.href);
      assert.equal(job.company,name);
      assert.equal(job.is_verified,true);
      assert.equal(job.ats_provider,provider,`${name} should identify the public source adapter`);
      assert.ok(direct,`${name} should have an employer or ATS destination`);
      assert.notEqual(direct.pathname,'/',`${name} must link to a specific vacancy, not a homepage`);
      if (ref) assert.ok(ref.id,`${name} ATS URL must identify a specific requisition`);
    }
  }
});

test('SmartRecruiters is queried only when its current robots policy permits it', {timeout:20_000}, async () => {
  const {robotsAllows} = await import('../backend/resolver/index.ts');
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
