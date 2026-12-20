import { XMLParser } from 'fast-xml-parser';
import { applicationURL, candidateWorkEligibility, experienceRequirement, extractSkills, kyrgyzstanEligibility, reviewEligibility, type Job } from '../../shared/types.ts';
import { motorsportCategories, racingCountry, racingEmployment, racingWork } from '../motorsport.ts';
import { atsCandidates, atsRef } from './ats.ts';
import { list, pageLinks, postingData, record, text } from './html.ts';
import { parsedJobs, readAllowed } from './index.ts';
import { publicURL } from './http.ts';
import { decode, normalized, jobExcerpt } from './text.ts';
import type { RacingSource } from './racing-sources.ts';

interface Listing {
  url:string;
  title?:string;
  location?:string;
  department?:string;
  date?:string;
  description?:string;
  work?:string;
  employment?:string[];
}

const xml = new XMLParser({parseTagValue:false,processEntities:false});
const clean = (input:string) => decode(input.replace(/<!--[\s\S]*?-->|<[^>]*>/g,' ')).replace(/\s+/g,' ').trim();
const talentPool = /register your interest|talent (?:pool|community)|expression of interest|unsolicited application|speculative application|talent network|candidatura spontanea/i;
const closedPosting = /(?:applications (?:have closed|are now closed)|this (?:job|opportunity|vacancy) (?:is no longer available|has expired|has been filled))/i;

export function racingPostingURL(source:RacingSource, input:string): URL | undefined {
  try {
    const url = publicURL(input);
    const hosts = source.hosts ?? [new URL(source.careers).hostname];
    if (!hosts.includes(url.hostname) || !source.posting?.test(url.pathname+url.search) || !applicationURL('Employer',url.href)) return;
    for (const key of [...url.searchParams.keys()]) if (/^(?:utm_|source$|gh_src$)/i.test(key)) url.searchParams.delete(key);
    return url;
  } catch { return; }
}

export function discoverRacingPostings(source:RacingSource, body:string, base:URL): Listing[] {
  if (source.name === 'Haas F1') {
    return body.split(/<div class="careers-listing">/).slice(1).flatMap(card => {
      const link = pageLinks(card,base).find(entry=>racingPostingURL(source,entry.url));
      const title = clean(card.match(/<h2\b[^>]*>([\s\S]*?)<\/h2>/i)?.[1] ?? '');
      const locationBlock = card.match(/job-listing__location">([\s\S]*?)job-listing__area/)?.[1] ?? '';
      const location = clean(locationBlock.replace(/<svg\b[\s\S]*?<\/svg>/gi,'')).replace(/<\?xml[^>]*>/g,'').trim();
      return link && title ? [{url:link.url,title,location}] : [];
    });
  }
  const links = pageLinks(body,base);
  if (base.pathname.endsWith('.xml')) {
    for (const [,url] of body.matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/gi)) links.push({url:decode(url),label:''});
  }
  // Audi includes these public Personio links in the official careers document.
  if (source.personio) {
    for (const [url] of body.matchAll(/https:\/\/(?:audif1\.jobs\.personio\.de|audi-formula-racing\.jobs\.personio\.com)\/job\/\d+/g)) links.push({url,label:''});
  }
  return links.flatMap(link => {
    const url = racingPostingURL(source,link.url);
    return url ? [{url:url.href,title:link.label}] : [];
  });
}

function expires(value:string) {
  const date = Date.parse(value.replace(/(\d)(?:st|nd|rd|th)\b/gi,'$1') + (/^\d{4}-\d{2}-\d{2}$/.test(value) ? 'T23:59:59Z' : ''));
  return Number.isFinite(date) && date < Date.now();
}

function titleFromHTML(body:string) {
  const headings = [...body.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi)].map(([,value])=>clean(value))
    .filter(value=>value && !/^(?:back|vacancies|careers|job details|job opening)$/i.test(value));
  return headings[0] ?? '';
}

function postingKey(source:RacingSource,value:URL) {
  const path = value.pathname.replace(/\/$/,'');
  return value.hostname+(source.name === 'Cadillac F1' ? path.replace(/^\/en\//,'/') : path)+value.search;
}

function metaTitle(html:string) {
  for (const [tag] of html.matchAll(/<meta\b[^>]+>/gi)) {
    if (!/\bproperty=["']og:title["']/i.test(tag)) continue;
    const value = tag.match(/\bcontent=["']([^"']+)["']/i)?.[1];
    if (value) return decode(value).trim();
  }
  return '';
}

function postingMetadata(source:RacingSource, html:string, url:URL, candidate:Listing): Listing | undefined {
  const all = postingData(html);
  const structured = all.find(item => {
    const declared = text(item.url);
    const destination = declared && racingPostingURL(source,declared);
    return text(item.title) && (!declared || destination && postingKey(source,destination) === postingKey(source,url));
  });
  const plain = clean(html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi,''));
  if (closedPosting.test(plain)) return;
  const deadline = plain.match(/(?:deadline to apply|closing date|application deadline)\s*:?\s*((?:[A-Za-z]+ \d{1,2}(?:st|nd|rd|th)?[,]? \d{4})|(?:\d{1,2}[./]\d{1,2}[./]\d{4}))/i)?.[1];
  if (expires(text(structured?.validThrough)) || deadline && expires(deadline)) return;
  const data = structured && parsedJobs(html,url).find(job=>normalized(job.title) === normalized(text(structured.title)));
  if (data) return {
    ...candidate,title:data.title,description:data.description,department:text(structured?.industry) || candidate.department,location:data.location || candidate.location, date:data.date || candidate.date,
    employment:list(structured?.employmentType).map(text).filter(Boolean),work:data.remote ? 'Remote' : text(structured?.workplaceType) || candidate.work,url:url.href,
  };
  if (all.length) return;
  if (source.oracle && candidate.title && normalized(metaTitle(html)) === normalized(candidate.title)) {
    return {...candidate,url:url.href};
  }
  const prodriveTitle = source.name === 'Prodrive Motorsport' ? metaTitle(html).replace(/ - Prodrive Careers$/i,'') : '';
  const heading = prodriveTitle || titleFromHTML(html);
  if (source.name === 'Haas F1' && candidate.title && /<title>\s*BambooHR\s*<\/title>/i.test(html)) return {...candidate,url:url.href};
  if (source.personio && candidate.title && heading && normalized(heading) === normalized(candidate.title)) return {...candidate,url:url.href};

  // For non-structured pages require a job heading and an application control in the detail page.
  const hasApplication = /\b(?:apply now|apply for this job|apply for the job|apply online|apply for this position|postuler)\b|(?:href|name)=["'][^"']*(?:application|advertisement_apply)/i.test(html);
  if (!heading || !hasApplication || /^(?:apply now|contact us)$/i.test(heading)) return;
  const local = heading.match(/\(([^)]*(?:switzerland|geneva|paris|france|united kingdom)[^)]*)\)/i)?.[1];
  return {...candidate,title:heading,location:local || candidate.location,description:plain.slice(0,9000),url:url.href};
}

async function parsePersonio(source:RacingSource, signal:AbortSignal) {
  const careers = await readAllowed(source.careers,signal);
  const links = new Map(discoverRacingPostings(source,careers.body,careers.url).map(item=>[new URL(item.url).hostname+new URL(item.url).pathname,item.url]));
  const feeds = await Promise.allSettled(source.personio!.map(async value => {
    const response = await readAllowed(value,signal);
    if (/<!DOCTYPE/i.test(response.body)) throw new Error('Unexpected Personio document');
    const root = record(xml.parse(response.body)['workzag-jobs']);
    return list(root.position).flatMap(item => {
      const row = record(item);
      const id = text(row.id);
      // Use the posting URL published by Audi, cross-referenced with the public active feed.
      const url = links.get(response.url.hostname+'/job/'+id);
      if (!url || !text(row.name)) return [];
      const department = text(row.department);
      const location = text(row.office);
      return [{url,title:text(row.name),department,location,date:text(row.createdAt),
        work:text(row.workplace),employment:[text(row.employmentType),text(row.schedule)],description:text(row.recruitingCategory)}];
    });
  }));
  if (feeds.every(result=>result.status === 'rejected')) throw new Error('Personio feeds unavailable');
  return feeds.flatMap(result=>result.status==='fulfilled' ? result.value : []);
}

async function parseOracle(source:RacingSource, signal:AbortSignal): Promise<Listing[]> {
  const base = new URL(source.oracle!);
  const site = base.pathname.split('/').filter(Boolean).at(-1);
  const endpoint = new URL('/hcmRestApi/resources/latest/recruitingCEJobRequisitions',base);
  endpoint.searchParams.set('finder',`findReqs;siteNumber=${site},limit=40`);
  endpoint.searchParams.set('onlyData','true');
  endpoint.searchParams.set('expand','requisitionList');
  const data = record(JSON.parse((await readAllowed(endpoint.href,signal)).body));
  const response = list(data.items).map(record).find(row => row.SiteNumber === site);
  if (!response || !Array.isArray(response.requisitionList)) throw new Error('Invalid Oracle recruiting response');
  return response.requisitionList.flatMap(item => {
    const row = record(item);
    const id = text(row.Id);
    const title = text(row.Title);
    if (!/^\d+$/.test(id) || !title || expires(text(row.PostingEndDate))) return [];
    return [{url:new URL('job/'+id,base).href,title,date:text(row.PostedDate),location:text(row.PrimaryLocation),
      work:text(row.WorkplaceTypeCode).replaceAll('_',' '),employment:[text(row.JobSchedule),text(row.ContractType),text(row.WorkerType)],department:text(row.JobFamily),description:text(row.ShortDescriptionStr)}];
  });
}

function makeJob(source:RacingSource, listing:Listing): Job | undefined {
  const title = listing.title?.trim();
  const scopeEvidence = source.name === 'Scuderia Ferrari' ? [title,listing.department].filter(Boolean).join(' ') :
    title+' '+(listing.description ?? '');
  if (!title || talentPool.test(title) || source.scope && !source.scope.test(scopeEvidence)) return;
  if (candidateWorkEligibility(listing.description) === 'restricted') return;
  const original = applicationURL('Employer',listing.url);
  if (!original || original.pathname === '/' && !original.search) return;
  const location = listing.location ?? '';
  const locationEligibility = kyrgyzstanEligibility(location,listing.description);
  const workEligibility = candidateWorkEligibility(listing.description);
  if (locationEligibility === 'restricted' || workEligibility === 'restricted') return;
  const tags = listing.department ? [listing.department] : [];
  const date = Date.parse(listing.date ?? '');
  return {
    id:`racing:${source.name.toLowerCase().replace(/[^a-z0-9]+/g,'-')}:${original.hostname}${original.pathname.replace(/\/$/,'')}${original.search}`,
    source:'Employer',company:source.name,title,location,tags,salary:'',date:Number.isFinite(date)?new Date(date).toISOString():'',
    kyrgyzstan_eligibility:locationEligibility,
    candidate_work_eligibility:workEligibility === 'eligible' || locationEligibility === 'eligible' ? 'eligible' : 'unknown',
    eligibility_review:reviewEligibility(listing.description),
    experience_requirement:experienceRequirement({title,tags},listing.description),
    excerpt:jobExcerpt(listing.description),
    skills_mentioned:extractSkills(title,tags,listing.description),
    url:original.href,source_url:original.href,original_url:original.href,direct_apply_url:null,company_url:source.careers,
    ats_provider:source.provider,resolution_status:'verified',is_verified:true,verified_at:new Date().toISOString(),
    motorsport:{categories:motorsportCategories(title,tags),country:racingCountry(location,source.country),employment:racingEmployment(title,listing.employment ?? []),work:racingWork(location,listing.work ?? '')},
  };
}

export async function readRacingSource(source:RacingSource, signal:AbortSignal) {
  if (source.board) {
    const ref = atsRef(source.board);
    if (!ref) throw new Error('Unrecognized ATS configuration');
    const external = await atsCandidates(ref,async url => JSON.parse((await readAllowed(url,signal)).body) as unknown);
    const candidates = external.filter(row => {
      const link = atsRef(row.original);
      return link?.provider === ref.provider && link.board === ref.board && link.id;
    });
    const jobs = [];
    for (const row of candidates) {
      if (signal.aborted) break;
      try {
        const detail = await readAllowed(row.original,signal);
        const match = atsRef(detail.url.href);
        if (match?.id !== atsRef(row.original)?.id || match?.board !== ref.board || closedPosting.test(clean(detail.body))) continue;
        const job = makeJob(source,{url:detail.url.href,title:row.title,location:row.location,description:row.description,date:row.date,employment:row.tags,work:row.remote?'Remote':''});
        if (job) jobs.push(job);
      } catch { /* inactive or inaccessible posting */ }
    }
    if (candidates.length && !jobs.length) throw new Error('ATS vacancy pages unavailable');
    return {jobs,collected:candidates.length};
  }
  let candidates:Listing[];
  if (source.personio) candidates = await parsePersonio(source,signal);
  else if (source.oracle) candidates = await parseOracle(source,signal);
  else if (source.redBullIT) {
    const endpoint = 'https://jobs.redbull.com/api/search?functions=4&pageSize=100&locale=en&country=US';
    const response = record(JSON.parse((await readAllowed(endpoint,signal)).body));
    if (!Array.isArray(response.jobs)) throw new Error('Invalid Red Bull Jobs response');
    candidates = response.jobs.flatMap(item => {
      const row = record(item), slug = text(row.slug), location = record(row.location);
      if (!/^[a-z0-9-]+-ref[a-z0-9]+$/i.test(slug) || !text(row.title)) return [];
      return [{url:new URL('/en/'+slug,source.careers).href,title:text(row.title),
        location:[text(location.city),text(location.state),text(location.country)].filter(Boolean).join(', '),
        department:text(record(row.function).name),employment:[text(row.employmentType)]}];
    });
  }
  else {
    const indexes = await Promise.allSettled((source.indexes ?? [source.careers]).map(async value => {
      const response = await readAllowed(value,signal);
      return discoverRacingPostings(source,response.body,response.url);
    }));
    const success = indexes.filter(result=>result.status === 'fulfilled');
    if (!success.length && !source.seedPostings?.length) {
      const error = indexes[0];
      throw error?.status === 'rejected' ? error.reason : new Error('No listing index configured');
    }
    candidates = [...success.flatMap(result=>result.value),...(source.seedPostings ?? []).map(url=>({url}))];
  }
  const distinct = [...new Map(candidates.flatMap(candidate=>{
    const url = racingPostingURL(source,candidate.url);
    return url ? [[url.href,{...candidate,url:url.href}] as const] : [];
  })).values()].slice(0,48);
  const jobs: Job[] = [];
  let readable = 0;
  for (let i=0;i<distinct.length && !signal.aborted;i+=4) {
    const batch = await Promise.allSettled(distinct.slice(i,i+4).map(async candidate=>{
      const detail = await readAllowed(candidate.url,signal);
      readable++;
      const verified = racingPostingURL(source,detail.url.href);
      if (!verified || postingKey(source,verified) !== postingKey(source,new URL(candidate.url))) return;
      const info = postingMetadata(source,detail.body,verified,candidate);
      return info && makeJob(source,info);
    }));
    for (const result of batch) if (result.status==='fulfilled' && result.value) jobs.push(result.value);
  }
  if (distinct.length && !readable) throw new Error('Employer posting pages unavailable');
  return {jobs,collected:distinct.length};
}
