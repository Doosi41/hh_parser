import {portalCandidates,portals} from './portals.ts';
import { applicationURL, candidateWorkEligibility, experienceRequirement, extractSkills, isTechJob, jobExperience, kyrgyzstanEligibility, reviewEligibility, type Job, type Feed } from '../types.ts';
import { atsCandidates, atsRef, type Candidate } from './ats.ts';
import { headPublic } from './http.ts';
import { parsedJobs, readAllowed, readATS } from './index.ts';
import { careerCandidates, type CareerSource } from './careers.ts';
import { companyKey, normalized, jobExcerpt } from './text.ts';

export interface Employer extends CareerSource {
  board?: string;
  includeDescriptions?:boolean;
  regions?:string[];
  industries?:string[];
  aliases?:string[];
}

export const employers: Employer[] = [
  {name:'Amazon',careers:'https://www.amazon.jobs/',industries:['Technology']},
  {name:'Microsoft',careers:'https://apply.careers.microsoft.com/careers',industries:['Software Engineering']},
  {name:'Duolingo',includeDescriptions:true,careers:'https://careers.duolingo.com/',board:'https://job-boards.greenhouse.io/duolingo',industries:['Education']},
  {name:'Asana',includeDescriptions:true,careers:'https://asana.com/jobs',board:'https://job-boards.greenhouse.io/asana',industries:['Software Engineering']},
  {name:'Airbnb',includeDescriptions:true,careers:'https://careers.airbnb.com/',board:'https://job-boards.greenhouse.io/airbnb',industries:['Travel']},
  {name:'Okta',includeDescriptions:true,careers:'https://www.okta.com/company/careers/',board:'https://job-boards.greenhouse.io/okta',industries:['Cybersecurity']},
  {name:'O! (Nur Telecom)',careers:'https://o.kg/ru/o-kompanii/job/professional/',country:'Kyrgyzstan',adapter:'telecom',aliases:['НУР Телеком'],industries:['Telecommunications','Internet Infrastructure','Data Platforms']},
  {name:'Beeline',careers:'https://beeline.kg/ru/jobs',country:'Kyrgyzstan',adapter:'beeline',aliases:['Скай Мобайл'],industries:['Telecommunications','Internet Infrastructure','Cybersecurity']},
  {name:'EPAM Systems',careers:'https://careers.epam.com/en/jobs/kyrgyzstan',sitemap:'https://careers.epam.com/sitemap.xml.gz',
    priorityPostingIds:['blt3f66b464fd2d8d84','blt9f57de402c3c425e'],country:'Kyrgyzstan',adapter:'epam',aliases:['EPAM','EPAM Systems, Inc.'],industries:['Developer Infrastructure','Cloud Computing','Cybersecurity','Data & AI']},
  {name:'Reviro',careers:'https://www.reviro.io/careers',country:'Kyrgyzstan',adapter:'reviro',aliases:['Ревиро Текнолоджис'],industries:['Software Engineering','Developer Infrastructure','Cloud Computing']},
  {name:'MDigital',careers:'https://mdigital.kg/career',country:'Kyrgyzstan',aliases:['МДижитал'],industries:['Software Engineering','Digital Services','Telecommunications']},
  {name:'Uzum',careers:'https://people.uzum.com/career/ru/vacancies',country:'Uzbekistan',adapter:'uzum',industries:['E-commerce','Logistics','Cloud Computing','Data & AI']},
  {name:'inDrive',careers:'https://careers.indrive.com/vacancies/',board:'https://indrive.pinpointhq.com/',
    regions:['Kyrgyzstan','Kazakhstan','Uzbekistan'],industries:['Mobility Technology','Geospatial','Distributed Systems','Data & AI']},
  {name:'Wikimedia Foundation',careers:'https://wikimediafoundation.org/about/jobs/',board:'https://job-boards.greenhouse.io/wikimedia',includeDescriptions:true,industries:['Open Source','Developer Infrastructure','Internet Infrastructure']},
  {name:'MEMX',careers:'https://memx.com/careers/',board:'https://job-boards.greenhouse.io/memx',includeDescriptions:true,industries:['Computer Architecture','Semiconductors','Storage Systems','HPC']},
  {name:'GitLab', careers:'https://about.gitlab.com/jobs/', board:'https://job-boards.greenhouse.io/gitlab',industries:['Developer Infrastructure','Open Source','Cloud Computing','Cybersecurity']},
  {name:'Sysdig', careers:'https://sysdig.com/careers/', board:'https://jobs.lever.co/sysdig',industries:['Cybersecurity','Cloud Computing','Containers','Developer Infrastructure']},
  {name:'Supabase', careers:'https://supabase.com/careers', board:'https://jobs.ashbyhq.com/supabase',industries:['Cloud Computing','Developer Infrastructure','Open Source','Data Platforms']},
  {name:'Linear', careers:'https://linear.app/careers', board:'https://jobs.ashbyhq.com/linear',industries:['Developer Infrastructure','SaaS','Open Source']},
  {name:'Devoteam', careers:'https://www.devoteam.com/careers/', board:'https://jobs.smartrecruiters.com/Devoteam',industries:['IT Consulting','Cloud Computing','Cybersecurity','Data & AI']},
  {name:'Mad Devs', careers:'https://maddevs.io/careers/', country:'Kyrgyzstan', aliases:['Mad Devs LLC'],industries:['Software Engineering','Cloud Computing','Data & AI']},
  {name:'Canonical',careers:'https://canonical.com/careers',board:'https://job-boards.greenhouse.io/canonical',industries:['Linux Kernel','Operating Systems','Open Source','Cloud Computing','Embedded Systems','Virtualization']},
  {name:'Cloudflare',careers:'https://www.cloudflare.com/careers/',board:'https://jobs.lever.co/cloudflare',industries:['Internet Infrastructure','CDN','DNS','Cybersecurity','Edge Computing','Developer Infrastructure']},
  {name:'Datadog',careers:'https://careers.datadoghq.com/',board:'https://job-boards.greenhouse.io/datadog',industries:['Observability','Developer Infrastructure','Cloud Computing','Cybersecurity']},
  {name:'Elastic',careers:'https://www.elastic.co/about/careers',board:'https://jobs.lever.co/elastic',industries:['Search','Distributed Systems','Data Platforms','Cybersecurity','Open Source']},
  {name:'Red Hat',careers:'https://www.redhat.com/en/jobs',board:'https://job-boards.greenhouse.io/redhat',industries:['Linux','Open Source','Operating Systems','Cloud Computing','Virtualization','Embedded Systems']},
  {name:'SUSE',careers:'https://jobs.suse.com/',board:'https://jobs.smartrecruiters.com/SUSE',industries:['Linux','Operating Systems','Cloud Computing','Open Source','Virtualization']},
  {name:'NVIDIA',careers:'https://www.nvidia.com/en-us/about-nvidia/careers/',board:'https://nvidia.wd5.myworkdayjobs.com/NVIDIAExternalCareerSite',industries:['HPC','Semiconductors','Computer Architecture','Computer Vision','Automotive','Robotics','Data Centers','Quantum Computing']},
  {name:'AMD',careers:'https://careers.amd.com/',board:'https://boards.greenhouse.io/amd',industries:['Semiconductors','Computer Architecture','HPC','AI','Gaming','Embedded Systems']},
  {name:'CERN',careers:'https://careers.cern/',board:'https://jobs.smartrecruiters.com/CERN',industries:['HPC','Scientific Computing','Particle Physics','Scientific Software','Accelerators','Data Engineering']},
  {name:'National Instruments',careers:'https://www.ni.com/en/about-ni/careers.html',board:'https://jobs.smartrecruiters.com/NationalInstruments',industries:['Industrial Automation','Test & Measurement','IoT','Embedded Systems','Semiconductors']},
  {name:'Siemens',careers:'https://jobs.siemens.com/',board:'https://jobs.smartrecruiters.com/Siemens',industries:['Industrial Automation','OT / ICS Security','Manufacturing','Energy','Rail','Embedded Systems','Digital Twins']},
  {name:'Bosch',careers:'https://www.bosch-career.com/',board:'https://jobs.smartrecruiters.com/Bosch',industries:['Automotive','Industrial Automation','IoT','Embedded Systems','Cybersecurity','Robotics']},
  {name:'Schneider Electric',careers:'https://jobs.se.com/',board:'https://jobs.smartrecruiters.com/SchneiderElectric',industries:['Energy','Industrial Automation','OT / ICS Security','Data Centers','IoT','Grid Systems']},
  {name:'ABB',careers:'https://global.abb/group/en/careers',board:'https://jobs.smartrecruiters.com/ABB',industries:['Industrial Automation','Robotics','Energy','OT / ICS Security','Semiconductors','Rail']},
  {name:'Mercedes-Benz',careers:'https://jobs.mercedes-benz.com/',board:'https://jobs.smartrecruiters.com/MercedesBenz',industries:['Automotive','Embedded Systems','Computer Vision','Digital Twins','Cybersecurity','Cloud Computing']},
  {name:'Volvo Group',careers:'https://jobs.volvogroup.com/',board:'https://jobs.smartrecruiters.com/VolvoGroup',industries:['Commercial Vehicles','Automotive','IoT','Embedded Systems','Autonomous Transport','Industrial Automation']},
  {name:'Scania',careers:'https://www.scania.com/group/en/home/careers.html',board:'https://jobs.smartrecruiters.com/Scania',industries:['Commercial Vehicles','Automotive','Electrification','Autonomous Transport','IoT','Embedded Systems']},
  {name:'Airbus',careers:'https://www.airbus.com/en/careers',board:'https://jobs.smartrecruiters.com/Airbus',industries:['Civil Aviation','Space','Embedded Systems','Cybersecurity','HPC','Digital Twins','Satellite Systems']},
  {name:'SITA',careers:'https://www.sita.aero/careers/',board:'https://jobs.smartrecruiters.com/SITA',industries:['Airports','Civil Aviation','Telecommunications','Cybersecurity','Data Platforms','IoT']},
  {name:'Deutsche Bahn',careers:'https://karriere.deutschebahn.com/',board:'https://jobs.smartrecruiters.com/DeutscheBahn',industries:['Rail','Telecommunications','Cybersecurity','IoT','Digital Twins','Industrial Automation']},
  {name:'Maersk',careers:'https://www.maersk.com/careers',board:'https://jobs.smartrecruiters.com/Maersk',industries:['Maritime Technology','Logistics','Shipping','IoT','Cybersecurity','Data Platforms']},
  {name:'Kuehne+Nagel',careers:'https://careers.kuehne-nagel.com/',board:'https://jobs.smartrecruiters.com/KuehneNagel',industries:['Logistics','Supply Chain','IoT','Geospatial','Data Platforms','Cybersecurity']},
  {name:'Cognizant',careers:'https://careers.cognizant.com/',board:'https://careers.cognizant.com/global/en/search-results',industries:['IT Consulting','Cloud Computing','Cybersecurity','Data & AI','Automotive','Healthcare']},
  {name:'Thales',careers:'https://www.thalesgroup.com/en/careers',board:'https://jobs.smartrecruiters.com/Thales',industries:['Cybersecurity','Civil Aviation','Space','Satellite Communications','OT / ICS Security','Digital Forensics']},
  {name:'QinetiQ',careers:'https://careers.qinetiq.com/',board:'https://jobs.smartrecruiters.com/QinetiQ',industries:['Cybersecurity','Autonomous Systems','Sensors','Digital Forensics','HPC','Geospatial']},
  // Official public ATS boards confirmed by a live response from the corresponding vendor API.
  {name:'Mozilla',careers:'https://job-boards.greenhouse.io/mozilla',board:'https://job-boards.greenhouse.io/mozilla',industries:['Open Source','Internet Infrastructure','Developer Infrastructure','Privacy & Security']},
  {name:'Figma',careers:'https://job-boards.greenhouse.io/figma',board:'https://job-boards.greenhouse.io/figma',industries:['Developer Infrastructure','Computer Vision','Design Technology']},
  {name:'Anthropic',careers:'https://job-boards.greenhouse.io/anthropic',board:'https://job-boards.greenhouse.io/anthropic',industries:['Artificial Intelligence','Distributed Systems','Developer Infrastructure','HPC']},
  {name:'CoreWeave',careers:'https://job-boards.greenhouse.io/coreweave',board:'https://job-boards.greenhouse.io/coreweave',industries:['HPC','Cloud Computing','Data Centers','GPU Computing','Distributed Systems']},
  {name:'Scale AI',careers:'https://job-boards.greenhouse.io/scaleai',board:'https://job-boards.greenhouse.io/scaleai',industries:['Artificial Intelligence','Data Platforms','Autonomous Transport','Computer Vision']},
  {name:'Cockroach Labs',careers:'https://job-boards.greenhouse.io/cockroachlabs',board:'https://job-boards.greenhouse.io/cockroachlabs',industries:['Distributed Systems','Storage Systems','Databases','Open Source']},
  {name:'MongoDB',careers:'https://job-boards.greenhouse.io/mongodb',board:'https://job-boards.greenhouse.io/mongodb',industries:['Distributed Systems','Storage Systems','Databases','Open Source']},
  {name:'Vercel',careers:'https://job-boards.greenhouse.io/vercel',board:'https://job-boards.greenhouse.io/vercel',industries:['Developer Infrastructure','Internet Infrastructure','Cloud Computing','Open Source']},
  {name:'Netlify',careers:'https://job-boards.greenhouse.io/netlify',board:'https://job-boards.greenhouse.io/netlify',industries:['Developer Infrastructure','Internet Infrastructure','Cloud Computing','Open Source']},
  {name:'Fastly',careers:'https://job-boards.greenhouse.io/fastly',board:'https://job-boards.greenhouse.io/fastly',industries:['CDN','Internet Infrastructure','Cybersecurity','Edge Computing']},
  {name:'Tailscale',careers:'https://job-boards.greenhouse.io/tailscale',board:'https://job-boards.greenhouse.io/tailscale',industries:['VPN','Internet Infrastructure','Networking','Cybersecurity']},
  {name:'Proton',careers:'https://job-boards.greenhouse.io/proton',board:'https://job-boards.greenhouse.io/proton',industries:['Privacy & Security','VPN','Internet Infrastructure','Open Source']},
  {name:'Brave',careers:'https://job-boards.greenhouse.io/brave',board:'https://job-boards.greenhouse.io/brave',industries:['Browsers','Internet Infrastructure','Privacy & Security','Open Source']},
  {name:'SpaceX',careers:'https://job-boards.greenhouse.io/spacex',board:'https://job-boards.greenhouse.io/spacex',industries:['Civil Space','Satellite Communications','Embedded Systems','Computer Vision','HPC']},
  {name:'Epic Games',careers:'https://job-boards.greenhouse.io/epicgames',board:'https://job-boards.greenhouse.io/epicgames',industries:['Gaming','Computer Graphics','Developer Infrastructure','Distributed Systems']},
  {name:'Riot Games',careers:'https://job-boards.greenhouse.io/riotgames',board:'https://job-boards.greenhouse.io/riotgames',industries:['Gaming','Distributed Systems','Developer Infrastructure','Cybersecurity']},
  {name:'Roblox',careers:'https://job-boards.greenhouse.io/roblox',board:'https://job-boards.greenhouse.io/roblox',industries:['Gaming','Distributed Systems','Computer Graphics','Developer Infrastructure']},
  {name:'OpenAI',careers:'https://jobs.ashbyhq.com/openai',board:'https://jobs.ashbyhq.com/openai',industries:['Artificial Intelligence','HPC','Developer Infrastructure','Cybersecurity']},
  {name:'Crusoe',careers:'https://jobs.ashbyhq.com/crusoe',board:'https://jobs.ashbyhq.com/crusoe',industries:['HPC','Cloud Computing','Data Centers','Energy','Climate Technology']},
  {name:'Render',careers:'https://jobs.ashbyhq.com/render',board:'https://jobs.ashbyhq.com/render',industries:['Developer Infrastructure','Cloud Computing','Distributed Systems']},
  {name:'Sentry',careers:'https://jobs.ashbyhq.com/sentry',board:'https://jobs.ashbyhq.com/sentry',industries:['Developer Infrastructure','Open Source','Observability','Cybersecurity']},
  {name:'Modal',careers:'https://jobs.ashbyhq.com/modal',board:'https://jobs.ashbyhq.com/modal',industries:['HPC','Cloud Computing','Distributed Systems','Artificial Intelligence']},
  {name:'Replit',careers:'https://jobs.ashbyhq.com/replit',board:'https://jobs.ashbyhq.com/replit',industries:['Developer Infrastructure','Compilers','Cloud Computing','Open Source']},
  {name:'Perplexity',careers:'https://jobs.ashbyhq.com/perplexity',board:'https://jobs.ashbyhq.com/perplexity',industries:['Artificial Intelligence','Search','Distributed Systems']},
  {name:'Cohere',careers:'https://jobs.ashbyhq.com/cohere',board:'https://jobs.ashbyhq.com/cohere',industries:['Artificial Intelligence','HPC','Developer Infrastructure']},
  {name:'Runway',careers:'https://jobs.ashbyhq.com/runway',board:'https://jobs.ashbyhq.com/runway',industries:['Computer Vision','Artificial Intelligence','Computer Graphics']},
  {name:'ElevenLabs',careers:'https://jobs.ashbyhq.com/elevenlabs',board:'https://jobs.ashbyhq.com/elevenlabs',industries:['Artificial Intelligence','Distributed Systems','Developer Infrastructure']},
  {name:'Resend',careers:'https://jobs.ashbyhq.com/resend',board:'https://jobs.ashbyhq.com/resend',industries:['Developer Infrastructure','Internet Infrastructure','Distributed Systems']},
  {name:'Clerk',careers:'https://jobs.ashbyhq.com/clerk',board:'https://jobs.ashbyhq.com/clerk',industries:['Developer Infrastructure','Cybersecurity','Identity Infrastructure']},
  {name:'Neon',careers:'https://jobs.ashbyhq.com/neon',board:'https://jobs.ashbyhq.com/neon',industries:['Databases','Storage Systems','Developer Infrastructure','Open Source']},
  {name:'Railway',careers:'https://jobs.ashbyhq.com/railway',board:'https://jobs.ashbyhq.com/railway',industries:['Developer Infrastructure','Cloud Computing','Data Centers']},
  {name:'Temporal Technologies',careers:'https://jobs.ashbyhq.com/temporal',board:'https://jobs.ashbyhq.com/temporal',industries:['Distributed Systems','Developer Infrastructure','Open Source']},
  {name:'MotherDuck',careers:'https://jobs.ashbyhq.com/motherduck',board:'https://jobs.ashbyhq.com/motherduck',industries:['HPC','Databases','Data Platforms','Distributed Systems']},
  {name:'Grafana Labs',careers:'https://job-boards.greenhouse.io/grafanalabs',board:'https://job-boards.greenhouse.io/grafanalabs',industries:['Developer Infrastructure','Observability','Open Source','Distributed Systems']},
  {name:'Dragos',careers:'https://job-boards.greenhouse.io/dragos',board:'https://job-boards.greenhouse.io/dragos',industries:['Industrial Cybersecurity','OT / ICS Security','Energy','Critical Infrastructure']},
  {name:'Nozomi Networks',careers:'https://job-boards.greenhouse.io/nozominetworks',board:'https://job-boards.greenhouse.io/nozominetworks',industries:['Industrial Cybersecurity','OT / ICS Security','IoT','Critical Infrastructure']},
  {name:'Planet Labs',careers:'https://job-boards.greenhouse.io/planetlabs',board:'https://job-boards.greenhouse.io/planetlabs',aliases:['Planet'],industries:['Civil Space','Satellite Communications','Geospatial','Climate Technology']},
  {name:'LaunchDarkly',careers:'https://job-boards.greenhouse.io/launchdarkly',board:'https://job-boards.greenhouse.io/launchdarkly',industries:['Developer Infrastructure','Distributed Systems','Cloud Computing']},
  {name:'CircleCI',careers:'https://job-boards.greenhouse.io/circleci',board:'https://job-boards.greenhouse.io/circleci',industries:['Developer Infrastructure','Open Source','Cloud Computing']},
  {name:'Buildkite',careers:'https://job-boards.greenhouse.io/buildkite',board:'https://job-boards.greenhouse.io/buildkite',industries:['Developer Infrastructure','HPC','Cloud Computing']},
  {name:'Discord',careers:'https://job-boards.greenhouse.io/discord',board:'https://job-boards.greenhouse.io/discord',industries:['Gaming','Distributed Systems','Internet Infrastructure','Developer Infrastructure']},
  {name:'Twitch',careers:'https://job-boards.greenhouse.io/twitch',board:'https://job-boards.greenhouse.io/twitch',industries:['Gaming','Distributed Systems','Cloud Computing','Internet Infrastructure']},
  {name:'Reddit',careers:'https://job-boards.greenhouse.io/reddit',board:'https://job-boards.greenhouse.io/reddit',industries:['Internet Infrastructure','Distributed Systems','Data Platforms','Developer Infrastructure']},
  {name:'Pinterest',careers:'https://job-boards.greenhouse.io/pinterest',board:'https://job-boards.greenhouse.io/pinterest',industries:['Computer Vision','Distributed Systems','Data Platforms','Developer Infrastructure']},
  {name:'Waymo',careers:'https://job-boards.greenhouse.io/waymo',board:'https://job-boards.greenhouse.io/waymo',industries:['Autonomous Civil Transport','Computer Vision','Robotics','Embedded Systems']},
  {name:'Rocket Lab',careers:'https://job-boards.greenhouse.io/rocketlab',board:'https://job-boards.greenhouse.io/rocketlab',industries:['Civil Space','Satellite Communications','Embedded Systems','HPC']},
  {name:'Lucid Motors',careers:'https://job-boards.greenhouse.io/lucidmotors',board:'https://job-boards.greenhouse.io/lucidmotors',industries:['Automotive','Embedded Systems','Computer Vision','Robotics']},
  {name:'Redwood Materials',careers:'https://job-boards.greenhouse.io/redwoodmaterials',board:'https://job-boards.greenhouse.io/redwoodmaterials',industries:['Energy','Industrial Automation','Robotics','Data Platforms']},
  {name:'IonQ',careers:'https://job-boards.greenhouse.io/ionq',board:'https://job-boards.greenhouse.io/ionq',industries:['Quantum Computing','Computer Architecture','Scientific Software']},
  {name:'PsiQuantum',careers:'https://job-boards.greenhouse.io/psiquantum',board:'https://job-boards.greenhouse.io/psiquantum',industries:['Quantum Computing','Computer Architecture','Scientific Software']},
  {name:'Tenstorrent',careers:'https://job-boards.greenhouse.io/tenstorrent',board:'https://job-boards.greenhouse.io/tenstorrent',industries:['Semiconductors','Computer Architecture','HPC','Embedded Systems']},
  {name:'Pure Storage',careers:'https://job-boards.greenhouse.io/purestorage',board:'https://job-boards.greenhouse.io/purestorage',industries:['Storage Systems','Distributed Systems','Data Centers','Computer Hardware']},
  {name:'Databricks',careers:'https://job-boards.greenhouse.io/databricks',board:'https://job-boards.greenhouse.io/databricks',industries:['HPC','Data Platforms','Distributed Systems','Open Source']},
  {name:'Twilio',careers:'https://job-boards.greenhouse.io/twilio',board:'https://job-boards.greenhouse.io/twilio',industries:['Telecommunications','Internet Infrastructure','Distributed Systems','Developer Infrastructure']},
  {name:'Runpod',careers:'https://jobs.ashbyhq.com/runpod',board:'https://jobs.ashbyhq.com/runpod',industries:['HPC','GPU Computing','Cloud Computing','Data Centers']},
  {name:'Lambda',careers:'https://jobs.ashbyhq.com/lambda',board:'https://jobs.ashbyhq.com/lambda',industries:['HPC','GPU Computing','Cloud Computing','Data Centers']},
  {name:'Vast.ai',careers:'https://jobs.ashbyhq.com/vastai',board:'https://jobs.ashbyhq.com/vastai',industries:['HPC','GPU Computing','Cloud Computing','Distributed Systems']},
  {name:'Fireworks AI',careers:'https://jobs.ashbyhq.com/fireworks',board:'https://jobs.ashbyhq.com/fireworks',industries:['Artificial Intelligence','HPC','Developer Infrastructure']},
  {name:'Baseten',careers:'https://jobs.ashbyhq.com/baseten',board:'https://jobs.ashbyhq.com/baseten',industries:['Artificial Intelligence','HPC','Developer Infrastructure']},
  {name:'Weaviate',careers:'https://jobs.ashbyhq.com/weaviate',board:'https://jobs.ashbyhq.com/weaviate',industries:['Databases','Distributed Systems','Open Source','Artificial Intelligence']},
  {name:'Pinecone',careers:'https://jobs.ashbyhq.com/pinecone',board:'https://jobs.ashbyhq.com/pinecone',industries:['Databases','Distributed Systems','Data Platforms','Artificial Intelligence']},
  {name:'ClickHouse',careers:'https://jobs.ashbyhq.com/clickhouse',board:'https://jobs.ashbyhq.com/clickhouse',industries:['Databases','Distributed Systems','Data Platforms','Open Source']},
  {name:'Airbyte',careers:'https://jobs.ashbyhq.com/airbyte',board:'https://jobs.ashbyhq.com/airbyte',industries:['Data Platforms','Developer Infrastructure','Open Source','Distributed Systems']},
  {name:'Inngest',careers:'https://jobs.ashbyhq.com/inngest',board:'https://jobs.ashbyhq.com/inngest',industries:['Developer Infrastructure','Distributed Systems','Open Source']},
  {name:'Trigger.dev',careers:'https://jobs.ashbyhq.com/triggerdev',board:'https://jobs.ashbyhq.com/triggerdev',industries:['Developer Infrastructure','Distributed Systems','Open Source']},
  {name:'Deepgram',careers:'https://jobs.ashbyhq.com/deepgram',board:'https://jobs.ashbyhq.com/deepgram',industries:['Artificial Intelligence','Computer Vision','Developer Infrastructure']},
  {name:'Cartesia',careers:'https://jobs.ashbyhq.com/cartesia',board:'https://jobs.ashbyhq.com/cartesia',industries:['Artificial Intelligence','HPC','Developer Infrastructure']},
  {name:'Cerebras Systems',careers:'https://jobs.ashbyhq.com/cerebras',board:'https://jobs.ashbyhq.com/cerebras',industries:['HPC','Semiconductors','Computer Architecture','Artificial Intelligence']},
  {name:'Skydio',careers:'https://jobs.ashbyhq.com/skydio',board:'https://jobs.ashbyhq.com/skydio',industries:['Autonomous Civil Transport','Robotics','Computer Vision','Embedded Systems']},
];

const bannedEmployers = [
  'bakai bank','mbank','kaspi','kolesa','krisha','коммерческий банк',
  'банк компаньон','demirbank','banking','bank','banco','banque','banca','credit union','credit institution','microfinance',
  'mortgage','payday loan','lending','loan company','music','music streaming','record label','recording label','recording company','cinema','film studio','movie studio',
  'spotify','soundcloud','deezer','tidal','universal music','sony music','warner music','apple music',
  'casino','gambling','igaming','sportsbook','bookmaker','betting','wagering','казино','букмекер','азартные игры',
  'банк','микрофинанс','ипотек','кредит','музык','звукозапис','киностуд'
];

export function isBlacklistedEmployer(value:string): boolean {
  const normalizedName = value.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
  const words = new Set(normalizedName.split(/\s+/));
  return bannedEmployers.some(term => term.includes(' ') ? normalizedName.includes(term) : words.has(term));
}

export function isBlockedEmployer(employer:Employer):boolean {
  let domain='';
  try { domain=new URL(employer.careers).hostname; } catch {}
  return [employer.name,...employer.aliases ?? [],domain].some(isBlacklistedEmployer);
}

const sameOrigin = (a:URL,b:URL) => a.origin === b.origin;
const ttl = 15 * 60_000;
const staleLimit = 60 * 60_000;
const cache = new Map<string,{jobs:Job[]; collected:number; freshUntil:number; staleUntil:number}>();
const retries = new Map<string,number>();
const pending = new Map<string,Promise<EmployerFeed>>();
type EmployerFeed = {jobs:Job[]; status:Feed['sources'][number]['status']; collected:number; reason?:string};

async function verify(employer:Employer, candidate:Candidate, signal:AbortSignal): Promise<Job | undefined> {
  if (isBlockedEmployer(employer) || isBlacklistedEmployer(candidate.company) ||
      /\b(?:casino|gambling|igaming|sportsbook|betting|bookmaker|record label|music streaming|film studio)\b/i.test(candidate.title)) return;
  const url = applicationURL('Employer',candidate.original);
  if (!url || url.pathname === '/') return;
  const ref = atsRef(url.href);
  let directApply: string | null = null;
  if (employer.board) {
    const board = atsRef(employer.board);
    const expectedNames = [employer.name,...employer.aliases ?? []].map(companyKey);
    if (candidate.companyConfirmed && !expectedNames.includes(companyKey(candidate.company))) return;
    if (ref ? (!ref.id || ref.provider !== board?.provider || ref.region !== board.region ||
        ref.board.toLowerCase() !== board.board.toLowerCase()) :
        !candidate.companyConfirmed || !expectedNames.includes(companyKey(candidate.company))) return;
    // ATS API responses only contain active public postings. Their documented per-job
    // URL is the authoritative direct listing, so an extra HEAD request per card would
    // multiply traffic without adding stronger evidence. Keep HTML-only sources on the
    // live page check below.
    if (ref?.provider === 'Pinpoint') {
      if (!ref.id) return;
      try {
        const page = await readAllowed(url.href,signal);
        if (!parsedJobs(page.body,page.url).some(job =>
          companyKey(job.company) === companyKey(employer.name) && normalized(job.title) === normalized(candidate.title))) return;
        const final = atsRef(page.url.href);
        if (page.status < 200 || page.status >= 300 || !final || final.id !== ref.id || final.board.toLowerCase() !== ref.board.toLowerCase()) return;
      } catch { return; }
    }
    if (ref && candidate.apply && candidate.apply !== url.href) {
      const apply = applicationURL('Employer',candidate.apply);
      const applyRef = apply && atsRef(apply.href);
      if (apply && applyRef && applyRef.id === ref.id && apply.origin === url.origin && applyRef.board.toLowerCase() === ref.board.toLowerCase()) {
        directApply = apply.href;
      }
    }
  } else {
    try {
      const page = await headPublic(url.href,signal,sameOrigin);
      if (page.status < 200 || page.status >= 300 || page.url.origin !== url.origin ||
          page.url.pathname.replace(/\/$/,'') !== url.pathname.replace(/\/$/,'')) return;
    } catch { return; }
  }
  const location = [candidate.remote && !/\bremote\b/i.test(candidate.location) ? 'Remote' : '',candidate.location,
    employer.country && !candidate.location.toLowerCase().includes(employer.country.toLowerCase()) ? employer.country : ''].filter(Boolean).join(' · ');
  const locationEligibility = kyrgyzstanEligibility(location,candidate.description);
  const workEligibility = candidateWorkEligibility(candidate.description) === 'restricted' ? 'restricted' :
    locationEligibility === 'eligible' || candidateWorkEligibility(candidate.description) === 'eligible' ? 'eligible' : 'unknown';
  if (workEligibility === 'restricted' || locationEligibility === 'restricted') return;
  const boardId = url.searchParams.get('gh_jid');
  const postingId = ref?.id ?? (boardId && boardId===candidate.ats?.id ? boardId : url.pathname.replace(/\/$/,''));
  const date = Date.parse(candidate.date ?? '');
  return {
    id:`employer:${companyKey(employer.name)}:${postingId}`,
    source:'Employer', kyrgyzstan_eligibility:locationEligibility,candidate_work_eligibility:workEligibility,
    eligibility_review:reviewEligibility(candidate.description),
    experience_requirement:experienceRequirement({title:candidate.title,tags:candidate.tags ?? []},candidate.description),
    excerpt:jobExcerpt(candidate.description),
    skills_mentioned:extractSkills(candidate.title,candidate.tags ?? [],candidate.description),
    title:candidate.title, company:employer.name, location, tags:candidate.tags ?? [],
    salary:'', date:Number.isFinite(date) ? new Date(date).toISOString() : '', url:url.href, source_url:url.href,
    company_url:employer.careers, original_url:url.href, direct_apply_url:directApply,
    ats_provider:ref?.provider ?? atsRef(employer.board ?? '')?.provider ?? null,
    resolution_status:'verified', is_verified:true, verified_at:new Date().toISOString(),
  };
}

export async function fetchEmployer(employer:Employer, includeAll = false): Promise<EmployerFeed> {
  const signal = AbortSignal.timeout(14_000);
  const board = employer.board ? atsRef(employer.board) : undefined;
  const loadBoard=(summary:boolean)=>atsCandidates(board!,async url=>JSON.parse((await readATS(url,signal)).body),{summary});
  let candidates:Candidate[];
  if(Object.hasOwn(portals,employer.name)) candidates=await portalCandidates(employer.name as keyof typeof portals,signal);
  else if(!board) candidates=await careerCandidates(employer,signal,includeAll);
  else if(employer.includeDescriptions){
    try { candidates=await loadBoard(false); }
    catch(error){
      if(!(error instanceof Error) || !error.message.includes('Response too large'))throw error;
      candidates=await loadBoard(true);
    }
  }else candidates=await loadBoard(true);
  const priority = (row:Candidate) => {
    const levels = jobExperience({title:row.title,tags:row.tags ?? []});
    return Number(kyrgyzstanEligibility(row.location,row.description) === 'eligible') * 2 +
      Number(levels.some(level => level === 'Internship' || level === 'Junior' || level === 'Middle'));
  };
  const relevant = candidates.filter(row => (!employer.regions || employer.regions.some(country => row.location.includes(country))) &&
    (includeAll || isTechJob({title:row.title,tags:row.tags ?? []}))).sort((a,b) => priority(b)-priority(a));
  const jobs: Job[] = [];
  for (const candidate of relevant.slice(0,16)) {
    if (signal.aborted) break;
    const job = await verify(employer,candidate,signal);
    if (job) jobs.push(job);
  }
  if (!board && relevant.length && !jobs.length) throw new Error('Employer URLs could not be verified');
  return {jobs,status:'live',collected:candidates.length};
}

function collectEmployer(employer:Employer, includeAll:boolean): Promise<EmployerFeed> {
  const key = employer.name + (includeAll ? ':all' : ':tech');
  const previous = cache.get(key);
  const now = Date.now();
  if (previous && previous.freshUntil > now) return Promise.resolve({jobs:previous.jobs,status:'live',collected:previous.collected});
  const fallback = (): EmployerFeed => previous && previous.staleUntil > Date.now() ?
    {jobs:previous.jobs,status:'cached',collected:previous.collected} : {jobs:[],status:'unavailable',collected:0};
  if ((retries.get(key) ?? 0) > now) return Promise.resolve(fallback());
  const active = pending.get(key);
  if (active) return active;
  const request = fetchEmployer(employer,includeAll).then(feed => {
    cache.set(key,{jobs:feed.jobs,collected:feed.collected,freshUntil:Date.now()+ttl,staleUntil:Date.now()+staleLimit});
    return feed;
  }).catch(error => {
    retries.set(key,Date.now()+60_000);
    const stale = fallback();
    const reason = error instanceof Error ? error.message.slice(0,180) : 'Source request failed';
    return {...stale,reason};
  }).finally(() => pending.delete(key));
  pending.set(key,request);
  return request;
}

export async function collectEmployers(selected = employers, includeAll = false, concurrency = 3) {
  const output: Awaited<ReturnType<typeof collectEmployer>>[] = new Array(selected.length);
  let cursor = 0;
  const worker = async () => {
    while (true) {
      const index = cursor++;
      if (index >= selected.length) return;
      output[index] = await collectEmployer(selected[index]!,includeAll);
    }
  };
  await Promise.all(Array.from({length:Math.min(Math.max(1,concurrency),selected.length)},worker));
  return selected.map((employer,index)=>({employer,...output[index]!}));
}

export function registeredEmployer(company:string) {
  const key = companyKey(company);
  return key ? employers.find(employer => [employer.name,...employer.aliases ?? []].some(name => companyKey(name) === key)) : undefined;
}
