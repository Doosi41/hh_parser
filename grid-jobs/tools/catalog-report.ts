import { experienceLevels, jobCountries, jobExperience, kyrgyzstanEligibility, verifiedJobURL, type Feed } from '../types.ts';

const response = await fetch('http://127.0.0.1:4189/api/jobs',{signal:AbortSignal.timeout(30_000)});
if (!response.ok) throw new Error(`GRIDJOBS returned HTTP ${response.status}`);
const feed = await response.json() as Feed;
const jobs = feed.jobs.filter(verifiedJobURL);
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
console.log(JSON.stringify({total:jobs.length,levels,countries,eligibility,sources:feed.sources},null,2));
