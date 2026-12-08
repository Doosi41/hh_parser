import assert from 'node:assert/strict';
import { test } from 'node:test';
import { employers, fetchEmployer } from '../resolver/employers.ts';
import { atsRef } from '../resolver/ats.ts';
import { verifiedJobURL } from '../types.ts';

for (const name of ['GitLab','Sysdig','Supabase','Mad Devs']) {
  test(`live employer feed: ${name}`, {timeout:20_000}, async () => {
    const employer = employers.find(entry => entry.name === name)!;
    const feed = await fetchEmployer(employer);
    assert.ok(feed.jobs.length > 0,`${name} has no available IT postings`);
    assert.ok(feed.collected >= feed.jobs.length);
    const board = employer.board ? atsRef(employer.board) : undefined;
    for (const job of feed.jobs) {
      assert.equal(job.company,name);
      const target = verifiedJobURL(job);
      assert.ok(target && target.pathname !== '/');
      if (board) {
        assert.equal(atsRef(target.href)?.board.toLowerCase(),board.board.toLowerCase());
        assert.ok(atsRef(target.href)?.id);
      } else {
        assert.equal(target.origin,new URL(employer.careers).origin);
        assert.notEqual(target.href,employer.careers);
      }
    }
  });
}

test('live SmartRecruiters policy is honored', {timeout:20_000}, async () => {
  const employer = employers.find(entry => entry.name === 'Devoteam')!;
  const response = await fetch('https://api.smartrecruiters.com/robots.txt',{signal:AbortSignal.timeout(7000)});
  assert.ok(response.ok);
  const {robotsAllows} = await import('../resolver/index.ts');
  if (robotsAllows(await response.text(),'/v1/companies/Devoteam/postings?limit=100')) {
    const feed = await fetchEmployer(employer);
    assert.equal(feed.status,'live');
  } else {
    await assert.rejects(fetchEmployer(employer),/Robots policy disallows/);
  }
});

test('live Kyrgyz employer websites publish job-specific pages', {timeout:30_000}, async () => {
  const names = ['O! (Nur Telecom)','Beeline','Банк Компаньон','EPAM Systems'];
  const feeds = await Promise.allSettled(names.map(name => fetchEmployer(employers.find(entry => entry.name === name)!)));
  const jobs = feeds.flatMap(result => result.status === 'fulfilled' ? result.value.jobs : []);
  assert.ok(new Set(jobs.map(job => job.company)).size >= 2,'expected postings from multiple Kyrgyz sources');
  for (const job of jobs) {
    assert.match(job.location,/Kyrgyzstan|Bishkek/i);
    const url = verifiedJobURL(job);
    assert.ok(url && url.pathname !== '/' && url.origin === new URL(job.company_url!).origin);
  }
});

test('live Central Asia sources expose individual vacancies', {timeout:30_000}, async () => {
  const names = ['Reviro','Uzum','Kolesa Group','inDrive'];
  const results = await Promise.allSettled(names.map(name => fetchEmployer(employers.find(entry => entry.name === name)!)));
  const jobs = results.flatMap(result => result.status === 'fulfilled' ? result.value.jobs : []);
  assert.ok(new Set(jobs.map(job => job.company)).size >= 2);
  assert.ok(jobs.some(job => /Kazakhstan|Uzbekistan/.test(job.location)));
  assert.ok(jobs.every(job => verifiedJobURL(job) && job.original_url !== job.company_url));
});
