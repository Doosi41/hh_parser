import { collectEmployers, employers, isBlacklistedEmployer, type Employer } from './resolver/employers.ts';
import { atsRef } from './resolver/ats.ts';
import { deduplicate } from './resolver/dedupe.ts';
import { jobCountries, type Feed, type Job } from './types.ts';
import { racingEmployment, racingWork } from './motorsport.ts';

const industryEmployers = employers.filter((employer:Employer) => !isBlacklistedEmployer(employer.name));

const extraIndustryPatterns: [string,RegExp][] = [
  ['HPC',/\b(?:hpc|high performance computing|supercomput|cluster|mpi|slurm)\b/i],
  ['Supercomputers & Clusters',/\b(?:supercomput|cluster|scheduler|slurm|openmpi)\b/i],
  ['Maritime Technology',/\b(?:maritime|ship|shipping|vessel|marine|port)\b/i],
  ['Sports Technology',/\b(?:sports tech|motorsport|race engineer|performance data)\b/i],
  ['Industrial Cybersecurity',/\b(?:industrial cyber|ot security|ics|scada|operational technology)\b/i],
  ['Internet Infrastructure',/\b(?:cdn|dns|internet exchange|internet infrastructure|network protocol|bgp|routing)\b/i],
  ['Developer Infrastructure',/\b(?:developer platform|developer tools|compiler|debugger|build system|ci\/cd)\b/i],
  ['Embedded & Firmware',/\b(?:embedded|firmware|microcontroller|rtos|bare metal)\b/i],
  ['Storage Systems',/\b(?:storage|distributed file|filesystem|object storage|ssd)\b/i],
  ['Distributed Systems',/\b(?:distributed systems?|consensus|replication|kafka|microservices)\b/i],
  ['Satellite Communications',/\b(?:satellite|satcom|ground station|gnss)\b/i],
  ['Geospatial',/\b(?:geospatial|gis|mapping|navigation|lidar|cartography)\b/i],
  ['Computer Vision',/\b(?:computer vision|image recognition|opencv|perception|lidar)\b/i],
  ['Digital Twins',/\b(?:digital twin|simulation|model-based systems)\b/i],
  ['Autonomous Civil Transport',/\b(?:autonomous|self-driving|adas|unmanned|drone)\b/i],
  ['IoT & Edge Computing',/\b(?:iot|internet of things|edge computing|sensor network)\b/i],
  ['Quantum Computing',/\b(?:quantum|qubit|quantum systems)\b/i],
  ['Computer Architecture',/\b(?:cpu architecture|asic|fpga|gpu|silicon|rtl|chip)\b/i],
  ['Reverse Engineering',/\b(?:reverse engineering|binary analysis|malware analysis)\b/i],
  ['Digital Forensics',/\b(?:digital forensics|forensic|incident response)\b/i],
  ['Scientific Software',/\b(?:scientific software|research software|scientific computing|physics|laboratory)\b/i],
];

export function jobIndustries(job:Job, employer:Employer) {
  const value = [job.title,...job.tags].join(' ');
  // Employer-level tags describe the company, not every vacancy. Attribute the
  // primary company sector plus role/technology terms actually present on the job.
  const result = new Set<string>(employer.industries?.slice(0,1) ?? []);
  for (const [name,pattern] of extraIndustryPatterns) if (pattern.test(value)) result.add(name);
  if (/software|developer|programmer|full.stack|back.end|front.end/i.test(job.title)) result.add('Software Engineering');
  if (/cyber|security|infosec|pentest/i.test(job.title)) result.add('Cybersecurity');
  if (/cloud|kubernetes|platform|devops|reliability|sre/i.test(job.title)) result.add('Cloud & DevOps');
  if (/data|machine learning|artificial intelligence|\bai\b|analytics/i.test(job.title)) result.add('Data & AI');
  if (/embedded|firmware|electronics/i.test(job.title)) result.add('Embedded Systems');
  if (!result.size) result.add('Technology');
  return [...result].slice(0,8);
}

export async function getIndustryFeed(): Promise<Feed> {
  const results = await collectEmployers(industryEmployers,false);
  const jobs = deduplicate(results.flatMap(({jobs,employer})=>jobs
    .filter(job => !isBlacklistedEmployer(job.company))
    .map((job):Job=>({
      ...job,catalog:'industry' as const,motorsport:{
        categories:jobIndustries(job,employer),
        country:jobCountries(job.location)[0] ?? employer.country ?? 'Global',
        work:racingWork(job.location,''),
        employment:racingEmployment(job.title,job.tags),
      },
    }))));
  const industries: Record<string,number> = {};
  for (const job of jobs) for (const category of job.motorsport?.categories ?? []) {
    industries[category] = (industries[category] ?? 0) + 1;
  }
  return {jobs,industries,sources:results.map(({employer,status,collected,jobs:records})=>({
    name:employer.name,careers:employer.careers,status,collected,verified:records.length,
    published:jobs.filter(job=>job.company === employer.name).length,
    industries:employer.industries?.length ? employer.industries : ['Technology'],
    provider:employer.board ? atsRef(employer.board)?.provider : 'Official careers page',
  }))};
}
