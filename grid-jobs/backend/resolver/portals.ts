import type {Candidate} from './ats.ts';
import {record,list,text} from './html.ts';
import {descriptionText} from './text.ts';
import {readAllowed} from './index.ts';

export const portals = {
  Amazon:'https://www.amazon.jobs/en/search.json?base_query=software&result_limit=10',
  Microsoft:'https://apply.careers.microsoft.com/api/pcsx/search?domain=microsoft.com&query=software&start=0',
  NVIDIA:'https://nvidia.eightfold.ai/api/pcsx/search?domain=nvidia.com&query=software&start=0',
};
type Company = keyof typeof portals;
export function portalRows(company:Company,body:string):Candidate[] {
  const origin=new URL(portals[company]).origin;
  const payload=record(JSON.parse(body));
  const rows=company==='Amazon'?payload.jobs:record(payload.data).positions;
  if(!Array.isArray(rows)) throw Error('Missing job results');
  return rows.flatMap((item):Candidate[]=>{
    const row=record(item);
    if(company==='Amazon'){
      const path=text(row.job_path);
      if(!/^\/en\/jobs\/\d+\/[\w-]+\/?$/.test(path)||path.split('/')[3]!==String(row.id_icims)||!text(row.title))return [];
      return [{company,title:text(row.title),original:origin+path,location:text(row.location),date:text(row.posted_date),
        description:[row.description,row.basic_qualifications,row.preferred_qualifications].map(text).map(descriptionText).join('\n')}];
    }
    if(!Number.isSafeInteger(row.id)||row.positionUrl!=='/careers/job/'+row.id||!text(row.name))return [];
    const date=new Date(Number(row.postedTs)*1000);
    return [{company,title:text(row.name),original:origin+row.positionUrl,location:list(row.locations).map(text).join('; '),
      description:'',date:Number.isFinite(date.getTime())?date.toISOString():undefined,remote:row.workLocationOption==='remote'}];
  });
}
export async function portalCandidates(company:Company,signal:AbortSignal){
  const page=await readAllowed(portals[company],signal);
  return portalRows(company,page.body);
}
export async function positionDescription(url:URL,signal:AbortSignal){
  const source=[portals.Microsoft,portals.NVIDIA].map(v=>new URL(v)).find(v=>v.origin===url.origin);
  const id=url.pathname.match(/^\/careers\/job\/(\d+)$/)?.[1];
  if(!source||!id)return;
  const page=await readAllowed(source.origin+'/api/pcsx/position_details?domain='+source.searchParams.get('domain')+'&position_id='+id,signal);
  const data=record(record(JSON.parse(page.body)).data);
  if(String(data.id)===id && data.positionUrl===url.pathname)return descriptionText(text(data.jobDescription));
}
