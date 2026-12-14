import {applicationURL,listingURL,type Job} from '../types.ts';
import {hhAccessToken} from '../sources.ts';
import {atsCandidates,atsRef} from './ats.ts';
import {postingData,record,text} from './html.ts';
import {requestPublic} from './http.ts';
import {readAllowed,readATS} from './index.ts';
import {decode,normalized} from './text.ts';

export function descriptionText(raw:string) {
  const markup = decode(raw).replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi,'')
    .replace(/<li\b[^>]*>/gi,'\n• ').replace(/<\/?(?:p|div|br|h[1-6]|ul|ol|tr)\b[^>]*>/gi,'\n')
    .replace(/<[^>\n]+>/g,'');
  return decode(markup).replace(/\r/g,'').replace(/[^\S\n]+/g,' ').replace(/ *\n */g,'\n')
    .replace(/\n{3,}/g,'\n\n').trim();
}

export async function vacancyDetails(job:Job,signal:AbortSignal) {
  if (job.source==='HeadHunter') {
    const url=listingURL(job.source,job.source_url ?? job.url);
    const id=url?.pathname.match(/^\/vacancy\/(\d+)\/?$/)?.[1];
    if (!url || !id) return {description:''};
    const token=await hhAccessToken(url.hostname);
    const headers:Record<string,string>={'HH-User-Agent':process.env.HH_USER_AGENT || 'GridJobs/0.3'};
    if (token) headers.Authorization='Bearer '+token;
    const response=await requestPublic('https://api.hh.ru/vacancies/'+id,signal,()=>false,undefined,headers);
    if (response.status!==200) return {description:''};
    const data=record(JSON.parse(response.body));
    return String(data.id)===id && !data.archived ? {description:descriptionText(text(data.description)),deadline:text(data.expires_at)} : {description:''};
  }
  const url=job.is_verified && applicationURL(job.source,job.original_url ?? '');
  if (!url) return {description:''};
  const ref=atsRef(url.href);
  if (ref?.id) {
    const candidates=await atsCandidates(ref,async endpoint=>JSON.parse((await readATS(endpoint,signal)).body),{full:true});
    const description=candidates[0]?.description;
    if (description) return {description:descriptionText(description),deadline:candidates[0].deadline};
  }
  const page=await readAllowed(url.href,signal);
  const posting=postingData(page.body).find(row=>normalized(text(row.title))===normalized(job.title));
  return {description:descriptionText(text(posting?.description)),deadline:text(posting?.validThrough)};
}
