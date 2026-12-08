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
const facets = {
  team:byId<HTMLSelectElement>('team'),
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
const accents: Record<string,string> = {
  'Formula 1':'#e32229','Scuderia Ferrari':'#d90023','Mercedes-AMG F1':'#007968','Red Bull Racing':'#253a91',
  'McLaren Racing':'#e26505','Aston Martin F1':'#007656','Williams Racing':'#1169bc','Alpine F1':'#1d55bd',
  'Haas F1':'#a8232c','Racing Bulls':'#3544b0','Audi F1':'#bc2453','Cadillac F1':'#26262c',
  'Formula E':'#2a54c3','FIA':'#35366f','Porsche Motorsport':'#9e2034',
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
  options(facets.team,pool.map(job=>job.company),'All employers');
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
function jobLevels(job:Job) {
  const levels:string[] = jobExperience(job);
  if (job.motorsport?.categories.includes('Graduate Programs')) levels.push('Graduate');
  if (job.motorsport?.categories.includes('Internships') && !levels.includes('Internship')) levels.push('Internship');
  return levels.length ? levels : ['Unspecified'];
}
function card(job:Job, url:URL) {
  const article = element('article','','card');
  article.style.setProperty('--team',accents[job.company] ?? '#252530');
  const top = element('div','','card-top');
  const employer = element('span','','team');
  const mark = element('i');
  mark.setAttribute('aria-hidden','true');
  const icon = Object.hasOwn(racingTeamIcons,job.company) ? racingTeamIcons[job.company] : undefined;
  if (icon) {
    const logo = element('img','','team-icon');
    logo.alt = '';
    logo.width = 21;
    logo.height = 21;
    logo.loading = 'lazy';
    logo.decoding = 'async';
    logo.addEventListener('error',() => logo.replaceWith(mark),{once:true});
    logo.src = '/team-icons/'+icon;
    employer.append(logo);
  } else employer.append(mark);
  employer.append(document.createTextNode(job.company));
  const bookmark = element('button','','bookmark');
  bookmark.type = 'button';
  function updateBookmark() {
    const selected = saved.has(job.id);
    bookmark.textContent = selected ? '★' : '☆';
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
  const tags = element('div','','tags');
  const eligibility = job.kyrgyzstan_eligibility ?? 'unknown';
  const eligibilityLabel = eligibility === 'eligible' ? 'Eligible from Kyrgyzstan' :
    eligibility === 'restricted' ? 'Restricted location' : 'Work eligibility: Unknown';
  const experience = job.experience_requirement ?? experienceRequirement(job);
  const experienceLabel = experience.status === 'not_required' ? 'No experience required' :
    experience.status === 'preferred' ? 'Experience preferred' :
    experience.status === 'required' && experience.min_years !== undefined ?
      `${experience.min_years}${experience.max_years !== undefined ? `–${experience.max_years}` : '+'} years experience` :
    experience.status === 'required' ? 'Experience required' : 'Experience: Unknown';
  for (const tag of [...job.motorsport!.categories.slice(0,2),job.motorsport!.work,
    job.motorsport!.employment ?? 'Unspecified',experienceLabel,eligibilityLabel].filter(tag=>tag !== 'Unspecified')) {
    tags.append(element('span',tag,tag === experienceLabel ? 'experience' : ''));
  }
  const footer = element('div','','card-foot');
  const date = element('time');
  if (job.date && Number.isFinite(Date.parse(job.date))) {
    date.dateTime = job.date;
    date.textContent = new Date(job.date).toLocaleDateString('en-GB',{month:'short',day:'numeric'});
  }
  const link = element('a',job.direct_apply_url ? 'Apply on employer site ↗' : 'View vacancy ↗');
  link.href = url.href;
  link.target = '_blank';
  link.rel = 'noopener';
  link.setAttribute('aria-label',`View ${job.title} at ${job.company}`);
  footer.append(date,link);
  article.append(top,element('h3',job.title),element('p',job.location || 'See listing for location','location'),tags,footer);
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
        facets.team.value && job.company !== facets.team.value ||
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
  byId('results').replaceChildren(...list.slice(start,start+pageSize).map(({job,url})=>card(job,url)));
  byId('board-title').textContent = showingSaved ? 'Saved vacancies' :
    catalog === 'regional' ? 'Central Asia jobs' : catalog === 'industry' ? 'Technology industry jobs' : 'The job grid';
  byId('saved-count').textContent = String(activeSaved().length);
  byId('count').textContent = loading && !showingSaved ? '' : list.length ?
    `Showing ${start+1}–${Math.min(start+pageSize,list.length)} of ${list.length}` : '0 vacancies';
  const empty = byId('empty');
  empty.hidden = list.length > 0;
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

function switchCatalog(next:Catalog, updateUrl = true) {
  if (catalog === next) return;
  catalog = next;
  jobs = feeds.get(next)?.data.jobs ?? [];
  filters.reset();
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
byId('reset').onclick = () => { filters.reset(); page=1; draw(); };
byId('retry').onclick = load;
updateCatalogHeading();
updateFacets();
void load();
