import {t} from '../language.js';
import type {CustomizationSettings} from '../themes/registry.js';

export interface PreviewJob {company:string;category:string;title:string;location:string;skills:string[];salary:string;date:string;accent:string;logo?:string;}
export const previewJobs:PreviewJob[]=[
  {company:'Williams Racing',category:'Motorsport',title:'Software Engineer',location:'Grove, United Kingdom',skills:['C++','Embedded'],salary:'Salary not listed',date:'Today',accent:'#00a0e4',logo:'/team-icons/williams.ico'},
  {company:'Canonical',category:'Open Source',title:'Linux Systems Engineer',location:'Remote · EMEA',skills:['Linux','Go'],salary:'Competitive',date:'Yesterday',accent:'#f04e23'},
  {company:'The Qt Group',category:'Software Engineering',title:'Qt / C++ Developer',location:'Berlin, Germany',skills:['Qt','C++'],salary:'€70k–€95k',date:'2 days ago',accent:'#41cd52'},
];

export function renderPreview(container:HTMLElement,settings:CustomizationSettings):void {
  container.dataset.cardStyle=settings.preset;
  container.dataset.density=settings.density;
  container.dataset.brandColors=String(settings.brandColors);
  container.dataset.logos=String(settings.logos);
  container.dataset.skills=String(settings.skills);
  container.dataset.salary=String(settings.salary);
  container.dataset.date=String(settings.date);
  container.style.setProperty('--grid-columns',String(settings.columns));
  container.style.setProperty('--card-radius',`${settings.radius}px`);
  container.style.setProperty('--card-scale',String(settings.cardScale));
  container.style.setProperty('--text-scale',String(settings.textScale));
  container.replaceChildren(...previewJobs.map(job=>{
    const card=document.createElement('article');card.className='card preview-card';card.style.setProperty('--team',settings.brandColors?job.accent:'#d0d1d4');
    const head=document.createElement('div');head.className='card-top';
    const employer=document.createElement('div');employer.className='team';
    if(settings.logos&&job.logo){const img=document.createElement('img');img.className='team-icon';img.src=job.logo;img.alt='';employer.append(img);}
    const copy=document.createElement('span');copy.className='team-copy';
    const name=document.createElement('span');name.className='team-name';name.textContent=job.company;
    const cat=document.createElement('span');cat.className='team-category';cat.textContent=t(job.category);copy.append(name,cat);employer.append(copy);
    const bookmark=document.createElement('span');bookmark.className='preview-bookmark';bookmark.setAttribute('aria-hidden','true');bookmark.textContent='♧';head.append(employer,bookmark);
    const title=document.createElement('h3');title.textContent=job.title;
    const location=document.createElement('div');location.className='card-details';location.textContent='⌖  '+job.location;
    const meta=document.createElement('div');meta.className='preview-meta';
    if(settings.skills)for(const skill of job.skills){const tag=document.createElement('span');tag.className='meta-pill';tag.textContent=skill;meta.append(tag);}
    const foot=document.createElement('div');foot.className='card-foot';
    const text=document.createElement('span');text.textContent=[settings.salary?t(job.salary):'',settings.date?t(job.date):''].filter(Boolean).join(' · ')||t('VIEW VACANCY');
    const link=document.createElement('span');link.className='preview-link';link.textContent=t('VIEW VACANCY')+'  ↗';foot.append(text,link);
    card.append(head,title,location,meta,foot);return card;
  }));
}
