import {extractSkills,jobExperience,type Job} from '../shared/types.js';
import {t} from './language.js';

const sections: [string,RegExp][] = [
  ['About the role', /^(?:about (?:the |this )?(?:role|position|job|opportunity)|role overview|job summary|о (?:роли|вакансии)|описание вакансии)$/i],
  ['Responsibilities', /^(?:impact you['’]ll own|what you(?:['’]ll| will) (?:do|work on)|(?:key |your )?responsibilities|duties|задачи|обязанности|чем предстоит заниматься|милдеттер|міндеттер)$/i],
  ['Requirements', /^(?:what you bring|what we(?:['’]re| are) looking for|what you(?:['’]ll| will) need|(?:minimum |basic |required |key )?(?:qualifications|requirements|skills)|требования|что мы ожидаем|талаптар)$/i],
  ['Nice to have', /^(?:what makes you stand out|nice to have|bonus points|preferred (?:qualifications|skills)|будет плюсом|желательно)$/i],
  ['Benefits', /^(?:benefits(?: while working at .+)?|what we offer|perks(?: and benefits)?|условия|мы предлагаем|что мы предлагаем|шарттар)$/i],
  ['About the company', /^(?:about (?:us|the company)|who we are|о компании|о нас|компания туралы|компания жөнүндө)$/i],
  ['Compensation', /^(?:compensation|salary|pay range|зарплата|оплата труда)$/i],
  ['Application deadline', /^(?:application deadline|closing date|срок подачи заявок)$/i],
];

export function splitDescription(value:string) {
  const parts:{label:string;body:string}[]=[];
  let label='Overview', lines:string[]=[];
  function flush() {
    const body=lines.join('\n').trim();
    if (body) parts.push({label,body});
    lines=[];
  }
  for (const line of value.split('\n')) {
    const heading=line.trim().replace(/[:：]$/,'');
    const known=sections.find(([,pattern])=>pattern.test(heading));
    if (known || (line.endsWith(':') && heading.length<65 && /^[\p{L}]/u.test(heading))) {
      if (label!=='Overview' && !lines.join('').trim()) lines.push(label);
      flush();
      label=known?.[0] ?? heading;
    } else lines.push(line);
  }
  if (label!=='Overview' && !lines.join('').trim()) lines.push(label);
  flush();
  return parts;
}

export function cleanText(value:string) {
  return value.replace(/&mdash;/g,'—').replace(/&ndash;/g,'–').replace(/&rsquo;/g,'’')
    .replace(/&lsquo;/g,'‘').replace(/&ldquo;/g,'“').replace(/&rdquo;/g,'”').replace(/&bull;/g,'•');
}

export function skillMatch(job:Job,body:string,profile:string) {
  const requirements=splitDescription(body).filter(p=>p.label==='Requirements').map(p=>p.body).join(' ');
  const required=job.skills_required?.length ? job.skills_required : extractSkills('',[],requirements);
  const names=[...new Set([...required,...job.skills_mentioned ?? [],...job.skills_preferred ?? [],...extractSkills(job.title,job.tags,body)])];
  const mine=profileSet(profile);
  const basis=required.length ? [...new Set(required)] : names;
  const matched=basis.filter(s=>mine.has(s.toLowerCase())).length;
  return {names,mine,basis,required:!!required.length,matched};
}

export function relatedJobs(job:Job,items:Job[]) {
  const skills=new Set(job.skills_mentioned ?? []);
  const levels=jobExperience(job);
  const words=new Set(job.title.toLowerCase().match(/[\p{L}\d+#]{3,}/gu));
  const seen=new Set<string>();
  const same:Job[]=[];
  const similar:{job:Job;score:number}[]=[];
  for (const other of items) {
    const key=other.company.toLowerCase()+'\n'+other.title.trim().toLowerCase();
    if (other.id===job.id || seen.has(key)) continue;
    seen.add(key);
    if (other.company===job.company) {
      if (other.title!==job.title) same.push(other);
      continue;
    }
    const common=(other.skills_mentioned ?? []).filter(s=>skills.has(s)).length;
    const titles=(other.title.toLowerCase().match(/[\p{L}\d+#]{3,}/gu) ?? []).filter(w=>words.has(w)).length;
    const industry=other.motorsport?.categories.some(c=>job.motorsport?.categories.includes(c));
    if (titles || common || industry) similar.push({job:other,score:titles*3+common*2+Number(industry)+Number(jobExperience(other).some(l=>levels.includes(l)))});
  }
  return {same:same.slice(0,3),similar:similar.sort((a,b)=>b.score-a.score).slice(0,3).map(r=>r.job)};
}

export function publishedDate(date:string,lang:string,now=new Date()) {
  const day=new Date(date);
  if (!Number.isFinite(day.getTime())) return '';
  const calendar=(d:Date)=>Date.UTC(d.getFullYear(),d.getMonth(),d.getDate());
  const diff=(calendar(day)-calendar(now))/86400000;
  return diff<=0 && diff>=-30 ? new Intl.RelativeTimeFormat(lang,{numeric:'auto'}).format(diff,'day') : day.toLocaleDateString(lang,{dateStyle:'medium'});
}

export function salaryLines(salary:string,body:string) {
  if (salary) return [salary];
  const lines=body.split('\n').map(l=>l.trim()).filter(Boolean);
  const output:string[]=[];
  for (const [i,line] of lines.entries()) {
    if (line.length>105 || !/\d/.test(line) || !/\b(?:USD|KGS|KZT|RUB|RUR|EUR|GBP)\b/i.test(line)) continue;
    const label=lines[i-1] ?? '';
    const prefix=/rate$/i.test(label) && label.length<50 ? label+' · ' : '';
    const hourly=prefix && /hourly rates?/i.test(lines.slice(Math.max(i-9,0),i).join(' '));
    output.push(prefix+line.replace(/(\$[\d,.]+)\s*[—–-]\s*\1(?=\s|$)/,'$1')+(hourly?' / '+t('hour'):''));
  }
  return [...new Set(output)];
}

type Rates={date:string;usd:Record<string,number>};
export function convertPay(line:string,rates:Rates,target:string,lang:string) {
  const unit=line.match(/\b(USD|KGS|KZT|RUB|RUR|GBP|EUR)\b/i)?.[0];
  if (!unit) return line;
  const from=rates.usd[unit.toLowerCase().replace('rur','rub')];
  const to=rates.usd[target.toLowerCase()];
  if (!(from>0 && to>0)) throw new Error('Missing rate');
  const format=new Intl.NumberFormat(lang,{maximumFractionDigits:2});
  const amount=/\$?\d+(?:,\d{3})*(?:\.\d+)?/g;
  const index=line.indexOf(unit);
  const replace=(s:string)=>s.replace(amount,n=>format.format(Number(n.replace(/[$,]/g,''))*to/from));
  return index===0 ? target+replace(line.slice(unit.length)) : replace(line.slice(0,index))+target+line.slice(index+unit.length);
}

let rates:Promise<Rates>|undefined;
export function renderPay(box:HTMLElement,lines:string[]) {
  box.replaceChildren();
  if (!lines.length) return;
  const heading=document.createElement('strong');
  heading.textContent=t('Salary');
  const output=document.createElement('div');
  output.textContent=lines.join('\n');
  box.append(heading,output);
  if (!lines.every(line=>/\b(USD|KGS|KZT|RUB|RUR|GBP|EUR)\b/i.test(line))) return;
  const select=document.createElement('select');
  select.setAttribute('aria-label',t('Currency'));
  select.add(new Option(t('Original'),''));
  for (const code of ['USD','KGS','KZT','RUB']) select.add(new Option(code,code));
  const note=document.createElement('small');
  box.append(select,note);
  select.onchange=async()=>{
    const target=select.value;
    output.textContent=lines.join('\n');
    note.textContent='';
    if (!target) return;
    note.textContent='…';
    try {
      rates ??= fetch('https://latest.currency-api.pages.dev/v1/currencies/usd.json',{signal:AbortSignal.timeout(7500)})
        .then(async r=>{if(!r.ok) throw new Error();return await r.json() as Rates;});
      const data=await rates;
      if (target!==select.value) return;
      output.textContent=lines.map(l=>'≈ '+convertPay(l,data,target,document.documentElement.lang)).join('\n');
      note.textContent=t('Exchange rate')+' · '+data.date+' · currency-api';
    } catch {
      rates=undefined;
      if (target===select.value) {select.value='';note.textContent=t('Exchange rate unavailable');}
    }
  };
}

export function evidence(body:string) {
  const lines=body.split(/\n|(?<=[.!?])\s+(?=[A-ZА-Я])/).map(l=>l.replace(/^•\s*/,'').trim());
  const fields:[string,RegExp][]=[
    ['Education',/\b(?:degree|BS|BSc|bachelor'?s?|master'?s?|PhD|university student)\b|образовани[ея]|бакалавр|магистр/i],
    ['English',/\bEnglish\b.{0,65}\b(?:A[12]|B[12]|C[12]|proficien\w+|fluent|advanced|intermediate|skills)\b|(?:fluen\w+|proficien\w+|C[12]|B[12]|advanced|intermediate).{0,40}\bEnglish\b|английск/i],
    ['Citizenship & work authorization',/citizenship|citizen of|visa sponsorship|authori[sz](?:ation|ed) to work|right to work|work permit|export[- ]control|\bITAR\b|гражданств|разрешени[ея] на работу/i],
  ];
  return fields.flatMap(([label,pattern])=>{
    const found=lines.filter(l=>l.length>10 && !l.endsWith(':') && pattern.test(l)).slice(0,2);
    return found.length ? [{label,body:found.join('\n')}] : [];
  });
}

export function renderSections(box:HTMLElement,body:string) {
  const parts=splitDescription(body);
  box.replaceChildren();
  if (!parts.length || parts.length===1 && parts[0].label==='Overview') {box.textContent=body;return;}
  for (const part of parts) {
    const section=document.createElement('details');
    section.open=part.label==='About the role' || parts.length===1;
    const heading=document.createElement('summary');
    heading.textContent=t(part.label);
    const text=document.createElement('p');
    text.textContent=part.body;
    section.append(heading,text);
    box.append(section);
  }
}

type NativeTranslation={
  availability(pair:{sourceLanguage:string;targetLanguage:string}):Promise<string>;
  create(pair:{sourceLanguage:string;targetLanguage:string}):Promise<{translate:(s:string)=>Promise<string>;destroy:()=>void}>;
};
export function translationControl(box:HTMLElement,source:URL,body:string,summary:HTMLElement) {
  box.replaceChildren();
  const targetLanguage=document.documentElement.lang;
  const link=document.createElement('a');
  const query=new URLSearchParams({sl:'auto',tl:targetLanguage,u:source.href});
  link.href='https://translate.google.com/translate?'+query;
  link.textContent=t('Translate')+' · Google ↗';
  link.rel='noopener noreferrer';
  link.target='_blank';
  box.append(link);
  const api=(window as Window & {Translator?:NativeTranslation}).Translator;
  if (!api || !body) return;
  const sourceLanguage=/[а-яё]{3}/i.test(body) ? 'ru':'en';
  if (sourceLanguage===targetLanguage) return;
  const pair={sourceLanguage,targetLanguage};
  void api.availability(pair).then(state=>{
    if (state==='unavailable' || !link.isConnected) return;
    const button=document.createElement('button');
    button.type='button';
    button.textContent=t('Translate');
    link.replaceWith(button);
    let translated=false;
    button.onclick=async()=>{
      if (translated) {
        renderSections(summary,body);
        translated=false;
        button.textContent=t('Translate');
        return;
      }
      button.disabled=true;
      button.textContent='…';
      try {
        const translator=await api.create(pair);
        try {
          const chunks=[];
          for (const paragraph of body.split(/\n+/)) {
            if (!button.isConnected) return;
            chunks.push(await translator.translate(paragraph));
          }
          if (!button.isConnected) return;
          renderSections(summary,chunks.join('\n\n'));
          translated=true;
          button.textContent=t('Original');
        } finally {translator.destroy();}
      } catch {button.replaceWith(link);}
      finally {button.disabled=false;}
    };
  }).catch(()=>{ /* The external translation link remains available. */ });
}

// A local content-based recommender. Learn skill frequency from this catalogue,
// then compare the profile and job vectors by TF-IDF cosine similarity.
const cachedSkills=new WeakMap<Job,string[]>();
export function listingSkills(job:Job) {
  let basis=cachedSkills.get(job);
  if(!basis){
    basis=skillMatch(job,job.excerpt??'','').basis;
    cachedSkills.set(job,basis);
  }
  return basis;
}
export function recommendations(jobs:Job[],profile:string) {
  const mine=profileSet(profile);
  if(!mine.size)return [];
  const counts=new Map<string,number>();
  const rows=jobs.map(job=>{
    const basis=listingSkills(job);
    for(const skill of basis) counts.set(skill,(counts.get(skill)??0)+1);
    return {job,basis};
  });
  const weight=(skill:string)=>(1+Math.log((1+jobs.length)/(1+counts.get(skill)!)))**2;
  const norm=(skills:string[])=>skills.reduce((sum,s)=>sum+weight(s),0);
  const inProfile=(s:string)=>mine.has(s.toLowerCase());
  const profileNorm=norm([...counts.keys()].filter(inProfile));
  return rows.flatMap(({job,basis})=>{
    const hits=basis.filter(inProfile);
    if(!hits.length)return [];
    const similarity=norm(hits)/Math.sqrt(profileNorm*norm(basis));
    return [{job,hits,gaps:basis.filter(s=>!inProfile(s)),similarity}];
  }).sort((a,b)=>b.similarity-a.similarity || b.hits.length-a.hits.length);
}
export function profileSet(profile:string){
  const aliases:Record<string,string>={js:'javascript',ts:'typescript',postgres:'postgresql',nodejs:'node.js',k8s:'kubernetes',golang:'go',ml:'machine learning',reactjs:'react'};
  return new Set(profile.toLowerCase().split(/[,;\n]/).map(s=>s.trim()).filter(Boolean).flatMap(s=>Object.hasOwn(aliases,s)?[s,aliases[s]]:[s]));
}
