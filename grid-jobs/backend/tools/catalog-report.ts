import { experienceLevels, jobCountries, jobExperience, kyrgyzstanEligibility, verifiedJobURL, type Feed } from '../../shared/types.ts';

async function readCatalog(catalog:string) {
  const query = catalog === 'racing' ? '' : `?catalog=${catalog}`;
  const response = await fetch(`http://127.0.0.1:4189/api/jobs${query}`,{signal:AbortSignal.timeout(30_000)});
  if (!response.ok) throw new Error(`GRIDJOBS returned HTTP ${response.status}`);
  return await response.json() as Feed;
}

const catalogs = {
  racing:await readCatalog('racing'),
  regional:await readCatalog('regional'),
  industry:await readCatalog('industry'),
};
const jobs = [...new Set([...catalogs.racing.jobs,...catalogs.regional.jobs,...catalogs.industry.jobs])].filter(verifiedJobURL);
const levels = Object.fromEntries([...experienceLevels,'Unspecified'].map(level => [level,0]));
const countries: Record<string,number> = {};
const eligibility = {eligible:0,restricted:0,unknown:0};
for (const job of jobs) {
  const jobLevels = jobExperience(job);
  for (const level of jobLevels.length ? jobLevels : ['Unspecified']) levels[level]++;
  const places = jobCountries(job.location);
  const kg = job.kyrgyzstan_eligibility ?? kyrgyzstanEligibility(job.location);
  eligibility[kg]++;
  const fallback = kg === 'eligible' ? 'Eligible remote, no country specified' : 'Other / no country specified';
  for (const place of places.length ? places : [fallback]) countries[place] = (countries[place] ?? 0)+1;
}
const industries:Record<string,number> = {};
for (const job of jobs) for (const category of job.motorsport?.categories ?? []) industries[category]=(industries[category]??0)+1;
const industryCoverage:Record<string,{companies:number;careerPagesConfigured:number;connectedSources:number;unavailableSources:number;verifiedVacancies:number;failureReasons:Record<string,number>}> = {};
for (const source of catalogs.industry.sources) for (const industry of source.industries ?? ['Unclassified']) {
  const row=industryCoverage[industry]??={companies:0,careerPagesConfigured:0,connectedSources:0,unavailableSources:0,verifiedVacancies:0,failureReasons:{}};
  row.companies++;
  row.careerPagesConfigured+=Number(Boolean(source.careers));
  row.connectedSources+=Number(source.status==='live'||source.status==='cached');
  row.unavailableSources+=Number(source.status==='unavailable'||source.status==='unsupported');
  row.verifiedVacancies+=source.published??0;
  if(source.status==='unavailable'||source.status==='unsupported') {
    const reason=source.reason??source.status;
    row.failureReasons[reason]=(row.failureReasons[reason]??0)+1;
  }
}
console.log(JSON.stringify({
  total:jobs.length,levels,countries,eligibility,
  industries,industryCoverage,
  catalogs:Object.fromEntries(Object.entries(catalogs).map(([name,feed])=>[
    name,{jobs:feed.jobs.filter(verifiedJobURL).length,sources:feed.sources},
  ])),
},null,2));
