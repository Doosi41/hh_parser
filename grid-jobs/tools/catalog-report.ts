import { experienceLevels, jobCountries, jobExperience, kyrgyzstanEligibility, verifiedJobURL, type Feed } from '../types.ts';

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
console.log(JSON.stringify({
  total:jobs.length,levels,countries,eligibility,
  industries,
  catalogs:Object.fromEntries(Object.entries(catalogs).map(([name,feed])=>[
    name,{jobs:feed.jobs.filter(verifiedJobURL).length,sources:feed.sources},
  ])),
},null,2));
