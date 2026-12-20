import { createHash } from 'node:crypto';
import { applicationURL, type Job, type JobResolution } from '../../shared/types.ts';
import { atsCandidates, atsRef, type Candidate } from './ats.ts';
import { headPublic, publicURL, requestPublic } from './http.ts';
import { list, pageLinks, postingData, record, text } from './html.ts';
import { companyKey, normalized } from './text.ts';
import { resolutionStore } from './store.ts';

export interface ResolverInput extends Job {
  description?: string;
  employerUrl?: string;
  candidateUrls?: string[];
  reference?: string;
}

const successTTL = 6 * 3600_000;
const fallbackTTL = 30 * 60_000;
const career = /\b(?:careers?|jobs?|openings?|vacanc(?:y|ies)|opportunities|join (?:us|our team)|work with us)\b|ваканси|карьер/i;
const applyLabel = /^(?:apply(?: now| here| for (?:this|the) (?:job|role))?|откликнуться|подать заявку|отправить резюме)\s*[→↗]?$/i;
const ordinaryWords = new Set('and with for from the this that are you our your role team job work working will have has we to of in on senior junior staff engineer software remote united states'.split(' '));
const significant = (value:string) => new Set(normalized(value).split(' ').filter(word => word.length >= 3 && !ordinaryWords.has(word)));
const intersect = (left:Set<string>,right:Set<string>) => [...left].filter(word => right.has(word)).length;

function sameLocation(left:string,right:string) {
  const normalizeLocation = (value:string) => normalized(value)
    .replace(/\b(?:united states(?: of america)?|usa|u s a|u s)\b/g,'us')
    .replace(/\b(?:united kingdom|great britain|u k)\b/g,'uk')
    .replace(/\b(?:remote|only|hybrid|on site|worldwide|anywhere|based|global|and|or|within)\b/g,'').trim();
  const a = normalizeLocation(left);
  const b = normalizeLocation(right);
  return !a || !b || a.split(' ').some(word => b.split(' ').includes(word));
}

export function matchScore(job:ResolverInput, candidate:Candidate, linked:boolean, official:boolean): number {
  const title = normalized(job.title);
  const actual = normalized(candidate.title);
  if (!title || !actual) return 0;
  const titleWords = new Set(title.split(' '));
  const actualWords = new Set(actual.split(' '));
  const sameTitle = title === actual;
  const closeTitle = Math.max(titleWords.size,actualWords.size) >= 3 &&
    intersect(titleWords,actualWords) / Math.max(titleWords.size,actualWords.size) >= .72;
  if (!sameTitle && !closeTitle || !sameLocation(job.location,candidate.location)) return 0;
  const level = (value:string) => value.match(/\b(?:senior|junior|intern|internship|staff|principal|lead)\b/g)?.sort().join(' ') ?? '';
  if (level(title) && level(actual) && level(title) !== level(actual)) return 0;
  const reference = normalized(job.reference ?? '');
  const candidateRef = normalized(candidate.reference ?? '');
  if (reference && candidateRef && reference !== candidateRef) return 0;

  const a = significant(job.description ?? '');
  const b = significant(candidate.description);
  const shared = intersect(a,b);
  const matchingDescription = shared >= 8 && shared / Math.max(1,Math.min(a.size,b.size)) >= .25;
  const employer = companyKey(job.company);
  const company = companyKey(candidate.company);
  const sameEmployer = Boolean(employer && employer === company);
  const employerInPosting = employer.length >= 5 && normalized(candidate.description).includes(normalized(job.company)) &&
    Boolean(normalized(job.company));
  if (!sameEmployer && !official && !(linked && employerInPosting && matchingDescription)) return 0;
  if (!sameTitle && !linked && !matchingDescription && !(reference && candidateRef)) return 0;
  return 30 + Number(sameTitle)*12 + Number(sameEmployer)*10 + Number(official)*8 +
    Number(linked)*25 + Number(matchingDescription)*9 + Number(Boolean(reference && candidateRef))*20;
}

type PublicDocument = Awaited<ReturnType<typeof requestPublic>>;
type Reader = (url:string, signal:AbortSignal, redirectAllowed?: (from:URL,to:URL)=>boolean) => Promise<PublicDocument>;
const documents = new Map<string,{result:PublicDocument; expires:number}>();
const robots = new Map<string,{body:string; expires:number}>();
const robotsPending = new Map<string,Promise<{body:string;expires:number}>>();

function withinHost(from:URL,to:URL) {
  return from.hostname.replace(/^www\./,'') === to.hostname.replace(/^www\./,'');
}

export function robotsAllows(body:string, path:string) {
  const groups: {agents:string[]; rules:{allow:boolean; value:string}[]}[] = [];
  let group: typeof groups[number] | undefined;
  for (const line of body.split(/\r?\n/)) {
    const match = line.split('#')[0].match(/^\s*(user-agent|allow|disallow)\s*:\s*(.*?)\s*$/i);
    if (!match) continue;
    const key = match[1].toLowerCase();
    if (key === 'user-agent') {
      if (!group || group.rules.length) {
        group = {agents:[],rules:[]};
        groups.push(group);
      }
      group.agents.push(match[2].toLowerCase());
    } else if (group && match[2]) group.rules.push({allow:key === 'allow',value:match[2]});
  }
  const specific = groups.filter(entry => entry.agents.some(agent => agent !== '*' && agent && 'gridjobsresolver'.startsWith(agent)));
  const applicable = specific.length ? specific : groups.filter(entry => entry.agents.includes('*'));
  const rules = applicable.flatMap(entry => entry.rules).filter(rule => {
    const pattern = rule.value.replace(/\$$/,'').split('*').map(part => part.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('.*');
    return new RegExp('^'+pattern+(rule.value.endsWith('$')?'$':'')).test(path);
  }).sort((a,b) => b.value.length-a.value.length || Number(b.allow)-Number(a.allow));
  return rules[0]?.allow ?? true;
}

function bounded<K,V>(cache:Map<K,V>, key:K, value:V) {
  if (cache.size >= 128) {
    const first = cache.keys().next();
    if (!first.done) cache.delete(first.value);
  }
  cache.set(key,value);
}

export async function readATS(value:string, signal:AbortSignal, read:Reader = requestPublic) {
  const url = publicURL(value);
  if ((url.hostname === 'api.smartrecruiters.com' || url.hostname.endsWith('.pinpointhq.com')) && read === requestPublic) {
    return readAllowed(value,signal,read);
  }
  const result = await read(url.href,signal,withinHost);
  if (result.status !== 200 || !result.body) throw new Error('ATS is unavailable');
  return result;
}

export async function readAllowed(value:string, signal:AbortSignal, read:Reader = requestPublic): Promise<PublicDocument> {
  const url = publicURL(value);
  let rules = robots.get(url.origin);
  if (!rules || rules.expires <= Date.now()) {
    let pending = robotsPending.get(url.origin);
    if (!pending) {
      pending = (async () => {
        const result = await read(new URL('/robots.txt',url).href,signal,withinHost);
        let body = result.body;
        if (result.type?.startsWith('application/json')) {
          try {
            const wrapped: unknown = JSON.parse(body);
            if (typeof wrapped === 'string') body = wrapped;
          } catch { /* An unwrapped policy can still contain ordinary robots directives. */ }
        }
        const hasPolicy = /^\s*(?:#(?:[^\n]*)\n\s*)*(?:user-agent|sitemap)\s*:/i.test(body);
        const allowed = result.status === 404 || result.status === 410 ||
          result.status === 200 && (Boolean(result.type?.startsWith('text/plain')) || hasPolicy);
        if (!allowed) throw new Error('Robots policy unavailable');
        const value = {body:result.status === 200 ? body : '',expires:Date.now()+3600_000};
        bounded(robots,url.origin,value);
        return value;
      })().finally(() => robotsPending.delete(url.origin));
      robotsPending.set(url.origin,pending);
    }
    rules = await pending;
  }
  if (!robotsAllows(rules.body,url.pathname+url.search)) throw new Error('Robots policy disallows page');
  const result = await read(url.href,signal,(from,to) => withinHost(from,to) && robotsAllows(rules.body,to.pathname+to.search));
  if (result.status !== 200 || !result.body) throw new Error('Job page unavailable');
  return result;
}

export function fallback(job:Job): JobResolution {
  return {source_url:job.source_url ?? job.url,
    company_url:external(job,(job as ResolverInput).employerUrl ?? job.company_url ?? '') ?? null,
    resolution_status:'source_only', original_url:null, direct_apply_url:null,
    ats_provider:null,is_verified:false,verified_at:null};
}

function external(job:Job,value:string) {
  try {
    const url = publicURL(value);
    return applicationURL(job.source,url.href)?.href;
  } catch { return undefined; }
}

export function parsedJobs(html:string,url:URL): Candidate[] {
  const links = pageLinks(html,url).filter(link => applyLabel.test(link.label));
  const distinct = [...new Set(links.map(link => link.url))];
  return postingData(html).flatMap(data => {
    const expires=Date.parse(text(data.validThrough));
    if (Number.isFinite(expires) && expires < Date.now()) return [];
    const organization = record(data.hiringOrganization);
    const locations = list(data.jobLocation).map(place => record(record(place).address))
      .flatMap(address => [address.addressLocality,address.addressRegion,address.addressCountry].map(text)).filter(Boolean);
    const coverage = list(data.applicantLocationRequirements).map(item => text(record(item).name)).filter(Boolean);
    const raw = text(data.url);
    let original = url.href;
    try {
      const declared=new URL(raw || url.href,url);
      if (declared.origin === url.origin) original=declared.href;
    } catch {}
    const apply = text(data.applicationUrl ?? data.applyUrl) || (distinct.length === 1 ? distinct[0] : '');
    let applyUrl: string | undefined;
    try { if (apply) applyUrl=new URL(apply,url).href; } catch {}
    return [{
      title:text(data.title),company:text(organization.name),location:[...new Set([...locations,...coverage])].join(', '),
      description:text(data.description),date:text(data.datePosted),remote:list(data.jobLocationType).includes('TELECOMMUTE'),reference:text(String(record(data.identifier).value ?? '')),
      original,apply:applyUrl,ats:atsRef(original),
    }];
  });
}

export async function resolveJob(job:ResolverInput, signal:AbortSignal, read:Reader = requestPublic): Promise<JobResolution> {
  const empty = fallback(job);
  const matches = new Map<string,{candidate:Candidate; score:number}>();
  const tried = new Set<string>();
  const employer = external(job,job.employerUrl ?? '');
  const officialHost = employer ? new URL(employer) : undefined;
  const consider = (candidate:Candidate, linked:boolean, official:boolean) => {
    const original = external(job,candidate.original);
    if (!original) return;
    const host = new URL(original);
    if (candidate.ats && !atsRef(original) && !(officialHost && withinHost(officialHost,host))) return;
    if (host.pathname === '/' && !host.search) return;
    const score=matchScore(job,candidate,linked,official);
    if (!score) return;
    const key=original.split('?')[0].replace(/\/$/,'');
    if ((matches.get(key)?.score ?? 0) < score) matches.set(key,{candidate:{...candidate,original},score});
  };

  const getJSON = async (url:string) => {
    const cached=documents.get(url);
    if (read === requestPublic && cached && cached.expires > Date.now()) return JSON.parse(cached.result.body) as unknown;
    const result=await readATS(url,signal,read);
    const payload=JSON.parse(result.body) as unknown;
    if (read === requestPublic) bounded(documents,url,{result,expires:Date.now()+300_000});
    return payload;
  };

  async function inspect(value:string, linked:boolean, official = false, seedPage = false) {
    const url = external(job,value);
    if (!url || tried.has(url) || tried.size >= 9 || signal.aborted) return;
    tried.add(url);
    try {
      const ref=atsRef(url);
      if (ref) {
        const candidates=await atsCandidates(ref,getJSON,{summary:!ref.id}).catch(() => []);
        for (const candidate of candidates) consider(candidate,linked && Boolean(ref.id),official);
        if (candidates.length || !ref.id) return;
      }
      const page=await readAllowed(url,signal,read);
      const fromOfficial = official && Boolean(officialHost && withinHost(officialHost,page.url));
      const structured=parsedJobs(page.body,page.url);
      for (const candidate of structured) consider(candidate,linked,fromOfficial);
      if (!structured.length && fromOfficial && /\/(?:jobs?|careers?|vacancies|openings|positions)\/[^/]+/i.test(page.url.pathname)) {
        const heading = page.body.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1];
        const applyLinks = [...new Set(pageLinks(page.body,page.url)
          .filter(link => applyLabel.test(link.label)).map(link => link.url))];
        if (heading && normalized(heading) === normalized(job.title) && applyLinks.length === 1) {
          consider({title:normalized(heading),company:'',location:'',description:'',original:page.url.href,apply:applyLinks[0]},linked,true);
        }
      }
      if (!seedPage) return;
      const links=pageLinks(page.body,page.url);
      const careerPages=links.filter(link => career.test(link.label) && withinHost(page.url,new URL(link.url)));
      const ats=links.filter(link => atsRef(link.url) && (atsRef(link.url)?.id ? normalized(link.label) === normalized(job.title) : true));
      for (const link of [...ats.slice(0,2),...careerPages.slice(0,2)]) {
        if (matches.size) break;
        await inspect(link.url,false,fromOfficial,url === employer);
      }
      if (!matches.size) {
        const titleLinks = links.filter(link => normalized(link.label) === normalized(job.title) && withinHost(page.url,new URL(link.url)));
        for (const link of titleLinks.slice(0,2)) await inspect(link.url,false,fromOfficial);
      }
    } catch { /* Missing, blocked, or ambiguous postings retain the source URL. */ }
  }

  const supplied = job.applyUrl;
  if (supplied) {
    let candidate = supplied;
    // An explicitly supplied redirect URL is checked hop by hop. Never crawl an aggregator's page for discovery.
    if (!atsRef(candidate) && external(job,candidate)) {
      try {
        const allowed = (_from:URL,to:URL) => Boolean(external(job,to.href));
        const result=await (read === requestPublic ? headPublic(candidate,signal,allowed) : read(candidate,signal,allowed));
        if (external(job,result.url.href)) candidate=result.url.href;
      } catch {}
    }
    await inspect(candidate,true,Boolean(officialHost && external(job,candidate) && withinHost(officialHost,new URL(candidate))));
  }
  for (const hint of job.candidateUrls?.slice(0,4) ?? []) {
    if (signal.aborted) break;
    await inspect(hint,false,Boolean(officialHost && external(job,hint) && withinHost(officialHost,new URL(hint))));
  }
  if (!matches.size && employer) await inspect(employer,false,true,true);
  const ordered = [...matches.values()].sort((a,b) => b.score-a.score);
  if (!ordered.length || ordered.length > 1 && ordered[0].score-ordered[1].score < 8) return empty;
  const winner = ordered[0].candidate;
  if (read === requestPublic) {
    try {
      const probe = await headPublic(winner.original,signal,withinHost);
      if (probe.status < 200 || probe.status >= 300 ||
          probe.url.pathname.replace(/\/$/,'') !== new URL(winner.original).pathname.replace(/\/$/,'')) return empty;
    } catch { return empty; }
  }
  let apply = winner.apply ? external(job,winner.apply) : undefined;
  if (apply) {
    try {
      const application = new URL(apply);
      const original = new URL(winner.original);
      const ref = atsRef(apply);
      const samePosting = winner.ats?.id && ref?.id && ref.provider === winner.ats.provider &&
        ref.board.toLowerCase() === winner.ats.board.toLowerCase() && ref.id.toLowerCase() === winner.ats.id.toLowerCase();
      if (!samePosting && !withinHost(original,application)) apply = undefined;
      if (ref?.id && winner.ats?.id && !samePosting) apply = undefined;
      if (apply) {
        const probe=await (read === requestPublic ? headPublic(apply,signal,withinHost) : read(apply,signal,withinHost));
        const final = external(job,probe.url.href);
        const finalRef = atsRef(probe.url.href);
        const stayedOnPosting = !samePosting || (finalRef?.id && ref?.id && finalRef.provider === ref.provider &&
          finalRef.board.toLowerCase() === ref.board.toLowerCase() && finalRef.id.toLowerCase() === ref.id.toLowerCase());
        if (probe.status < 200 || probe.status >= 300 || !final || !withinHost(application,probe.url) ||
            probe.url.pathname === '/' || !stayedOnPosting) apply = undefined;
        else apply = final;
      }
    } catch { apply = undefined; }
  }
  return {...empty,resolution_status:'verified',original_url:winner.original,direct_apply_url:apply ?? null,ats_provider:winner.ats?.provider ?? null,
    is_verified:true,verified_at:new Date().toISOString()};
}

const fingerprint = (job:ResolverInput) => createHash('sha256').update(JSON.stringify(
  ['resolver-v4',job.title,job.company,job.location,job.url,job.applyUrl,job.employerUrl,job.candidateUrls,job.reference,job.description],
)).digest('hex');

export async function resolveBatch(jobs:ResolverInput[], options = {limit:18,timeout:5000}): Promise<Job[]> {
  const store = resolutionStore();
  const signal = AbortSignal.timeout(options.timeout);
  const queue: {job:ResolverInput; key:string}[] = [];
  const found = new Map<string,JobResolution>();
  for (const job of jobs) {
    const key=fingerprint(job);
    const prior=store.read(job,key,Date.now());
    if (prior) found.set(job.id,prior);
    else if (job.applyUrl || job.candidateUrls?.length || job.employerUrl) queue.push({job,key});
    else {
      const result = fallback(job);
      store.write(job,key,result,Date.now()+fallbackTTL);
      found.set(job.id,result);
    }
  }
  queue.sort((a,b) => Number(Boolean(b.job.applyUrl))-Number(Boolean(a.job.applyUrl)));
  const work=queue.slice(0,options.limit);
  async function worker() {
    while (work.length && !signal.aborted) {
      const {job,key}=work.shift()!;
      const result=await resolveJob(job,signal).catch(() => fallback(job));
      found.set(job.id,result);
      if (!signal.aborted || result.is_verified) {
        store.write(job,key,result,Date.now()+(result.is_verified?successTTL:fallbackTTL));
      }
    }
  }
  await Promise.all(Array.from({length:Math.min(5,work.length)},worker));
  return jobs.map(input => {
    const {description:_description,employerUrl:_employer,candidateUrls:_candidates,reference:_reference,applyUrl:_apply,...job} = input;
    return {...job,...(found.get(job.id) ?? fallback(input))};
  });
}
