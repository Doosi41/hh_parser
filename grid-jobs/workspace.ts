import {type Job,type JobSearch,extractSkills} from './types.js';
import {t,locationLabel} from './language.js';

export const get=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T;
export function node<K extends keyof HTMLElementTagNameMap>(tag:K,label='',cls='') {
  const e=document.createElement(tag);
  e.textContent=label;e.className=cls;return e;
}
export function button(label:string,fn:()=>void) {
  const b=node('button',label);b.type='button';b.onclick=fn;return b;
}
export function read<T>(key:string,fallback:T):T {
  try{return JSON.parse(localStorage.getItem('grid-'+key) ?? 'null') ?? fallback;}catch{return fallback;}
}
export function write(key:string,value:unknown) {
  try{localStorage.setItem('grid-'+key,JSON.stringify(value));}catch{get('tools-message').textContent=t('Changes may be lost on reload.');}
}
export type SearchEntry={name:string;filter:JobSearch;alert:boolean};
export type EventItem={id:string;label:string;when:string;kind:string};
export const preferences=read('desk',{blocked:[] as string[],following:[] as string[],searches:[] as SearchEntry[],events:[] as EventItem[],view:'grid'});
export const store=()=>write('desk',preferences);
export function toggle(items:string[],value:string) {
  const i=items.indexOf(value);
  if(i<0)items.push(value);else items.splice(i,1);
  store();
}
export const seen=new Set(read<string[]>('viewed',[]));
export const fresh=new Set<string>();
const visited=new Set<string>();
export function rememberCatalog(name:string,jobs:Job[]) {
  if(!jobs.length || visited.has(name))return;
  visited.add(name);
  const prior=new Set(read<string[]>('known-'+name,[]));
  if(prior.size)for(const job of jobs)if(!prior.has(job.id))fresh.add(job.id);
  write('known-'+name,jobs.map(j=>j.id));
}
export function markViewed(id:string) {
  seen.add(id);fresh.delete(id);write('viewed',[...seen].slice(-5000));
}
export function fit(job:Job,profile:string) {
  const skills=job.skills_required?.length ? job.skills_required : job.skills_mentioned ?? extractSkills(job.title,job.tags);
  const mine=new Set(profile.toLowerCase().split(/[,;\n]/).map(v=>v.trim()).filter(Boolean));
  if(!skills.length || !mine.size)return -1;
  return Math.round(100*skills.filter(s=>mine.has(s.toLowerCase())).length/skills.length);
}
export function rank(job:Job,order:string,profile:string) {
  if(order==='match')return fit(job,profile);
  if(order==='salary')return Math.max(-1,...(job.salary.match(/\d[\d,]*(?:\.\d+)?/g)??[]).map(n=>Number(n.replaceAll(',',''))));
  return Date.parse(job.date)||0;
}

export function renderMap(host:HTMLElement,counts:Map<string,number>,pick:(name:string)=>void) {
  const countries=node('div','','country-list');
  const map=node('div','','world-map');
  const credit=node('a','MapSVG · @svg-maps/world · CC BY 4.0 ↗');
  credit.href='https://mapsvg.com/maps/world';credit.target='_blank';credit.rel='noopener';
  host.replaceChildren(map,countries,credit);
  const buttons=new Map<string,HTMLButtonElement>();
  for(const [name,count] of [...counts].sort((a,b)=>b[1]-a[1])) {
    const b=button(locationLabel(name)+' · '+count,()=>pick(name));buttons.set(name,b);countries.append(b);
  }
  void fetch('/world.svg').then(r=>r.text()).then(raw=>{
    const doc=new DOMParser().parseFromString(raw,'image/svg+xml');
    const ns='http://www.w3.org/2000/svg';
    const svg=document.createElementNS(ns,'svg');
    svg.setAttribute('viewBox','0 0 1010 666');
    const names=new Intl.DisplayNames(['en'],{type:'region'});
    for(const part of doc.querySelectorAll('path')) {
      const path=document.createElementNS(ns,'path');
      path.setAttribute('d',part.getAttribute('d')!);
      const region=part.id.toUpperCase();
      const name=(/^[A-Z]{2}$/.test(region)?names.of(region):null) ?? part.getAttribute('aria-label')!;
      const key=name==='Türkiye'?'Turkey':name;
      const b=buttons.get(key);
      if(b) {
        const title=document.createElementNS(ns,'title');title.textContent=b.textContent;
        path.append(title);path.classList.add('hiring');path.onclick=()=>b.click();
        b.onmouseenter=()=>path.classList.add('active');b.onmouseleave=()=>path.classList.remove('active');
      }
      svg.append(path);
    }
    map.append(svg);
  }).catch(()=>map.remove());
}

export async function pdfSkills(file:File) {
  if(file.size>12*1024*1024)throw Error();
  const modulePath='/pdf.min.mjs';
  const pdf=await import(modulePath);
  pdf.GlobalWorkerOptions.workerSrc='/pdf.worker.min.mjs';
  const task=pdf.getDocument({data:await file.arrayBuffer(),isEvalSupported:false});
  try{
    const doc=await task.promise;
    const pages=[];
    for(let i=1;i<=Math.min(doc.numPages,30);i++) {
      const content=await (await doc.getPage(i)).getTextContent();
      pages.push(content.items.map((v:{str?:string})=>v.str).join(' '));
    }
    return extractSkills('',[],pages.join('\n'));
  }finally{await task.destroy();}
}
