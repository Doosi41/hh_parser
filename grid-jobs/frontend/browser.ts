import {button,fit,markViewed,preferences,fresh,rank,rememberCatalog,renderMap,seen,store,toggle,pdfSkills} from './workspace.js';
import {syncTools} from './sync-client.js';
import {recommendations,splitDescription,cleanText,evidence,publishedDate,relatedJobs,renderPay,renderSections,salaryLines,skillMatch,translationControl} from './vacancy.js';
import {setupLanguage, locationLabel, t} from './language.js';
import { kyrgyzstanEligibility, applicationURL, groupListings, uniqueListings, locationFilters, experienceLevels, experienceRequirement, extractSkills, isInternship, jobLevels, matchesSearch, type JobSearch, companyIcons, regionalListingURL, verifiedJobURL, hhCountries, type Feed, type Job } from '../shared/types.js';
import {applySettings,loadSettings,saveSettings,SETTINGS_KEY} from './customization/storage.js';
import type {CustomizationSettings} from './themes/registry.js';

let appearance:CustomizationSettings=loadSettings();
if(preferences.view==='list'){preferences.view='grid';store();}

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
const adSpace = byId<HTMLElement>('ad-space');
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
type Catalog = 'racing' | 'regional' | 'industry' | 'internships' | 'hh' | 'kg' | 'kz';
function currentCatalog(): Catalog {
  const param = new URL(document.URL).searchParams.get('catalog');
  if (param === 'internships') return 'internships';
  if (param === 'hh') return 'hh';
  if (param === 'kg' || param === 'kz') return param;
  if (param === 'regional' || param === 'ru') return 'regional';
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
  const request = (async()=>{
    if (scope === 'internships') {
      const results = await Promise.allSettled((['industry','kg','kz','racing'] as const).map(requestFeed));
      const available = results.flatMap(result => result.status === 'fulfilled' ? [result.value] : []);
      if (!available.length) {
        throw new AggregateError(results.map(result => result.status === 'rejected' ? result.reason : undefined),
          'No vacancy catalogs are available for the internship feed');
      }
      const unique = new Map<string,Job>();
      for (const feed of available) {
        for (const job of feed.jobs) {
          if (isInternship(job) && !unique.has(job.id)) unique.set(job.id,job);
        }
      }
      const data:Feed = {jobs:[...unique.values()],sources:available.flatMap(feed=>feed.sources)};
      feeds.set(scope,{data,at:Date.now()});
      return data;
    }
    const catalogURL = scope === 'regional' ? '/api/jobs?catalog=regional' :
      scope === 'kg' || scope === 'kz' ? `/api/jobs?catalog=${scope}` :
      scope === 'hh' ? '/api/jobs?catalog=hh' :
      scope === 'industry' ? '/api/jobs?catalog=industry' : '/api/jobs';
    const response = await fetch(catalogURL,{signal:AbortSignal.timeout(scope === 'regional' || scope === 'kg' || scope === 'kz' || scope === 'hh' ? 50_000 : 28_000)});
    if (!response.ok) throw new Error('Feed unavailable');
    const data = await response.json() as Feed;
    feeds.set(scope,{data,at:Date.now()});
    return data;
  })().finally(()=>requests.delete(scope));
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
  if (job.catalog==='regional' && job.resolution_status==='source_only') return regionalListingURL(job);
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
  const shortcuts = catalog === 'industry' ? [] :
    catalog === 'regional' || catalog === 'hh' || catalog === 'kg' || catalog === 'kz' ? [['Software','Software Engineering'],['Data','Data Science & Analytics'],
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
const vacancyDialog = byId<HTMLDialogElement>('vacancy-dialog');
vacancyDialog.onclick = event => {
  if (event.target === vacancyDialog) vacancyDialog.close();
};

let detailRequest:AbortController | undefined;
vacancyDialog.onclose = () => {
  if (!vacancyDialog.open) detailRequest?.abort();
};

let profileEdited=false;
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
  if (deadline && Number.isFinite(Date.parse(deadline))) {
    const id='deadline:'+job.id;
    const control=button(t(preferences.events.some(v=>v.id===id)?'Remove':'Add to calendar'),()=>{
      if(preferences.events.some(v=>v.id===id))preferences.events=preferences.events.filter(v=>v.id!==id);
      else preferences.events.push({id,kind:'Application deadline',label:job.company+' · '+job.title,when:new Date(deadline).toISOString()});
      store();control.textContent=t(preferences.events.some(v=>v.id===id)?'Remove':'Add to calendar');
    });
    control.className='calendar-add';facts.lastElementChild?.append(control);
  }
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
    const gaps=basis.filter(s=>!mine.has(s.toLowerCase()));
    byId('match-explanation').textContent=mine.size && gaps.length ? t('Not in profile')+' · '+gaps.join(', ') : '';
    byId('match-score').textContent=!basis.length ? t('No skills listed') : !mine.size ? '' :
      t(required?'Required skills':'Skills mentioned')+' · '+Math.round(matched/basis.length*100)+'% ('+matched+'/'+basis.length+')';
  }
  profile.oninput=()=>{
    profileEdited=true;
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
    'Volkswagen Group Services':'#003b79','Volkswagen AG':'#003b79','Databricks':'#c83521','Dragos':'#17665b',
    'Okta':'#2454bc','Duolingo':'#267816','Airbnb':'#c72f49','Asana':'#b32b58',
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
const teamPhotos:Record<string,string> = {
    'Red Bull Racing':'red-bull.jpg', 'Scuderia Ferrari':'ferrari.jpg',
    'Mercedes-AMG F1':'mercedes.jpg', 'Aston Martin F1':'aston-martin.jpg',
  };
function companyLogo(company:string) {
  const initials = company.trim().split(/\s+/).slice(0,2).map(word=>word.charAt(0)).join('').toUpperCase();
  const mark = element('span',initials,'team-icon');
  mark.setAttribute('aria-hidden','true');
  if (Object.hasOwn(companyIcons,company)) {
    const img = element('img');
    img.alt = '';
    img.onerror = () => { mark.textContent = initials; };
    img.src = '/team-icons/'+companyIcons[company];
    mark.replaceChildren(img);
  }
  return mark;
}
function openVacancy(job:Job,url:URL) {
  vacancyDialog.style.setProperty('--company-color',appearance.brandColors ? vacancyBrand(job) : 'var(--red)');
  markViewed(job.id);
  const mark=byId('vacancy-mark');
  mark.hidden=!appearance.logos;
  mark.replaceChildren(...(appearance.logos ? [companyLogo(job.company)] : []));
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
  const employer = element('button','','team company-link');
  employer.type='button';employer.onclick=()=>profileCompany(job.company);
  if (appearance.logos) employer.append(companyLogo(job.company));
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
  if(appearance.salary&&job.salary){
    const stats=element('div','','card-stats');
    stats.append(element('span',job.salary,'card-salary'));
    extra.append(stats);
  }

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
  const tools=element('div','','job-tools');
  if(fresh.has(job.id))tools.append(element('strong',t('New'),'new-tag'));
  const score=fit(job,profile());
  if(score>=0){
    const label=element('span',score+'% · '+t('Skill match'),'skill-score');
    label.style.setProperty('--score',score+'%');
    tools.append(label);
  }
  const compare=button(t('Compare'),()=>{
    if(compared.has(job.id))compared.delete(job.id);
    else if(compared.size<4)compared.set(job.id,job);
    else {comparePanel();return;}
    compare.setAttribute('aria-pressed',String(compared.has(job.id)));
    byId('compare-count').textContent=String(compared.size);
  });
  compare.setAttribute('aria-pressed',String(compared.has(job.id)));tools.append(compare);
  article.append(top,title);
  if(extra.childElementCount)article.append(extra);
  article.append(details,tools,footer);
  return article;
}
function matchesCatalog(job:Job) {
  return catalog === 'internships' ? isInternship(job) :
    catalog === 'hh' ? job.catalog === 'regional' && job.source === 'HeadHunter' :
    catalog === 'kg' ? job.catalog === 'regional' && job.motorsport?.country === hhCountries.kg.name :
    catalog === 'kz' ? job.catalog === 'regional' && job.motorsport?.country === hhCountries.kz.name :
    catalog === 'regional' ? job.catalog === 'regional' :
    catalog === 'industry' ? job.catalog === 'industry' : job.catalog !== 'regional' && job.catalog !== 'industry';
}
const input=(id:string)=>byId<HTMLInputElement>(id);
const desk=byId<HTMLDialogElement>('workspace');
const panel=byId('desk-content');
const compared=new Map<string,Job>();
const profile=()=>input('profile-skills').value;
let internships=catalog==='internships';
let pendingSearch:JobSearch|undefined;
function searchState():JobSearch {
  return {catalog,query:query.value,companies:[...selectedCompanies],experience:[...selectedExperience],skills:[...selectedSkills],
    country:facets.country.value,category:facets.category.value,work:facets.work.value,employment:facets.employment.value,
    allSkills:input('skill-mode').value==='all',days:Number(input('freshness').value),internships:internships||catalog==='internships',unseen:input('hide-seen').checked,order:input('job-order').value};
}
function restoreSearch(s:JobSearch) {
  if(s.catalog!==catalog){pendingSearch=s;switchCatalog(s.catalog);return;}
  byId('reset').click();
  query.value=s.query;
  s.companies.forEach(v=>selectedCompanies.add(v));
  s.skills.forEach(v=>selectedSkills.add(v));
  s.experience.forEach(v=>selectedExperience.add(v));
  updateFacets();
  for(const key of ['country','category','work','employment'] as const)facets[key].value=s[key];
  input('skill-mode').value=s.allSkills?'all':'any';
  input('freshness').value=String(s.days);input('hide-seen').checked=s.unseen;input('job-order').value=s.order;
  internships=s.internships;
  tab(false);focusVacancies();
}
function openDesk(title:string) {
  panel.replaceChildren();
  byId('desk-title').textContent=t(title);
  if(!desk.open)desk.showModal();
  panel.scrollTop=0;
}
desk.onclick=e=>{if(e.target===desk)desk.close();};
function row(label:string,...actions:HTMLElement[]) {
  const box=element('div','','desk-row');
  box.append(element('strong',label),...actions);return box;
}
function jobButton(job:Job) {
  const b=button(job.title,()=>{
    const url=jobURL(job);
    if(url){desk.close();openVacancy(job,url);}
  });
  b.className='desk-job';
  b.append(element('small',job.company+' · '+job.location));
  return b;
}
function profileCompany(name:string) {
  openDesk(name);
  const list=jobs.filter(j=>j.company===name && jobURL(j));
  const sample=list[0];if(!sample)return;
  const banner=element('div','','company-banner');
  banner.style.setProperty('--brand',vacancyBrand(sample));
  if (appearance.logos) banner.append(companyLogo(name));
  const categories=[...new Set(list.flatMap(j=>j.motorsport?.categories ?? []))].map(v=>t(v));
  banner.append(element('strong',name),element('span',categories.join(' · ')));
  if(teamPhotos[name]) {
    const photo=element('img','','banner-photo');photo.src='/team-photos/'+teamPhotos[name];photo.alt='';banner.prepend(photo);
  }
  const overview=element('p','','company-copy');
  const roles=list.slice(0,3).map(j=>j.title).join(' · ');
  overview.textContent=t('Vacancies')+' · '+roles;
  panel.append(banner,overview);
  const params=new URLSearchParams({catalog,detail:sample.id});
  void fetch('/api/jobs?'+params,{signal:AbortSignal.timeout(14000)}).then(res=>res.json()).then(({description})=>{
    if(!overview.isConnected || !description)return;
    const about=splitDescription(cleanText(description)).find(section=>section.label==='About the company');
    if(about)overview.textContent=about.body.length>600?about.body.slice(0,600)+'…':about.body;
  }).catch(()=>{});
  const actions=element('div','','desk-actions');
  if(sample.company_url?.startsWith('https://')) {
    const a=element('a',t('Careers site')+' ↗');a.href=sample.company_url;a.target='_blank';a.rel='noopener noreferrer';actions.append(a);
  }
  actions.append(button(t(preferences.following.includes(name)?'Unfollow':'Follow'),()=>{toggle(preferences.following,name);profileCompany(name);}),
    button(t(preferences.blocked.includes(name)?'Unblock':'Block'),()=>{toggle(preferences.blocked,name);draw();profileCompany(name);}));
  panel.append(actions,element('h3',t('Vacancy locations')),element('p',[...new Set(list.map(j=>j.location).filter(Boolean))].join(' · ')),
    element('h3',t('{n} vacancies',{n:list.length})),...list.map(jobButton));
}
function companyDirectory() {
  openDesk('Companies');
  const field=element('input');field.placeholder=t('Find a company');field.setAttribute('aria-label',field.placeholder);
  const list=element('div','','directory');
  panel.append(field,list);
  const counts=new Map<string,number>();
  for(const j of jobs)counts.set(j.company,(counts.get(j.company)??0)+1);
  const names=[...counts.keys()].sort((a,b)=>Number(preferences.following.includes(b))-Number(preferences.following.includes(a))||a.localeCompare(b));
  const fill=()=>list.replaceChildren(...names.filter(n=>n.toLowerCase().includes(field.value.toLowerCase())).map(n=>
    button((preferences.blocked.includes(n)?'⊘ ':preferences.following.includes(n)?'★ ':'')+n+' · '+counts.get(n),()=>profileCompany(n))));
  field.oninput=fill;fill();field.focus();
}
function comparePanel() {
  openDesk('Compare');
  const cols=element('div','','compare-cols');
  if(!compared.size)panel.append(element('p',t('Select up to four vacancies on their cards.')));
  for(const j of compared.values()){
    const col=element('section');col.append(jobButton(j));
    const value=fit(j,profile());
    for(const [key,v] of [['Salary',j.salary],['Work format',t(j.motorsport?.work??'Unspecified')],['Employment type',t(j.motorsport?.employment??'Unspecified')],
      ['Experience',jobLevels(j).map(l=>t(l)).join(', ')],['Skill match',value<0?'':value+'%'],['Technology skills',j.skills_mentioned?.join(', ')]]) {
      col.append(element('small',t(key!)),element('p',v||'—'));
    }
    col.append(button(t('Remove'),()=>{compared.delete(j.id);draw();comparePanel();}));cols.append(col);
  }
  panel.append(cols);
}
function searches() {
  openDesk('Saved searches');
  const name=element('input');name.placeholder=t('Search name');name.maxLength=80;
  name.setAttribute('aria-label',name.placeholder);
  name.value=[query.value,...selectedCompanies,facets.country.value,facets.category.value,...selectedSkills,internships?t('Internships'):''].filter(Boolean).join(' · ').slice(0,80);
  panel.append(name,button(t('Save search'),()=>{
    const label=name.value.trim()||t('Search vacancies')+' '+(preferences.searches.length+1);
    preferences.searches.push({name:label,filter:searchState(),alert:false});store();searches();
  }));
  preferences.searches.forEach((entry,i)=>{
    panel.append(row(entry.name+' · '+entry.filter.catalog,button(t('Open'),()=>{desk.close();restoreSearch(entry.filter);}),
      button('Telegram '+(entry.alert?'✓':'+'),()=>{entry.alert=!entry.alert;store();searches();}),
      button(t('Remove'),()=>{preferences.searches.splice(i,1);store();searches();})));
  });
  panel.append(element('p',t('Publish alerts from My workspace after changing subscriptions.')),button(t('My workspace'),personal));
}
function palette(){
  openDesk('Quick search');
  const f=element('input');f.placeholder=t('Search vacancies');f.setAttribute('aria-label',f.placeholder);
  const list=element('div');panel.append(f,list);
  const fill=()=>{
    list.replaceChildren();
    for(const [label,fn] of [['My workspace',personal],['Companies',companyDirectory],['Saved searches',searches],['Compare',comparePanel]] as const)
      if(t(label).toLowerCase().includes(f.value.toLowerCase()))list.append(button(t(label),fn));
    list.append(...jobs.filter(j=>!preferences.blocked.includes(j.company) && (j.title+' '+j.company+' '+j.location).toLowerCase().includes(f.value.toLowerCase())).slice(0,12).map(jobButton));
  };
  f.oninput=fill;f.onkeydown=e=>{if(e.key==='Enter')list.querySelector('button')?.click();};
  fill();f.focus();
}
function personal(){
  openDesk('My workspace');
  const skills=element('input');skills.value=profile();skills.setAttribute('aria-label',t('My skills'));skills.placeholder='Python, SQL, React';
  const upload=element('input');upload.type='file';upload.accept='application/pdf';upload.setAttribute('aria-label',t('Import PDF résumé'));
  const status=element('small',t('Text PDFs only. The file stays on this device.'));status.role='status';
  const picks=element('section','','match-picks');
  function showPicks(){
    const available=jobs.filter(j=>jobURL(j) && !preferences.blocked.includes(j.company));
    const best=recommendations(available,skills.value);
    picks.replaceChildren(element('h3',t('Résumé matches')));
    if(!best.length){
      picks.append(element('small',t(skills.value.trim()?'No matching skills in this catalogue':'Add skills or import a PDF')));
      return;
    }
    picks.append(element('small',t('Ranked locally. Rarer shared skills carry more weight.')));
    const seen=new Set<string>();
    for(const {job,hits,gaps} of best){
      const key=job.company+'|'+job.title;
      if(seen.has(key))continue;
      seen.add(key);
      const item=jobButton(job);
      item.append(element('small',t('Matched')+' · '+hits.join(', '),'match-hits'));
      if(gaps.length)item.append(element('small',t('Not in profile')+' · '+gaps.join(', ')));
      picks.append(item);
      if(seen.size===5)break;
    }
  }
  showPicks();
  const saveSkills=()=>{showPicks();input('profile-skills').value=skills.value;try{localStorage.setItem('grid-profile-skills',skills.value);}catch{status.textContent=t('Changes may be lost on reload.');}draw();};
  skills.onchange=saveSkills;
  upload.onchange=async()=>{
    const file=upload.files?.[0];if(!file)return;
    status.textContent='…';
    try{
      const found=await pdfSkills(file);
      if(!found.length)throw Error();
      skills.value=[...new Set([...skills.value.split(',').map(s=>s.trim()).filter(Boolean),...found])].join(', ');
      saveSkills();status.textContent=t('Skills mentioned')+': '+found.join(', ');
    }catch{status.textContent=t('No readable skills. Enter them manually.');}
  };
  panel.append(element('h3',t('My skills')),skills,element('h3',t('Import PDF résumé')),upload,status,picks);
  const counts=element('div','','stage-graph');
  const board=element('div','','stage-board');
  function move(item:Activity,stage:Stage) {
    const scroll=panel.scrollTop, left=board.scrollLeft;
    record(item,stage);personal();
    panel.scrollTop=scroll;byId('desk-content').querySelector('.stage-board')!.scrollLeft=left;
  }
  for(const [stage,label] of Object.entries(stages)){
    const items=[...activity.values()].filter(a=>a.stage===stage);
    const bar=element('meter');bar.max=Math.max(1,activity.size);bar.value=items.length;
    counts.append(row(t(label)+' · '+items.length,bar));
    const col=element('div');col.append(element('strong',t(label)));
    col.ondragover=e=>{e.preventDefault();col.classList.add('over');};
    col.ondragleave=()=>col.classList.remove('over');
    col.ondrop=e=>{
      e.preventDefault();col.classList.remove('over');
      const item=activity.get(e.dataTransfer?.getData('application/x-grid-job')??'');
      if(item)move(item,stage as Stage);
    };
    for(const item of items){
      const select=stageControl(item);select.onchange=()=>move(item,select.value as Stage);
      const card=element('article');card.append(element('strong',item.title),element('small',item.company),select,
        button(t('Schedule'),()=>{eventName.value=item.company+' · '+item.title;eventDate.focus();}));
      card.draggable=true;
      card.ondragstart=e=>e.dataTransfer?.setData('application/x-grid-job',item.id);
      col.append(card);
    }
    board.append(col);
  }
  const eventName=element('input');eventName.placeholder=t('Interview');eventName.setAttribute('aria-label',t('Interview'));
  const eventDate=element('input');eventDate.type='datetime-local';eventDate.setAttribute('aria-label',t('Schedule'));
  const events=element('div');
  for(const ev of [...preferences.events].sort((a,b)=>a.when.localeCompare(b.when))) {
    events.append(row(t(ev.kind)+' · '+new Date(ev.when).toLocaleString(document.documentElement.lang)+' · '+ev.label,
      button(t('Remove'),()=>{preferences.events=preferences.events.filter(v=>v.id!==ev.id);store();personal();})));
  }
  const calendar=element('div');
  const month=new Date();month.setDate(1);
  function displayMonth(delta:number) {
    month.setMonth(month.getMonth()+delta);
    const lang=document.documentElement.lang;
    const label=month.toLocaleDateString(lang,{month:'long',year:'numeric'});
    const head=element('div','','month-head');
    head.append(button('←',()=>displayMonth(-1)),element('strong',label),button('→',()=>displayMonth(1)));
    const grid=element('div','','month-grid');
    for(let i=1;i<=7;i++)grid.append(element('small',new Date(2024,0,i).toLocaleDateString(lang,{weekday:'short'})));
    for(let i=0;i<(month.getDay()+6)%7;i++)grid.append(element('span'));
    for(let day=1;day<=new Date(month.getFullYear(),month.getMonth()+1,0).getDate();day++){
      const date=new Date(month.getFullYear(),month.getMonth(),day);
      const tasks=preferences.events.filter(e=>new Date(e.when).toDateString()===date.toDateString());
      const item=button(String(day),()=>{
        eventDate.value=[date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(day).padStart(2,'0')].join('-')+'T10:00';
        eventName.focus();
      });
      if(date.toDateString()===new Date().toDateString())item.setAttribute('aria-current','date');
      if(tasks.length){item.className='has-event';item.title=tasks.map(e=>e.label).join(' · ');}
      grid.append(item);
    }
    calendar.replaceChildren(head,grid);
  }
  displayMonth(0);
  panel.append(element('h3',t('My activity')),counts,board,element('h3',t('Calendar')),calendar,eventName,eventDate,
    button(t('Schedule'),()=>{
      if(!eventName.value.trim()||!eventDate.value){eventName.required=eventDate.required=true;eventName.reportValidity()&&eventDate.reportValidity();return;}
      preferences.events.push({kind:'Interview',id:String(Date.now()),when:new Date(eventDate.value).toISOString(),label:eventName.value});store();personal();
    }),events);
  for(const [title,names] of [['Following',preferences.following],['Blocked companies',preferences.blocked]] as const){
    if(names.length)panel.append(element('h3',t(title)));
    for(const name of names)panel.append(row(name,button(t('Remove'),()=>{toggle(names,name);draw();personal();})));
  }
  syncTools(panel);
}
byId('desk-profile').onclick=personal;
byId('desk-palette').onclick=palette;
byId('desk-companies').onclick=companyDirectory;
byId('desk-searches').onclick=byId('save-search').onclick=searches;
byId('desk-compare').onclick=comparePanel;
document.addEventListener('keydown',event=>{
  if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='k' && !vacancyDialog.open){event.preventDefault();palette();}
});
byId('internships').onclick=()=>{internships=!internships;tab(false);};
for(const b of document.querySelectorAll<HTMLButtonElement>('#layouts button'))b.onclick=()=>{preferences.view=b.dataset.view!;store();draw();};
vacancyDialog.addEventListener('close',()=>{if(input('hide-seen').checked||profileEdited){profileEdited=false;draw();}});

const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
const heroBanner=byId('catalog-hero');
const topbar=document.querySelector<HTMLElement>('.topbar')!;
new ResizeObserver(()=>{
  document.documentElement.style.setProperty('--header-height',topbar.offsetHeight+'px');
}).observe(topbar);

function revealHero(){
  if(reducedMotion.matches || !appearance.animations || heroBanner.getBoundingClientRect().bottom<=0)return;
  heroBanner.classList.remove('changing');
  void heroBanner.offsetWidth;
  heroBanner.classList.add('changing');
}
heroBanner.addEventListener('animationend',event=>{
  if(event.target===heroBanner.querySelector('.hero-action'))heroBanner.classList.remove('changing');
});
let scrollFrame=0;
function updateBanner(){
  scrollFrame=0;
  if(reducedMotion.matches || !appearance.animations){
    heroBanner.style.removeProperty('--scroll-offset');
    return;
  }
  const rect=heroBanner.getBoundingClientRect();
  if(rect.bottom>0) heroBanner.style.setProperty('--scroll-offset',Math.min(70,Math.max(0,-rect.top)*.12)+'px');
}
function scheduleBanner(){
  if(!scrollFrame)scrollFrame=requestAnimationFrame(updateBanner);
}
window.addEventListener('scroll',scheduleBanner,{passive:true});
window.addEventListener('resize',scheduleBanner);
window.addEventListener('resize',syncAdHeight);
window.addEventListener('gridjobs:appearance',scheduleBanner);
window.addEventListener('gridjobs:appearance',syncAdHeight);
reducedMotion.addEventListener('change',scheduleBanner);
scheduleBanner();

const revealCards=new IntersectionObserver(entries=>{
  let delay=0;
  for(const entry of entries){
    if(!entry.isIntersecting)continue;
    revealCards.unobserve(entry.target);
    if(reducedMotion.matches || !appearance.animations || !entry.target.isConnected)continue;
    const card=entry.target as HTMLElement;
    card.style.setProperty('--reveal-delay',Math.min(delay,100)+'ms');
    card.classList.add('revealed');
    card.addEventListener('animationend',()=>card.classList.remove('revealed'),{once:true});
    delay+=40;
  }
});
function syncAdHeight() {
  const results=byId('results');
  if(!window.matchMedia('(min-width:1100px)').matches){
    adSpace.style.height='';
    return;
  }
  const height=results.getBoundingClientRect().bottom-adSpace.getBoundingClientRect().top;
  adSpace.style.height=height>100?`${height}px`:'';
}
function draw() {
  updateTracker();
  const state=searchState();
  byId('internships').setAttribute('aria-pressed',String(catalog==='internships'));
  byId('compare-count').textContent=String(compared.size);
  for(const b of document.querySelectorAll<HTMLButtonElement>('#layouts button'))b.setAttribute('aria-pressed',String(b.dataset.view===preferences.view));
  const matches = uniqueListings((showingSaved ? activeSaved() : jobs).flatMap(job => {
    if(preferences.blocked.includes(job.company) || state.unseen && seen.has(job.id))return [];
    const url=jobURL(job);
    if(!url||!job.motorsport)return [];
    const places=jobLocation(job);
    const localNames=state.query ? [...job.motorsport.categories.map(v=>t(v)),...[...places.countries,...places.regions].map(locationLabel)] : [];
    return matchesSearch(job,state,localNames,places)?[{job,url}]:[];
  }));
  if(state.order!=='default'){
    const scores=new Map(matches.map(({job})=>[job.id,rank(job,state.order,profile())]));
    matches.sort((a,b)=>scores.get(b.job.id)!-scores.get(a.job.id)!);
  }
  byId('tools-message').textContent=state.order==='salary'?t('Nominal amounts. Currencies and periods may differ.'):
    state.order==='match'&&!profile()?t('Add skills in My workspace'):'';
  const list = groupListings(matches);
  for (const button of byId('disciplines').querySelectorAll('button')) {
    button.setAttribute('aria-pressed',String(button.dataset.category === facets.category.value));
  }
  const pages = Math.max(1,Math.ceil(list.length/pageSize));
  page = Math.min(page,pages);
  const start = (page-1)*pageSize;
  const results = byId('results');
  revealCards.disconnect();
  results.dataset.view=preferences.view;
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
    if(preferences.view==='map' && matches.length) {
      const counts=new Map<string,number>();
      for(const {job} of matches)for(const c of jobLocation(job).countries)counts.set(c,(counts.get(c)??0)+1);
      renderMap(results,counts,name=>{facets.country.value=name;preferences.view='grid';store();page=1;draw();});
      if(!counts.size)results.textContent=t('No mapped locations');
    } else {
      const cards=list.slice(start,start+pageSize).map(group=>card(group));
      results.replaceChildren(...cards);
      // Keep visible cards steady when filters or saved jobs change.
      for(const item of cards)if(item.getBoundingClientRect().top>=innerHeight)revealCards.observe(item);
    }
  }
  byId('board-title').textContent = t(showingSaved ? 'Saved vacancies' :
    catalog === 'hh' ? 'HeadHunter vacancies' : catalog === 'regional' ? 'KG + KZ vacancies' : catalog === 'industry' ? 'Global IT jobs' :
      catalog === 'internships' ? 'Internship vacancies' : 'The job grid');
  byId('saved-count').textContent = String(activeSaved().length);
  byId('count').textContent = loading && !showingSaved ? '' : list.length ?
    t('Showing {range} of {total}', {range:`${start+1}–${Math.min(start+pageSize,list.length)}`, total:list.length}) : t('0 vacancies');
  const empty = byId('empty');
  empty.hidden = list.length > 0 || (loading && !showingSaved);
  empty.textContent = t(showingSaved ? (activeSaved().length ? 'No saved vacancies match these filters.' : 'Saved vacancies will appear here.') :
    loading ? (catalog==='hh'?'Loading HeadHunter vacancies…':catalog==='kg'?'Loading Kyrgyzstan vacancies…':catalog==='kz'?'Loading Kazakhstan vacancies…':catalog==='regional'?'Loading KG + KZ vacancies…':catalog==='internships'?'Loading internship listings…':'Loading vacancies from employers…') : failed ? (catalog==='hh'?'HeadHunter is temporarily unavailable.':catalog==='kg'?'Kyrgyzstan sources are temporarily unavailable.':catalog==='kz'?'Kazakhstan sources are temporarily unavailable.':catalog==='regional'?'KG + KZ sources are temporarily unavailable.':catalog==='internships'?'Internship listings are temporarily unavailable.':'Employer feeds are temporarily unavailable.') :
    jobs.length ? 'No vacancies match these filters.' : catalog==='internships' ? 'No internship opportunities are available right now.' : 'There are no verified vacancies available right now.');
  const pager = byId('pages');
  pager.hidden = pages < 2 || preferences.view==='map';
  if(preferences.view==='map' && list.length)byId('count').textContent=t('{n} vacancies',{n:matches.length});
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
  syncAdHeight();
}
function tab(savedOnly:boolean) {
  showingSaved = savedOnly;
  byId('all').setAttribute('aria-pressed',String(!savedOnly));
  byId('saved').setAttribute('aria-pressed',String(savedOnly));
  page = 1;
  draw();
}
function updateFeedStatus() {
  const regional = catalog === 'regional' || catalog === 'kg' || catalog === 'kz';
  const hh = catalog === 'hh';
  const internship = catalog === 'internships';
  const status = byId('feed-status');
  if (loading) status.textContent = t(hh ? 'Checking HeadHunter' : catalog==='kg'?'Checking Kyrgyzstan sources':catalog==='kz'?'Checking Kazakhstan sources':regional ? 'Checking KG + KZ sources' : internship ? 'Checking internship listings' : 'Checking employer feeds');
  else if (failed) status.textContent = t(hh ? 'HeadHunter unavailable' : catalog==='kg'?'Kyrgyzstan sources unavailable':catalog==='kz'?'Kazakhstan sources unavailable':regional ? 'KG + KZ sources unavailable' : internship ? 'Internship listings unavailable' : 'Employer feeds unavailable');
  else {
    const sources = feeds.get(catalog)?.data.sources ?? [];
    const active = sources.filter(source => source.status === 'live' || source.status === 'cached').length;
    const provider = regional || internship ? t('{n} sources',{n:active}) : hh ? 'HeadHunter' : t('{n} employer feeds',{n:active});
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
    rememberCatalog(catalog,jobs);
    for (const job of jobs) if (saved.has(job.id)) saved.set(job.id,job);
    updateFacets();
    if(pendingSearch?.catalog===catalog){const state=pendingSearch;pendingSearch=undefined;restoreSearch(state);}
  } catch {
    if (version !== loadVersion) return;
    failed = true;
    byId('retry').hidden = false;
  } finally {
    if (version === loadVersion) { loading = false; updateFeedStatus(); draw(); }
  }
}
function updateCatalogHeading() {
  const country=catalog==='kg'?'Kyrgyzstan':catalog==='kz'?'Kazakhstan':'';
  const regional = catalog === 'regional' || Boolean(country);
  const hh = catalog === 'hh';
  const industry = catalog === 'industry';
  const internship = catalog === 'internships';
  byId('catalog-hero').classList.toggle('hero-regional',regional);
  byId('catalog-hero').classList.toggle('hero-racing',catalog==='racing');
  byId('catalog-eyebrow').textContent = t(country ? `${country} vacancies` : hh ? 'HeadHunter vacancies' : regional ? 'KG + KZ vacancies' :
    industry ? 'Global technology industries' : internship ? 'Internship opportunities' : 'Formula 1 & motorsport careers');
  byId('headline-prefix').textContent = t('WORK IN');
  byId('headline-region').textContent = t(country ? country.toUpperCase()+'.' : hh ? 'HEADHUNTER.' : regional ? 'KYRGYZSTAN & KAZAKHSTAN.' : industry ? 'TECH INDUSTRIES.' : internship ? 'INTERNSHIPS.' : 'MOTORSPORT.');
  byId('catalog-description').textContent = t(regional
    ? 'Browse IT vacancies from HeadHunter, official career pages, and local job communities.'
    : hh
    ? 'Browse IT vacancies and apply directly on HeadHunter.'
    : industry
    ? 'Explore IT careers across aerospace, infrastructure, manufacturing, science, space and emerging technology.'
    : internship
    ? 'Find internships, trainee roles, placements and early-career programs across all catalogs.'
    : 'Find open roles across racing teams, championships and the companies behind them.');
  document.title = 'GRIDJOBS — ' + t(country ? `${country} jobs` : hh ? 'HeadHunter vacancies' : regional ? 'KG + KZ vacancies' : industry ? 'Global IT jobs' : internship ? 'Internship opportunities' : 'Motorsport');
  byId('catalog-hh').setAttribute('aria-pressed',String(hh));
  byId('catalog-kg').setAttribute('aria-pressed',String(catalog==='kg'));
  byId('catalog-kz').setAttribute('aria-pressed',String(catalog==='kz'));
  byId('catalog-industry').setAttribute('aria-pressed',String(industry));
  byId('catalog-racing').setAttribute('aria-pressed',String(catalog==='racing'));
  byId('internships').setAttribute('aria-pressed',String(internship));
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
  revealHero();
  catalog = next;
  internships=next==='internships';
  compared.clear();
  jobs = feeds.get(next)?.data.jobs ?? [];
  HTMLFormElement.prototype.reset.call(filters);
  selectedCompanies.clear();
  selectedSkills.clear();
  selectedExperience.clear();
  updateCompanySummary();
  updateExperienceSummary();
  if (updateUrl) {
    const url = new URL(document.URL);
    url.searchParams.set('catalog',next);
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

for (const [id,scope] of [
  ['catalog-racing','racing'],['catalog-hh','hh'],['catalog-kg','kg'],['catalog-kz','kz'],['catalog-industry','industry'],
] as const) {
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
const internshipsButton=byId('internships');
internshipsButton.onclick=()=>switchCatalog('internships');
const preloadInternships=()=>{if(catalog!=='internships')void requestFeed('internships').catch(()=>{});};
internshipsButton.addEventListener('pointerenter',preloadInternships,{once:true});
internshipsButton.addEventListener('focus',preloadInternships,{once:true});
byId<HTMLAnchorElement>('footer-internships').onclick=event=>{
  if(event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
  event.preventDefault();
  switchCatalog('internships');
  focusVacancies();
};
document.defaultView?.addEventListener('popstate',()=>{
  switchCatalog(currentCatalog(),false);
});
filters.onsubmit = event => event.preventDefault();
filters.oninput = () => { page=1; draw(); };
const filterPopovers=[...filters.querySelectorAll<HTMLDetailsElement>(
  '.company-filter details,.experience-filter details,.skills-filter details',
)];
document.addEventListener('pointerdown',event=>{
  if(!(event.target instanceof Node))return;
  for(const popup of filterPopovers){
    if(!popup.open)continue;
    const content=popup.querySelector('.company-popover,.experience-options,.skills-popover');
    const trigger=popup.querySelector('summary');
    if(!content?.contains(event.target)&&!trigger?.contains(event.target))popup.open=false;
  }
});
document.addEventListener('keydown',event=>{
  if(event.key==='Escape')for(const popup of filterPopovers)popup.open=false;
});
byId('all').onclick = () => tab(false);
byId('saved').onclick = () => tab(true);
companySearch.oninput = () => {
  const term = companySearch.value.trim().toLocaleLowerCase();
  for (const option of companyOptions.querySelectorAll<HTMLElement>('.company-option'))
    option.hidden = Boolean(term) && !option.dataset.company?.includes(term);
};
byId('reset').onclick = () => {
  internships=false;
  HTMLFormElement.prototype.reset.call(filters); selectedCompanies.clear(); selectedSkills.clear(); selectedExperience.clear(); updateFacets(); page=1; draw();
};
byId('retry').onclick = load;
byId('theme-toggle').onclick = () => setTheme(document.documentElement.dataset.theme === 'light' ? 'dark' : 'light');
applySettings(appearance);
function restoreAppearance(){
  const next=loadSettings();
  const changed=JSON.stringify(next)!==JSON.stringify(appearance);
  appearance=next;
  applySettings(appearance);
  if(changed){pageSize=next.pageSize;page=1;draw();}
}
window.addEventListener('pageshow',restoreAppearance);
window.addEventListener('storage',event=>{
  if(event.key===SETTINGS_KEY || event.key===null)restoreAppearance();
});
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
if (new URL(document.URL).searchParams.get('view') === 'saved') tab(true);
void load();

const adDialog = byId<HTMLDialogElement>('ad-dialog');
adDialog.onclick = event => {
  if (event.target === adDialog) adDialog.close();
};
adDialog.addEventListener('close',revealHero,{once:true});
adDialog.showModal();

if ('serviceWorker' in navigator) void navigator.serviceWorker.register('/sw.js').catch(()=>{});
