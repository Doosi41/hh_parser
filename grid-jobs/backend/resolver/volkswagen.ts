import { candidateWorkEligibility, experienceRequirement, extractSkills, isTechJob, kyrgyzstanEligibility, reviewEligibility, type Job } from '../../shared/types.ts';
import { racingEmployment, racingWork } from '../motorsport.ts';
import { pageLinks } from './html.ts';
import { readAllowed } from './index.ts';
import { decode, descriptionText, jobExcerpt } from './text.ts';
import { isBlacklistedEmployer } from './employers.ts';

export const vwPortal = 'https://jobs.volkswagen-group.com';
export const vwSource = {name:'Volkswagen Group',careers:vwPortal+'/search/?locale=en_US',provider:'SAP SuccessFactors',industries:['Automotive']};
const brands = new Map([
  ['Volkswagen-Group-Services','Volkswagen Group Services'],['Volkswagen','Volkswagen AG'],
  ['cariad','CARIAD'],['Audi','Audi'],['Porsche','Porsche'],['SEAT','SEAT'],['Skoda','Škoda'],
]);

function posting(url:URL) {
  if (url.origin!==vwPortal || url.username || url.password) return;
  const match=url.pathname.match(/^\/([\w-]+)\/job\/[^/]+\/(\d+)\/?$/);
  const company=match && brands.get(match[1]);
  if (!match || !company) return;
  return {id:match[2],company,href:vwPortal+url.pathname+'?locale=en_US'};
}

export function vwLinks(html:string) {
  const links=new Map<string,string>();
  for (const link of pageLinks(html,new URL(vwPortal))) {
    const source=posting(new URL(link.url));
    if (source && isTechJob({title:link.label,tags:[]})) links.set(source.id,source.href);
  }
  return [...links.values()];
}

export function vwPosting(url:URL,html:string) {
  const source=posting(url);
  if (!source || !html.includes('/talentcommunity/apply/'+source.id+'/')) return;
  const field=(name:string)=>decode(html.match(new RegExp('data-careersite-propertyid="'+name+'"[^>]*>([^<]+)','i'))?.[1] ?? '').trim();
  const meta=(name:string)=>decode(html.match(new RegExp('itemprop="'+name+'"\\s+content="([^"]+)"','i'))?.[1] ?? '').trim();
  const title=field('title');
  const raw=html.match(/<span\b[^>]*class="jobdescription"[^>]*>([\s\S]*?)<\/span>\s*<\/span>\s*<\/div>/i)?.[1];
  const address=meta('streetAddress');
  if (!raw || !title || !address || !isTechJob({title,tags:[]})) return;
  const description=descriptionText(raw);
  const parts=address.split(/,\s*/);
  const code=parts.findLast(part=>/^[A-Z]{2}$/.test(part));
  const country=code ? new Intl.DisplayNames(['en'],{type:'region',fallback:'none'}).of(code) : undefined;
  const location=country ? [parts[0],country].join(', ') : address;
  const salary=description.match(/annual gross salary range:\s*min\.?\s*([\d,]+)€\s*[-–]\s*max\.?\s*([\d,]+)€/i);
  const date=Date.parse(meta('datePosted') || field('date'));
  return {...source,title,description,location,country,shift:field('shift'),
    salary:salary ? salary[1]+'–'+salary[2]+' EUR / year (gross)' : '',
    date:Number.isFinite(date) ? new Date(date).toISOString() : ''};
}

export async function readVolkswagen(signal:AbortSignal) {
  const jobs:Job[]=[];
  const queries=['Data Engineer','Software Engineer','Cloud','Cyber Security'];
  const pages=await Promise.allSettled(queries.map(async q=>{
    const search=vwPortal+'/search/?'+new URLSearchParams({q,locale:'en_US'});
    return vwLinks((await readAllowed(search,signal)).body);
  }));
  const lists=pages.flatMap(page=>page.status==='fulfilled'?[page.value]:[]);
  if (!lists.length) throw new Error('Volkswagen search unavailable');
  // Interleave categories so that one busy search cannot consume the entire budget.
  const urls=new Set<string>();
  for (let i=0;i<25;i++) for (const list of lists) if (list[i]) urls.add(list[i]);
  const queue=[...urls].slice(0,24);
  async function worker() {
    while(queue.length && !signal.aborted) {
      const href=queue.shift()!;
      try {
        const page=await readAllowed(href,signal);
        const row=vwPosting(page.url,page.body);
        if (!row || row.href!==href || isBlacklistedEmployer(row.company)) continue;
        const {id,company,title,location,date,salary,description}=row;
        const kg=kyrgyzstanEligibility(location,description);
        const work=candidateWorkEligibility(description);
        if (kg==='restricted' || work==='restricted') continue;
        jobs.push({id:'employer:volkswagen:'+id,source:'Employer',catalog:'industry',company,title,location,date,salary,tags:[],
          url:href,original_url:href,source_url:href,company_url:vwPortal,direct_apply_url:null,ats_provider:vwSource.provider,
          is_verified:true,verified_at:new Date().toISOString(),resolution_status:'verified',excerpt:jobExcerpt(description),
          kyrgyzstan_eligibility:kg,candidate_work_eligibility:work,eligibility_review:reviewEligibility(description),
          experience_requirement:experienceRequirement({title,tags:[]},description),skills_mentioned:extractSkills(title,[],description),
          motorsport:{categories:['Automotive'],country:row.country ?? 'Global',work:racingWork(location,description),
            employment:racingEmployment(title,[row.shift])}});
      } catch { /* A single expired or unavailable posting must not drop the rest. */ }
    }
  }
  await Promise.all([worker(),worker()]);
  if (!jobs.length && urls.size) throw new Error('No Volkswagen details verified');
  return {jobs,collected:urls.size};
}
