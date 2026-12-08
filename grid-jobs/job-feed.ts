import { isTechJob, localJobPriority, sourceHomes, verifiedJobURL, type Feed, type Source } from './types.ts';
import { isResearchSource, loadSource } from './sources.ts';
import { resolveBatch, type ResolverInput } from './resolver/index.ts';
import { deduplicate } from './resolver/dedupe.ts';

import { collectEmployers, registeredEmployer } from './resolver/employers.ts';

const sources = Object.keys(sourceHomes) as Source[];
const cache = new Map<Source,{jobs:ResolverInput[]; next:number; status:Feed['sources'][number]['status']}>();
const pending = new Map<Source,Promise<ResolverInput[]>>();

async function refresh(source:Source) {
  const previous = cache.get(source);
  let retryDelay = 60_000;
  try {
    const signal = AbortSignal.timeout(9000);
    const jobs = await loadSource(source, async (url, headers) => {
      const response = await fetch(url, {signal,headers:{'User-Agent':'GridJobs/0.3',...headers},redirect:source === 'HeadHunter' ? 'error' : 'follow'});
      if (!response.ok) {
        const retry = response.headers.get('retry-after');
        if (retry) {
          const delay = /^\d+$/.test(retry) ? Number(retry)*1000 : Date.parse(retry)-Date.now();
          retryDelay = Math.max(retryDelay, delay || 0);
        }
        throw new Error('Upstream unavailable');
      }
      return response;
    });
    const techJobs = jobs.filter(isTechJob);
    cache.set(source,{jobs:techJobs,status:'live',next:Date.now()+900_000});
    return techJobs;
  } catch {
    const jobs = previous?.jobs ?? [];
    cache.set(source,{jobs,status:previous && previous.status !== 'unavailable' ? 'cached' : 'unavailable',next:Date.now()+retryDelay});
    return jobs;
  }
}

function collect(source:Source) {
  if (isResearchSource(source)) return Promise.resolve([]);
  const record = cache.get(source);
  if (record && record.next > Date.now()) return Promise.resolve(record.jobs);
  const request = pending.get(source) ?? refresh(source).finally(() => pending.delete(source));
  pending.set(source,request);
  return request;
}

async function buildFeed(resolverOptions?: {limit:number; timeout:number}): Promise<Feed> {
  const [upstream, employerFeeds] = await Promise.all([Promise.all(sources.map(collect)),collectEmployers()]);
  const direct = employerFeeds.flatMap(feed => feed.jobs);
  const jobs = upstream.flat().sort((a,b) => b.date.localeCompare(a.date));
  const resolved = await resolveBatch(jobs.map(job => {
    const employer = registeredEmployer(job.company);
    if (!employer) return job;
    return {...job,employerUrl:employer.careers,candidateUrls:[
      ...new Set([...(employer.board ? [employer.board] : []),...job.candidateUrls ?? []]),
    ]};
  }),resolverOptions);
  const complete = [...direct,...resolved];
  const catalog = deduplicate(complete).sort((a,b) => localJobPriority(b)-localJobPriority(a));
  const stats = (counts: typeof complete, published: typeof complete) => ({
    verified:counts.filter(verifiedJobURL).length,published:published.filter(verifiedJobURL).length,
  });
  return {jobs:catalog,sources:[
    ...sources.map(name => ({name,status:isResearchSource(name) ? 'research_only' as const : cache.get(name)?.status ?? 'unavailable',
      collected:cache.get(name)?.jobs.length ?? 0,...stats(complete.filter(job => job.source === name),catalog.filter(job => job.source === name))})),
    ...employerFeeds.map(({employer,jobs,status,collected}) => ({
      name:employer.name,status,collected,...stats(jobs,catalog.filter(job => job.source === 'Employer' && job.company === employer.name)),
    })),
  ]};
}

let pendingFeed: Promise<Feed> | undefined;
export function getFeed(resolverOptions?: {limit:number; timeout:number}): Promise<Feed> {
  if (resolverOptions) return buildFeed(resolverOptions);
  pendingFeed ??= buildFeed().finally(() => { pendingFeed=undefined; });
  return pendingFeed;
}
