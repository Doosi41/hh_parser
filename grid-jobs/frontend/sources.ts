import {setupLanguage,t} from './language.js';

interface Source {
  name:string;
  url:string;
  logo:string;
  provider:string;
  regions:string[];
}

interface SourceGroup {
  id:'employers'|'motorsport'|'kg'|'kz'|'regional';
  sources:Source[];
}

let groups:SourceGroup[]=[];
let loading=true;
let error=false;

const groupTitles:Record<SourceGroup['id'],string>={
  employers:'Technology employers and official career pages',
  motorsport:'Motorsport and engineering',
  kg:'Kyrgyzstan sources',
  kz:'Kazakhstan sources',
  regional:'Central Asia sources',
};

function node<K extends keyof HTMLElementTagNameMap>(
  tag:K,
  text='',
  className='',
):HTMLElementTagNameMap[K] {
  const item=document.createElement(tag);
  item.className=className;
  item.textContent=text;
  return item;
}

function faviconFallback(sourceUrl:string):string {
  const fallback=new URL('https://www.google.com/s2/favicons');
  fallback.searchParams.set('domain_url',new URL(sourceUrl).origin);
  fallback.searchParams.set('sz','128');
  return fallback.href;
}

function render() {
  const query=document.querySelector<HTMLInputElement>('#source-query')!.value.trim().toLocaleLowerCase();
  const target=document.querySelector<HTMLDivElement>('#source-groups')!;
  const count=document.querySelector<HTMLElement>('#source-count')!;
  const empty=document.querySelector<HTMLElement>('#source-empty')!;
  target.replaceChildren();

  if(loading) {
    count.textContent=t('Loading source directory…');
    empty.hidden=true;
    return;
  }
  if(error) {
    count.textContent=t('Source directory could not be loaded.');
    empty.hidden=true;
    return;
  }

  let visible=0;
  for(const group of groups) {
    const sources=group.sources.filter(item=>
      `${item.name} ${item.url} ${item.provider} ${item.regions.join(' ')}`.toLocaleLowerCase().includes(query),
    );
    if(!sources.length)continue;
    visible+=sources.length;

    const section=node('section','','source-group');
    const heading=node('div','','source-group-heading');
    heading.append(node('h2',t(groupTitles[group.id])),node('span',String(sources.length),'source-group-count'));
    section.append(heading);

    const list=node('ul','','source-list');
    for(const source of sources) {
      const row=node('li','','source-item');
      const logo=node('span','','source-logo');
      const fallback=node('span',source.name.slice(0,2).toLocaleUpperCase(),'source-logo-fallback');
      fallback.hidden=true;
      const image=node('img');
      image.alt='';
      image.loading='lazy';
      image.referrerPolicy='no-referrer';
      image.dataset.fallback=source.logo ? '' : 'google';
      image.onerror=()=>{
        if(image.dataset.fallback==='google') {
          image.remove();
          fallback.hidden=false;
          return;
        }
        image.dataset.fallback='google';
        image.src=faviconFallback(source.url);
      };
      image.src=source.logo || faviconFallback(source.url);
      logo.append(fallback,image);
      const details=node('div','','source-details');
      details.append(node('h3',source.name),node('p',source.provider,'source-provider'));
      if(source.regions.length) {
        details.append(node('p',source.regions.map(region=>t(region)).join(' · '),'source-regions'));
      }
      const link=node('a',t('Visit source ↗'));
      link.href=source.url;
      link.target='_blank';
      link.rel='noopener noreferrer';
      row.append(logo,details,link);
      list.append(row);
    }
    section.append(list);
    target.append(section);
  }

  count.textContent=t('{n} sources',{n:visible});
  empty.hidden=visible!==0;
}

async function loadSources() {
  try {
    const response=await fetch('/api/sources',{headers:{accept:'application/json'}});
    if(!response.ok)throw new Error(`Source directory returned HTTP ${response.status}`);
    const payload=await response.json() as {groups?:SourceGroup[]};
    if(!Array.isArray(payload.groups))throw new Error('Invalid source directory response');
    groups=payload.groups;
    loading=false;
  } catch(error_) {
    console.error('Could not load source directory',error_);
    error=true;
    loading=false;
  }
  render();
}

document.querySelector<HTMLInputElement>('#source-query')!.addEventListener('input',render);
setupLanguage(render);
void loadSources();
