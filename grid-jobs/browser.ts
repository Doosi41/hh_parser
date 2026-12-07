import { isInternship, isTechJob, listingURL, sourceHomes, type Feed, type Job } from './types.js';

function get<T extends HTMLElement = HTMLElement>(id:string) {
  return document.getElementById(id) as T;
}
function make<K extends keyof HTMLElementTagNameMap>(tag:K, text = '', css = '') {
  const node = document.createElement(tag);
  node.textContent = text;
  node.className = css;
  return node;
}

const query = get<HTMLInputElement>('query');
const locationFilter = get<HTMLInputElement>('location');
const categories = {
  'AI & Machine Learning': /\b(?:ai|gen[ -]?ai|llms?|ml(?:ops)?|machine learning|deep learning|artificial intelligence|computer vision|nlp|data scien\w*)\b|машинн[а-яё]+ обучени|искусственн[а-яё]+ интеллект/i,
  'Software Engineering': /\b(?:software[ -](?:engineer\w*|develop\w*)|developer\w*|front[ -]?end|back[ -]?end|full[ -]?stack|programming|mobile engineer|qa|test automation|web develop\w*)\b|разработчи[кц]|программист|тестировщи[кц]/i,
  'Data & Analytics': /\b(?:data[ -](?:anal\w*|engineer\w*|scien\w*|platform|visuali[sz]ation)|analytics|business intelligence|bi developer|statistician)\b|аналитик данных|анализ данных/i,
  'DevOps & Infrastructure': /\b(?:devops|devsecops|sre|site reliability|cloud|infrastructure|systems administrat\w*|platform engineer|kubernetes)\b|системн[а-яё]* администрат|администратор баз данных|сетевой инженер/i,
  'Cybersecurity': /\b(?:cyber[ -]?security|information security|security engineer|security analyst|cyber defense|appsec|infosec|penetration test\w*|blue team|red team)\b|информационной безопасности|кибербезопасност/i,
  'UX & UI Design': /\b(?:ux|ui|product design|interaction design)\b/i,
  'Product & Project Management': /\b(?:product[ -](?:manag\w*|owner|lead|strateg\w*)|project[ -]manag\w*|program[ -]manag\w*|scrum master|agile coach)\b/i,
  'IT Support': /\b(?:technical support|it support|help[ -]?desk|it technician|desktop support)\b|техническо[йия] поддержк/i,
};
const internshipCategory = 'Internships & Apprenticeships';

function checkboxFilter(id: string, options: string[], defaultLabel: string) {
  const menu = get<HTMLDetailsElement>(id);
  const summary = get(id + '-summary');
  const trigger = menu.querySelector('summary')!;
  const panel = menu.querySelector('.filter-options')!;
  const clear = menu.querySelector<HTMLButtonElement>('.clear-filter')!;
  const boxes = options.map(value => {
    const label = make('label');
    const box = make('input');
    box.type = 'checkbox';
    box.value = value;
    label.append(box, make('span', value));
    panel.append(label);
    return box;
  });

  function values() {
    return boxes.filter(box => box.checked).map(box => box.value);
  }

  function updateSummary() {
    const selected = values();
    summary.textContent = selected.length > 1 ? `${selected.length} selected` : selected[0] ?? defaultLabel;
    clear.disabled = !selected.length;
  }

  menu.addEventListener('input', updateSummary);
  clear.onclick = () => {
    boxes.forEach(box => { box.checked = false; });
    updateSummary();
    trigger.focus();
    menu.dispatchEvent(new Event('input', {bubbles:true}));
  };
  menu.addEventListener('keydown', event => {
    if (event.key === 'Escape' && menu.open) {
      event.preventDefault();
      menu.open = false;
      trigger.focus();
    }
  });
  document.addEventListener('click', event => {
    if (event.target instanceof Node && !menu.contains(event.target)) menu.open = false;
  });
  updateSummary();
  return values;
}

const selectedSources = checkboxFilter('source', Object.keys(sourceHomes), 'All sources');
const selectedCategories = checkboxFilter(
  'category', [...Object.keys(categories), internshipCategory], 'All categories',
);
const salary = get<HTMLInputElement>('salary');
const pagination = get('pagination');
const pageSize = 12;
const retry = get<HTMLButtonElement>('retry');
const saved = new Map<string,Job>();
try {
  for (const job of JSON.parse(localStorage.getItem('grid-saved') ?? '[]') as Job[]) {
    if (job?.id && Array.isArray(job.tags) && typeof job.location === 'string') saved.set(job.id,job);
  }
} catch {}
let jobs:Job[] = [];
let currentPage = 1;
let favourites = false;
let loading = false;
let failed = false;

function card(job:Job) {
  const article = make('article','','job');
  const head = make('div','','metadata');
  const date = new Date(job.date);
  const bookmark = make('button','','bookmark');
  function updateBookmark() {
    bookmark.textContent = saved.has(job.id) ? '★' : '☆';
    bookmark.setAttribute('aria-pressed',String(saved.has(job.id)));
  }
  bookmark.setAttribute('aria-label','Save job: ' + job.title);
  bookmark.type = 'button';
  bookmark.onclick = () => {
    if (saved.has(job.id)) saved.delete(job.id);
    else saved.set(job.id,job);
    try { localStorage.setItem('grid-saved',JSON.stringify([...saved.values()])); } catch {}
    if (favourites) { draw(); get('saved-link').focus(); }
    else { updateBookmark(); get('saved-count').textContent = String([...saved.values()].filter(isTechJob).length); }
  };
  updateBookmark();
  head.append(make('strong',job.source),make('span',Number.isNaN(+date) ? '' : date.toLocaleDateString('en',{month:'short',day:'numeric'})),bookmark);
  const title = make('div','','job-title');
  title.append(make('h3',job.title),make('p',job.company));
  const chips = make('div','','chips');
  job.tags.slice(0,3).forEach(tag => chips.append(make('span',tag)));
  const foot = make('div','','job-footer');
  foot.append(make('span',job.salary || 'Salary not listed'));
  const url = listingURL(job.source,job.url);
  if (url) {
    const link = make('a','View listing ↗');
    link.href = url.href;
    link.target = '_blank';
    link.rel = 'noopener';
    link.setAttribute('aria-label', 'View listing on ' + job.source + ': ' + job.title);
    foot.append(link);
  }
  article.append(head,title,make('p',job.location || 'Check the listing for location details','region'),chips,foot);
  return article;
}

function drawPagination(pageCount: number) {
  pagination.hidden = pageCount <= 1;
  pagination.replaceChildren();
  if (pagination.hidden) return;

  function pageButton(label: string, page: number, disabled = false) {
    const button = make('button', label);
    button.type = 'button';
    button.disabled = disabled;
    button.onclick = () => {
      currentPage = page;
      draw();
      const heading = get('board-title');
      heading.focus({preventScroll:true});
      get('vacancies').scrollIntoView({block:'start'});
    };
    pagination.append(button);
    return button;
  }

  pageButton('Previous', currentPage - 1, currentPage === 1);
  let previous = 0;
  for (let page = 1; page <= pageCount; page++) {
    const nearCurrent = Math.abs(page - currentPage) <= 1;
    if (page > 4 && page < pageCount - 1 && !nearCurrent) continue;
    if (page - previous > 1) {
      const gap = make('span', '…');
      gap.setAttribute('aria-hidden', 'true');
      pagination.append(gap);
    }
    const button = pageButton(String(page), page, page === currentPage);
    button.setAttribute('aria-label', `Page ${page}`);
    if (page === currentPage) button.setAttribute('aria-current', 'page');
    previous = page;
  }
  pageButton('Next', currentPage + 1, currentPage === pageCount);
}

function draw() {
  const terms = query.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const geo = locationFilter.value.toLowerCase().trim();
  const sources = new Set(selectedSources());
  const categoryNames = selectedCategories();
  const patterns = categoryNames.flatMap(name => {
    const pattern = categories[name as keyof typeof categories];
    return pattern ? [pattern] : [];
  });
  const includeInternships = categoryNames.includes(internshipCategory);
  const savedTechJobs = [...saved.values()].filter(isTechJob);
  const list = (favourites ? savedTechJobs : jobs).filter(job => {
    const text = [job.title,job.company,...job.tags].join(' ').toLowerCase();
    const matchesCategory = !categoryNames.length ||
      (includeInternships && isInternship(job)) ||
      patterns.some(pattern => pattern.test([job.title,...job.tags].join(' ')));
    return matchesCategory && (!sources.size || sources.has(job.source)) && (!salary.checked || job.salary) &&
      job.location.toLowerCase().includes(geo) && terms.every(term => text.includes(term));
  });
  const pageCount = Math.max(1, Math.ceil(list.length / pageSize));
  currentPage = Math.min(currentPage, pageCount);
  const start = (currentPage - 1) * pageSize;
  const end = Math.min(start + pageSize, list.length);
  get('saved-count').textContent = String(savedTechJobs.length);
  get('board-title').textContent = favourites ? 'Saved jobs' : 'Jobs';
  get('count').textContent = loading && !favourites ? '' :
    list.length ? `Showing ${start + 1}–${end} of ${list.length}` : 'Results: 0';
  const results = get('results');
  results.replaceChildren(...list.slice(start,end).map(card));
  if (!list.length) results.append(make('p', !favourites && loading ? 'Loading jobs…' :
    !favourites && failed ? 'Job feeds are temporarily unavailable.' : 'No jobs match these filters.','empty'));
  drawPagination(pageCount);
}
function tab(savedOnly:boolean) {
  favourites = savedOnly;
  get('all-link').setAttribute('aria-current', String(!savedOnly));
  get('saved-link').setAttribute('aria-current', String(savedOnly));
  currentPage = 1;
  draw();
}
async function load() {
  loading = true;
  retry.hidden = true;
  get('feed-status').replaceChildren();
  draw();
  try {
    const response = await fetch('/api/jobs',{signal:AbortSignal.timeout(12000)});
    const feed = await response.json() as Feed;
    jobs = feed.jobs;
    failed = !response.ok;
    const labels = {live:'online',cached:'cached',unavailable:'unavailable'};
    get('feed-status').replaceChildren(...feed.sources.map(entry => {
      const item = make('span', entry.name + ' · ' + labels[entry.status]);
      item.dataset.status = entry.status;
      return item;
    }));
    retry.hidden = feed.sources.every(entry => entry.status === 'live');
  } catch {
    failed = true;
    retry.hidden = false;
  } finally {
    loading = false;
    draw();
  }
}

get('all-link').onclick = () => tab(false);
get('saved-link').onclick = () => tab(true);
get('filters').onsubmit = event => event.preventDefault();
get('filters').oninput = () => { currentPage = 1; draw(); };
retry.onclick = load;
tab(false);
void load();
