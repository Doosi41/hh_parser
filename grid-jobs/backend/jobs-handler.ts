import {workspace} from './workspace-api.ts';
import { vacancyDetails } from './resolver/details.ts';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { hhCountries, isTechJob, listingURL, verifiedJobURL } from '../shared/types.ts';
import { isBlacklistedEmployer } from './resolver/employers.ts';
import { getCentralAsiaFeed, getRegionalFeed } from './regional-feed.ts';
import { getIndustryFeed } from './industry-feed.ts';
import { getFeed } from './job-feed.ts';
import { readBundledCatalogSnapshot, readCatalogSnapshot, snapshotFeed, type CatalogName } from './catalog-snapshot.ts';
import { jobsCacheKey, readJobsCache, staleResponseBody, writeJobsCache, type CachedResponse } from './response-cache.ts';

export default async function jobs(req: IncomingMessage, res: ServerResponse) {
  let cacheKey: string | undefined;
  let staleCache: Awaited<ReturnType<typeof readJobsCache>> = null;
  try {
    const requestUrl = new URL(req.url ?? '/', 'http://localhost');
    const action = requestUrl.searchParams.get('workspace');
    if(action!==null)return workspace(req,res,action);
    if (!req.method || req.method === 'GET') {
      cacheKey = jobsCacheKey(requestUrl);
      const cached = await readJobsCache(cacheKey);
      if (cached && !cached.stale) {
        res.writeHead(cached.entry.status, {
          'Content-Type': cached.entry.contentType,
          'Cache-Control': cached.entry.cacheControl,
          'X-GridJobs-Cache': 'HIT',
        });
        res.end(cached.entry.body);
        return;
      }
      if (cached?.stale) staleCache = cached;
    }
    const requested = requestUrl.searchParams.get('catalog');
    const country = requested === 'kg' || requested === 'kz' ? hhCountries[requested] : undefined;
    const catalog:CatalogName = country || requested === 'regional' ? 'regional' : requested === 'industry' ? 'industry' : 'racing';
    let feed;
    let snapshotStatus:string|undefined;
    let snapshotGeneratedAt:string|undefined;
    const hasHHCredentials = Boolean(process.env.HH_ACCESS_TOKEN?.trim() ||
      (process.env.HH_CLIENT_ID?.trim() && process.env.HH_CLIENT_SECRET?.trim()));
    const authenticatedHH = catalog === 'regional' && hasHHCredentials;
    const snapshotMode = process.env.VERCEL || process.env.GRIDJOBS_LIVE_LOCAL !== '1';
    if (country || authenticatedHH || !snapshotMode) {
      feed = catalog === 'regional'
        ? country ? await getRegionalFeed(undefined,country) : await getCentralAsiaFeed()
        : catalog === 'industry' ? await getIndustryFeed() : await getFeed();
    }
    if (!feed || ((authenticatedHH || country) && feed.sources.every(source => source.status === 'unavailable'))) {
      try {
        const snapshot = process.env.VERCEL ? await readCatalogSnapshot() : await readBundledCatalogSnapshot();
        const saved = snapshotFeed(snapshot, catalog);
        if (!feed || saved.jobs.some(job => job.source === 'HeadHunter' && (!country || job.motorsport?.country === country.name))) {
          feed = saved;
          snapshotGeneratedAt = snapshot.generated_at;
          const age = Date.now() - Date.parse(snapshot.generated_at);
          snapshotStatus = Number.isFinite(age) && age <= 30*60*60_000 ? 'fresh' : 'stale';
        }
      } catch (error) {
        if (!feed) throw error;
      }
    }
    if(catalog==='regional') feed={...feed,
      jobs:feed.jobs.filter(job=>job.source==='HeadHunter' && (!country || job.motorsport?.country === country.name)),
      sources:feed.sources.filter(source=>source.name==='HeadHunter')};
    const unavailable = !feed.jobs.length && feed.sources.every(entry => entry.status !== 'live' && entry.status !== 'cached');
    const hasAllowedListing=(job:import('../shared/types.ts').Job)=>catalog==='regional' && job.source==='HeadHunter' &&
      job.resolution_status==='source_only' && job.is_verified===false && job.original_url===null && job.direct_apply_url===null &&
      Boolean(listingURL('HeadHunter',job.source_url ?? job.url)?.pathname.match(/^\/vacancy\/\d+\/?$/));
    const visible = feed.jobs.filter(job=>(verifiedJobURL(job) || hasAllowedListing(job)) && (catalog==='racing' || isTechJob(job)) &&
      !isBlacklistedEmployer(job.company) && job.kyrgyzstan_eligibility!=='restricted' && job.candidate_work_eligibility!=='restricted');
    const detail = requestUrl.searchParams.get('detail');
    if (detail !== null) {
      const job = visible.find(item=>item.id===detail);
      let details = {description:''};
      if (job) {
        try { details = await vacancyDetails(job,AbortSignal.timeout(9000)); }
        catch { /* The catalog preview remains usable when a source is unavailable. */ }
      }
      const contentType='application/json; charset=utf-8';
      const cacheControl=details.description ? 'public, max-age=300, s-maxage=900' : 'no-store';
      const body=JSON.stringify(details);
      if (job && details.description && cacheKey) {
        await writeJobsCache(cacheKey,{status:200,contentType,cacheControl,body,storedAt:Date.now()});
      } else if (staleCache) {
        res.writeHead(staleCache.entry.status,{
          'Content-Type':staleCache.entry.contentType,
          'Cache-Control':'no-store',
          'X-GridJobs-Cache':'STALE',
        });
        res.end(staleResponseBody(staleCache.entry));
        return;
      }
      res.writeHead(job ? 200 : 404,{
        'Content-Type':contentType,
        'Cache-Control':cacheControl,
        'X-GridJobs-Cache':'MISS',
      });
      res.end(body);
      return;
    }
    const status=unavailable ? 503 : 200;
    const contentType='application/json; charset=utf-8';
    const cacheControl=unavailable ? 'no-store' : 'public, max-age=0, s-maxage=300, stale-while-revalidate=900';
    const body=JSON.stringify({...feed,...(snapshotStatus ? {snapshot_status:snapshotStatus,snapshot_generated_at:snapshotGeneratedAt} : {}),jobs:visible});
    if(status===200 && cacheKey) {
      await writeJobsCache(cacheKey,{status:200,contentType,cacheControl,body,storedAt:Date.now()});
    } else if(staleCache) {
      res.writeHead(staleCache.entry.status,{
        'Content-Type':staleCache.entry.contentType,
        'Cache-Control':'no-store',
        'X-GridJobs-Cache':'STALE',
      });
      res.end(staleResponseBody(staleCache.entry));
      return;
    }
    res.writeHead(status, {
      'Content-Type': contentType,
      'Cache-Control':cacheControl,
      'X-GridJobs-Cache':'MISS',
    });
    res.end(body);
  } catch (error) {
    console.error('Grid Jobs feed failed',error instanceof Error ? error.name : 'Unknown error');
    if(staleCache) {
      res.writeHead(staleCache.entry.status,{
        'Content-Type':staleCache.entry.contentType,
        'Cache-Control':'no-store',
        'X-GridJobs-Cache':'STALE',
      });
      res.end(staleResponseBody(staleCache.entry));
      return;
    }
    res.writeHead(503, {'Content-Type': 'application/json; charset=utf-8','Cache-Control':'no-store'});
    res.end(JSON.stringify({jobs:[],sources:[],error:'Catalog is unavailable; the last saved snapshot could not be read.'}));
  }
}
