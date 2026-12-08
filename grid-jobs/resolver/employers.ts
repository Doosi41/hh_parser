import { applicationURL, isTechJob, type Job, type Feed } from '../types.ts';
import { atsCandidates, atsRef, type Candidate } from './ats.ts';
import { headPublic } from './http.ts';
import { readATS } from './index.ts';
import { careerCandidates, type CareerSource } from './careers.ts';
import { companyKey } from './text.ts';

interface Employer extends CareerSource { board?: string }

export const employers: Employer[] = [
  {name:'O! (Nur Telecom)',careers:'https://o.kg/ru/o-kompanii/job/professional/',country:'Kyrgyzstan',adapter:'telecom',aliases:['НУР Телеком']},
  {name:'Beeline',careers:'https://beeline.kg/ru/jobs',country:'Kyrgyzstan',adapter:'beeline',aliases:['Скай Мобайл']},
  {name:'Банк Компаньон',careers:'https://www.kompanion.kg/ru/career/',sitemap:'https://www.kompanion.kg/sitemap.xml',
    country:'Kyrgyzstan',adapter:'kompanion',aliases:['Kompanion Bank','ЗАО Банк Компаньон']},
  {name:'EPAM Systems',careers:'https://careers.epam.com/en/jobs/kyrgyzstan',sitemap:'https://careers.epam.com/sitemap.xml.gz',
    priorityPostingIds:['blt3f66b464fd2d8d84','blt9f57de402c3c425e'],country:'Kyrgyzstan',adapter:'epam',aliases:['EPAM','EPAM Systems, Inc.']},
  {name:'GitLab', careers:'https://about.gitlab.com/jobs/', board:'https://job-boards.greenhouse.io/gitlab'},
  {name:'Sysdig', careers:'https://sysdig.com/careers/', board:'https://jobs.lever.co/sysdig'},
  {name:'Supabase', careers:'https://supabase.com/careers', board:'https://jobs.ashbyhq.com/supabase'},
  {name:'Linear', careers:'https://linear.app/careers', board:'https://jobs.ashbyhq.com/linear'},
  {name:'Devoteam', careers:'https://www.devoteam.com/careers/', board:'https://jobs.smartrecruiters.com/Devoteam'},
  {name:'Mad Devs', careers:'https://maddevs.io/careers/', country:'Kyrgyzstan', aliases:['Mad Devs LLC']},
  {name:'MBANK', careers:'https://mbank.kg/yuridichecskiye-litsa/career/list', country:'Kyrgyzstan', aliases:['Коммерческий банк Кыргызстан']},
];

const sameOrigin = (a:URL,b:URL) => a.origin === b.origin;
const ttl = 15 * 60_000;
const staleLimit = 60 * 60_000;
const cache = new Map<string,{jobs:Job[]; collected:number; freshUntil:number; staleUntil:number}>();
const retries = new Map<string,number>();
const pending = new Map<string,Promise<EmployerFeed>>();
type EmployerFeed = {jobs:Job[]; status:Feed['sources'][number]['status']; collected:number};

async function verify(employer:Employer, candidate:Candidate, signal:AbortSignal): Promise<Job | undefined> {
  const url = applicationURL('Employer',candidate.original);
  if (!url || url.pathname === '/') return;
  const ref = atsRef(url.href);
  let directApply: string | null = null;
  if (employer.board) {
    const board = atsRef(employer.board);
    if (!ref?.id || ref.provider !== board?.provider || ref.region !== board.region ||
        ref.board.toLowerCase() !== board.board.toLowerCase()) return;
    try {
      const page = await headPublic(url.href,signal,(from,to) => sameOrigin(from,to));
      const final = atsRef(page.url.href);
      if (page.status < 200 || page.status >= 300 || final?.id !== ref.id || final.board.toLowerCase() !== ref.board.toLowerCase()) return;
    } catch { return; }
    if (candidate.apply && candidate.apply !== url.href) {
      const apply = applicationURL('Employer',candidate.apply);
      const applyRef = apply && atsRef(apply.href);
      if (apply && applyRef?.id === ref.id && apply.origin === url.origin && applyRef.board.toLowerCase() === ref.board.toLowerCase()) {
        try {
          const page = await headPublic(apply.href,signal,sameOrigin);
          const final = atsRef(page.url.href);
          if (page.status >= 200 && page.status < 300 && final?.id === ref.id &&
              final.board.toLowerCase() === ref.board.toLowerCase()) directApply = page.url.href;
        } catch { /* The verified posting is available if the form is unavailable. */ }
      }
    }
  }
  const location = [candidate.remote && !/\bremote\b/i.test(candidate.location) ? 'Remote' : '',candidate.location,
    employer.country && !candidate.location.toLowerCase().includes(employer.country.toLowerCase()) ? employer.country : ''].filter(Boolean).join(' · ');
  const date = Date.parse(candidate.date ?? '');
  return {
    id:`employer:${companyKey(employer.name)}:${ref?.id ?? url.pathname.replace(/\/$/,'')}`,
    source:'Employer', title:candidate.title, company:employer.name, location, tags:candidate.tags ?? [],
    salary:'', date:Number.isFinite(date) ? new Date(date).toISOString() : '', url:url.href, source_url:url.href,
    company_url:employer.careers, original_url:url.href, direct_apply_url:directApply, ats_provider:ref?.provider ?? null,
    resolution_status:'verified', is_verified:true, verified_at:new Date().toISOString(),
  };
}

export async function fetchEmployer(employer:Employer): Promise<EmployerFeed> {
  const signal = AbortSignal.timeout(employer.adapter === 'epam' ? 12_000 : 8500);
  const board = employer.board ? atsRef(employer.board) : undefined;
  const candidates = board ? await atsCandidates(board,async url => JSON.parse((await readATS(url,signal)).body) as unknown,{summary:true,remoteOnly:true}) :
    await careerCandidates(employer,signal);
  const relevant = candidates.filter(row => (!board || row.remote) && isTechJob({title:row.title,tags:row.tags ?? []}));
  const jobs: Job[] = [];
  for (let offset = 0; offset < Math.min(16,relevant.length) && !signal.aborted; offset+=4) {
    const batch = await Promise.all(relevant.slice(offset,offset+4).map(row => verify(employer,row,signal)));
    jobs.push(...batch.filter(job => job !== undefined));
  }
  if (relevant.length && !jobs.length) throw new Error('Employer URLs could not be verified');
  return {jobs,status:'live',collected:candidates.length};
}

function collectEmployer(employer:Employer): Promise<EmployerFeed> {
  const key = employer.name;
  const previous = cache.get(key);
  const now = Date.now();
  if (previous && previous.freshUntil > now) return Promise.resolve({jobs:previous.jobs,status:'live',collected:previous.collected});
  const fallback = (): EmployerFeed => previous && previous.staleUntil > Date.now() ?
    {jobs:previous.jobs,status:'cached',collected:previous.collected} : {jobs:[],status:'unavailable',collected:0};
  if ((retries.get(key) ?? 0) > now) return Promise.resolve(fallback());
  const active = pending.get(key);
  if (active) return active;
  const request = fetchEmployer(employer).then(feed => {
    cache.set(key,{jobs:feed.jobs,collected:feed.collected,freshUntil:Date.now()+ttl,staleUntil:Date.now()+staleLimit});
    return feed;
  }).catch(() => {
    retries.set(key,Date.now()+60_000);
    return fallback();
  }).finally(() => pending.delete(key));
  pending.set(key,request);
  return request;
}

export async function collectEmployers() {
  return Promise.all(employers.map(async employer => ({employer,...await collectEmployer(employer)})));
}

export function registeredEmployer(company:string) {
  const key = companyKey(company);
  return key ? employers.find(employer => [employer.name,...employer.aliases ?? []].some(name => companyKey(name) === key)) : undefined;
}
