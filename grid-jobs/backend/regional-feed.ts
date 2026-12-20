import { decode, jobExcerpt } from './resolver/text.ts';
import { pageLinks, postingData, record, list, text } from './resolver/html.ts';
import { motorsportCategories, racingEmployment, racingWork } from './motorsport.ts';
import { collectEmployers, employers, isBlockedEmployer, isBlacklistedEmployer } from './resolver/employers.ts';
import { deduplicate } from './resolver/dedupe.ts';
import {
  hhCountries, isTechJob, jobCountries, listingURL, type Feed, type HHCountry, type Job,
} from '../shared/types.ts';
import { loadSource } from './sources.ts';
import { requestPublic } from './resolver/http.ts';
import { readAllowed } from './resolver/index.ts';

const regionalCountries = ['Kyrgyzstan','Kazakhstan'] as const;
type RegionalCountry = typeof regionalCountries[number];
const isRegionalCountry = (country:string):country is RegionalCountry =>
  regionalCountries.includes(country as RegionalCountry);

function categories(job:Pick<Job,'title'|'tags'>) {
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
        motorsport:{categories:categories(record),country:country?.name ?? jobCountries(record.location).find(isRegionalCountry) ?? '',
          work:racingWork(record.location,''),employment:racingEmployment(record.title,record.tags)}};
      return listing && /^\/vacancy\/\d+\/?$/.test(listing.pathname) && isTechJob(job) && !isBlacklistedEmployer(job.company) ? [job] : [];
    }));
    return {jobs,sources:[{name:'HeadHunter',careers:country?.host==='hh.kz'?'https://hh.kz/':'https://headhunter.kg/',
      provider:'HeadHunter public API',status:'live',collected:records.length,verified:0,published:jobs.length,reason}]};
  } catch(error) {
    return {jobs:[],sources:[{name:'HeadHunter',careers:country?.host==='hh.kz'?'https://hh.kz/':'https://headhunter.kg/',
      provider:'HeadHunter public API',status:'unavailable',collected:0,verified:0,published:0,
      reason:error instanceof Error?error.message:'HeadHunter feed unavailable'}]};
  }
}

export async function getCentralAsiaHHFeed(download?: (url:string,headers?:Record<string,string>)=>Promise<Response>):Promise<Feed> {
  const feeds=await Promise.all([
    getRegionalFeed(download,hhCountries.kg),
    getRegionalFeed(download,hhCountries.kz),
  ]);
  return {jobs:deduplicate(feeds.flatMap(feed=>feed.jobs)),sources:feeds.flatMap(feed=>feed.sources)};
}

function plain(value:string) {
  return decode(value.replace(/<br\b[^>]*>/gi,'\n').replace(/<\/(?:p|div|li|h[1-6])\s*>/gi,'\n')
    .replace(/<[^>]+>/g,' ')).replace(/\u00a0/g,' ').replace(/[^\S\n]+/g,' ').replace(/ *\n */g,'\n').trim();
}

function localSourceJob(input:{
  id:string; source:Job['source']; title:string; company:string; location:string; tags:string[];
  salary:string; date:string; url:string; excerpt?:string; country:RegionalCountry;
}):Job {
  return {
    id:input.id,source:input.source,title:input.title,company:input.company,location:input.location,tags:input.tags,
    salary:input.salary,date:input.date,url:input.url,source_url:input.url,excerpt:input.excerpt,catalog:'regional',
    company_url:null,resolution_status:'source_only',original_url:null,direct_apply_url:null,ats_provider:null,
    is_verified:false,verified_at:null,
    motorsport:{categories:categories({title:input.title,tags:input.tags}),country:input.country,
      work:racingWork(input.location,''),employment:racingEmployment(input.title,input.tags)},
  };
}

function structuredLocation(value:unknown):string[] {
  return list(value).flatMap(place=>{
    const address=record(record(place).address);
    const country=address.addressCountry;
    const countryData=record(country);
    return [
      text(address.addressLocality),text(address.addressRegion),
      text(country) || text(countryData.name) || text(countryData.identifier),
    ].filter(Boolean);
  });
}

function structuredCountries(value:unknown):string[] {
  return list(value).flatMap(place=>{
    const countryValue=record(record(place).address).addressCountry;
    const country=record(countryValue);
    return [text(countryValue) || text(country.name) || text(country.identifier)].filter(Boolean);
  });
}

function structuredSalary(value:unknown, body:string):string {
  const salary=record(value);
  const amount=record(salary.value);
  const minimum=text(amount.minValue) || (typeof amount.minValue==='number'?String(amount.minValue):'');
  const maximum=text(amount.maxValue) || (typeof amount.maxValue==='number'?String(amount.maxValue):'');
  const currency=text(salary.currency) || text(amount.currency);
  if (minimum && currency) return `${minimum}${maximum?`–${maximum}`:''} ${currency}`;
  return body.match(/(?:от\s*)?\d[\d\s,.]*(?:\s*(?:до|[-–—])\s*\d[\d\s,.]*)?\s*(?:USD|KGS|KZT|сом(?:ов)?|₸|\$)/i)?.[0]?.trim() ?? '';
}

export function parseRegionalBoardJob(
  source:'DevKG'|'Hire.kg', country:RegionalCountry, url:string, html:string,
):Job|null {
  const data=postingData(html).find(posting=>list(posting['@type']).includes('JobPosting')) ?? {};
  const title=text(data.title) || plain(html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1] ?? '');
  const companyData=record(data.hiringOrganization);
  const companyLink=pageLinks(html,new URL(url)).find(link=>{
    const target=new URL(link.url);
    return target.hostname===new URL(source==='DevKG'?'https://devkg.com':'https://hire.kg').hostname &&
      /\/(?:ru\/)?(?:kompaniya|company)-/i.test(target.pathname);
  });
  const company=text(companyData.name) || companyLink?.label.replace(/Проверенная компания.*$/i,'').trim() || '';
  const description=text(data.description);
  const locations=structuredLocation(data.jobLocation);
  const explicitCountries=structuredCountries(data.jobLocation);
  if(explicitCountries.some(name=>!jobCountries(name).some(isRegionalCountry)))return null;
  const countryNames=jobCountries(locations.join(', '));
  if (countryNames.some(name=>!isRegionalCountry(name))) return null;
  const assignedCountry=countryNames.find(isRegionalCountry) ?? country;
  const rawLocation=locations.filter((value,index)=>locations.indexOf(value)===index).join(', ');
  const location=rawLocation ?
    jobCountries(rawLocation).includes(assignedCountry) ? rawLocation : `${rawLocation}, ${assignedCountry}` :
    assignedCountry;
  const validThrough=text(data.validThrough);
  if (validThrough && Number.isFinite(Date.parse(validThrough)) && Date.parse(validThrough)<Date.now()) return null;
  const rawSkills=list(data.skills).flatMap(value=>typeof value==='string'?value.split(/[,;]/):[]);
  const tags=[...new Set(rawSkills.map(value=>value.trim()).filter(Boolean))];
  if (!title || !company || !isTechJob({title,tags}) || isBlacklistedEmployer(company)) return null;
  const listing=listingURL(source,url);
  if (!listing) return null;
  const bodyText=plain(html);
  return localSourceJob({
    id:`${source}:${listing.pathname}`,source,title,company,location,tags,
    salary:structuredSalary(data.baseSalary,bodyText),date:text(data.datePosted),url:listing.href,
    excerpt:jobExcerpt(description || bodyText),country:assignedCountry,
  });
}

interface Board {
  source:'DevKG'|'Hire.kg';
  country:RegionalCountry;
  name:string;
  careers:string;
  path:RegExp;
}

const boards:Board[]=[
  {source:'DevKG',country:'Kyrgyzstan',name:'DevKG',careers:'https://devkg.com/ru/rabota',path:/^\/(?:ru\/)?vakansiya-[a-z0-9%-]+-\d+$/i},
  {source:'Hire.kg',country:'Kyrgyzstan',name:'Hire.kg',careers:'https://hire.kg/ru/rabota',path:/^\/(?:ru\/)?(?:vakansiya|jumush)-[a-z0-9%-]+-\d+$/i},
];

async function mapLimited<T,R>(values:T[],limit:number,task:(value:T)=>Promise<R>):Promise<R[]> {
  const output=new Array<R>(values.length);
  let cursor=0;
  await Promise.all(Array.from({length:Math.min(limit,values.length)},async()=>{
    while(cursor<values.length) {
      const index=cursor++;
      output[index]=await task(values[index]!);
    }
  }));
  return output;
}

async function readBoard(board:Board):Promise<Feed> {
  try {
    const signal=AbortSignal.timeout(25_000);
    const page=await readAllowed(board.careers,signal);
    const seen=new Set<string>();
    const listings=pageLinks(page.body,new URL(page.url)).filter(link=>{
      const listing=listingURL(board.source,link.url);
      if (!listing || !board.path.test(listing.pathname) || seen.has(listing.href)) return false;
      seen.add(listing.href);
      return true;
    }).slice(0,30);
    let loaded=0;
    const results=await mapLimited(listings,3,async link=>{
      try {
        const detail=await readAllowed(link.url,signal);
        loaded++;
        return parseRegionalBoardJob(board.source,board.country,detail.url.href,detail.body);
      } catch {
        return null;
      }
    });
    const jobs=results.filter((job):job is Job=>job!==null);
    return {jobs,sources:[{name:board.name,careers:board.careers,provider:'Official regional job board',
      status:listings.length && !loaded?'unavailable':'live',collected:listings.length,verified:0,published:jobs.length,
      ...(listings.length && !loaded?{reason:'Could not load regional vacancy pages'}:{})}]};
  } catch(error) {
    return {jobs:[],sources:[{name:board.name,careers:board.careers,provider:'Official regional job board',
      status:'unavailable',collected:0,verified:0,published:0,
      reason:error instanceof Error?error.message:'Regional job board unavailable'}]};
  }
}

export interface TelegramChannel {
  handle:'devkg'|'devkz_jobs'|'hirekg'|'it_jobs_kz';
  name:string;
  country:RegionalCountry;
}

const telegramChannels:TelegramChannel[]=[
  {handle:'devkg',name:'Telegram @devkg',country:'Kyrgyzstan'},
  {handle:'hirekg',name:'Telegram @hirekg',country:'Kyrgyzstan'},
  {handle:'devkz_jobs',name:'Telegram @devkz_jobs',country:'Kazakhstan'},
  {handle:'it_jobs_kz',name:'IT Jobs (DSML.KZ)',country:'Kazakhstan'},
];

const kazakhstanDirectorySources=[
  {name:'Rabota.kz',url:'https://rabota.kz/job/list',provider:'Kazakhstan job board',regions:['Kazakhstan']},
  {name:'Tele2 Kazakhstan',url:'https://tele2.kz/career',provider:'Official careers page',regions:['Kazakhstan']},
  {name:'BTS Digital',url:'https://btsdigital.kz/ru/career',provider:'Official careers page',regions:['Kazakhstan']},
];

export function getCentralAsiaSourceDirectory() {
  return [
    {name:'HeadHunter — Kyrgyzstan',url:'https://headhunter.kg/',provider:'HeadHunter public API',regions:['Kyrgyzstan']},
    {name:'HeadHunter — Kazakhstan',url:'https://hh.kz/',provider:'HeadHunter public API',regions:['Kazakhstan']},
    ...boards.map(board=>({name:board.name,url:board.careers,provider:'Official regional job board',regions:[board.country]})),
    ...telegramChannels.map(channel=>({
      name:channel.name,url:`https://t.me/${channel.handle}`,
      provider:'Telegram public channel preview',regions:[channel.country],
    })),
    ...kazakhstanDirectorySources,
  ];
}

function cityIn(value:string):string {
  return value.match(/\b(?:Bishkek|Osh|Karakol|Tokmok|Naryn|Talas|Batken|Jalal[- ]?Abad|Cholpon[- ]?Ata|Kara[- ]?Balta|Balykchy|Kant|Almaty|Astana|Shymkent|Atyrau|Aktau|Aktobe|Karaganda|Pavlodar|Kostanay|Taraz|Kyzylorda|Turkistan|Kokshetau|Uralsk|Oral|Semey|Oskemen)\b|(?:бишкек|ош|каракол|токмок|нарын|талас|баткен|жалал[- ]?абад|чолпон[- ]?ата|кара[- ]?балта|балыкчы|кант|алматы|астана|шымкент|атырау|актау|актобе|караганда|павлодар|костанай|тараз|кызылорда|туркестан|кокшетау|уральск|оральск|семей|оскемен)/i)?.[0] ?? '';
}

function parseTelegramMessage(
  channel:TelegramChannel, postHtml:string, postId:string, bodyHtml:string, date:string,
):Job|null {
  const body=plain(bodyHtml);
  const lines=body.split('\n').map(line=>line.trim()).filter(Boolean);
  const lead=(lines.find(line=>!/^#[\p{L}\p{N}_-]+$/u.test(line)) ?? '').replace(/^[\s•\-–—]+/,'');
  const hiring=lead.match(/^(.+?)\s+(?:в поисках кандидата на позицию|ищет(?: кандидата)? на позицию|(?:is\s+)?hiring|(?:is\s+)?looking for)\s*[-:–—]?\s*(.+?)[.!]?$/i);
  let title=hiring?.[2]?.trim() ?? lead;
  let company=hiring?.[1]?.trim() ?? (channel.handle==='it_jobs_kz' ? lines[1] ?? '' : '');
  const companyAnchor=pageLinks(postHtml).find(link=>{
    try {
      const target=new URL(link.url);
      return (target.hostname==='devkg.com' && /\/(?:ru\/)?(?:kompaniya|company)-/i.test(target.pathname)) ||
        (target.hostname==='hire.kg' && /\/(?:ru\/)?(?:kompaniya|company)-/i.test(target.pathname));
    } catch { return false; }
  });
  company ||= companyAnchor?.label.replace(/Проверенная компания.*$/i,'').trim() ?? '';
  if (!company) {
    const trailingCompany=lead.match(/\b(?:в|at)\s+([\p{L}\p{N}&.-]{2,50})[.!]?$/iu);
    if (trailingCompany) {
      company=trailingCompany[1]!;
      title=lead.slice(0,trailingCompany.index).replace(/[\s—–-]+$/,'').trim();
    }
  }
  if (!title || !company || title.length>180 || isBlacklistedEmployer(company)) return null;
  const tags=[...new Set([...body.matchAll(/#([\p{L}\p{N}_-]+)/gu)].map(match=>match[1]!).filter(Boolean))];
  if (!isTechJob({title,tags})) return null;
  const locationLine=lines.find(line=>cityIn(line) || jobCountries(line).length>0 ||
    /(?:📍|место работы|локация|location|office|remote|удал[её]нно)/i.test(line)) ?? '';
  const identified=jobCountries(locationLine);
  if (identified.some(name=>!isRegionalCountry(name))) return null;
  const country=identified.find(isRegionalCountry) ?? channel.country;
  const city=cityIn(locationLine);
  const remote=/remote|удал[её]нно/i.test(locationLine);
  const location=[city || (remote?'Remote':''),country].filter(Boolean).join(', ');
  const url=`https://t.me/${channel.handle}/${postId}`;
  return localSourceJob({
    id:`Telegram:${channel.handle}/${postId}`,source:'Telegram',title,company,location,tags,salary:'',
    date,url,excerpt:jobExcerpt(body),country,
  });
}

export function parseTelegramJobs(html:string, channel:TelegramChannel):{jobs:Job[];collected:number} {
  const markers=[...html.matchAll(/<div\b[^>]*class=["']tgme_widget_message\b[^"']*["'][^>]*data-post=["']([^"']+)["'][^>]*>/gi)];
  const jobs:Job[]=[];
  for (let index=0;index<markers.length;index++) {
    const marker=markers[index]!;
    const segment=html.slice(marker.index!,markers[index+1]?.index ?? html.length);
    const [,post]=marker;
    const [handle,id]=post!.split('/');
    if(handle!==channel.handle || !/^\d+$/.test(id ?? ''))continue;
    const body=segment.match(/<div\b[^>]*class=["'][^"']*\btgme_widget_message_text\b[^"']*["'][^>]*>([\s\S]*?)<\/div>/i)?.[1];
    if(!body)continue;
    const date=segment.match(/<time\b[^>]*datetime=["']([^"']+)["']/i)?.[1] ?? '';
    const job=parseTelegramMessage(channel,segment,id!,body,date);
    if(job)jobs.push(job);
  }
  return {jobs:deduplicate(jobs),collected:markers.length};
}

async function readTelegram(channel:TelegramChannel):Promise<Feed> {
  const careers=`https://t.me/s/${channel.handle}`;
  try {
    const page=await readAllowed(careers,AbortSignal.timeout(20_000));
    const parsed=parseTelegramJobs(page.body,channel);
    return {jobs:parsed.jobs,sources:[{name:channel.name,careers:`https://t.me/${channel.handle}`,
      provider:'Telegram public channel preview',status:'live',collected:parsed.collected,verified:0,published:parsed.jobs.length}]};
  } catch(error) {
    return {jobs:[],sources:[{name:channel.name,careers:`https://t.me/${channel.handle}`,
      provider:'Telegram public channel preview',status:'unavailable',collected:0,verified:0,published:0,
      reason:error instanceof Error?error.message:'Telegram channel unavailable'}]};
  }
}

async function getOfficialFeed():Promise<Feed> {
  const selected=employers.filter(employer=>!isBlockedEmployer(employer) &&
    (isRegionalCountry(employer.country ?? '') || employer.regions?.some(isRegionalCountry)));
  const collected=await collectEmployers(selected,false,3);
  const jobs=collected.flatMap(({employer,jobs})=>jobs.flatMap(job=>{
    const countries=jobCountries(job.location);
    if(countries.some(country=>!isRegionalCountry(country)))return [];
    const employerRegions=employer.regions?.filter(isRegionalCountry) ?? [];
    const country=countries.find(isRegionalCountry) ??
      (isRegionalCountry(employer.country ?? '')?employer.country:employerRegions.length===1?employerRegions[0]:undefined);
    if(!country || !isTechJob(job) || isBlacklistedEmployer(job.company))return [];
    const location=[job.location,countries.includes(country)?'':country].filter(Boolean).join(', ');
    return [{...job,location,catalog:'regional' as const,motorsport:{
      categories:categories(job),country,work:racingWork(location,''),employment:racingEmployment(job.title,job.tags),
    }}];
  }));
  return {jobs:deduplicate(jobs),sources:collected.map(({employer,status,collected:count,jobs:items,reason})=>({
    name:employer.name,careers:employer.careers,provider:employer.board?'Official ATS':'Official careers page',
    status,collected:count,verified:0,published:items.length,...(reason?{reason}:{}),
  }))};
}

export async function getCentralAsiaFeed():Promise<Feed> {
  const [headHunter,official,boardsFeed,telegram]=await Promise.all([
    getCentralAsiaHHFeed(),getOfficialFeed(),Promise.all(boards.map(readBoard)),
    Promise.all(telegramChannels.map(readTelegram)),
  ]);
  const feeds=[headHunter,official,...boardsFeed,...telegram];
  return {jobs:deduplicate(feeds.flatMap(feed=>feed.jobs)),sources:feeds.flatMap(feed=>feed.sources)};
}
