import { isTechJob, jobExperience } from '../../shared/types.ts';
import type { Candidate } from './ats.ts';
import { pageLinks, record, text } from './html.ts';
import { parsedJobs, readAllowed } from './index.ts';
import { companyKey, decode, normalized } from './text.ts';

export interface CareerSource {
  name: string;
  careers: string;
  country?: string;
  aliases?: string[];
  sitemap?: string;
  priorityPostingIds?: string[];
  adapter?: keyof typeof paths;
}

const paths = {
  telecom: /^\/ru\/o-kompanii\/job\/professional\/[^/]+\/?$/,
  beeline: /^\/ru\/jobs\/jobs\/[^/]+\.html$/,
  kompanion: /^\/ru\/career\/[0-9a-f]{32}\/$/,
  reviro: /^\/vacancies\/[\w-]+\/?$/,
  kolesa: /^\/career\/job\/[\w-]+\/?$/,
  uzum: /^\/career\/ru\/vacancies\/\d+\/?$/,
  epam: /^\/en\/vacancy\/[\w-]+_en$/,
};

export function careerURLs(source:CareerSource, body:string, base:URL) {
  const links = source.sitemap ?
    [...body.matchAll(/<loc>\s*([^<]+)\s*<\/loc>/g)].map(([,value]) => ({url:decode(value.trim()),label:''})) :
    pageLinks(body,base);
  const prefix = source.name === 'MBANK' ? '/career/' : base.pathname.replace(/\/?$/,'/');
  const origin = new URL(source.careers).origin;
  const priority = (label:string) => {
    const job = {title:label,tags:[]};
    return Number(isTechJob(job))*2 + Number(jobExperience(job).some(level => ['Internship','Junior','Middle'].includes(level)));
  };
  if (source.adapter === 'uzum') {
    const titles = new Map<string,string>();
    for (const [anchor] of body.matchAll(/<a\b[^>]+data-analytics-props="[^"]+"[^>]*>/g)) {
      const data = anchor.match(/data-analytics-props="([^"]+)"/)?.[1];
      const href = anchor.match(/href="([^"]+)"/)?.[1];
      if (!data || !href) continue;
      try {
        const title = text(record(JSON.parse(decode(data))).title);
        if (title) titles.set(new URL(href,base).href,title);
      } catch { /* malformed analytics metadata is optional */ }
    }
    for (const link of links) if (titles.has(link.url)) link.label = titles.get(link.url)!;
  }
  links.sort((a,b) => priority(b.label)-priority(a.label));
  return [...new Set(links.flatMap(link => {
    const url = URL.parse(link.url);
    if (!url || url.origin !== origin || url.search || url.hash) return [];
    const matches = source.adapter ? paths[source.adapter].test(url.pathname) :
      url.pathname.startsWith(prefix) && /^[^/]+\/?$/.test(url.pathname.slice(prefix.length));
    return matches && (source.adapter !== 'epam' ||
      isTechJob({title:url.pathname.split('/').pop()!.replaceAll('-',' '),tags:[]})) ? [url.href] : [];
  }))];
}

const clean = (html:string) => decode(html.replace(/<!--[\s\S]*?-->|<[^>]+>/g,' ').replace(/\s+/g,' ')).trim();

export function publishedCareerJob(source:CareerSource, body:string, url:URL, includeAll = false): Candidate | undefined {
  const heading = clean(body.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1] ?? '');
  const aliases = [source.name,...source.aliases ?? []].map(companyKey);
  const structured = parsedJobs(body,url).find(job => normalized(job.title) === normalized(heading) && aliases.includes(companyKey(job.company)));
  if (structured) {
    if (source.adapter === 'epam' && !/kyrgyzstan|bishkek|кыргызстан|бишкек/i.test(structured.location)) return;
    return {...structured,original:url.href};
  }
  if (source.adapter === 'epam' || /"validThrough"\s*:/.test(body)) return;
  let title = heading;
  let application = false;
  if (source.adapter === 'telecom') {
    title = clean(body.match(/<span\b[^>]*class="detail-page__title"[^>]*>([\s\S]*?)<\/span>/i)?.[1] ?? '');
    application = /cv-form-wrapper/.test(body) && /Прикрепить резюме/i.test(body);
  } else if (source.adapter === 'beeline') {
    application = /job-page__resume-email/.test(body) && /mailto:[^"\s]+@beeline\.kg/i.test(body);
  } else if (source.adapter === 'reviro') {
    application = /Apply for the job/i.test(body) && /<form\b/i.test(body);
  } else if (source.adapter === 'kolesa') {
    application = /href="[^"]+#form"/i.test(body) && /Откликнуться на(?:\s|&nbsp;)+вакансию/i.test(clean(body));
  } else if (source.adapter === 'uzum') {
    title = clean(body.match(/<h2\b[^>]*>([\s\S]*?)<\/h2>/i)?.[1] ?? '');
    application = /Отклик на вакансию/i.test(body) && /<form\b/i.test(body);
  } else if (source.adapter === 'kompanion') {
    title = title.replace(/^.*?в поисках кандидата на позицию:\s*/i,'');
    application = /Откликнуться на вакансию/i.test(body) && /<form\b/i.test(body);
  } else {
    application = (/<form\b|vacancy-application/i.test(body)) && /apply now|откликнуться/i.test(body);
  }
  if (!title || !application || !includeAll && !isTechJob({title,tags:[]})) return;
  const location = source.adapter === 'uzum' ?
    clean(body.match(/<[^>]+class="[^"]*(?:job-description|vacancy-info|vacancy-header|vacancy-description)_description[^"]*"[^>]*>([\s\S]*?)<\//i)?.[1] ?? '') :
    /\bBishkek\b|Бишкек/i.test(clean(body.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,''))) ? 'Bishkek' : '';
  return {title,company:source.name,location,description:'',original:url.href};
}

export async function careerCandidates(source:CareerSource, signal:AbortSignal, includeAll = false): Promise<Candidate[]> {
  const feed = await readAllowed(source.sitemap ?? source.careers,signal);
  let urls = careerURLs(source,feed.body,feed.url);
  if (source.priorityPostingIds?.length) {
    const preferred = urls.filter(url => source.priorityPostingIds!.some(id => url.endsWith('-'+id+'_en')));
    const remaining = urls.filter(url => !preferred.includes(url));
    const start = remaining.length ? Math.floor(Date.now()/3_600_000)*20 % remaining.length : 0;
    urls = [...preferred,...remaining.slice(start),...remaining.slice(0,start)];
  }
  const candidates: Candidate[] = [];
  let readable = 0;
  const limit = source.adapter === 'epam' ? 24 : 16;
  for (let offset = 0; offset < Math.min(limit,urls.length) && !signal.aborted; offset += 4) {
    const results = await Promise.allSettled(urls.slice(offset,offset+4).map(async url => {
      const detail = await readAllowed(url,signal);
      readable++;
      if (new URL(url).pathname.replace(/\/$/,'') !== detail.url.pathname.replace(/\/$/,'')) return;
      return publishedCareerJob(source,detail.body,detail.url,includeAll);
    }));
    for (const result of results) {
      if (result.status === 'fulfilled' && result.value) candidates.push(result.value);
    }
  }
  if (urls.length && !readable) throw new Error('Employer job pages unavailable');
  return candidates;
}
