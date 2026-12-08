import { getFeed } from '../job-feed.ts';

const feed = await getFeed({limit:200,timeout:30_000});
const verified = feed.jobs.filter(job => job.is_verified);
console.log(JSON.stringify({
  listings:feed.jobs.length,
  verified:verified.length,
  directApply:verified.filter(job => job.direct_apply_url).length,
  sourceOnly:feed.jobs.length-verified.length,
  mergedSources:feed.jobs.reduce((sum,job) => sum+(job.alternate_sources?.length ?? 0),0),
  byProvider:Object.fromEntries([...new Set(verified.map(job => job.ats_provider ?? 'Employer site'))]
    .map(provider => [provider,verified.filter(job => (job.ats_provider ?? 'Employer site') === provider).length])),
  sources:feed.sources,
},null,2));
if (!feed.jobs.length) process.exitCode=1;
