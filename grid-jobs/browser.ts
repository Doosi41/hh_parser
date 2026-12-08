import { experienceLevels, experienceRequirement, jobExperience, racingTeamIcons, verifiedJobURL, type Feed, type Job } from './types.js';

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
const facets = {
  category:byId<HTMLSelectElement>('category'),
  country:byId<HTMLSelectElement>('country'),
  experience:byId<HTMLSelectElement>('experience'),
  work:byId<HTMLSelectElement>('work'),
  employment:byId<HTMLSelectElement>('employment'),
};
const saved = new Map<string,Job>();
try {
  for (const job of JSON.parse(localStorage.getItem('grid-saved') ?? '[]') as Job[]) if (job?.id) saved.set(job.id,job);
} catch { /* storage is optional */ }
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
};

let jobs:Job[] = [];
let showingSaved = false;
type Catalog = 'racing' | 'regional' | 'industry';
const catalogParam = new URL(document.URL).searchParams.get('catalog');
let catalog: Catalog = catalogParam === 'regional' ? 'regional' : catalogParam === 'industry' ? 'industry' : 'racing';
const feeds = new Map<Catalog,{data:Feed; at:number}>();
const requests = new Map<Catalog,Promise<Feed>>();

function requestFeed(scope:Catalog):Promise<Feed> {
  const cached = feeds.get(scope);
  if (cached && Date.now()-cached.at < 60_000) return Promise.resolve(cached.data);
  const pending = requests.get(scope);
  if (pending) return pending;
  const catalogURL = scope === 'regional' ? '/api/jobs?catalog=regional' :
    scope === 'industry' ? '/api/jobs?catalog=industry' : '/api/jobs';
  const request = fetch(catalogURL,{signal:AbortSignal.timeout(28_000)})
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
const pageSize = 12;

function persist() {
  try { localStorage.setItem('grid-saved',JSON.stringify([...saved.values()])); } catch {}
}
function options(select:HTMLSelectElement, values:string[], label:string, sort = true) {
  const value = select.value;
  const choices = [...new Set(values.filter(Boolean))];
  if (sort) choices.sort((a,b)=>a.localeCompare(b));
  select.replaceChildren(new Option(label,''),...choices.map(item => new Option(item,item)));
  select.value = choices.includes(value) ? value : '';
}
function activeSaved() {
  return [...saved.values()].filter(job => job.motorsport && verifiedJobURL(job) && matchesCatalog(job));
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
  options(facets.country,pool.map(job=>job.motorsport?.country ?? ''),'All countries');
  options(facets.experience,[...experienceLevels,'Graduate','Unspecified'],'Any experience',false);
  options(facets.work,['On-site','Hybrid','Remote','Unspecified'],'Any format',false);
  options(facets.employment,pool.map(job=>job.motorsport?.employment ?? 'Unspecified'),'Any employment');
  const shortcuts = catalog === 'industry' ? [['Software','Software Engineering'],['Cloud','Cloud & DevOps'],
    ['Data & AI','Data & AI'],['Cybersecurity','Cybersecurity'],['Embedded','Embedded Systems'],['HPC','HPC']] :
    catalog === 'regional' ? [['Software','Software Engineering'],['Data','Data Science & Analytics'],
    ['Sales','Sales'],['Marketing','Marketing & Media'],['Early careers','Internships']] : [
    ['Software','Software Engineering'],['Data','Data Science & Analytics'],['Aerodynamics','Aerodynamics'],
    ['Race engineering','Race Engineering'],['Marketing','Marketing & Media'],['Early careers','Internships'],
  ];
  const available = new Set(pool.flatMap(job=>job.motorsport?.categories ?? []));
  byId('disciplines').replaceChildren(...shortcuts.filter(([,category])=>available.has(category)).map(([label,category])=>{
    const button = element('button',label);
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
function updateCompanySummary() {
  companySummary.textContent = selectedCompanies.size ? `${selectedCompanies.size} selected` : 'All companies';
}
function jobLevels(job:Job) {
  const levels:string[] = jobExperience(job);
  if (job.motorsport?.categories.includes('Graduate Programs')) levels.push('Graduate');
  if (job.motorsport?.categories.includes('Internships') && !levels.includes('Internship')) levels.push('Internship');
  return levels.length ? levels : ['Unspecified'];
}
function card(job:Job, url:URL) {
  const article = element('article','','card');
  const identity = teamIdentity[job.company];
  article.style.setProperty('--team',identity?.accent ?? '#8c929c');
  article.style.setProperty('--team-soft',identity?.soft ?? '#30333a');
  article.style.setProperty('--team-surface',identity?.surface ?? '#3b3e47');
  const top = element('div','','card-top');
  const employer = element('span','','team');
  const mark = element('i');
  mark.setAttribute('aria-hidden','true');
  const icon = Object.hasOwn(racingTeamIcons,job.company) ? racingTeamIcons[job.company] : undefined;
  if (icon) {
    const logo = element('img','','team-icon');
    logo.alt = '';
    logo.width = 28;
    logo.height = 28;
    logo.loading = 'lazy';
    logo.decoding = 'async';
    logo.addEventListener('error',() => logo.replaceWith(mark),{once:true});
    logo.src = '/team-icons/'+icon;
    employer.append(logo);
  } else {
    mark.classList.add('team-monogram');
    mark.textContent = job.company.trim().split(/\s+/).map(part=>part[0]).join('').slice(0,2).toUpperCase();
    mark.setAttribute('aria-hidden','true');
    employer.append(mark);
  }
  employer.append(document.createTextNode(job.company));
  const bookmark = element('button','','bookmark');
  bookmark.type = 'button';
  bookmark.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9L12 3Z"/></svg>';
  function updateBookmark() {
    const selected = saved.has(job.id);
    bookmark.setAttribute('aria-pressed',String(selected));
    bookmark.setAttribute('aria-label',(selected ? 'Remove saved vacancy: ' : 'Save vacancy: ')+job.title);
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
  const roleLine = element('div','','role-line');
  roleLine.append(element('span',(job.motorsport!.categories[0] ?? 'Motorsport').toUpperCase(),'role-category'));
  const flag = element('span','','verified-flag');
  flag.innerHTML = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="m3 8 3.1 3.1L13 4.5"/></svg> Verified';
  roleLine.append(flag);
  const details = element('div','','card-details');
  const location = element('div','','detail');
  location.innerHTML = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M16 8.2c0 4.2-6 9-6 9s-6-4.8-6-9a6 6 0 1 1 12 0Z"/><circle cx="10" cy="8" r="2"/></svg>';
  location.append(element('span',job.location || 'Location not stated'));
  details.append(location);
  const experience = job.experience_requirement ?? experienceRequirement(job);
  const explicitLevels = jobExperience(job);
  const level:string = explicitLevels[0] ?? (experience.min_years !== undefined ? `${experience.min_years}+ yrs` :
    experience.status === 'not_required' ? 'Entry level' : 'Experience not stated');
  const meta = element('div','','meta-pills');
  meta.append(element('span',job.motorsport!.work === 'Unspecified' ? 'Work format not stated' : job.motorsport!.work,'meta-pill'));
  meta.append(element('span',level,'meta-pill'+(level === 'Experience not stated' ? ' is-neutral' : '')));
  if (job.motorsport!.employment && job.motorsport!.employment !== 'Unspecified')
    meta.append(element('span',job.motorsport!.employment,'meta-pill is-subtle'));
  const eligibility = job.kyrgyzstan_eligibility;
  if (eligibility === 'eligible') meta.append(element('span','Kyrgyzstan eligible','meta-pill is-positive'));
  if (eligibility === 'restricted') meta.append(element('span','Location restricted','meta-pill is-caution'));
  const footer = element('div','','card-foot');
  const date = element('time');
  if (job.date && Number.isFinite(Date.parse(job.date))) {
    date.dateTime = job.date;
    date.textContent = new Date(job.date).toLocaleDateString('en-GB',{month:'short',day:'numeric'});
  }
  const link = element('a',job.direct_apply_url ? 'Apply on employer site' : 'View vacancy');
  link.append(document.createTextNode(' '));
  const arrow = document.createElementNS('http://www.w3.org/2000/svg','svg');
  arrow.setAttribute('viewBox','0 0 16 16'); arrow.setAttribute('aria-hidden','true');
  arrow.innerHTML = '<path d="M4 12 12 4M5 4h7v7"/>';
  link.append(arrow);
  link.href = url.href;
  link.target = '_blank';
  link.rel = 'noopener';
  link.setAttribute('aria-label',`View ${job.title} at ${job.company}`);
  footer.append(date,link);
  const title = element('h3',job.title);
  article.append(top,roleLine,title,details,meta,footer);
  return article;
}
function matchesCatalog(job:Job) {
  return catalog === 'regional' ? job.catalog === 'regional' :
    catalog === 'industry' ? job.catalog === 'industry' : job.catalog !== 'regional' && job.catalog !== 'industry';
}
function draw() {
  const terms = query.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const list = (showingSaved ? activeSaved() : jobs).flatMap(job => {
    const info = job.motorsport;
    const url = verifiedJobURL(job);
    if (!url || !info) return [];
    const haystack = [job.title,job.company,job.location,...info.categories].join(' ').toLowerCase();
    if (!terms.every(term=>haystack.includes(term)) ||
        selectedCompanies.size && !selectedCompanies.has(job.company) ||
        facets.category.value && !info.categories.includes(facets.category.value) ||
        facets.country.value && info.country !== facets.country.value ||
        facets.experience.value && !jobLevels(job).includes(facets.experience.value) ||
        facets.work.value && info.work !== facets.work.value ||
        facets.employment.value && (info.employment ?? 'Unspecified') !== facets.employment.value) return [];
    return [{job,url}];
  });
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
    results.replaceChildren(...list.slice(start,start+pageSize).map(({job,url})=>card(job,url)));
  }
  byId('board-title').textContent = showingSaved ? 'Saved vacancies' :
    catalog === 'regional' ? 'Central Asia jobs' : catalog === 'industry' ? 'Technology industry jobs' : 'The job grid';
  byId('saved-count').textContent = String(activeSaved().length);
  byId('count').textContent = loading && !showingSaved ? '' : list.length ?
    `Showing ${start+1}–${Math.min(start+pageSize,list.length)} of ${list.length}` : '0 vacancies';
  const empty = byId('empty');
  empty.hidden = list.length > 0 || (loading && !showingSaved);
  empty.textContent = showingSaved ? (activeSaved().length ? 'No saved vacancies match these filters.' : 'Saved vacancies will appear here.') :
    loading ? 'Loading vacancies from employers…' : failed ? 'Employer feeds are temporarily unavailable.' :
    jobs.length ? 'No vacancies match these filters.' : 'There are no verified vacancies available right now.';
  const pager = byId('pages');
  pager.hidden = pages < 2;
  function button(label:string,target:number,disabled:boolean) {
    const item = element('button',label);
    item.type = 'button';
    item.disabled = disabled;
    item.onclick = () => {
      page = target;
      draw();
      byId('board-title').focus({preventScroll:true});
      byId('vacancies').scrollIntoView({block:'start'});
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
async function load() {
  const version = ++loadVersion;
  loading = true;
  byId('feed-status').textContent = 'Checking employer feeds';
  failed = false;
  byId('retry').hidden = true;
  draw();
  try {
    const feed = await requestFeed(catalog);
    if (version !== loadVersion) return;
    jobs = feed.jobs;
    for (const job of jobs) if (saved.has(job.id)) saved.set(job.id,job);
    updateFacets();
    const active = feed.sources.filter(source=>source.status === 'live' || source.status === 'cached').length;
    byId('feed-status').textContent = `${jobs.length} vacancies · ${active} employer feeds`;
  } catch {
    if (version !== loadVersion) return;
    failed = true;
    byId('retry').hidden = false;
    byId('feed-status').textContent = 'Employer feeds unavailable';
  } finally {
    if (version === loadVersion) { loading = false; draw(); }
  }
}
function updateCatalogHeading() {
  const regional = catalog === 'regional';
  const industry = catalog === 'industry';
  byId('catalog-hero').classList.toggle('hero-regional',regional);
  byId('catalog-eyebrow').textContent = regional ? 'Careers in Central Asia' :
    industry ? 'Global technology industries' : 'Formula 1 & motorsport careers';
  byId('headline-prefix').textContent = 'WORK IN';
  byId('headline-region').textContent = regional ? 'CENTRAL ASIA.' : industry ? 'TECH INDUSTRIES.' : 'MOTORSPORT.';
  byId('catalog-description').textContent = regional
    ? 'Find direct openings at employers in Kyrgyzstan, Kazakhstan and Uzbekistan.'
    : industry
    ? 'Explore IT careers across aerospace, infrastructure, manufacturing, science, space and emerging technology.'
    : 'Find open roles across racing teams, championships and the companies behind them.';
  document.title = regional ? 'GRIDJOBS — Central Asia careers' :
    industry ? 'GRIDJOBS — Technology industries' : 'GRIDJOBS — Motorsport careers';
  byId('catalog-racing').setAttribute('aria-pressed',String(!regional && !industry));
  byId('catalog-regional').setAttribute('aria-pressed',String(regional));
  byId('catalog-industry').setAttribute('aria-pressed',String(industry));
}

function setTheme(theme:'light'|'dark') {
  document.documentElement.dataset.theme = theme;
  const light = theme === 'light';
  byId('theme-toggle').setAttribute('aria-label',light ? 'Switch to dark theme' : 'Switch to light theme');
  byId('theme-toggle').title = light ? 'Switch to dark theme' : 'Switch to light theme';
  byId('theme-toggle').innerHTML = light
    ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.5 15.4A8.5 8.5 0 0 1 8.6 3.5 8.6 8.6 0 1 0 20.5 15.4Z"/></svg>'
    : '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4m0-14.2-1.4 1.4M6.3 17.7l-1.4 1.4"/></svg>';
  byId<HTMLMetaElement>('theme-color').content = light ? '#f2f1ed' : '#101114';
  try { localStorage.setItem('grid-theme',theme); } catch {}
}

function switchCatalog(next:Catalog, updateUrl = true) {
  if (catalog === next) return;
  catalog = next;
  jobs = feeds.get(next)?.data.jobs ?? [];
  filters.reset();
  selectedCompanies.clear();
  updateCompanySummary();
  if (updateUrl) {
    const url = new URL(document.URL);
    if (next === 'regional') url.searchParams.set('catalog','regional');
    else if (next === 'industry') url.searchParams.set('catalog','industry');
    else url.searchParams.delete('catalog');
    document.defaultView?.history.pushState(null,'',url);
  }
  updateCatalogHeading();
  updateFacets();
  tab(false);
  void load();
}

for (const [id,scope] of [['catalog-racing','racing'],['catalog-regional','regional'],['catalog-industry','industry']] as const) {
  const button = byId(id);
  button.onclick = () => switchCatalog(scope);
  const preload = () => { if (catalog !== scope) void requestFeed(scope).catch(()=>{}); };
  button.addEventListener('pointerenter',preload,{once:true});
  button.addEventListener('focus',preload,{once:true});
}
document.defaultView?.addEventListener('popstate',()=>{
  const param = new URL(document.URL).searchParams.get('catalog');
  switchCatalog(param === 'regional' ? 'regional' : param === 'industry' ? 'industry' : 'racing',false);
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
  filters.reset(); selectedCompanies.clear(); updateFacets(); page=1; draw();
};
byId('retry').onclick = load;
byId('theme-toggle').onclick = () => setTheme(document.documentElement.dataset.theme === 'light' ? 'dark' : 'light');
let savedTheme:'light'|'dark' = 'dark';
try { const stored = localStorage.getItem('grid-theme'); if (stored === 'light' || stored === 'dark') savedTheme = stored; } catch {}
setTheme(savedTheme);
updateCatalogHeading();
updateFacets();
void load();
