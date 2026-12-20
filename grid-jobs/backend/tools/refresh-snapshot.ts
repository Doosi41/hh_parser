import { mkdir, rename, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { getFeed } from '../job-feed.ts';
import { getIndustryFeed } from '../industry-feed.ts';
import { getRegionalFeed } from '../regional-feed.ts';
import { verifiedJobURL, listingURL, isTechJob, type Feed, type Job } from '../../shared/types.ts';
import { isBlacklistedEmployer } from '../resolver/employers.ts';

const output=resolve('backend/data/catalog.snapshot.json');
const isPublishable=(job:Job, racing:boolean) => (verifiedJobURL(job) !== null ||
  job.catalog==='regional' && job.source==='HeadHunter' && job.resolution_status==='source_only' && job.is_verified===false &&
  Boolean(listingURL('HeadHunter',job.source_url ?? job.url)?.pathname.match(/^\/vacancy\/\d+\/?$/))) && (racing || isTechJob(job)) &&
  !isBlacklistedEmployer(job.company) && job.kyrgyzstan_eligibility!=='restricted' &&
  job.candidate_work_eligibility!=='restricted';
const compact=(feed:Feed,racing=false):Feed=>({...feed,jobs:feed.jobs.filter(job=>isPublishable(job,racing))});

// Sequential catalog collection shares process cache and the global three-request limiter.
const catalogs={industry:compact(await getIndustryFeed()),regional:compact(await getRegionalFeed()),racing:compact(await getFeed(),true)};
const connected=Object.values(catalogs).flatMap(feed=>feed.sources).filter(source=>source.status==='live'||source.status==='cached').length;
const totalJobs=Object.values(catalogs).reduce((sum,feed)=>sum+feed.jobs.length,0);
if (!connected || !totalJobs) throw new Error('Refresh did not produce a connected source and real publishable jobs; previous snapshot retained.');

const snapshot={generated_at:new Date().toISOString(),catalogs};
await mkdir(dirname(output),{recursive:true});
const temporary=`${output}.tmp`;
await writeFile(temporary,JSON.stringify(snapshot)+'\n',{mode:0o644});
await rename(temporary,output);
console.log(JSON.stringify({generated_at:snapshot.generated_at,connected_sources:connected,
  catalogs:Object.fromEntries(Object.entries(catalogs).map(([name,feed])=>[name,{jobs:feed.jobs.length,sources:feed.sources.length}]))},null,2));
