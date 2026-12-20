import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getFeed } from '../backend/job-feed.ts';
import { isTechJob, verifiedJobURL } from '../shared/types.ts';
import { racingSources } from '../backend/resolver/racing-sources.ts';
import { racingPostingURL } from '../backend/resolver/racing.ts';
import { atsRef } from '../backend/resolver/ats.ts';

test('live feed contains current racing vacancies from multiple allowlisted employers', {timeout:90_000}, async () => {
  const feed = await getFeed();
  assert.equal(feed.sources.length,racingSources.length);
  assert.ok(feed.jobs.length > 0);
  assert.ok(new Set(feed.jobs.map(job=>job.company)).size >= 3);
  assert.equal(new Set(feed.jobs.map(job=>job.original_url)).size,feed.jobs.length);
  assert.ok(feed.jobs.every(isTechJob));
  assert.ok(feed.jobs.some(job=>job.motorsport?.categories.some(category=>/software|data & ai|cybersecurity|embedded|it & infrastructure|devops/i.test(category))));
  for (const job of feed.jobs) {
    const target = verifiedJobURL(job);
    const source = racingSources.find(entry=>entry.name===job.company);
    assert.ok(target && source && job.motorsport?.categories.length);
    if (source.board) assert.equal(atsRef(target.href)?.board,atsRef(source.board)?.board);
    else assert.ok(racingPostingURL(source,target.href));
  }
});
