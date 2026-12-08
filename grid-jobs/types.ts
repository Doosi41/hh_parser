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
    const allowed = source === 'HeadHunter' ? ['hh.ru','headhunter.kg','hh.kg'].includes(host(url)) : host(url) === host(home);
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
  motorsport?: {categories:string[]; country:string; employment?:string; work:'On-site'|'Hybrid'|'Remote'|'Unspecified'};
  alternate_ids?: string[];
  alternate_sources?: {source:JobSource; source_url:string}[];
}
export function verifiedJobURL(job: Job): URL | null {
  if (job.resolution_status !== 'verified' || !job.is_verified || !job.verified_at) return null;
  return applicationURL(job.source,job.direct_apply_url ?? '') ?? applicationURL(job.source,job.original_url ?? '');
}

export interface Feed {
  jobs: Job[];
  sources: {name: string; status: 'live' | 'cached' | 'unavailable' | 'research_only' | 'unsupported'; collected?: number; verified?: number; published?: number; careers?:string; provider?:string; reason?:string}[];
}

const technicalRole = /\b(?:software[ -](?:engineer\w*|develop\w*|architect\w*|programmer\w*|intern\w*)|developer\w*|programmer\w*|front[ -]?end|back[ -]?end|full[ -]?stack|qa\b|quality assurance engineer|sdet|test automation|engineer in test|firmware|embedded software|gameplay engineer|machine learning|deep learning|computer vision|data[ -](?:engineer\w*|scien\w*|analyst\w*|architect\w*|analytics)|business intelligence|devops|devsecops|sre|site reliability|platform engineer|cloud[ -](?:engineer\w*|architect\w*|infrastructure)|(?:network|infrastructure|security|systems|solutions)[ -](?:engineer\w*|architect\w*|administrat\w*)|systems? administrat\w*|database administrat\w*|cyber[ -]?security|cyber defense|information security|infosec|appsec|penetration test\w*|technical support|support engineer|it[ -](?:support|engineer\w*|technician\w*|administrat\w*|intern\w*)|help[ -]?desk|(?:ui|ux)(?:[ /&-]+(?:ui|ux))?[ /&-]+design\w*|technical product manager|(?:ai|llm|ml)[ -](?:engineer\w*|research\w*|develop\w*|intern\w*))\b/i;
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

export function isInternship(job: Pick<Job, 'title' | 'tags'>): boolean {
  const placement = /\b(?:internships?|interns?|trainees?|apprentice(?:ships?)?|praktikum|werkstudent\w*|working students?|co[- ]op)\b/i;
  return /стаж[её]р|стажировк|практикант|такшалуучу/i.test(job.title) || placement.test(job.title) || job.tags.some(tag => placement.test(tag));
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

export type KyrgyzstanEligibility = 'eligible' | 'restricted' | 'unknown';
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

export function availableFromKyrgyzstan(job: Pick<Job,'location'|'kyrgyzstan_eligibility'>) {
  return (job.kyrgyzstan_eligibility ?? kyrgyzstanEligibility(job.location)) === 'eligible';
}

const reportCountries: readonly [string,RegExp][] = [
  ['Kyrgyzstan',kyrgyzstanLocation], ['Kazakhstan',/\b(?:kazakhstan|almaty|astana)\b|казахстан|алматы|астана/i],
  ['Uzbekistan',/\b(?:uzbekistan|tashkent)\b|узбекистан|ташкент/i],
  ['United States',/\b(?:united states|usa|us)\b/i], ['Canada',/\bcanada\b/i],
  ['United Kingdom',/\b(?:united kingdom|uk)\b/i], ['Germany',/\bgermany\b/i],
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

export const racingTeamIcons: Readonly<Record<string,string>> = {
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
