import { record, text } from './html.ts';

type Download = (url: string, headers?:Record<string,string>) => Promise<Response>;
const employers = new Map<string,{site:string; until:number}>();
const vacancies = new Map<string,{hints:HHHints; until:number}>();

export interface HHHints {
  employerUrl?: string;
  applyUrl?: string;
  description?: string;
  reference?: string;
}

async function hhJSON(path:string, id:string, headers:Record<string,string>, download:Download) {
  if (!/^\d{1,20}$/.test(id)) return {};
  const response = await download('https://api.hh.ru/'+path+'/'+id,headers);
  if (!response.ok) throw new Error('HeadHunter detail request failed');
  return record(await response.json());
}

export function cachedHHHints(id:string, employerId:string) {
  const known = vacancies.get(id+':'+employerId);
  return known && known.until > Date.now() ? known.hints : undefined;
}

export async function loadHHHints(id:string, employerId:string, headers:Record<string,string>, download:Download): Promise<HHHints> {
  const cacheKey = id+':'+employerId;
  const known = vacancies.get(cacheKey);
  if (known && known.until > Date.now()) return known.hints;
  const detail = await hhJSON('vacancies',id,headers,download);
  const actualEmployerId = text(record(detail.employer).id) || employerId;
  let employerUrl = '';
  if (actualEmployerId) {
    const previous = employers.get(actualEmployerId);
    if (previous && previous.until > Date.now()) employerUrl = previous.site;
    else {
      try {
        employerUrl = text((await hhJSON('employers',actualEmployerId,headers,download)).site_url);
        if (employers.size >= 128) employers.delete(employers.keys().next().value!);
        employers.set(actualEmployerId,{site:employerUrl,until:Date.now()+6*3600_000});
      } catch { /* An explicit response URL may still verify the posting. */ }
    }
  }
  const hints = {employerUrl,applyUrl:text(detail.response_url),description:text(detail.description).slice(0,16_000),
    reference:text(detail.code)};
  if (vacancies.size >= 256) vacancies.delete(vacancies.keys().next().value!);
  vacancies.set(cacheKey,{hints,until:Date.now()+3600_000});
  return hints;
}
