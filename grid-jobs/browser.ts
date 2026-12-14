import {cleanText,evidence,publishedDate,relatedJobs,renderPay,renderSections,salaryLines,skillMatch,translationControl} from './vacancy.js';
import {setupLanguage, locationLabel, t} from './language.js';
import { kyrgyzstanEligibility, applicationURL, groupListings, uniqueListings, locationFilters, experienceLevels, experienceRequirement, extractSkills, jobExperience, listingURL, racingTeamIcons, verifiedJobURL, type Feed, type Job } from './types.js';
import {applySettings,loadSettings,saveSettings} from './customization/storage.js';
import type {CustomizationSettings} from './themes/registry.js';

let appearance:CustomizationSettings=loadSettings();

function byId<T extends HTMLElement = HTMLElement>(id:string) {
  return document.getElementById(id) as T;
}
function element<K extends keyof HTMLElementTagNameMap>(tag:K, text = '', className = '') {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

const filters = byId<HTMLFormElement>('filters');
const query = byId<HTMLInputElement>('query');
const companySearch = byId<HTMLInputElement>('company-search');
const companyOptions = byId<HTMLDivElement>('company-options');
const companySummary = byId<HTMLElement>('companies-summary');
const selectedCompanies = new Set<string>();
const selectedSkills = new Set<string>();
const selectedExperience = new Set<string>();
const skillOptions = byId<HTMLDivElement>('skill-options');
const skillSummary = byId<HTMLElement>('skills-summary');
const experienceOptions = byId<HTMLDivElement>('experience-options');
const experienceSummary = byId<HTMLElement>('experience-summary');
const facets = {
  category:byId<HTMLSelectElement>('category'),
  country:byId<HTMLSelectElement>('country'),
  work:byId<HTMLSelectElement>('work'),
  employment:byId<HTMLSelectElement>('employment'),
};
const saved = new Map<string,Job>();
try {
  for (const job of JSON.parse(localStorage.getItem('grid-saved') ?? '[]') as Job[]) if (job?.id) saved.set(job.id,job);
} catch { /* storage is optional */ }
const stages = {
  none:'Not applied', applied:'Applied', interview:'Interview', offer:'Offer', rejected:'Rejected'
};
type Stage = keyof typeof stages;
type Listing = Pick<Job,'id'|'title'|'company'>;
type Activity = Listing & {opens:number; stage:Stage};
const activityKey = 'grid-activity-v1';
const activity = new Map<string,Activity>();
const tracker = byId<HTMLDetailsElement>('tracker');
const historyList = byId('activity-list');
let storageFailed = false;

function readActivity() {
  try {
    const rows = JSON.parse(localStorage.getItem(activityKey) ?? '[]');
    if (!Array.isArray(rows)) return;
    activity.clear();
    for (const row of rows) {
      if (typeof row?.id === 'string' && typeof row.title === 'string' && typeof row.company === 'string'
          && Number.isSafeInteger(row.opens) && row.opens >= 0 && typeof row.stage === 'string'
          && Object.hasOwn(stages,row.stage)) activity.set(row.id,row);
    }
  } catch { storageFailed = true; }
}
readActivity();

function record(job:Listing, stage?:Stage) {
  const {id,title,company} = job;
  const previous = activity.get(id);
  const opens = (previous?.opens ?? 0) + (stage === undefined ? 1 : 0);
  const next = stage ?? previous?.stage ?? 'none';
  if (opens || next !== 'none') activity.set(id,{id,title,company,opens,stage:next});
  else activity.delete(id);
  try {
    localStorage.setItem(activityKey,JSON.stringify([...activity.values()]));
    storageFailed = false;
  } catch { storageFailed = true; }
  updateTracker();
}

function stageControl(job:Listing) {
  const select = element('select','','application-stage');
  select.dataset.job = job.id;
  select.setAttribute('aria-label',t('Application status')+' — '+job.title+', '+job.company);
  for (const [value,label] of Object.entries(stages)) select.add(new Option(t(label),value));
  select.value = activity.get(job.id)?.stage ?? 'none';
  select.onchange = () => record(job,select.value as Stage);
  return select;
}

function updateTracker() {
  const rows = [...activity.values()];
  byId('opens').textContent = String(rows.reduce((sum,row)=>sum+row.opens,0));
  byId('applications').textContent = String(rows.filter(row=>row.stage !== 'none').length);
  for (const stage of ['interview','offer','rejected']) {
    byId('total-'+stage).textContent = String(rows.filter(row=>row.stage === stage).length);
  }
  byId('tracker-note').textContent = t(storageFailed ? 'Changes may be lost on reload.' : 'All catalogs · Saved in this browser');
  if (!tracker.open) return;
  const focused = document.activeElement;
  const selected = focused instanceof HTMLSelectElement && historyList.contains(focused) ? focused.dataset.job : null;
  historyList.replaceChildren();
  if (!rows.length) historyList.append(element('p',t('Open a vacancy to track its status here.')));
  for (const row of rows.reverse()) {
    const item = element('div','','activity-row');
    const info = element('div');
    info.append(element('strong',row.title),element('small',row.company+' · '+t('Link opens')+' '+row.opens));
    const select = stageControl(row);
    item.append(info,select);
    historyList.append(item);
    if (row.id === selected) select.focus({preventScroll:true});
  }
  if (selected && !activity.has(selected)) tracker.querySelector('summary')?.focus();
}
tracker.ontoggle = updateTracker;
window.addEventListener('storage',event=>{
  if (event.key === activityKey || event.key === null) {
    readActivity();
    updateTracker();
  }
});

const teamIdentity:Record<string,{accent:string;soft:string;surface:string}> = {
  'Formula 1':{accent:'#ff7773',soft:'#5b2024',surface:'#741b20'},'Scuderia Ferrari':{accent:'#ff7773',soft:'#5b2024',surface:'#8f1019'},
  'Mercedes-AMG F1':{accent:'#72eee0',soft:'#13534e',surface:'#07514e'},'Red Bull Racing':{accent:'#8ddcff',soft:'#174e70',surface:'#17618c'},
  'McLaren Racing':{accent:'#ffc078',soft:'#6a3d16',surface:'#914900'},'Aston Martin F1':{accent:'#72d5b5',soft:'#17483c',surface:'#075344'},
  'Williams Racing':{accent:'#7ed4ff',soft:'#164d68',surface:'#075a7b'},'Alpine F1':{accent:'#8bd7ff',soft:'#174f70',surface:'#155d86'},
  'Haas F1':{accent:'#ff8989',soft:'#572529',surface:'#731c22'},'Racing Bulls':{accent:'#a9c2ff',soft:'#2c3e70',surface:'#344b88'},
  'Audi F1':{accent:'#ff8796',soft:'#581e2b',surface:'#82162b'},'Cadillac F1':{accent:'#f0d99b',soft:'#4c4431',surface:'#62522c'},
  'Formula E':{accent:'#80ddff',soft:'#16506b',surface:'#075b7e'},'FIA':{accent:'#9bb9ff',soft:'#263f70',surface:'#203f78'},
  'Porsche Motorsport':{accent:'#ff8997',soft:'#5b202b',surface:'#821728'},'Prodrive Motorsport':{accent:'#ff8588',soft:'#572225',surface:'#761c23'},
  'Verstappen.com Racing':{accent:'#ff8588',soft:'#572225',surface:'#741b20'},
  'IonQ':{accent:'#b9a4ff',soft:'#402c76',surface:'#453276'},'Modal':{accent:'#ff9bc8',soft:'#703354',surface:'#783252'},
  'Datadog':{accent:'#c2a6ff',soft:'#472d70',surface:'#50317a'},'Waymo':{accent:'#91bdff',soft:'#244a82',surface:'#28558f'},
  'MongoDB':{accent:'#86e5a2',soft:'#1d633a',surface:'#216c3d'},'CoreWeave':{accent:'#85c4ff',soft:'#174e7c',surface:'#1b588b'},
  'Pinterest':{accent:'#ff9da7',soft:'#782a36',surface:'#852b38'},'Lambda':{accent:'#ffbd86',soft:'#70401e',surface:'#794521'},
  'Crusoe':{accent:'#8de6c1',soft:'#1d614b',surface:'#206b52'},'Rocket Lab':{accent:'#ffb388',soft:'#6e351f',surface:'#793c23'},
  'OpenAI':{accent:'#a1e8d4',soft:'#205c50',surface:'#226858'},'Anthropic':{accent:'#f0c49a',soft:'#68472e',surface:'#765132'},
  'Google':{accent:'#9ec5ff',soft:'#244f87',surface:'#295b9a'},'Microsoft':{accent:'#8bcaff',soft:'#20547a',surface:'#24618c'},
  'NVIDIA':{accent:'#a5ed79',soft:'#35601e',surface:'#3d7021'},'Amazon':{accent:'#ffc27e',soft:'#704416',surface:'#80501a'},
  'Apple':{accent:'#e0e4ef',soft:'#454d60',surface:'#4c5364'},'Meta':{accent:'#91c5ff',soft:'#244f80',surface:'#295b91'},
  'Cloudflare':{accent:'#ffb16f',soft:'#713d17',surface:'#81471a'},'GitLab':{accent:'#ffb27c',soft:'#713916',surface:'#81421c'},
  'Canonical':{accent:'#ff9ca3',soft:'#6d2931',surface:'#7c2e38'},'Red Hat':{accent:'#ff9c9c',soft:'#702727',surface:'#812d2d'},
  'EPAM Systems':{accent:'#8ec5ff',soft:'#234b76',surface:'#285787'},'Beeline':{accent:'#ffe584',soft:'#705d1c',surface:'#79651d'},
  'O! (Nur Telecom)':{accent:'#f2a4ff',soft:'#58316a',surface:'#623477'},'inDrive':{accent:'#c6ef7b',soft:'#4e651c',surface:'#596f20'},
  'Uzum':{accent:'#d7a6ff',soft:'#50316e',surface:'#59377b'},'Wikimedia Foundation':{accent:'#d5e4ff',soft:'#394c70',surface:'#3f5680'},
};

let jobs:Job[] = [];
let showingSaved = false;
type Catalog = 'racing' | 'regional' | 'industry';
function currentCatalog(): Catalog {
  const param = new URL(document.URL).searchParams.get('catalog');
  if (param === 'regional' || param === 'kz' || param === 'kg' || param === 'ru') return 'regional';
  return param === 'racing' ? 'racing' : 'industry';
}
let catalog = currentCatalog();
const feeds = new Map<Catalog,{data:Feed; at:number}>();
const requests = new Map<Catalog,Promise<Feed>>();

function requestFeed(scope:Catalog):Promise<Feed> {
  const cached = feeds.get(scope);
  if (cached && Date.now()-cached.at < 60_000) return Promise.resolve(cached.data);
  const pending = requests.get(scope);
  if (pending) return pending;
  const catalogURL = scope === 'regional' ? '/api/jobs?catalog=regional' :
    scope === 'industry' ? '/api/jobs?catalog=industry' : '/api/jobs';
  const request = fetch(catalogURL,{signal:AbortSignal.timeout(scope === 'regional' ? 50_000 : 28_000)})
    .then(async response=>{
      if (!response.ok) throw new Error('Feed unavailable');
      const data = await response.json() as Feed;
      feeds.set(scope,{data,at:Date.now()});
      return data;
    }).finally(()=>requests.delete(scope));
  requests.set(scope,request);
  return request;
}
let loadVersion = 0;
let failed = false;
let loading = false;
let page = 1;
let pageSize = appearance.pageSize;

function persist() {
  try { localStorage.setItem('grid-saved',JSON.stringify([...saved.values()])); } catch {}
}
function options(select:HTMLSelectElement, values:string[], label:string, sort = true) {
  const value = select.value;
  const choices = [...new Set(values.filter(Boolean))];
  if (sort) choices.sort((a,b)=>a.localeCompare(b));
  select.replaceChildren(new Option(t(label),''),...choices.map(item => new Option(t(item),item)));
  select.value = choices.includes(value) ? value : '';
}
const locationCache = new WeakMap<Job, ReturnType<typeof locationFilters>>();
function jobLocation(job:Job) {
  const cached = locationCache.get(job);
  if (cached) return cached;
  const filters = locationFilters(job.location,job.motorsport?.country);
  locationCache.set(job,filters);
  return filters;
}
function updateLocations(pool:Job[]) {
  const select = facets.country;
  const previous = select.value;
  const locations = pool.map(jobLocation);
  select.replaceChildren(new Option(t('All locations'),''));
  for (const key of ['regions','countries'] as const) {
    const values = new Set(locations.flatMap(item => [...item[key]]));
    if (!values.size) continue;
    const group = document.createElement('optgroup');
    group.label = t(key === 'regions' ? 'Regions' : 'Countries');
    for (const name of [...values].sort()) {
      group.append(new Option(locationLabel(name),name));
    }
    select.append(group);
  }
  select.value = previous;
  if (select.selectedIndex < 0) select.selectedIndex = 0;
}
function activeSaved() {
  return [...saved.values()].filter(job => job.motorsport && jobURL(job) && matchesCatalog(job));
}
function jobURL(job:Job):URL|null {
  if (catalog==='regional' && job.source==='HeadHunter' && job.resolution_status==='source_only' && !job.is_verified) {
    const url=listingURL('HeadHunter',job.source_url ?? job.url);
    return url && /^\/vacancy\/\d+\/?$/.test(url.pathname) ? url : null;
  }
  return verifiedJobURL(job);
}
function updateFacets() {
  const pool = [...jobs,...activeSaved()];
  const companies = [...new Set(pool.map(job=>job.company).filter(Boolean))].sort((a,b)=>a.localeCompare(b));
  for (const selected of selectedCompanies) if (!companies.includes(selected)) selectedCompanies.delete(selected);
  companyOptions.replaceChildren(...companies.map(company=>{
    const label = element('label','','company-option');
    label.dataset.company = company.toLocaleLowerCase();
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox'; checkbox.value = company; checkbox.checked = selectedCompanies.has(company);
    checkbox.onchange = () => {
      if (checkbox.checked) selectedCompanies.add(company);
      else selectedCompanies.delete(company);
      updateCompanySummary(); page=1; draw();
    };
    label.append(checkbox,element('span',company));
    return label;
  }));
  updateCompanySummary();
  options(facets.category,pool.flatMap(job=>job.motorsport?.categories ?? []),'All categories');
  byId('category-label').textContent = t(catalog === 'industry' ? 'Industry' : 'Category');
  updateLocations(pool);
  const levels=[...experienceLevels,'Graduate','Unspecified'];
  for (const selected of selectedExperience) if (!levels.includes(selected as typeof levels[number])) selectedExperience.delete(selected);
  experienceOptions.replaceChildren(...levels.map(level=>{
    const label=element('label','','experience-option');
    const checkbox=document.createElement('input');
    checkbox.type='checkbox'; checkbox.value=level; checkbox.checked=selectedExperience.has(level);
    checkbox.onchange=()=>{
      if(checkbox.checked)selectedExperience.add(level);else selectedExperience.delete(level);
      updateExperienceSummary(); page=1; draw();
    };
    label.append(checkbox,element('span',t(level)));
    return label;
  }));
  updateExperienceSummary();
  options(facets.work,['On-site','Hybrid','Remote','Unspecified'],'Any format',false);
  options(facets.employment,pool.map(job=>job.motorsport?.employment ?? 'Unspecified'),'Any employment');
  const skills = [...new Set(pool.flatMap(job=>job.skills_mentioned ?? extractSkills(job.title,job.tags)))].sort((a,b)=>a.localeCompare(b));
  for (const selected of selectedSkills) if (!skills.includes(selected)) selectedSkills.delete(selected);
  skillOptions.replaceChildren(...skills.map(skill=>{
    const label = element('label','','skill-option');
    const checkbox = document.createElement('input');
    checkbox.type='checkbox'; checkbox.value=skill; checkbox.checked=selectedSkills.has(skill);
    checkbox.onchange=()=>{
      if (checkbox.checked) selectedSkills.add(skill); else selectedSkills.delete(skill);
      updateSkillSummary(); page=1; draw();
    };
    label.append(checkbox,element('span',skill));
    return label;
  }));
  updateSkillSummary();
  const shortcuts = catalog === 'industry' ? [['Software','Software Engineering'],['Cloud','Cloud & DevOps'],
    ['Data & AI','Data & AI'],['Cybersecurity','Cybersecurity'],['Embedded','Embedded Systems'],['HPC','HPC']] :
    catalog === 'regional' ? [['Software','Software Engineering'],['Data','Data Science & Analytics'],
    ['Sales','Sales'],['Marketing','Marketing & Media'],['Early careers','Internships']] : [
    ['Software','Software Engineering'],['Data','Data Science & Analytics'],['Aerodynamics','Aerodynamics'],
    ['Race engineering','Race Engineering'],['Marketing','Marketing & Media'],['Early careers','Internships'],
  ];
  const available = new Set(pool.flatMap(job=>job.motorsport?.categories ?? []));
  byId('disciplines').replaceChildren(...shortcuts.filter(([,category])=>available.has(category)).map(([label,category])=>{
    const button = element('button',t(label));
    button.type = 'button';
    button.dataset.category = category;
    button.onclick = () => {
      facets.category.value = facets.category.value === category ? '' : category;
      page = 1;
      draw();
    };
    return button;
  }));
  byId('disciplines').hidden = !byId('disciplines').childElementCount;
}
function updateSkillSummary() {
  skillSummary.textContent = selectedSkills.size ? t('Selected: {n}', {n:selectedSkills.size}) : t('Any skills');
}
function updateExperienceSummary() {
  experienceSummary.textContent = selectedExperience.size ? t('Selected: {n}', {n:selectedExperience.size}) : t('Any experience');
}
function updateCompanySummary() {
  companySummary.textContent = selectedCompanies.size ? t('Selected: {n}', {n:selectedCompanies.size}) : t('All companies');
}
function jobLevels(job:Job) {
  const levels:string[] = jobExperience(job);
  if (job.motorsport?.categories.includes('Graduate Programs')) levels.push('Graduate');
  if (job.motorsport?.categories.includes('Internships') && !levels.includes('Internship')) levels.push('Internship');
  return levels.length ? levels : ['Unspecified'];
}
const vacancyDialog = byId<HTMLDialogElement>('vacancy-dialog');
vacancyDialog.onclick = event => {
  if (event.target === vacancyDialog) vacancyDialog.close();
};

let detailRequest:AbortController | undefined;
vacancyDialog.onclose = () => {
  if (!vacancyDialog.open) detailRequest?.abort();
};

function renderDetails(job:Job,original:URL,body:string,deadline='') {
  const lang=document.documentElement.lang;
  const summary=byId('vacancy-summary');
  renderSections(summary,body);
  translationControl(byId('vacancy-translation'),original,body,summary);
  renderPay(byId('vacancy-pay'),salaryLines(job.salary,body));
  const facts=byId('vacancy-facts');
  for(const child of facts.querySelectorAll('.extra-fact')) child.remove();
  function fact(label:string,value:string,wide=false) {
    if (!value) return;
    const pair=element('div','','extra-fact'+(wide?' wide':''));
    pair.append(element('dt',t(label)),element('dd',value));
    facts.append(pair);
  }
  fact('Published',publishedDate(job.date,lang));
  if (deadline && Number.isFinite(Date.parse(deadline))) {
    const dateOnly=/^\d{4}-\d{2}-\d{2}$/.test(deadline);
    fact('Application deadline',new Date(deadline).toLocaleString(lang,dateOnly ?
      {dateStyle:'medium',timeZone:'UTC'} : {dateStyle:'medium',timeStyle:'short'}));
  }
  const eligibility=kyrgyzstanEligibility(job.location,body);
  const kg=eligibility==='unknown' ? job.kyrgyzstan_eligibility : eligibility;
  fact('Work from Kyrgyzstan',t(kg==='eligible'?'Location matches':kg==='restricted'?'Location restricted':'Not confirmed'));
  for(const item of evidence(body)) fact(item.label,item.body,true);
  const profile=byId<HTMLInputElement>('profile-skills');
  function match() {
    const {names,mine,basis,matched,required}=skillMatch(job,body,profile.value);
    byId('vacancy-skills').replaceChildren(...names.map(name=>{
      const yes=mine.has(name.toLowerCase());
      const known=mine.size && basis.includes(name);
      return element('span',(known ? yes?'✓ ':'− ':'')+name,'meta-pill'+(known ? yes?' hit':' miss':''));
    }));
    byId('match-score').textContent=!basis.length ? t('No skills listed') : !mine.size ? '' :
      t(required?'Required skills':'Skills mentioned')+' · '+Math.round(matched/basis.length*100)+'% ('+matched+'/'+basis.length+')';
  }
  profile.oninput=()=>{
    try {localStorage.setItem('grid-profile-skills',profile.value);byId('profile-error').textContent='';}
    catch {byId('profile-error').textContent=t('Changes may be lost on reload.');}
    match();
  };
  match();
}

function vacancyTools(job:Job,original:URL) {
  const save=byId<HTMLButtonElement>('vacancy-save');
  function sync() {
    save.textContent=t(saved.has(job.id)?'Remove saved vacancy':'Save vacancy');
    save.setAttribute('aria-pressed',String(saved.has(job.id)));
  }
  sync();
  save.onclick=()=>{
    if (saved.has(job.id)) saved.delete(job.id);
    else saved.set(job.id,job);
    persist();
    sync();
    draw();
  };
  const copy=byId<HTMLButtonElement>('vacancy-copy');
  copy.textContent=t('Copy link');
  copy.onclick=async()=>{
    try {
      await navigator.clipboard.writeText(original.href);
      copy.textContent=t('Copied');
    } catch { window.prompt(t('Copy link'),original.href); }
  };
  const note=byId<HTMLTextAreaElement>('job-note');
  const noteKey='grid-note:'+job.id;
  const state=byId('note-status');
  state.textContent=t('Only in this browser');
  note.value='';
  try {note.value=localStorage.getItem(noteKey) ?? '';} catch {state.textContent=t('Changes may be lost on reload.');}
  byId<HTMLDetailsElement>('vacancy-notes').open=!!note.value;
  byId<HTMLDetailsElement>('profile-editor').open=false;
  byId('profile-error').textContent='';
  note.oninput=()=>{
    try {
      if (note.value) localStorage.setItem(noteKey,note.value);
      else localStorage.removeItem(noteKey);
      state.textContent=t('Only in this browser');
    } catch {state.textContent=t('Changes may be lost on reload.');}
  };
  const related=byId('vacancy-related');
  related.replaceChildren();
  const {same,similar}=relatedJobs(job,jobs);
  function suggestions(title:string,items:Job[]) {
    const section=element('section');
    for (const other of items) {
      const otherURL=jobURL(other);
      if (!otherURL) continue;
      const button=element('button');
      button.type='button';
      button.append(element('strong',other.title),element('small',[other.company,other.location].filter(Boolean).join(' · ')));
      button.onclick=()=>openVacancy(other,otherURL);
      section.append(button);
      if (section.childElementCount===3) break;
    }
    if (!section.childElementCount) return;
    section.prepend(element('h3',t(title)));
    related.append(section);
  }
  suggestions('More from this company',same);
  suggestions('Similar jobs',similar);
}
try {byId<HTMLInputElement>('profile-skills').value=localStorage.getItem('grid-profile-skills') ?? '';} catch {}

async function showDescription(job:Job,original:URL) {
  detailRequest?.abort();
  const request = new AbortController();
  detailRequest = request;
  const status = byId('vacancy-loading');
  renderDetails(job,original,cleanText(job.excerpt ?? ''));
  status.textContent = t('Loading full description…');
  const params = new URLSearchParams({catalog,detail:job.id});
  try {
    const response = await fetch('/api/jobs?'+params,{signal:AbortSignal.any([request.signal,AbortSignal.timeout(16000)])});
    if (!response.ok) throw new Error('Posting unavailable');
    const {description,deadline} = await response.json();
    if (request.signal.aborted) return;
    if (typeof description !== 'string' || !description.trim()) throw new Error('Empty description');
    renderDetails(job,original,cleanText(description),typeof deadline==='string' ? deadline : '');
    status.textContent = '';
  } catch {
    if (!request.signal.aborted) status.textContent = t('Full description unavailable here. Check the original listing.');
  }
}

function vacancyBrand(job:Job) {
  const brandColors:Record<string,string> = {
    'Planet Labs':'#00a3b4','Scuderia Ferrari':'#e4002b','Ferrari':'#e4002b','Canonical':'#f04e23','The Qt Group':'#41cd52','Qt Group':'#41cd52',
    'Red Bull Racing':'#3674b8','Racing Bulls':'#3674b8','Williams Racing':'#00a0e4','Mercedes-AMG F1':'#00a19b',
    'McLaren Racing':'#ff8000','Aston Martin F1':'#00665e','Audi F1':'#e4002b','Haas F1':'#e10600','Alpine F1':'#0090ff',
    'Formula 1':'#e10600','FIA':'#17479e','Porsche Motorsport':'#d5001c','Prodrive Motorsport':'#c8102e',
    'Red Hat':'#ee0000','MongoDB':'#13aa52','CoreWeave':'#1676c9','Pinterest':'#bd081c','Datadog':'#632ca6',
    'Waymo':'#4285f4','IonQ':'#4d3bbf','OpenAI':'#10a37f','Cloudflare':'#f38020','NVIDIA':'#76b900',
    'Microsoft':'#0078d4','Google':'#4285f4','Amazon':'#ff9900','Apple':'#707070','Meta':'#0866ff',
  };
  const identity = teamIdentity[job.company];
  const brand = brandColors[job.company] ?? identity?.surface ?? '#e10600';
  return brand;
}
function vacancyLogo(job:Job) {
  const icon = Object.hasOwn(racingTeamIcons,job.company) ? racingTeamIcons[job.company] : undefined;
  let logoURL = icon ? '/team-icons/'+icon : '';
  if (!logoURL && job.company_url) {
    try { logoURL = new URL('/favicon.ico',job.company_url).href; } catch { /* no valid official URL */ }
  }
  return {icon,logoURL};
}
function openVacancy(job:Job,url:URL) {
  vacancyDialog.style.setProperty('--company-color',appearance.brandColors ? vacancyBrand(job) : 'var(--red)');
  const mark=byId('vacancy-mark');
  const {logoURL}=vacancyLogo(job);
  mark.textContent=job.company.slice(0,1);
  mark.hidden=!appearance.logos;
  if (logoURL && appearance.logos && !/\b(greenhouse\.io|ashbyhq\.com|lever\.co|smartrecruiters\.com)\//i.test(logoURL)) {
    const img=element('img');
    img.alt='';
    img.onerror=()=>{if (mark.contains(img)) mark.textContent=job.company.slice(0,1);};
    img.src=logoURL;
    mark.replaceChildren(img);
  }
  const info = job.motorsport!;
  byId('vacancy-company').textContent = job.company;
  byId('vacancy-title').textContent = job.title;
  byId('vacancy-place').textContent = job.location || t('Location not stated');
  const facts = byId('vacancy-facts');
  facts.replaceChildren();
  function fact(label:string,value?:string) {
    if (!value) return;
    const pair = element('div');
    pair.append(element('dt',t(label)),element('dd',value));
    facts.append(pair);
  }
  fact('Category',info.categories.map(c=>t(c)).join(' · '));
  if (info.work !== 'Unspecified') fact('Work format',t(info.work));
  if (info.employment && info.employment !== 'Unspecified') fact('Employment type',t(info.employment));
  const levels = jobLevels(job).filter(level=>level !== 'Unspecified' && level !== info.employment).map(level=>t(level));
  const requirement = job.experience_requirement ?? experienceRequirement(job);
  if (requirement.min_years !== undefined) {
    const years = requirement.max_years ? requirement.min_years+'–'+requirement.max_years : requirement.min_years+'+';
    levels.push(t('{n} years',{n:years}));
  } else if (requirement.status === 'not_required') levels.push(t('No experience required'));
  fact('Experience',levels.join(' · '));
  const actions = byId('vacancy-actions');
  actions.replaceChildren();
  function action(destination:URL,label:string) {
    const link = element('a',t(label)+' ↗');
    link.href = destination.href;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.onclick = () => record(job);
    link.onauxclick = event => { if (event.button === 1) record(job); };
    actions.append(link);
  }
  const original = job.is_verified && applicationURL(job.source,job.original_url ?? '');
  vacancyTools(job,original || url);
  void showDescription(job,original || url);
  if (original && original.href !== url.href) action(original,'Full description');
  action(url,job.direct_apply_url === url.href ? 'Apply now' : 'Open original listing');
  if (!vacancyDialog.open) vacancyDialog.showModal();
  else byId('vacancy-body').focus({preventScroll:true});
  byId('vacancy-body').scrollTop = 0;
}

function card(variants:{job:Job;url:URL}[], index=0) {
  const {job,url} = variants[index];
  const article = element('article','','card');
  article.dataset.cardStyle=appearance.preset;
  const teamPhotos:Record<string,string> = {
    'Red Bull Racing':'red-bull.jpg', 'Scuderia Ferrari':'ferrari.jpg',
    'Mercedes-AMG F1':'mercedes.jpg', 'Aston Martin F1':'aston-martin.jpg',
  };
  const teamPhoto = teamPhotos[job.company];
  if (catalog === 'racing' && teamPhoto) {
    const photo = element('img','','team-photo');
    photo.src = '/team-photos/'+teamPhoto;
    photo.alt = '';
    photo.loading = 'lazy';
    photo.decoding = 'async';
    photo.addEventListener('error',()=>photo.remove(),{once:true});
    article.append(photo);
  }
  const brand = vacancyBrand(job);
  article.style.setProperty('--team',brand);
  const top = element('div','','card-top');
  const employer = element('span','','team');
  const {icon,logoURL}=vacancyLogo(job);
  if (logoURL && appearance.logos) {
    const logo = element('img','','team-icon');
    if (icon) logo.classList.add('is-local');
    logo.alt = '';
    logo.width = 66;
    logo.height = 66;
    logo.loading = 'lazy';
    logo.decoding = 'async';
    logo.addEventListener('error',() => logo.remove(),{once:true});
    logo.src = logoURL;
    employer.append(logo);
  }
  const employerCopy=element('span','','team-copy');
  employerCopy.append(element('span',job.company,'team-name'));
  const subtitle = job.motorsport?.categories?.[0];
  if (subtitle) employerCopy.append(element('span',t(subtitle),'team-category'));
  employer.append(employerCopy);
  const bookmark = element('button','','bookmark');
  bookmark.type = 'button';
  bookmark.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 4.5h11a1 1 0 0 1 1 1v14l-6.5-4.4-6.5 4.4v-14a1 1 0 0 1 1-1Z"/></svg>';
  function updateBookmark() {
    const selected = saved.has(job.id);
    bookmark.setAttribute('aria-pressed',String(selected));
    bookmark.setAttribute('aria-label',t(selected ? 'Remove saved vacancy' : 'Save vacancy')+': '+job.title);
  }
  updateBookmark();
  bookmark.onclick = () => {
    if (saved.has(job.id)) saved.delete(job.id);
    else saved.set(job.id,job);
    persist();
    if (showingSaved) {
      draw();
      byId('saved').focus();
    } else {
      updateBookmark();
      byId('saved-count').textContent = String(activeSaved().length);
    }
  };
  top.append(employer,bookmark);
  const details = element('div','','card-details');
  const location = element('div','','detail');
  location.innerHTML = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M16 8.2c0 4.2-6 9-6 9s-6-4.8-6-9a6 6 0 1 1 12 0Z"/><circle cx="10" cy="8" r="2"/></svg>';
  if (variants.length === 1) {
    location.append(element('span',job.location || t('Location not stated')));
  } else {
    const picker = element('select','','listing-picker');
    picker.setAttribute('aria-label',t('Vacancy location')+' — '+job.company+', '+job.title);
    variants.forEach(({job:variant},i)=>{
      const label = variant.location || t('Location not stated');
      picker.add(new Option(label+' ('+(i+1)+'/'+variants.length+')',String(i)));
    });
    picker.selectedIndex = index;
    picker.onchange = () => {
      const next = card(variants,picker.selectedIndex);
      article.replaceWith(next);
      next.querySelector<HTMLSelectElement>('.listing-picker')?.focus({preventScroll:true});
    };
    location.append(picker);
  }
  details.append(location);
  const extra=element('div','','card-extra');
  if(appearance.skills){
    const skills=job.skills_mentioned ?? extractSkills(job.title,job.tags);
    for(const skill of skills.slice(0,3))extra.append(element('span',skill,'meta-pill'));
  }
  if(appearance.salary&&job.salary){
    const stats=element('div','','card-stats');
    stats.append(element('span',job.salary,'card-salary'));
    extra.append(stats);
  }
  if(extra.childElementCount)article.append(extra);
  const footer = element('div','','card-foot');
  const link = element('a',t('VIEW VACANCY'));
  const arrow = document.createElementNS('http://www.w3.org/2000/svg','svg');
  arrow.setAttribute('viewBox','0 0 16 16'); arrow.setAttribute('aria-hidden','true');
  arrow.innerHTML = '<path d="M4 12 12 4M5 4h7v7"/>';
  link.append(arrow);
  link.href = url.href;
  link.target = '_blank';
  link.rel = 'noopener';
  link.setAttribute('aria-label',`${t('VIEW VACANCY')} — ${job.title}, ${job.company}`);
  link.setAttribute('aria-haspopup','dialog');
  article.onclick = event => {
    if (!(event.target instanceof Element) || event.target.closest('button,select,option')) return;
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) {
      if (link.contains(event.target)) record(job);
      return;
    }
    if (!link.contains(event.target) && window.getSelection()?.toString()) return;
    event.preventDefault();
    link.focus({preventScroll:true});
    openVacancy(job,url);
  };
  link.onauxclick = event => { if (event.button === 1) record(job); };
  footer.append(link);
  const title = element('h3',job.title);
  article.append(top,title,details,footer);
  return article;
}
function matchesCatalog(job:Job) {
  return catalog === 'regional' ? job.catalog === 'regional' :
    catalog === 'industry' ? job.catalog === 'industry' : job.catalog !== 'regional' && job.catalog !== 'industry';
}
function draw() {
  updateTracker();
  const terms = query.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const matches = uniqueListings((showingSaved ? activeSaved() : jobs).flatMap(job => {
    const info = job.motorsport;
    const url = jobURL(job);
    if (!url || !info) return [];
    const {countries,regions} = jobLocation(job);
    const selected = facets.country.value;
    if (selected && !countries.has(selected) && !regions.has(selected)) return [];
    const translatedLocations = [...countries,...regions].map(locationLabel);
    const haystack = [job.title,job.company,job.location,...translatedLocations,...info.categories.map(category => t(category)),...countries,countries.has('United States') ? 'USA' : '',...regions,...info.categories].join(' ').toLowerCase();
    if (!terms.every(term=>haystack.includes(term)) ||
        selectedCompanies.size && !selectedCompanies.has(job.company) ||
        facets.category.value && !info.categories.includes(facets.category.value) ||
        selectedExperience.size && !jobLevels(job).some(level=>selectedExperience.has(level)) ||
        facets.work.value && info.work !== facets.work.value ||
        facets.employment.value && (info.employment ?? 'Unspecified') !== facets.employment.value) return [];
    const mentioned = new Set(job.skills_mentioned ?? extractSkills(job.title,job.tags));
    const matchingSkills = [...selectedSkills].filter(skill=>mentioned.has(skill)).length;
    if (selectedSkills.size && (byId<HTMLSelectElement>('skill-mode').value === 'all' ? matchingSkills !== selectedSkills.size : matchingSkills === 0)) return [];
    return [{job,url}];
  }));
  const list = groupListings(matches);
  for (const button of byId('disciplines').querySelectorAll('button')) {
    button.setAttribute('aria-pressed',String(button.dataset.category === facets.category.value));
  }
  const pages = Math.max(1,Math.ceil(list.length/pageSize));
  page = Math.min(page,pages);
  const start = (page-1)*pageSize;
  const results = byId('results');
  if (loading && !list.length && !showingSaved) {
    results.setAttribute('aria-busy','true');
    results.replaceChildren(...Array.from({length:6},()=>{
      const skeleton = element('article','','card skeleton');
      skeleton.setAttribute('aria-hidden','true');
      skeleton.innerHTML = '<span class="sk-line sk-brand"></span><span class="sk-line sk-category"></span><span class="sk-line sk-title"></span><span class="sk-line sk-title short"></span><span class="sk-line sk-meta"></span><span class="sk-line sk-footer"></span>';
      return skeleton;
    }));
  } else {
    results.removeAttribute('aria-busy');
    results.replaceChildren(...list.slice(start,start+pageSize).map(group=>card(group)));
  }
  byId('board-title').textContent = t(showingSaved ? 'Saved vacancies' :
    catalog === 'regional' ? 'HeadHunter vacancies' : catalog === 'industry' ? 'Global IT jobs' : 'The job grid');
  byId('saved-count').textContent = String(activeSaved().length);
  byId('count').textContent = loading && !showingSaved ? '' : list.length ?
    t('Showing {range} of {total}', {range:`${start+1}–${Math.min(start+pageSize,list.length)}`, total:list.length}) : t('0 vacancies');
  const empty = byId('empty');
  empty.hidden = list.length > 0 || (loading && !showingSaved);
  empty.textContent = t(showingSaved ? (activeSaved().length ? 'No saved vacancies match these filters.' : 'Saved vacancies will appear here.') :
    loading ? (catalog==='regional'?'Loading HeadHunter vacancies…':'Loading vacancies from employers…') : failed ? (catalog==='regional'?'HeadHunter is temporarily unavailable.':'Employer feeds are temporarily unavailable.') :
    jobs.length ? 'No vacancies match these filters.' : 'There are no verified vacancies available right now.');
  const pager = byId('pages');
  pager.hidden = pages < 2;
  function button(label:string,target:number,disabled:boolean) {
    const item = element('button',t(label));
    item.type = 'button';
    item.disabled = disabled;
    item.onclick = () => {
      page = target;
      draw();
      focusVacancies();
    };
    return item;
  }
  pager.replaceChildren(button('← Previous',page-1,page===1),element('span',`${page} / ${pages}`),button('Next →',page+1,page===pages));
}
function tab(savedOnly:boolean) {
  showingSaved = savedOnly;
  byId('all').setAttribute('aria-pressed',String(!savedOnly));
  byId('saved').setAttribute('aria-pressed',String(savedOnly));
  page = 1;
  draw();
}
function updateFeedStatus() {
  const regional = catalog === 'regional';
  const status = byId('feed-status');
  if (loading) status.textContent = t(regional ? 'Checking HeadHunter' : 'Checking employer feeds');
  else if (failed) status.textContent = t(regional ? 'HeadHunter unavailable' : 'Employer feeds unavailable');
  else {
    const sources = feeds.get(catalog)?.data.sources ?? [];
    const active = sources.filter(source => source.status === 'live' || source.status === 'cached').length;
    const provider = regional ? 'HeadHunter' : t('{n} employer feeds',{n:active});
    status.textContent = t('{n} vacancies',{n:jobs.length}) + ' · ' + provider;
  }
}
async function load() {
  const version = ++loadVersion;
  loading = true;
  updateFeedStatus();
  failed = false;
  byId('retry').hidden = true;
  draw();
  try {
    const feed = await requestFeed(catalog);
    if (version !== loadVersion) return;
    jobs = feed.jobs;
    for (const job of jobs) if (saved.has(job.id)) saved.set(job.id,job);
    updateFacets();
  } catch {
    if (version !== loadVersion) return;
    failed = true;
    byId('retry').hidden = false;
  } finally {
    if (version === loadVersion) { loading = false; updateFeedStatus(); draw(); }
  }
}
function updateCatalogHeading() {
  const regional = catalog === 'regional';
  const industry = catalog === 'industry';
  byId('catalog-hero').classList.toggle('hero-regional',regional);
  byId('catalog-hero').classList.toggle('hero-racing',!regional && !industry);
  byId('catalog-eyebrow').textContent = t(regional ? 'HeadHunter vacancies' :
    industry ? 'Global technology industries' : 'Formula 1 & motorsport careers');
  byId('headline-prefix').textContent = t('WORK IN');
  byId('headline-region').textContent = t(regional ? 'HEADHUNTER.' : industry ? 'TECH INDUSTRIES.' : 'MOTORSPORT.');
  byId('catalog-description').textContent = t(regional
    ? 'Browse IT vacancies and apply directly on HeadHunter.'
    : industry
    ? 'Explore IT careers across aerospace, infrastructure, manufacturing, science, space and emerging technology.'
    : 'Find open roles across racing teams, championships and the companies behind them.');
  document.title = 'GRIDJOBS — ' + t(regional ? 'HeadHunter vacancies' : industry ? 'Global IT jobs' : 'Motorsport');
  byId('catalog-racing').setAttribute('aria-pressed',String(!regional && !industry));
  byId('catalog-regional').setAttribute('aria-pressed',String(regional));
  byId('catalog-industry').setAttribute('aria-pressed',String(industry));
}

function updateThemeLabel() {
  const button = byId('theme-toggle');
  button.title = t(document.documentElement.dataset.theme === 'light' ? 'Switch to dark theme' : 'Switch to light theme');
  button.setAttribute('aria-label',button.title);
}
function setTheme(theme:'light'|'dark') {
  appearance={...appearance,theme};
  saveSettings(appearance);
  const light = theme === 'light';
  updateThemeLabel();
  byId('theme-toggle').innerHTML = light
    ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.5 15.4A8.5 8.5 0 0 1 8.6 3.5 8.6 8.6 0 1 0 20.5 15.4Z"/></svg>'
    : '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4m0-14.2-1.4 1.4M6.3 17.7l-1.4 1.4"/></svg>';
  byId<HTMLMetaElement>('theme-color').content = light ? '#f2f1ed' : '#101114';
}

function switchCatalog(next:Catalog, updateUrl = true) {
  if (catalog === next) return;
  catalog = next;
  jobs = feeds.get(next)?.data.jobs ?? [];
  HTMLFormElement.prototype.reset.call(filters);
  selectedCompanies.clear();
  selectedSkills.clear();
  selectedExperience.clear();
  updateCompanySummary();
  updateExperienceSummary();
  if (updateUrl) {
    const url = new URL(document.URL);
    if (next === 'regional') url.searchParams.set('catalog','regional');
    else url.searchParams.set('catalog',next);
    document.defaultView?.history.pushState(null,'',url);
  }
  updateCatalogHeading();
  updateFacets();
  tab(false);
  void load();
}

function focusVacancies() {
  byId('board-title').focus({preventScroll:true});
  byId('vacancies').scrollIntoView({block:'start'});
}

byId('footer-saved').onclick = () => {
  tab(true);
  focusVacancies();
};

for (const [id,scope] of [['catalog-racing','racing'],['catalog-regional','regional'],['catalog-industry','industry']] as const) {
  const button = byId(id);
  button.onclick = () => switchCatalog(scope);
  byId(`footer-${scope}`).onclick = event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (catalog === scope) tab(false);
    else switchCatalog(scope);
    focusVacancies();
  };
  const preload = () => { if (catalog !== scope) void requestFeed(scope).catch(()=>{}); };
  button.addEventListener('pointerenter',preload,{once:true});
  button.addEventListener('focus',preload,{once:true});
}
document.defaultView?.addEventListener('popstate',()=>{
  switchCatalog(currentCatalog(),false);
});
filters.onsubmit = event => event.preventDefault();
filters.oninput = () => { page=1; draw(); };
byId('all').onclick = () => tab(false);
byId('saved').onclick = () => tab(true);
companySearch.oninput = () => {
  const term = companySearch.value.trim().toLocaleLowerCase();
  for (const option of companyOptions.querySelectorAll<HTMLElement>('.company-option'))
    option.hidden = Boolean(term) && !option.dataset.company?.includes(term);
};
byId('reset').onclick = () => {
  HTMLFormElement.prototype.reset.call(filters); selectedCompanies.clear(); selectedSkills.clear(); selectedExperience.clear(); updateFacets(); page=1; draw();
};
byId('retry').onclick = load;
byId('theme-toggle').onclick = () => setTheme(document.documentElement.dataset.theme === 'light' ? 'dark' : 'light');
applySettings(appearance);
window.addEventListener('gridjobs:appearance',event=>{
  const next=(event as CustomEvent<CustomizationSettings>).detail;
  if(next){appearance=next;pageSize=next.pageSize;page=1;applySettings(appearance);draw();}
});
setupLanguage(() => {
  updateCatalogHeading();
  updateThemeLabel();
  updateFeedStatus();
  updateFacets();
  draw();
});
updateThemeLabel();
updateCatalogHeading();
updateFacets();
void load();

const adDialog = byId<HTMLDialogElement>('ad-dialog');
adDialog.onclick = event => {
  if (event.target === adDialog) adDialog.close();
};
adDialog.showModal();
