import { XMLParser } from 'fast-xml-parser';
import { applicationURL, listingURL, type Job, type Source } from './types.ts';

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
  salary?: string;
};
type Download = (url: string, headers?: Record<string,string>) => Promise<Response>;
type Load = (download: Download) => Promise<Listing[]>;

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

// For community posts, accept only an unambiguous job-specific ATS link supplied by the author.
const atsJobPaths: Record<string,RegExp> = {
  'jobs.ashbyhq.com': /^\/[^/]+\/[0-9a-f-]{36}(?:\/|$)/i,
  'jobs.lever.co': /^\/[^/]+\/[0-9a-f-]{36}(?:\/|$)/i,
  'job-boards.greenhouse.io': /^\/[^/]+\/jobs\/\d+(?:\/|$)/,
  'job-boards.eu.greenhouse.io': /^\/[^/]+\/jobs\/\d+(?:\/|$)/,
  'boards.greenhouse.io': /^\/[^/]+\/jobs\/\d+(?:\/|$)/,
  'apply.workable.com': /^\/[^/]+\/j\/[a-z0-9]+(?:\/|$)/i,
  'jobs.smartrecruiters.com': /^\/[^/]+\/\d+(?:-|\/|$)/,
};

function postedApplication(comment: string) {
  const candidates = new Set<string>();
  for (const [,href] of comment.matchAll(/<a\s[^>]*?\bhref=["']([^"']+)["']/gi)) {
    const url = applicationURL('Hacker News',plain(href));
    if (url && Object.hasOwn(atsJobPaths,url.hostname) && atsJobPaths[url.hostname].test(url.pathname)) {
      candidates.add(url.href);
    }
  }
  return candidates.size === 1 ? [...candidates][0] : undefined;
}

const remote = /\b(?:fully remote|100% remote|remote (?:only|position|role|work)|position is remote|work from (?:home|anywhere))\b/i;

function localLocation(city: unknown, country: unknown) {
  const locality = text(city);
  const countryName = text(country);
  if (!/^(?:kg|kyrgyzstan|кыргызстан|киргизия|кыргызская республика)$/i.test(countryName) && countryName) {
    return [locality,countryName].filter(Boolean).join(', ');
  }
  const formatted = /^(?:бишкек|bishkek)$/i.test(locality) ? 'Bishkek (Бишкек)' : locality;
  return [formatted, 'Kyrgyzstan'].filter(Boolean).join(', ');
}

// Read only public posting metadata. Description HTML and contact details are discarded.
function listingPages(source: 'Hire.kg' | 'DevKG', url: string): Load {
  return async download => {
    const page = await (await download(url)).text();
    const paths = [...new Set(Array.from(
      page.matchAll(/href="(\/ru\/vakansiya-[a-z0-9-]+-\d+)"(?=\s|>)/gi),
      match => match[1],
    ))].slice(0, 20);
    if (!paths.length && !page.includes('<link rel="canonical"')) throw new Error('Invalid jobs page');
    const listings: Listing[] = [];
    let successfulPages = 0;
    for (let offset = 0; offset < paths.length; offset += 4) {
      const batch = await Promise.allSettled(paths.slice(offset, offset+4).map(async path => {
        const href = new URL(path, url).href;
        const html = await (await download(href)).text();
        const scripts = html.matchAll(/<script\b[^>]*\btype=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi);
        for (const [,script] of scripts) {
          let data: Row;
          try { data = JSON.parse(script); } catch { continue; }
          if (data?.['@type'] !== 'JobPosting') continue;
          const end = Date.parse(text(data.validThrough));
          if (Number.isFinite(end) && end < Date.now()) return null;
          const organization = rows(data.hiringOrganization)[0];
          const address = rows(rows(data.jobLocation)[0]?.address)[0];
          const baseSalary = rows(data.baseSalary)[0];
          const value = rows(baseSalary?.value)[0];
          return {
            title:data.title, company:organization?.name, date:data.datePosted,
            url:listingURL(source,text(data.url))?.href ?? href,
            location:localLocation(address?.addressLocality,address?.addressCountry),
            salary:salary(value?.minValue ?? value?.value,value?.maxValue,baseSalary?.currency,value?.unitText),
            tags:labels(data.employmentType).map(tag => tag === 'INTERN' ? 'Internship' : tag.toLowerCase().replaceAll('_',' ')),
          };
        }
        return null;
      }));
      for (const result of batch) {
        if (result.status === 'fulfilled') {
          successfulPages++;
          if (result.value) listings.push(result.value);
        }
      }
    }
    if (paths.length && !successfulPages) throw new Error('Job detail pages unavailable');
    return listings;
  };
}

const hh: Load = async download => {
  const region = process.env.HH_REGION === 'ru' ? 'ru' : 'kg';
  const query = new URLSearchParams({
    host: region === 'ru' ? 'hh.ru' : 'headhunter.kg',
    area: process.env.HH_AREA || (region === 'ru' ? '113' : '48'),
    per_page:'100',
    order_by:'publication_time',
  });
  for (const role of ['156','160','10','12','150','25','165','34','36','73','155','96','164','104','157','107','112','113','148','114','116','121','124','125','126']) {
    query.append('professional_role', role);
  }
  const headers: Record<string,string> = {
    'HH-User-Agent':process.env.HH_USER_AGENT || 'GridJobs/0.3',
  };
  const token = process.env.HH_ACCESS_TOKEN?.trim();
  if (token) headers.Authorization = 'Bearer ' + token;
  const data = await (await download('https://api.hh.ru/vacancies?'+query, headers)).json();
  if (!Array.isArray(data.items)) throw new Error('Invalid HeadHunter jobs feed');
  return rows(data.items).map(row => {
    const candidates = [rows(row.salary_range)[0],rows(row.salary)[0]];
    const pay = candidates.find(Boolean);
    const city = rows(row.area)[0]?.name;
    const employment = rows(row.employment_form)[0] ?? rows(row.employment)[0];
    return {
      id:row.id, title:row.name, company:rows(row.employer)[0]?.name, date:row.published_at,
      url:row.alternate_url, location:localLocation(city,region === 'ru' ? 'Russia' : 'Kyrgyzstan'),
      salary:salary(pay?.from,pay?.to,pay?.currency),
      tags:employment?.id === 'probation' ? ['Internship'] : [],
    };
  });
};

const adapters: Record<Source,Load> = {
  HeadHunter: hh,
  'Hire.kg': listingPages('Hire.kg', 'https://hire.kg/ru/rabota'),
  DevKG: listingPages('DevKG', 'https://devkg.com/ru/rabota'),
  'Remote OK': json('https://remoteok.com/api', row => ({
    id:row.id, title:row.position, company:row.company, date:row.date,
    url:row.url, applyUrl:row.apply_url, location:row.location, tags:row.tags, salary:salary(row.salary_min,row.salary_max,'USD'),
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
      date:row.pubDate, url:row.link, location:plain(row.region), tags:[...labels(row.category),...labels(row.type)],
    };
  }),
  Arbeitnow: json('https://www.arbeitnow.com/api/job-board-api', row => row.remote === true ? {
    title:row.title, company:row.company_name, date:row.created_at, url:row.url,
    location:row.location, tags:[...labels(row.tags),...labels(row.job_types)],
  } : null, 'data'),
  'Remote First Jobs': json('https://remotefirstjobs.com/api/search-jobs', row => ({
    title:row.title, company:row.company_name, date:row.published_at, url:row.url,
    location:labels(row.locations).join(', '), tags:[...labels(row.category),...labels(row.seniority)],
  }), 'jobs'),
  '4dayweek.io': json('https://4dayweek.io/api/v2/jobs?work_arrangement=remote&limit=50', row => row.work_arrangement === 'remote' ? {
    title:row.title, company:rows(row.company)[0]?.name, date:row.posted_at, url:row.url,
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
      location, date:row.pubDate, url:row.link, tags:['Python'],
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
        url:`https://news.ycombinator.com/item?id=${commentId}`, applyUrl:postedApplication(comment), tags:['Remote']}];
    });
  },
};

export async function loadSource(source: Source, download: Download): Promise<Job[]> {
  const listings = await adapters[source](download);
  return listings.flatMap(listing => {
    const title = text(listing.title);
    const url = listingURL(source,text(listing.url));
    if (!title || !url) return [];
    const date = timestamp(listing.date);
    return [{
      id:`${source}:${listing.id ?? url.pathname+url.search}`, source, title,
      company:text(listing.company), location:text(listing.location),
      tags:labels(listing.tags), salary:listing.salary ?? '', url:url.href,
      applyUrl:applicationURL(source,text(listing.applyUrl))?.href,
      date:Number.isFinite(date) ? new Date(date).toISOString() : '',
    }];
  });
}
