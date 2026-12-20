import { jobExcerpt } from './resolver/text.ts';
import { motorsportCategories, racingEmployment, racingWork } from './motorsport.ts';
import { isBlacklistedEmployer } from './resolver/employers.ts';
import { deduplicate } from './resolver/dedupe.ts';
import { hhCountries, isTechJob, jobCountries, listingURL, type Feed, type HHCountry, type Job } from '../shared/types.ts';
import { loadSource } from './sources.ts';
import { requestPublic } from './resolver/http.ts';

const region = ['Kyrgyzstan','Kazakhstan','Uzbekistan'];

function categories(job:Job) {
  const result = new Set(motorsportCategories(job.title,job.tags).filter(category=>!['Motorsport Engineering','Race Engineering'].includes(category)));
  if (/engineer|инженер|технолог/i.test(job.title) && !result.size) result.add('Engineering');
  if (/sales|продаж|account manager/i.test(job.title)) result.add('Sales');
  if (/finance|bank|accountant|бухгалтер|кредит|финанс/i.test(job.title)) result.add('Finance & Banking');
  if (/customer support|customer service|contact cent|клиент|колл-центр/i.test(job.title)) result.add('Customer Service');
  if (/recruit|talent acquisition|human resources|рекрутер/i.test(job.title)) result.add('HR');
  if (result.size > 1) result.delete('Business & Support');
  return result.size ? [...result] : ['Business & Support'];
}

export async function getRegionalFeed(download?: (url:string,headers?:Record<string,string>)=>Promise<Response>, country?: HHCountry):Promise<Feed> {
  const controller=AbortSignal.timeout(20_000);
  try {
    const request=download ?? (async (value:string,headers:Record<string,string>={})=>{
      const url=new URL(value);
      if (url.origin!=='https://api.hh.ru') throw new Error('Unexpected HeadHunter API host');
      const response=await requestPublic(url.href,controller,(from,to)=>from.hostname==='api.hh.ru'&&to.hostname==='api.hh.ru',undefined,headers);
      if(response.status!==200) throw new Error(`HeadHunter API returned HTTP ${response.status}`);
      return new Response(response.body,{status:200,headers:{'content-type':response.type ?? 'application/json'}});
    });
    let reason = 'HeadHunter vacancy listings';
    const records=await loadSource('HeadHunter',request,{
      country,
      onPartial(loaded,total) { reason = `Loaded ${loaded} of ${total} HeadHunter result pages`; },
    });
    const jobs=deduplicate(records.flatMap(record=>{
      const listing=listingURL('HeadHunter',record.url);
      const {description,...listingData} = record;
      const job:Job={...listingData,excerpt:jobExcerpt(description),source:'HeadHunter',catalog:'regional',url:listing?.href ?? record.url,
        source_url:listing?.href ?? record.url,company_url:null,resolution_status:'source_only',
        original_url:null,direct_apply_url:null,ats_provider:null,is_verified:false,verified_at:null,
        motorsport:{categories:categories(record),country:country?.name ?? jobCountries(record.location).find(country=>region.includes(country)) ?? '',
          work:racingWork(record.location,''),employment:racingEmployment(record.title,record.tags)}};
      return listing && /^\/vacancy\/\d+\/?$/.test(listing.pathname) && isTechJob(job) && !isBlacklistedEmployer(job.company) ? [job] : [];
    }));
    return {jobs,sources:[{name:'HeadHunter',careers:'https://headhunter.kg/',provider:'HeadHunter public API',status:'live',collected:records.length,verified:0,published:jobs.length,
      reason}]};
  } catch(error) {
    return {jobs:[],sources:[{name:'HeadHunter',careers:'https://headhunter.kg/',provider:'HeadHunter public API',status:'unavailable',collected:0,verified:0,published:0,
      reason:error instanceof Error?error.message:'HeadHunter feed unavailable'}]};
  }
}

export async function getCentralAsiaFeed(download?: (url:string,headers?:Record<string,string>)=>Promise<Response>):Promise<Feed> {
  const feeds=await Promise.all([
    getRegionalFeed(download,hhCountries.kg),
    getRegionalFeed(download,hhCountries.kz),
  ]);
  return {
    jobs:deduplicate(feeds.flatMap(feed=>feed.jobs)),
    sources:feeds.flatMap(feed=>feed.sources),
  };
}
