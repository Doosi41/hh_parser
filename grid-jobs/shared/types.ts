export const sourceHomes = {
  'Remote OK': 'https://remoteok.com/',
  Jobicy: 'https://jobicy.com/',
  'We Work Remotely': 'https://weworkremotely.com/',
  Arbeitnow: 'https://www.arbeitnow.com/',
  'Remote First Jobs': 'https://remotefirstjobs.com/',
  '4dayweek.io': 'https://4dayweek.io/',
  'WordPress Jobs': 'https://jobs.wordpress.net/',
  'Python Job Board': 'https://www.python.org/jobs/',
  'Django Jobs': 'https://djangojobs.net/',
  HeadHunter: 'https://headhunter.kg/',
  'Hire.kg': 'https://hire.kg/ru/rabota',
  DevKG: 'https://devkg.com/ru/rabota',
  Telegram: 'https://t.me/',
  'Hacker News': 'https://news.ycombinator.com/jobs',
} as const;
export type Source = keyof typeof sourceHomes;
export type JobSource = Source | 'Employer';

export function listingURL(source: JobSource, value: string): URL | null {
  if (!value || source === 'Employer' || !Object.hasOwn(sourceHomes, source)) return null;
  const home = new URL(sourceHomes[source]);
  try {
    const url = new URL(value, home);
    const host = (input: URL) => input.hostname.replace(/^www\./, '');
    const allowed = source === 'HeadHunter' ? ['hh.ru','hh.kz','headhunter.kg','hh.kg'].includes(host(url)) : host(url) === host(home);
    return url.protocol === 'https:' && !url.username && !url.password && allowed
      ? url : null;
  } catch {
    return null;
  }
}

const jobBoardDomains = [
  ...Object.values(sourceHomes).map(home => new URL(home).hostname.replace(/^www\./, '')),
  'hh.ru', 'hh.kg', 'linkedin.com', 'indeed.com', 'glassdoor.com',
];

export function applicationURL(source: JobSource, value: string): URL | null {
  if (!value || (source !== 'Employer' && !Object.hasOwn(sourceHomes,source)) || listingURL(source,value)) return null;
  try {
    const url = new URL(value);
    const isJobBoard = jobBoardDomains.some(domain => url.hostname === domain || url.hostname.endsWith('.' + domain));
    return url.protocol === 'https:' && !url.username && !url.password && !isJobBoard ? url : null;
  } catch {
    return null;
  }
}

export interface JobResolution {
  source_url: string;
  company_url: string | null;
  resolution_status: 'verified' | 'source_only';
  original_url: string | null;
  direct_apply_url: string | null;
  ats_provider: string | null;
  is_verified: boolean;
  verified_at: string | null;
}

export interface Job extends Partial<JobResolution> {
  excerpt?: string;
  id: string;
  source: JobSource;
  title: string;
  company: string;
  location: string;
  tags: string[];
  salary: string;
  date: string;
  url: string;
  applyUrl?: string;
  kyrgyzstan_eligibility?: KyrgyzstanEligibility;
  candidate_work_eligibility?: CandidateWorkEligibility;
  eligibility_review?: EligibilityReview;
  experience_requirement?: ExperienceRequirement;
  skills_required?: string[];
  skills_preferred?: string[];
  skills_mentioned?: string[];
  catalog?: 'regional' | 'industry';
  motorsport?: {categories:string[]; country:string; employment?:string; work:'On-site'|'Hybrid'|'Remote'|'Unspecified'};
  alternate_ids?: string[];
  alternate_sources?: {source:JobSource; source_url:string}[];
}

// Evidence is extracted only from a vacancy's own title, tags, and description.
// It is deliberately not inferred from the employer's industry or tech stack.
export const technologySkills = [
  'C++','Qt','QML','Python','Django','Linux','Networking','Cybersecurity','Java','JavaScript',
  'TypeScript','C','C#','Rust','Go','Ruby','PHP','React','Angular','Vue','Node.js','SQL','PostgreSQL',
  'MySQL','Redis','Kafka','Kubernetes','Docker','AWS','Azure','GCP','Terraform','Ansible','CI/CD',
  'Git','Bash','PowerShell','Embedded Systems','Firmware','RTOS','FPGA','Verilog','VHDL','Computer Vision',
  'Machine Learning','Data Science','HPC','OpenMP','MPI','CUDA','SCADA','ICS','OT Security','Networking',
  'Compilers','Linux Kernel','Virtualization','Storage Systems','Distributed Systems','GIS','Satellite Communications',
  'Unity','Unreal Engine','Swift','Kotlin','Android','iOS','QA Automation','Selenium','Playwright','CMake',
] as const;

export function extractSkills(title:string, tags:string[] = [], description = ''):string[] {
  const evidence = [title,...tags,description].filter(Boolean).join(' ');
  const escaped = (value:string) => value.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  return [...new Set(technologySkills.filter(skill => {
    const pattern = new RegExp(`(?:^|[^\\p{L}\\p{N}])${escaped(skill)}${skill === 'C' ? '(?!\\+)' : ''}(?:$|[^\\p{L}\\p{N}])`,'iu');
    return pattern.test(evidence);
  }))];
}
export function verifiedJobURL(job: Job): URL | null {
  if (job.resolution_status !== 'verified' || !job.is_verified || !job.verified_at) return null;
  return applicationURL(job.source,job.direct_apply_url ?? '') ?? applicationURL(job.source,job.original_url ?? '');
}

export function regionalListingURL(job:Job):URL|null {
  if (job.catalog!=='regional' || job.resolution_status!=='source_only' || job.is_verified!==false ||
      job.original_url!==null || job.direct_apply_url!==null) return null;
  const url=listingURL(job.source,job.source_url ?? job.url);
  if (!url) return null;
  const valid = job.source==='HeadHunter' ? /^\/vacancy\/\d+\/?$/.test(url.pathname) :
    job.source==='DevKG' ? /^\/(?:ru\/)?vakansiya-[a-z0-9%-]+-\d+$/i.test(url.pathname) :
    job.source==='Hire.kg' ? /^\/(?:ru\/)?(?:vakansiya|jumush)-[a-z0-9%-]+-\d+$/i.test(url.pathname) :
    job.source==='Telegram' ? /^\/(?:devkg|devkz_jobs|hirekg|it_jobs_kz)\/\d+$/.test(url.pathname) : false;
  return valid ? url : null;
}

export interface Feed {
  jobs: Job[];
  industries?: Record<string,number>;
  sources: {name: string; status: 'live' | 'cached' | 'unavailable' | 'research_only' | 'unsupported'; collected?: number; verified?: number; published?: number; careers?:string; provider?:string; industries?:string[]; reason?:string}[];
}

const technicalRole = /\b(?:software[ -](?:engineer\w*|develop\w*|architect\w*|programmer\w*|intern\w*|engineering manager)|developer\w*|programmer\w*|front[ -]?end|back[ -]?end|full[ -]?stack|qa\b|quality assurance engineer|sdet|test automation|engineer in test|firmware|embedded(?: systems?)?(?: software)?|gameplay engineer|machine learning|deep learning|computer vision|data[ -](?:engineer\w*|scien\w*|analyst\w*|architect\w*|analytics)|business intelligence|devops|devsecops|sre|site reliability|platform engineer|cloud[ -](?:engineer\w*|architect\w*|infrastructure)|(?:network|infrastructure|security|systems|solutions|robotics|hpc|quantum|storage|cluster|automation|scada|ics|ot|satellite|geospatial|geospatial software|scientific software|kernel|compiler|semiconductor|computer architecture|data cent(?:er|re)|distributed systems)[ -](?:engineer\w*|architect\w*|developer\w*|scientist\w*|administrat\w*|specialist\w*|research\w*|technician\w*)|systems? administrat\w*|database administrat\w*|cyber[ -]?security|cyber defense|industrial security|industrial cybersecurity|operational technology security|information security|infosec|appsec|penetration test\w*|technical support|support engineer|it[ -](?:support|engineer\w*|technician\w*|administrat\w*|intern\w*)|help[ -]?desk|(?:ui|ux)(?:[ /&-]+(?:ui|ux))?[ /&-]+design\w*|technical product manager|(?:ai|llm|ml)[ -](?:engineer\w*|research\w*|develop\w*|intern\w*))\b/i;
const technicalTag = /^(?:software engineering|software development|full[- ]stack(?: programming)?|front[- ]end(?: programming)?|back[- ]end(?: programming)?|devops(?: & infrastructure)?|cybersecurity|data science|data engineering|machine learning|artificial intelligence|information technology|computer science|programming)$/i;
const techSkill = /\b(?:python|java(?:script)?|typescript|react|django|wordpress|kubernetes|sql|golang|node\.js|\.net)\b/i;
const technicalTitle = /\b(?:engineer\w*|scientist\w*|technician\w*|intern\w*|trainee\w*|apprentice\w*)\b/i;
const unrelatedRole = /\b(?:business develop\w*|sales|recruit\w*|talent acquisition|marketing|account executive|copywriter|video editor|content creator|human resources)\b/i;
const negatedIT = /\bnon[- ](?:it|technical)\b/i;

const localTechnicalRole = /разработчи[кц]|программист|тестировщи[кц]|системн[а-яё]* администрат|администратор (?:баз данных|сетей)|администрировани[ея] (?:баз данных|сетей)|информационной безопасности|кибербезопасност|техническо[йия] поддержк|системн[ыи]й аналитик|аналитик данных|машинн[а-яё]+ обучени|сетевой инженер|инженер (?:опорной|транспортной) сети|(?:планировани|эксплуатаци|оптимизаци)[а-яё]+ транспортной сети|инженер [а-яё ]{0,35}сет[ие]|сетев[а-яё]+ администрат|ит[ -]специалист|стаж[её]р[а-яё -]*(?:антифрод|anti-fraud)/i;
const localExcludedRole = /продаж|маркетолог|рекрутер|копирайтер|видеомонтаж|менеджер по персоналу/i;
const localTechnicalPlacement = /(?:стаж[её]р|стажировк|практикант|такшалуучу).*(?:разработ|программир|информати|\b(?:it|devops|qa|frontend|backend|data science)\b)|(?:разработ|программир|информати|\b(?:it|devops|qa|frontend|backend|data science)\b).*(?:стаж[её]р|стажировк|практикант|такшалуучу)/i;

export function isTechJob(job: Pick<Job, 'title' | 'tags'>): boolean {
  const title = job.title;
  if (negatedIT.test(title) || unrelatedRole.test(title) || localExcludedRole.test(title)) return false;
  return technicalRole.test(title) || localTechnicalRole.test(title) || localTechnicalPlacement.test(title) ||
    (technicalTitle.test(title) && (techSkill.test(title) || job.tags.some(tag => technicalTag.test(tag.trim()))));
}

export function isInternship(job: Pick<Job, 'title' | 'tags'> & {motorsport?:Job['motorsport']}): boolean {
  const placement = /\b(?:internships?|interns?|trainees?|apprentice(?:ships?)?|praktikum|werkstudent\w*|working students?|co[- ]op|(?:industrial|student|graduate|year[- ]in[- ]industry) placements?|graduate programs?|early[ -]career programs?)\b/i;
  const localPlacement = /стаж[её]р|стажировк|практикант|такшалуучу|практик[аи]/i;
  return localPlacement.test(job.title) || placement.test(job.title) ||
    job.tags.some(tag => localPlacement.test(tag) || placement.test(tag)) ||
    job.motorsport?.employment==='Internship' || Boolean(job.motorsport?.categories.includes('Internships'));
}

const kyrgyzstanLocation = /\b(?:kyrgyzstan|bishkek|osh)\b|бишкек|кыргызстан|киргизия/i;
const centralAsiaLocation = /\b(?:central asia|kazakhstan|uzbekistan|tajikistan|turkmenistan)\b|центральная азия|казахстан|узбекистан|таджикистан|туркменистан/i;
export function localJobPriority(job: Pick<Job,'location'>) {
  if (kyrgyzstanLocation.test(job.location)) return 3;
  if (centralAsiaLocation.test(job.location)) return 2;
  return availableFromKyrgyzstan(job) ? 1 : 0;
}

export const experienceLevels = ['Internship','Junior','Middle','Senior','Lead'] as const;
export type ExperienceLevel = typeof experienceLevels[number];

export interface ExperienceRequirement {
  status: 'required'|'not_required'|'preferred'|'unknown';
  min_years?: number;
  max_years?: number;
}

const experiencePatterns: Record<Exclude<ExperienceLevel,'Internship'>,RegExp> = {
  Junior: /\b(?:junior|jr\.?|entry[ -]level|new[ -]grad(?:uate)?)\b|джуниор|начинающ[а-яё]+/i,
  Middle: /\b(?:middle|mid[ -]level|mid(?=\s*[/+])|intermediate)\b|мидл/i,
  Senior: /\b(?:senior|sr\.?)\b|сеньор|старш(?:ий|ая|его)\b/i,
  Lead: /\b(?:lead(?! generation)|staff|principal|chief|head of engineering)\b|тимлид|техлид|ведущ[а-яё]+/i,
};

export function jobExperience(job:Pick<Job,'title'|'tags'>): ExperienceLevel[] {
  const explicit = [job.title,...job.tags].join(' ');
  return experienceLevels.filter(level => level === 'Internship' ? isInternship(job) : experiencePatterns[level].test(explicit));
}

export function experienceRequirement(job:Pick<Job,'title'|'tags'>, description = ''): ExperienceRequirement {
  const text = [job.title,...job.tags,description].join(' ');
  const years = text.match(/(\d+(?:\.\d+)?)\s*(?:\+|plus)?\s*(?:(?:-|–|to)\s*(\d+(?:\.\d+)?)\s*)?(?:years?|yrs?)\s+(?:of\s+)?(?:(?:relevant|professional|work)\s+)?experience\b/i);
  if (years) return {status:'required',min_years:Number(years[1]),...(years[2] ? {max_years:Number(years[2])} : {})};
  if (/\b(?:no|without|not requiring|does not require)[\w -]{0,24}(?:prior |previous )?experience\b|\bexperience\s+(?:is\s+)?(?:not required|not necessary|unnecessary)\b|\bno prior experience necessary\b/i.test(text)) {
    return {status:'not_required'};
  }
  if (/\bexperience\s+(?:is\s+)?(?:preferred|a plus|helpful|desirable)\b/i.test(text)) return {status:'preferred'};
  if (/\b(?:experience required|must have experience|prior experience required)\b/i.test(text)) return {status:'required'};
  return {status:'unknown'};
}

export type KyrgyzstanEligibility = 'eligible' | 'restricted' | 'unknown';
export type CandidateWorkEligibility = 'eligible' | 'restricted' | 'unknown';
export interface EligibilityReview {
  citizenship: 'compatible' | 'incompatible' | 'unknown';
  work_authorization: 'sponsorship_available' | 'existing_authorization_required' | 'unknown';
  export_control: 'possible_restriction' | 'unknown';
  security_clearance: 'required' | 'unknown';
  relocation: 'support_available' | 'unknown';
}
const remoteWord = /\bremote\b|удал[её]н/i;
const worldwide = /\b(?:worldwide|globally|anywhere in the world|work from anywhere|global|anywhere)\b/i;
const geographicLimit = /\b(?:u\.?s\.?a?\.?|united states|canada|eu|europe(?:an union)?|emea|uk|united kingdom|latam|americas|apac|australia|india|germany|poland|ireland|france|spain|netherlands|portugal|singapore|brazil|mexico|argentina|kazakhstan|uzbekistan|estonia|croatia|new zealand|japan|philippines|south africa|asia)\b/i;
const restrictedDescription = /\b(?:only (?:open |available )?(?:to|in|for)|must (?:be based|reside|live|be located)|hiring only|eligible (?:locations|countries)|remote only in|remote within)\b[^.!?\n]{0,110}/gi;

export function kyrgyzstanEligibility(location:string, description = ''): KyrgyzstanEligibility {
  if (/\b(?:excluding|except|not available in)\b[^.!?\n]{0,60}(?:kyrgyzstan|central asia)/i.test(location+'\n'+description)) return 'restricted';
  const explicitKyrgyzstan = kyrgyzstanLocation.test(location);
  const remote = remoteWord.test(location);
  if (explicitKyrgyzstan && !remote) return 'eligible';
  if (remote) {
    const restrictions = [...description.matchAll(restrictedDescription)].map(match => match[0]);
    if (restrictions.some(value => geographicLimit.test(value) && !kyrgyzstanLocation.test(value) && !/central asia/i.test(value))) return 'restricted';
    if (explicitKyrgyzstan || /\bcentral asia\b|центральная азия/i.test(location)) return 'eligible';
    if (geographicLimit.test(location) || /\b(?:almaty|astana|tashkent|new york|new york city|san francisco|seattle|london|berlin|paris|warsaw|toronto)\b|алмат[ыа]|ташкент/i.test(location)) return 'restricted';
    if (worldwide.test(location) && !/\b(?:only|except|within|outside)\b/i.test(location.replace(/\bremote only\b/i,''))) return 'eligible';
  }
  return 'unknown';
}

// Candidate profile: Kazakhstan citizenship, currently in Kyrgyzstan, remote work
// and relocation possible. Only explicit nationality barriers are confirmed;
// missing visa or work-permit information remains Unknown.
export function candidateWorkEligibility(description = ''): CandidateWorkEligibility {
  const review = reviewEligibility(description);
  if (review.citizenship === 'incompatible') return 'restricted';
  if (review.citizenship === 'compatible' || review.work_authorization === 'sponsorship_available') return 'eligible';
  return 'unknown';
}

export function reviewEligibility(description = ''): EligibilityReview {
  const namedCitizen = description.match(/\b(?:must be|requires?)\s+(?:a\s+)?([a-z][a-z.-]*(?:\s+[a-z][a-z.-]*){0,2}) citizen\b/i)?.[1]?.toLowerCase();
  const namedNationality = description.match(/\b(?:must be|requires? being)\s+(?:a\s+)?(?:citizen|national) of\s+(?:the )?([a-z][a-z -]{1,35})\b/i)?.[1]?.trim().toLowerCase();
  const citizenshipRequired = /\b(?:u\.?s\.?|united states) citizenship (?:is )?required\b/i.test(description);
  const nationality = namedCitizen ?? namedNationality;
  const kazakhCitizenshipRequired = /\b(?:kazakh|kazakhstani|citizen of kazakhstan|citizenship of kazakhstan)\b/i.test(nationality ?? '') ||
    /\bcitizenship of kazakhstan required\b/i.test(description);
  const citizenRequired = citizenshipRequired || Boolean(nationality && !kazakhCitizenshipRequired);
  const sponsorship = /\b(?:visa sponsorship|work permit sponsorship|relocation support) (?:is )?(?:available|provided|offered)\b|\bwe (?:can|will) sponsor (?:a )?visa\b/i.test(description);
  const existingAuthorization = /\b(?:must|need to|required to) (?:already )?(?:be legally )?authori[sz]ed to work\b|\bexisting (?:work )?authori[sz]ation required\b|\bno (?:visa|work permit) sponsorship\b/i.test(description);
  const exportControlled = /\b(?:itar|export[- ]controlled|us person|u\.s\. person|controlled goods|export control restrictions?)\b/i.test(description);
  const clearance = /\b(?:active|current|valid|required) (?:secret|top secret|security) clearance\b|\bclearance required\b/i.test(description);
  const relocation = /\brelocation (?:support|assistance|package) (?:is )?(?:available|provided|offered)\b|\bwe (?:can|will) relocate\b/i.test(description);
  return {
    citizenship:citizenRequired ? 'incompatible' : kazakhCitizenshipRequired ? 'compatible' : 'unknown',
    work_authorization:sponsorship ? 'sponsorship_available' : existingAuthorization ? 'existing_authorization_required' : 'unknown',
    export_control:exportControlled ? 'possible_restriction' : 'unknown',
    security_clearance:clearance ? 'required' : 'unknown',
    relocation:relocation ? 'support_available' : 'unknown',
  };
}

export function availableFromKyrgyzstan(job: Pick<Job,'location'|'kyrgyzstan_eligibility'>) {
  return (job.kyrgyzstan_eligibility ?? kyrgyzstanEligibility(job.location)) === 'eligible';
}

export const hhCountries = {
  kz: { name: 'Kazakhstan', host: 'hh.kz', area: '40' },
  kg: { name: 'Kyrgyzstan', host: 'headhunter.kg', area: '48' },
} as const;
export type HHCountry = typeof hhCountries[keyof typeof hhCountries];

const reportCountries: readonly [string,RegExp][] = [
  ['Kyrgyzstan',/\b(?:kyrgyzstan|kyrgyz republic|kg|bishkek|osh|karakol|tokmok|naryn|talas|batken|jalal[- ]?abad|cholpon[- ]?ata|kara[- ]?balta|balykchy|kant)\b|кыргызстан|киргизия|бишкек|ош|каракол|токмок|нарын|талас|баткен|жалал[- ]?абад|чолпон[- ]?ата|кара[- ]?балта|балыкчы|кант/i],
  ['Kazakhstan',/\b(?:kazakhstan|kz|almaty|astana|shymkent|atyrau|aktau|aktobe|karaganda|pavlodar|kostanay|taraz|kyzylorda|turkistan|kokshetau|uralsk|oral|semey|oskemen|ust[- ]?kamenogorsk)\b|казахстан|алматы|астана|шымкент|атырау|актау|актобе|караганда|павлодар|костанай|тараз|кызылорда|туркестан|кокшетау|уральск|оральск|семей|оскемен|усть[- ]?каменогорск/i],
  ['Uzbekistan',/\b(?:uzbekistan|tashkent)\b|узбекистан|ташкент/i],
  ['United States',/\b(?:united states|usa|us)\b/i], ['Canada',/\bcanada\b/i],
  ['United Kingdom',/\b(?:united kingdom|uk)\b/i], ['Germany',/\bgermany\b/i],
  ['Russia',/\b(?:russia|moscow|saint petersburg|st\.? petersburg)\b|россия|москва|санкт[- ]?петербург/i],
  ['Georgia',/\b(?:georgia|tbilisi)\b|грузия|тбилиси/i], ['Armenia',/\b(?:armenia|yerevan)\b|армения|ереван/i],
  ['Azerbaijan',/\b(?:azerbaijan|baku)\b|азербайджан|баку/i],
  ['Tajikistan',/\b(?:tajikistan|dushanbe)\b|таджикистан|душанбе/i],
  ['Turkmenistan',/\b(?:turkmenistan|ashgabat)\b|туркменистан|ашхабад/i],
  ['Turkey',/\b(?:turkey|türkiye|istanbul|ankara)\b|турция|стамбул|анкара/i],
  ['India',/\bindia\b/i], ['Poland',/\bpoland\b/i], ['Ireland',/\bireland\b/i],
  ['Spain',/\bspain\b/i], ['France',/\bfrance\b/i], ['Netherlands',/\bnetherlands\b/i],
  ['Brazil',/\bbrazil\b/i], ['Mexico',/\bmexico\b/i], ['Australia',/\baustralia\b/i],
  ['Estonia',/\bestonia\b/i], ['Croatia',/\bcroatia\b/i], ['Italy',/\bitaly\b/i],
  ['Japan',/\bjapan\b/i], ['Sweden',/\bsweden\b/i], ['Switzerland',/\bswitzerland\b/i],
  ['Portugal',/\bportugal\b/i], ['Singapore',/\bsingapore\b/i],
];

export function jobCountries(location:string): string[] {
  return reportCountries.filter(([,pattern]) => pattern.test(location)).map(([name]) => name);
}

const regionCountries: Record<string, string[]> = {
  'North America': ['United States','Canada','Mexico','Costa Rica','Panama','Guatemala','Jamaica','Dominican Republic'],
  'South America': ['Argentina','Bolivia','Brazil','Chile','Colombia','Ecuador','Paraguay','Peru','Uruguay','Venezuela'],
  Europe: ['United Kingdom','Ireland','Germany','France','Spain','Portugal','Italy','Switzerland','Austria',
    'Netherlands','Belgium','Luxembourg','Monaco','Denmark','Sweden','Norway','Finland','Iceland','Poland',
    'Estonia','Latvia','Lithuania','Czechia','Slovakia','Hungary','Serbia','Slovenia','Croatia','Romania',
    'Bulgaria','Greece','Cyprus','Malta','Ukraine','Belarus','Russia','Moldova','Albania','Montenegro'],
  Asia: ['Kyrgyzstan','Kazakhstan','Uzbekistan','Tajikistan','Turkmenistan','China','India','Japan',
    'Singapore','South Korea','Taiwan','Hong Kong','Vietnam','Malaysia','Thailand','Indonesia','Philippines',
    'Pakistan','Bangladesh','Sri Lanka','Israel','Saudi Arabia','United Arab Emirates','Qatar','Kuwait',
    'Armenia','Azerbaijan','Georgia','Turkey','Mongolia','Jordan','Bahrain','Oman'],
  Africa: ['South Africa','Egypt','Kenya','Nigeria','Ghana','Morocco','Tunisia','Algeria','Uganda','Rwanda','Ethiopia'],
  Oceania: ['Australia','New Zealand','Fiji'],
};

const regionByCountry = new Map(Object.entries(regionCountries).flatMap(([region,countries]) =>
  countries.map(country => [country,region] as const)));
const countryByName = new Map([...regionByCountry.keys()].map(name => [name.toLowerCase(),name]));
const countryPattern = new RegExp('\\b(' + [...regionByCountry.keys()].join('|') + ')\\b','gi');
const locationAliases: [string,RegExp][] = [
  ['United States',/\b(?:San Francisco|New York|Los Angeles|Seattle|Palo Alto|Washington,? D\.?C|California|Boston|Chicago|Mountain View|Sunnyvale|San Mateo|Raleigh|Tysons|San Jose Office)\b/i],
  ['United States',/,\s*(?:AL|AK|AZ|AR|CA|CO|CT|DC|DE|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY)\b/],
  ['Canada',/\b(?:Toronto|Vancouver|Montréal|Montreal|Québec City)\b/i],
  ['United Kingdom',/\b(?:London|England|Scotland|Wales)\b/i],
  ['Germany',/\b(?:Berlin|Munich|Hamburg)\b/i],
  ['Netherlands',/\bAmsterdam\b/i], ['Ireland',/\bDublin\b/i], ['Sweden',/\bStockholm\b/i],
  ['Serbia',/\bBelgrade\b/i], ['France',/\bParis\b/i], ['Czechia',/\bCzech Republic\b/i],
  ['India',/\b(?:Bangalore|Bengaluru)\b/i], ['South Korea',/\bSeoul\b/i],
  ['Saudi Arabia',/\bKing Abdullah Economic City\b/i], ['New Zealand',/\bAuckland, NZ\b/i],
];

const regionPatterns = Object.keys(regionCountries).map(name => ({
  name, pattern: new RegExp('\\b' + name + '\\b','i'),
}));

export function locationFilters(location:string, country = '') {
  const countries = new Set<string>();
  const regions = new Set<string>();
  if (country && country !== 'Global') countries.add(country);
  for (const place of location.split(/[;|•]/)) {
    const names = new Set(jobCountries(place));
    for (const match of place.matchAll(countryPattern)) {
      const name = countryByName.get(match[0].toLowerCase());
      if (name) names.add(name);
    }
    if (!names.size) {
      for (const [name,pattern] of locationAliases) {
        if (pattern.test(place)) names.add(name);
      }
    }
    for (const name of names) countries.add(name);
  }
  for (const name of countries) {
    const region = regionByCountry.get(name);
    if (region) regions.add(region);
  }
  for (const {name,pattern} of regionPatterns) {
    if (pattern.test(location)) regions.add(name);
  }
  if (/\bEMEA\b/i.test(location)) {
    regions.add('Europe');
    regions.add('Africa');
    regions.add('Middle East');
  }
  if (/\bAPAC\b/i.test(location)) {
    regions.add('Asia');
    regions.add('Oceania');
  }
  if (/\bAmericas\b/i.test(location)) {
    regions.add('North America');
    regions.add('South America');
  }
  if (/\bMiddle East\b/i.test(location)) regions.add('Middle East');
  if (!countries.size && !regions.size && country === 'Global') regions.add('Global');
  return {countries,regions};
}

export const companyIcons: Readonly<Record<string,string>> = {
  'Amazon':'amazon.com.png',
  'Microsoft':'microsoft.com.png',
  'NVIDIA':'nvidia.com.png',
  'Okta':'okta.com.png',
  'Duolingo':'duolingo.com.png',
  'Airbnb':'airbnb.com.png',
  'Asana':'asana.com.png',
  'Volkswagen Group Services':'volkswagen.com.png',
  'Planet Labs':'planet.com.png',
  'Dragos':'dragos.com.png',
  'Crusoe':'crusoe.ai.png',
  'Waymo':'waymo.com.png',
  'Rocket Lab':'rocketlabcorp.com.png',
  'Lucid Motors':'lucidmotors.com.png',
  'Databricks':'databricks.com.png',
  'IonQ':'ionq.com.png',
  'Modal':'modal.com.png',
  'Datadog':'datadoghq.com.png',
  'MongoDB':'mongodb.com.png',
  'Roblox':'roblox.com.png',
  'CoreWeave':'coreweave.com.png',
  'Pinterest':'pinterest.com.png',
  'Lambda':'lambda.ai.png',
  'Volkswagen AG':'volkswagen.com.png',
  'Twitch':'twitch.tv.png',
  'Fastly':'fastly.com.png',
  'Twilio':'twilio.com.png',
  'Redwood Materials':'redwoodmaterials.com.png',
  'SpaceX':'spacex.com.png',
  'Cartesia':'cartesia.ai.png',
  'Reddit':'reddit.com.png',
  'Wikimedia Foundation':'wikimediafoundation.org.png',
  'Mozilla':'mozilla.org.png',
  'MEMX':'memx.com.png',
  'Discord':'discord.com.png',
  'MotherDuck':'motherduck.com.png',
  'Cerebras Systems':'cerebras.ai.png',
  'Riot Games':'riotgames.com.png',
  'CARIAD':'cariad.technology.png',
  'Nozomi Networks':'nozominetworks.com.png',
  'Perplexity':'perplexity.ai.png',
  'Replit':'replit.com.png',
  'Vercel':'vercel.com.png',
  'Brave':'brave.com.png',
  'Sysdig':'sysdig.com.png',
  'Tenstorrent':'tenstorrent.com.png',
  'Supabase':'supabase.com.png',
  'Anthropic':'anthropic.com.png',
  'Epic Games':'epicgames.com.png',
  'PsiQuantum':'psiquantum.com.png',
  'Scale AI':'scale.com.png',
  'Buildkite':'buildkite.com.png',
  'Deepgram':'deepgram.com.png',
  'GitLab':'gitlab.com.png',
  'Figma':'figma.com.png',
  'ElevenLabs':'elevenlabs.io.png',
  'Fireworks AI':'fireworks.ai.png',
  'Skydio':'skydio.com.png',
  'Canonical':'canonical.com.png',
  'Netlify':'netlify.com.png',
  'Cockroach Labs':'cockroachlabs.com.png',
  'LaunchDarkly':'launchdarkly.com.png',
  'Cohere':'cohere.com.png',
  'Sentry':'sentry.io.png',
  'Vast.ai':'vast.ai.png',
  'Grafana Labs':'grafana.com.png',
  'Temporal Technologies':'temporal.io.png',
  'ClickHouse':'clickhouse.com.png',
  'Linear':'linear.app.png',
  'Runway':'runwayml.com.png',
  'Railway':'railway.com.png',
  'O! (Nur Telecom)':'o.kg.png',
  'Beeline':'beeline.kg.png',
  'Reviro':'reviro.io.png',
  'Uzum':'uzum.uz.png',
  'inDrive':'indrive.com.png',
  'Mad Devs':'maddevs.io.png',
  'Red Bull':'red-bull.png',
  'Mercedes-AMG F1':'mercedes.ico',
  'Red Bull Racing':'red-bull.png',
  'Audi F1':'audi.png',
  'Cadillac F1':'cadillac.png',
  'Williams Racing':'williams.ico',
  'Haas F1':'haas.png',
  'Racing Bulls':'racing-bulls.ico',
  'Formula E':'formula-e.png',
  'Prodrive Motorsport':'prodrive.png',
  'Aston Martin F1':'aston.png',
};

export function uniqueListings<T extends {job:{id:string}; url:URL}>(items:T[]):T[] {
  const ids = new Set<string>();
  const links = new Set<string>();
  return items.filter(({job,url})=>{
    const link = new URL(url);
    for (const key of [...link.searchParams.keys()]) {
      if (/^(utm_|gclid$|fbclid$)/i.test(key)) link.searchParams.delete(key);
    }
    if (ids.has(job.id) || links.has(link.href)) return false;
    ids.add(job.id);
    links.add(link.href);
    return true;
  });
}

export function groupListings<T extends {job:{company:string;title:string}}>(items:T[]):T[][] {
  const groups = new Map<string,T[]>();
  for (const item of items) {
    const key = JSON.stringify([item.job.company,item.job.title].map(value=>value.trim().replace(/\s+/g,' ').toLowerCase()));
    const group = groups.get(key);
    if (group) group.push(item);
    else groups.set(key,[item]);
  }
  return [...groups.values()];
}

export interface JobSearch {
  catalog:'industry'|'regional'|'racing'|'internships'|'hh'|'kg'|'kz';
  query:string; category:string; country:string; employment:string; work:string;
  companies:string[]; experience:string[]; skills:string[]; allSkills:boolean;
  days:number; internships:boolean; unseen:boolean; order:string;
}
export function jobLevels(job:Job) {
  const levels:string[]=jobExperience(job);
  if (job.motorsport?.categories.includes('Graduate Programs')) levels.push('Graduate');
  if (job.motorsport?.categories.includes('Internships') && !levels.includes('Internship')) levels.push('Internship');
  return levels.length ? levels : ['Unspecified'];
}
export function matchesSearch(job:Job,s:JobSearch,localNames:string[]=[],places=locationFilters(job.location,job.motorsport?.country),now=Date.now()) {
  const info=job.motorsport;
  const matchesCatalog=s.catalog==='internships' ? isInternship(job) :
    s.catalog==='hh' ? job.catalog==='regional' && job.source==='HeadHunter' :
    s.catalog==='kg' ? job.catalog==='regional' && info?.country===hhCountries.kg.name :
    s.catalog==='kz' ? job.catalog==='regional' && info?.country===hhCountries.kz.name :
    (job.catalog ?? 'racing')===s.catalog;
  if (!info || !matchesCatalog) return false;
  const age=now-Date.parse(job.date);
  if (s.days && !(age>=0 && age<=s.days*86400000)) return false;
  if ((s.internships || s.catalog==='internships') && !isInternship(job) &&
      info.employment!=='Internship' && !jobLevels(job).includes('Internship')) return false;
  if (s.country && !places.countries.has(s.country) && !places.regions.has(s.country)) return false;
  if (s.companies.length && !s.companies.includes(job.company) ||
      s.category && !info.categories.includes(s.category) ||
      s.experience.length && !jobLevels(job).some(level=>s.experience.includes(level)) ||
      s.work && info.work!==s.work || s.employment && (info.employment ?? 'Unspecified')!==s.employment) return false;
  const skills=job.skills_mentioned ?? extractSkills(job.title,job.tags);
  if (s.skills.length && !(s.allSkills ? s.skills.every(k=>skills.includes(k)) : s.skills.some(k=>skills.includes(k)))) return false;
  const text=[job.title,job.company,job.location,...skills,...localNames,...places.countries,...places.regions,...info.categories,places.countries.has('United States')?'USA':''].join(' ').toLowerCase();
  return s.query.trim().toLowerCase().split(/\s+/).every(word=>text.includes(word));
}
