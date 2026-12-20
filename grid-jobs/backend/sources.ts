import { XMLParser } from 'fast-xml-parser';
import { applicationURL, isTechJob, listingURL, type Source, type HHCountry } from '../shared/types.ts';
import { cachedHHHints, loadHHHints, type HHHints } from './resolver/headhunter.ts';
import { pageLinks } from './resolver/html.ts';
import { atsRef } from './resolver/ats.ts';
import { companyKey } from './resolver/text.ts';
import type { ResolverInput } from './resolver/index.ts';

type Row = Record<string, unknown>;
type Listing = {
  id?: unknown;
  title: unknown;
  company?: unknown;
  location?: unknown;
  tags?: unknown;
  date?: unknown;
  url: unknown;
  applyUrl?: unknown;
  employerUrl?: unknown;
  description?: unknown;
  candidateUrls?: string[];
  reference?: unknown;
  readEmployerHints?: boolean;
  salary?: string;
};
type Download = (url: string, headers?: Record<string,string>) => Promise<Response>;
type HHOptions = { country?: HHCountry; onPartial: (loaded: number, total: number) => void };
type Load = (download: Download, regional?: HHOptions) => Promise<Listing[]>;

let hhTokenCache:{value:string;expires:number;host:string}|undefined;
export async function hhAccessToken(host:string,forceCredentials=false):Promise<string|undefined> {
  const saved=forceCredentials ? '' : process.env.HH_ACCESS_TOKEN?.trim();
  if (saved) return saved;
  const clientId=process.env.HH_CLIENT_ID?.trim();
  const clientSecret=process.env.HH_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) return undefined;
  if (hhTokenCache && hhTokenCache.host===host && hhTokenCache.expires>Date.now()+30_000) return hhTokenCache.value;
  const controller=AbortSignal.timeout(10_000);
  const response=await fetch(`https://api.hh.ru/token?host=${encodeURIComponent(host)}`,{
    method:'POST',redirect:'error',signal:controller,
    headers:{'content-type':'application/x-www-form-urlencoded','HH-User-Agent':process.env.HH_USER_AGENT || 'GridJobs/0.3'},
    body:new URLSearchParams({grant_type:'client_credentials',client_id:clientId,client_secret:clientSecret}),
  });
  if (!response.ok) throw new Error(`HeadHunter token endpoint returned HTTP ${response.status}`);
  const payload=await response.json() as {access_token?:unknown;expires_in?:unknown};
  if (typeof payload.access_token!=='string' || !payload.access_token) throw new Error('HeadHunter token response did not include an access token');
  const lifetime=typeof payload.expires_in==='number' ? payload.expires_in*1000 : 60*60_000;
  hhTokenCache={value:payload.access_token,expires:Date.now()+lifetime,host};
  return payload.access_token;
}

const text = (value: unknown) => typeof value === 'string' ? value.trim() : '';
const list = (value: unknown) => Array.isArray(value) ? value : value == null ? [] : [value];
const labels = (value: unknown) => list(value).map(text).filter(Boolean);
const rows = (value: unknown): Row[] => list(value).filter(
  (entry): entry is Row => entry !== null && typeof entry === 'object' && !Array.isArray(entry),
);
const timestamp = (value: unknown) => typeof value === 'number' ? value * 1000 : Date.parse(text(value));

function salary(min: unknown, max: unknown, currency: unknown, period?: unknown, divisor = 1) {
  const amounts = [min, max].map(Number).filter(n => Number.isFinite(n) && n > 0);
  const range = [...new Set(amounts)].map(n => (n / divisor).toLocaleString('en')).join('–');
  const unit = text(period);
  return range ? [range, text(currency), unit && '/ ' + unit].filter(Boolean).join(' ') : '';
}

function json(url: string, map: (row: Row) => Listing | null, key?: string): Load {
  return async download => {
    const payload = await (await download(url)).json();
    const entries = key ? payload?.[key] : payload;
    if (!Array.isArray(entries)) throw new Error('Invalid JSON job feed');
    return rows(entries).flatMap(row => map(row) ?? []);
  };
}

const xml = new XMLParser({ parseTagValue: false, processEntities: false });
function rss(url: string, map: (row: Row) => Listing | null): Load {
  return async download => {
    const payload = await (await download(url)).text();
    if (/<!DOCTYPE/i.test(payload)) throw new Error('Unexpected RSS doctype');
    const channel = xml.parse(payload)?.rss?.channel;
    if (!channel) throw new Error('Invalid RSS job feed');
    return rows(channel.item).flatMap(row => map(row) ?? []);
  };
}

// Decode the standard XML entities without interpreting HTML from job descriptions.
function plain(value: unknown) {
  const entities: Record<string,string> = {amp:'&',lt:'<',gt:'>',quot:'"',apos:"'"};
  return text(value).replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (match, entity: string) => {
    if (entity[0] !== '#') return entities[entity] ?? match;
    const code = entity[1].toLowerCase() === 'x' ? parseInt(entity.slice(2),16) : Number(entity.slice(1));
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : match;
  });
}

function postedApplication(html: string) {
  const candidates = [...new Set(pageLinks(html).map(link => link.url).filter(url => atsRef(url)?.id))];
  return candidates.length === 1 ? candidates[0] : undefined;
}

function postedEmployer(html:string, company:string) {
  if (companyKey(company).length < 3) return undefined;
  const links = pageLinks(html).filter(link => {
    const url = new URL(link.url);
    const host = url.hostname.replace(/^www\./,'');
    const domain = host.split('.')[0];
    return url.protocol === 'https:' && [companyKey(domain), companyKey(host)].includes(companyKey(company)) &&
      (companyKey(link.label) === companyKey(company) || link.label.startsWith('https://') || /careers|jobs/i.test(link.label));
  });
  return links.find(link => new URL(link.url).pathname === '/')?.url ?? links[0]?.url;
}

const remote = /\b(?:fully remote|100% remote|remote (?:only|position|role|work)|position is remote|work from (?:home|anywhere))\b/i;

function localLocation(city: unknown, country: unknown) {
  const locality = text(city);
  const countryName = text(country);
  if (!countryName) return locality;
  if (countryName !== 'Kyrgyzstan') {
    return [locality,countryName].filter(Boolean).join(', ');
  }
  const formatted = /^(?:бишкек|bishkek)$/i.test(locality) ? 'Bishkek (Бишкек)' : locality;
  return [formatted, 'Kyrgyzstan'].filter(Boolean).join(', ');
}

let hhOffset = 0;

const hh: Load = async (download, regional) => {
  const configuredHost=(process.env.HH_HOST || '').trim().toLowerCase();
  const region = process.env.HH_REGION === 'ru' ? 'ru' : 'kg';
  const country = regional?.country;
  const host=country?.host || configuredHost || (region === 'ru' ? 'hh.ru' : 'headhunter.kg');
  const countryName = country?.name ?? (host === 'hh.kz' ? 'Kazakhstan' :
    host === 'headhunter.kg' || host === 'hh.kg' ? 'Kyrgyzstan' : '');
  const query = new URLSearchParams({
    host,
    per_page:'100',
    order_by:'publication_time',
  });
  const area = country?.area || process.env.HH_AREA?.trim();
  if (area) query.set('area',area);
  for (const role of ['156','160','10','12','150','25','165','34','36','73','155','96','164','104','157','107','112','113','148','114','116','121','124','125','126']) {
    query.append('professional_role', role);
  }
  const headers: Record<string,string> = {
    'User-Agent':process.env.HH_USER_AGENT || 'GridJobs/0.3',
    'HH-User-Agent':process.env.HH_USER_AGENT || 'GridJobs/0.3',
  };
  let token = await hhAccessToken(host);
  if (token) headers.Authorization = 'Bearer ' + token;
  const fetchPage = async (page:number) => {
    query.set('page',String(page));
    const result = await download('https://api.hh.ru/vacancies?'+query, headers);
    if (!result.ok) throw new Error(`HeadHunter API returned HTTP ${result.status}`);
    return result;
  };
  let response:Response;
  try { response=await fetchPage(0); }
  catch (error) {
    const hasCredentials=Boolean(process.env.HH_CLIENT_ID?.trim() && process.env.HH_CLIENT_SECRET?.trim());
    if (!hasCredentials || !token || !/HTTP (?:401|403)\b/.test(error instanceof Error ? error.message : '')) throw error;
    token=await hhAccessToken(host,true);
    if (!token) throw error;
    headers.Authorization='Bearer '+token;
    response=await fetchPage(0);
  }
  const data = await response.json();
  if (!Array.isArray(data.items)) throw new Error('Invalid HeadHunter jobs feed');
  const items=rows(data.items);
  const pages=Math.min(typeof data.pages==='number'?data.pages:1,20);
  for(let page=1;page<pages;page++) {
    try {
      const next=await (await fetchPage(page)).json();
      if(!Array.isArray(next.items)) throw new Error('Invalid HeadHunter jobs feed');
      items.push(...rows(next.items));
      if(!next.items.length) break;
    } catch (error) {
      if (!regional || !items.length) throw error;
      regional.onPartial(page, pages);
      break;
    }
  }
  const candidates=items.filter(row => isTechJob({title:text(row.name),tags:[]}));
  const preferred=candidates.slice(hhOffset,hhOffset+4);
  hhOffset = hhOffset+4 >= candidates.length ? 0 : hhOffset+4;
  const details = new Map<string,HHHints>();
  if (token && !regional) {
    // Reuse the same authenticated client and nine-second budget as the list request.
    for (const row of preferred) {
      const id=text(row.id);
      try { details.set(id,await loadHHHints(id,text(rows(row.employer)[0]?.id),headers,download)); }
      catch { break; }
    }
  }
  return items.map(row => {
    const candidates = [rows(row.salary_range)[0],rows(row.salary)[0]];
    const pay = candidates.find(Boolean);
    const city = rows(row.area)[0]?.name;
    const snippet = rows(row.snippet)[0];
    const hints = details.get(text(row.id)) ?? cachedHHHints(text(row.id),text(rows(row.employer)[0]?.id));
    const employment = rows(row.employment_form)[0] ?? rows(row.employment)[0];
    return {
      ...hints,
      description:hints?.description || [text(snippet?.responsibility),text(snippet?.requirement)].filter(Boolean).join(' '),
      id:row.id, title:row.name, company:rows(row.employer)[0]?.name, date:row.published_at,
      url:row.alternate_url, location:localLocation(city,countryName),
      salary:salary(pay?.from,pay?.to,pay?.currency),
      tags:employment?.id === 'probation' ? ['Internship'] : [],
    };
  });
};

type ResearchSource = 'Hire.kg' | 'DevKG' | 'Telegram';
export function isResearchSource(source:Source): source is ResearchSource {
  return source === 'Hire.kg' || source === 'DevKG' || source === 'Telegram';
}

const adapters: Record<Exclude<Source,ResearchSource>,Load> = {
  HeadHunter: hh,
  'Remote OK': json('https://remoteok.com/api', row => ({
    id:row.id, title:row.position, company:row.company, date:row.date,
    url:row.url, applyUrl:row.apply_url, location:row.location, tags:row.tags, description:row.description, readEmployerHints:true, salary:salary(row.salary_min,row.salary_max,'USD'),
  })),
  Jobicy: json('https://jobicy.com/api/jobs?limit=50', row => ({
    id:row.id, title:row.jobTitle, company:row.companyName, date:row.pubDate, url:row.url,
    location:row.jobGeo, tags:[...labels(row.jobIndustry),...labels(row.jobType)],
    salary:salary(row.salaryMin,row.salaryMax,row.salaryCurrency,row.salaryPeriod),
  }), 'jobs'),
  'We Work Remotely': rss('https://weworkremotely.com/remote-jobs.rss', row => {
    const raw = plain(row.title);
    const split = raw.indexOf(': ');
    return {
      title:split >= 0 ? raw.slice(split+2) : raw, company:split >= 0 ? raw.slice(0,split) : '',
      date:row.pubDate, url:row.link, description:row.description, readEmployerHints:true, location:plain(row.region), tags:[...labels(row.category),...labels(row.type)],
    };
  }),
  Arbeitnow: json('https://www.arbeitnow.com/api/job-board-api', row => row.remote === true ? {
    title:row.title, company:row.company_name, date:row.created_at, url:row.url, description:row.description, readEmployerHints:true,
    location:row.location, tags:[...labels(row.tags),...labels(row.job_types)],
  } : null, 'data'),
  'Remote First Jobs': json('https://remotefirstjobs.com/api/search-jobs', row => ({
    title:row.title, company:row.company_name, date:row.published_at, url:row.url,
    location:labels(row.locations).join(', '), tags:[...labels(row.category),...labels(row.seniority)],
  }), 'jobs'),
  '4dayweek.io': json('https://4dayweek.io/api/v2/jobs?work_arrangement=remote&limit=50', row => row.work_arrangement === 'remote' ? {
    title:row.title, company:rows(row.company)[0]?.name, date:row.posted_at, url:row.url, employerUrl:rows(row.company)[0]?.website, description:row.description,
    location:[...new Set(rows(row.locations).map(place => text(place.country)).filter(Boolean))].join(', '),
    tags:[...labels(row.category),...rows(row.skills).map(skill => text(skill.name))],
    salary:salary(row.salary_min,row.salary_max,row.salary_currency,row.salary_period,100),
  } : null, 'data'),
  'WordPress Jobs': rss('https://jobs.wordpress.net/feed/', row => {
    const title = plain(row.title);
    if (!/\bremote\b/i.test(title) && !remote.test(plain(row.description))) return null;
    return {title, date:row.pubDate, url:row.link, tags:['WordPress']};
  }),
  'Python Job Board': rss('https://www.python.org/jobs/feed/rss/', row => {
    const location = plain(row.description).split(/\r?\n|<p>/i)[0].trim();
    if (!/^remote\b/i.test(location)) return null;
    const raw = plain(row.title);
    const split = raw.lastIndexOf(', ');
    return {
      title:split >= 0 ? raw.slice(0,split) : raw, company:split >= 0 ? raw.slice(split+2) : '',
      location, date:row.pubDate, url:row.link, description:row.description, readEmployerHints:true, tags:['Python'],
    };
  }),
  'Django Jobs': rss('https://djangojobs.net/jobs/feed/', row => {
    if (text(row['job:work_mode']).toLowerCase() !== 'remote') return null;
    const raw = plain(row.title);
    const suffix = ' at ' + plain(row['job:company']);
    return {
      title:raw.endsWith(suffix) ? raw.slice(0,-suffix.length) : raw, company:plain(row['job:company']),
      location:plain(row['job:location']), date:row.pubDate, url:row.link,
      applyUrl:plain(row['job:apply_url']), tags:labels(row.category),
    };
  }),
  'Hacker News': async download => {
    const base = 'https://hn.algolia.com/api/v1/search_by_date';
    const threads = new URLSearchParams({
      query:'Ask HN: Who is hiring?', tags:'ask_hn,author_whoishiring', hitsPerPage:'5',
    });
    const threadResponse = await (await download(base+'?'+threads)).json();
    const thread = rows(threadResponse.hits).find(row => /^Ask HN: Who is hiring\?/i.test(text(row.title)));
    const id = text(thread?.objectID);
    if (!/^\d+$/.test(id)) throw new Error('Hiring thread unavailable');
    const comments = new URLSearchParams({query:'remote', tags:'comment,story_'+id, hitsPerPage:'80'});
    const response = await (await download(base+'?'+comments)).json();
    if (!Array.isArray(response.hits)) throw new Error('Invalid Hacker News comments');
    return rows(response.hits).flatMap(row => {
      const commentId = text(row.objectID);
      if (String(row.parent_id) !== id || !/^\d+$/.test(commentId)) return [];
      const comment = text(row.comment_text);
      const header = plain(comment.split(/<p>|<br\s*\/?\s*>/i)[0].replace(/<[^>]*>/g,''));
      const parts = header.split('|').map(part => part.trim());
      const location = parts.find(part => /\bremote\b/i.test(part) && !/\bno remote\b|remote.*\b(?:unavailable|not offered|not allowed)\b/i.test(part));
      const [company,title] = parts;
      if (!company || !title || !location || location === company || title === location || title.length > 180) return [];
      return [{company, title, location, date:row.created_at,
        url:`https://news.ycombinator.com/item?id=${commentId}`, applyUrl:postedApplication(comment), description:comment, readEmployerHints:true, tags:['Remote']}];
    });
  },
};

export async function loadSource(source: Source, download: Download, regional?: HHOptions): Promise<ResolverInput[]> {
  if (isResearchSource(source)) return [];
  const listings = await adapters[source](download, regional);
  return listings.flatMap(listing => {
    const title = text(listing.title);
    const url = listingURL(source,text(listing.url));
    if (!title || !url) return [];
    const date = timestamp(listing.date);
    const company=text(listing.company);
    const description=text(listing.description).slice(0,16_000);
    const applyUrl=applicationURL(source,text(listing.applyUrl))?.href ||
      (listing.readEmployerHints ? postedApplication(description) : undefined);
    const employerUrl=applicationURL(source,text(listing.employerUrl))?.href ||
      (listing.readEmployerHints ? postedEmployer(description,company) : undefined);
    const candidateUrls=listing.readEmployerHints ? [...new Set(pageLinks(description)
      .map(link => link.url).filter(value => atsRef(value) && !atsRef(value)?.id))].slice(0,4) : [];
    return [{
      id:`${source}:${listing.id ?? url.pathname+url.search}`, source, title,
      company, location:text(listing.location),
      tags:labels(listing.tags), salary:listing.salary ?? '', url:url.href,
      source_url:url.href,applyUrl,employerUrl,description:description || undefined,candidateUrls,reference:text(listing.reference),
      date:Number.isFinite(date) ? new Date(date).toISOString() : '',
    }];
  });
}
