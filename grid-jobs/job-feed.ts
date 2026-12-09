import { isTechJob, type Feed, type Job } from './types.ts';
import { isBlacklistedEmployer } from './resolver/employers.ts';
import { deduplicate } from './resolver/dedupe.ts';
import { readRacingSource } from './resolver/racing.ts';
import { racingSources } from './resolver/racing-sources.ts';

type Snapshot = {jobs:Job[]; collected:number; refreshed:number};
const snapshots = new Map<string,Snapshot>();
const retryAfter = new Map<string,number>();
const errors = new Map<string,string>();
const freshness = 15*60_000;
const staleLimit = 60*60_000;

async function collect(source:typeof racingSources[number]) {
  const meta = {name:source.name,careers:source.careers,provider:source.provider};
  if (source.reason) return {...meta,status:'unsupported' as const,reason:source.reason,jobs:[],collected:0};
  let snapshot = snapshots.get(source.name);
  if ((!snapshot || Date.now()-snapshot.refreshed >= freshness) && (retryAfter.get(source.name) ?? 0) <= Date.now()) {
    try {
      const result = await readRacingSource(source,AbortSignal.timeout(17_000));
      snapshot = {...result,refreshed:Date.now()};
      snapshots.set(source.name,snapshot);
      errors.delete(source.name);
    } catch (error) {
      errors.set(source.name,error instanceof Error ? error.message : 'Employer source unavailable');
      retryAfter.set(source.name,Date.now()+90_000);
    }
  }
  const usable = snapshot && Date.now()-snapshot.refreshed < staleLimit ? snapshot : undefined;
  const status: Feed['sources'][number]['status'] = usable ? (errors.has(source.name) ? 'cached' : 'live') : 'unavailable';
  return {...meta,status,reason:errors.get(source.name),jobs:usable?.jobs ?? [],collected:usable?.collected ?? 0};
}

let pending:Promise<Feed> | undefined;
export function getFeed():Promise<Feed> {
  pending ??= (async () => {
    const results:Awaited<ReturnType<typeof collect>>[] = new Array(racingSources.length);
    let cursor=0;
    const worker=async () => {
      while (true) {
        const index=cursor++;
        if (index>=racingSources.length) return;
        results[index]=await collect(racingSources[index]!);
      }
    };
    await Promise.all(Array.from({length:Math.min(3,racingSources.length)},worker));
    const jobs = deduplicate(results.flatMap(source=>source.jobs).filter(job =>
      isTechJob(job) && !isBlacklistedEmployer(job.company) &&
      job.kyrgyzstan_eligibility !== 'restricted' && job.candidate_work_eligibility !== 'restricted'));
    return {jobs,sources:results.map(({jobs:records,...source})=>({
      ...source,verified:records.length,published:jobs.filter(job=>job.company===source.name).length,
    }))};
  })().finally(()=>{pending=undefined;});
  return pending;
}
