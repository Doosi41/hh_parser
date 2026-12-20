import {registeredEmployer} from './employers.ts';
import {positionDescription} from './portals.ts';
import {applicationURL,listingURL,type Job} from '../../shared/types.ts';
import {hhAccessToken} from '../sources.ts';
import {atsCandidates,atsRef} from './ats.ts';
import {postingData,record,text} from './html.ts';
import {requestPublic} from './http.ts';
import {readAllowed,readATS} from './index.ts';
import {vwPortal,vwPosting} from './volkswagen.ts';
import {descriptionText,normalized} from './text.ts';

export {descriptionText} from './text.ts';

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
  const position=await positionDescription(url,signal);
  if(position)return {description:position};
  let ref=atsRef(url.href);
  const id=url.searchParams.get('gh_jid');
  if(!ref && id && /^\d+$/.test(id)){
    const board=atsRef(registeredEmployer(job.company)?.board ?? '');
    if(board?.provider==='Greenhouse')ref={...board,id};
  }
  if (ref?.id) {
    const candidates=await atsCandidates(ref,async endpoint=>JSON.parse((await readATS(endpoint,signal)).body),{full:true});
    const description=candidates[0]?.description;
    if (description) return {description:descriptionText(description),deadline:candidates[0].deadline};
  }
  const page=await readAllowed(url.href,signal);
  if (url.origin===vwPortal && page.url.pathname===url.pathname) {
    return {description:vwPosting(page.url,page.body)?.description ?? ''};
  }
  const posting=postingData(page.body).find(row=>normalized(text(row.title))===normalized(job.title));
  return {description:descriptionText(text(posting?.description)),deadline:text(posting?.validThrough)};
}
