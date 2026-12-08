import { isTechJob } from '../types.ts';
import type { Candidate } from './ats.ts';
import { pageLinks } from './html.ts';
import { parsedJobs, readAllowed } from './index.ts';
import { companyKey, decode, normalized } from './text.ts';

export interface CareerSource {
  name: string;
  careers: string;
  country?: string;
  aliases?: string[];
  sitemap?: string;
  priorityPostingIds?: string[];
  adapter?: 'telecom' | 'beeline' | 'kompanion' | 'epam';
}

const paths = {
  telecom: /^\/ru\/o-kompanii\/job\/professional\/[^/]+\/?$/,
  beeline: /^\/ru\/jobs\/jobs\/[^/]+\.html$/,
  kompanion: /^\/ru\/career\/[0-9a-f]{32}\/$/,
  epam: /^\/en\/vacancy\/[\w-]+_en$/,
};

export function careerURLs(source:CareerSource, body:string, base:URL) {
  const links = source.sitemap ?
    [...body.matchAll(/<loc>\s*([^<]+)\s*<\/loc>/g)].map(([,value]) => ({url:decode(value.trim()),label:''})) :
    pageLinks(body,base);
  const prefix = source.name === 'MBANK' ? '/career/' : base.pathname.replace(/\/?$/,'/');
  const origin = new URL(source.careers).origin;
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

export function publishedCareerJob(source:CareerSource, body:string, url:URL): Candidate | undefined {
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
  } else if (source.adapter === 'kompanion') {
    title = title.replace(/^.*?в поисках кандидата на позицию:\s*/i,'');
    application = /Откликнуться на вакансию/i.test(body) && /<form\b/i.test(body);
  } else {
    application = (/<form\b|vacancy-application/i.test(body)) && /apply now|откликнуться/i.test(body);
  }
  if (title && application) return {title,company:source.name,location:/\bBishkek\b|Бишкек/i.test(clean(body.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,''))) ?
    'Bishkek' : '',description:'',original:url.href};
}

export async function careerCandidates(source:CareerSource, signal:AbortSignal): Promise<Candidate[]> {
  const feed = await readAllowed(source.sitemap ?? source.careers,signal);
  let urls = careerURLs(source,feed.body,feed.url);
  if (source.priorityPostingIds?.length) {
    const preferred = urls.filter(url => source.priorityPostingIds!.some(id => url.endsWith('-'+id+'_en')));
    const remaining = urls.filter(url => !preferred.includes(url));
    const start = remaining.length ? Math.floor(Date.now()/3_600_000)*20 % remaining.length : 0;
    urls = [...preferred,...remaining.slice(start),...remaining.slice(0,start)];
  }
  const candidates: Candidate[] = [];
  const limit = source.adapter === 'epam' ? 24 : 16;
  for (let offset = 0; offset < Math.min(limit,urls.length) && !signal.aborted; offset += 4) {
    const results = await Promise.allSettled(urls.slice(offset,offset+4).map(async url => {
      const detail = await readAllowed(url,signal);
      if (new URL(url).pathname.replace(/\/$/,'') !== detail.url.pathname.replace(/\/$/,'')) return;
      return publishedCareerJob(source,detail.body,detail.url);
    }));
    for (const result of results) {
      if (result.status === 'fulfilled' && result.value) candidates.push(result.value);
    }
  }
  return candidates;
}
