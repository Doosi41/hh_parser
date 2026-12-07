import { isTechJob, sourceHomes, type Feed, type Job, type Source } from './types.ts';
import { loadSource } from './sources.ts';

const sources = Object.keys(sourceHomes) as Source[];
const cache = new Map<Source,{jobs:Job[]; next:number; status:Feed['sources'][number]['status']}>();
const pending = new Map<Source,Promise<Job[]>>();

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
  const record = cache.get(source);
  if (record && record.next > Date.now()) return Promise.resolve(record.jobs);
  const request = pending.get(source) ?? refresh(source).finally(() => pending.delete(source));
  pending.set(source,request);
  return request;
}

export async function getFeed(): Promise<Feed> {
  const jobs = (await Promise.all(sources.map(collect))).flat().sort((a,b) => b.date.localeCompare(a.date));
  const seen = new Set<string>();
  const unique = jobs.filter(job => {
    const key = !job.company ? job.id : [job.company,job.title,job.location].map(value => value.normalize('NFKC').toLowerCase().replace(/[\p{P}\s]+/gu,'')).join('|');
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return {jobs:unique,sources:sources.map(name => ({name,status:cache.get(name)?.status ?? 'unavailable'}))};
}
