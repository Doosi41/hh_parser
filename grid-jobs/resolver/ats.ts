import { list, record, text } from './html.ts';
import { publicURL } from './http.ts';

export type Provider = 'Greenhouse' | 'Lever' | 'Ashby' | 'SmartRecruiters' | 'Pinpoint';
export type AtsRef = { provider:Provider; board:string; id?:string; region?:'eu' };
export interface Candidate {
  title: string;
  company: string;
  location: string;
  description: string;
  original: string;
  apply?: string;
  ats?: AtsRef;
  companyConfirmed?: boolean;
  reference?: string;
  date?: string;
  deadline?: string;
  remote?: boolean;
  tags?: string[];
}

export function atsRef(value:string): AtsRef | undefined {
  let url:URL;
  try { url = publicURL(value); } catch { return; }
  const [board,second,third] = url.pathname.split('/').filter(Boolean);
  const slug = /^[\w.-]{1,100}$/;
  const uuid = /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i;
  if (/^[a-z0-9-]+\.pinpointhq\.com$/.test(url.hostname)) {
    const match = url.pathname.match(/^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?postings\/([^/]+)(?:\/applications\/new)?\/?$/i);
    const candidate = match?.[1];
    if (candidate && uuid.test(candidate)) return {provider:'Pinpoint',board:url.hostname.split('.')[0],id:candidate};
    return url.pathname === '/' ? {provider:'Pinpoint',board:url.hostname.split('.')[0]} : undefined;
  }
  if (!board || !slug.test(board)) return;
  if (['boards.greenhouse.io','job-boards.greenhouse.io','boards.eu.greenhouse.io','job-boards.eu.greenhouse.io'].includes(url.hostname)) {
    if (second && (second !== 'jobs' || !third || !/^\d+$/.test(third))) return;
    return {provider:'Greenhouse',board,id:third,region:url.hostname.includes('.eu.')?'eu':undefined};
  }
  if (['jobs.lever.co','jobs.eu.lever.co','jobs.ashbyhq.com'].includes(url.hostname)) {
    if (second && !uuid.test(second)) return;
    return {provider:url.hostname.endsWith('lever.co')?'Lever':'Ashby',board,id:second,region:url.hostname.includes('.eu.')?'eu':undefined};
  }
  if (url.hostname === 'jobs.smartrecruiters.com') {
    const id = second?.match(/^(\d+)(?:-|$)/)?.[1];
    if (second && !id) return;
    return {provider:'SmartRecruiters',board,id};
  }
}

type GetJSON = (url:string) => Promise<unknown>;

export async function atsCandidates(ref:AtsRef, get:GetJSON, options: {summary?:boolean; remoteOnly?:boolean; full?:boolean} = {}): Promise<Candidate[]> {
  const {provider,board,id,region}=ref;
  const component=encodeURIComponent(board);
  let endpoint:string;
  if (provider === 'Greenhouse') {
    endpoint = `https://boards-api${region ? '.eu' : ''}.greenhouse.io/v1/boards/${component}/jobs` +
      (id ? '/'+id+'?questions=false' : options.summary ? '' : '?content=true');
  } else if (provider === 'Lever') {
    endpoint = `https://api${region ? '.eu' : ''}.lever.co/v0/postings/${component}` + (id ? '/'+id : '') + '?mode=json&limit=100';
  } else if (provider === 'Ashby') {
    endpoint = 'https://api.ashbyhq.com/posting-api/job-board/'+component;
  } else if (provider === 'Pinpoint') {
    endpoint = 'https://'+component+'.pinpointhq.com/postings.json';
  } else {
    endpoint = 'https://api.smartrecruiters.com/v1/companies/'+component+'/postings'+(id ? '/'+id : '?limit=100');
  }
  const payload = await get(endpoint);
  const body = record(payload);
  let results = provider === 'Lever' || provider === 'SmartRecruiters' && id ? list(payload) : provider === 'Pinpoint' ? list(body.data) :
    provider === 'Greenhouse' && id ? [payload] : provider === 'Ashby' || !id ? list(body.jobs ?? body.content) : list(payload);
  if (provider === 'SmartRecruiters' && !id) {
    const summaries = results.map(record).filter(row => !options.remoteOnly || record(row.location).remote === true).slice(0,12);
    results = [];
    for (const row of summaries) {
      const postingId = text(row.id);
      if (!/^\d+$/.test(postingId)) continue;
      const detail = await get(endpoint.split('?')[0]+'/'+postingId);
      if (text(record(detail).id) === postingId) results.push(detail);
    }
  }
  return results.slice(0,options.full && id ? results.length : 500).flatMap(item => {
    const row = record(item);
    if (row.isListed === false || row.active === false || row.visibility && row.visibility !== 'PUBLIC') return [];
    const deadline = Date.parse(text(row.deadline_at));
    if (Number.isFinite(deadline) && deadline <= Date.now()) return [];
    const original = text(row.absolute_url ?? row.hostedUrl ?? row.jobUrl ?? row.postingUrl ?? row.jobAdUrl ?? (provider === 'Pinpoint' ? row.url : undefined));
    const apply = text(row.applyUrl ?? row.apply_url);
    const parsed = atsRef(original);
    const candidateId = parsed?.id ?? text(String(row.id ?? ''));
    const sameBoard = !parsed || parsed.provider === provider && parsed.board.toLowerCase() === board.toLowerCase() &&
      parsed.region === region && (!id || !parsed.id || parsed.id.toLowerCase() === id.toLowerCase());
    if (!original || !sameBoard || id && candidateId.toLowerCase() !== id.toLowerCase()) return [];
    const title = text(row.title ?? row.text ?? row.name);
    const locationData = record(row.location);
    const location = text(row.location ?? record(row.categories).location) ||
      [...new Set([locationData.name,locationData.city,locationData.region,locationData.country].map(text).filter(Boolean))].join(', ');
    const sections = list(record(row.jobAd).sections).map(section => Object.values(record(section)).map(value => text(record(value).text)).join(' ')).join(' ');
    let description = text(row.descriptionPlain ?? row.content ?? row.description) || sections;
    if (options.full) {
      if (provider === 'Lever') {
        description = [description,...list(row.lists).flatMap(item=>[text(record(item).text),text(record(item).content)]),
          text(row.additionalPlain ?? row.additional)].filter(Boolean).join('\n\n');
      } else if (provider === 'SmartRecruiters') {
        description = Object.values(record(record(row.jobAd).sections)).map(section=>text(record(section).text)).filter(Boolean).join('\n\n') || description;
      } else if (!description) description = text(row.descriptionHtml);
    }
    const workplace = text(row.workplaceType ?? row.workplace_type).toLowerCase();
    const remote = row.isRemote === true || locationData.remote === true || workplace === 'remote' ||
      !workplace && row.isRemote !== false && locationData.remote !== false && /\bremote\b/i.test(location);
    const confirmedCompany=text(row.company_name ?? row.companyName ?? record(row.company).name);
    return [{title,company:confirmedCompany || text(body.name) || board,companyConfirmed:Boolean(confirmedCompany),
      location,description,
      original,apply:apply || undefined,ats:{provider,board,id:candidateId || undefined,region},
      ...(options.full ? {deadline:text(row.application_deadline ?? row.deadline_at ?? row.expirationDate)} : {}),
      reference:text(String(row.requisition_id ?? row.refNumber ?? '')),
      date:text(row.publishedAt ?? row.first_published ?? row.releasedDate ?? row.updated_at) ||
        (typeof row.createdAt === 'number' && Number.isFinite(row.createdAt) ? new Date(row.createdAt).toISOString() : ''),
      remote,tags:[text(row.employmentType ?? row.employment_type_text ?? record(row.categories).commitment ?? record(row.typeOfEmployment).label)].filter(Boolean)}];
  });
}
