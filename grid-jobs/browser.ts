import { isInternship, isTechJob, listingURL, verifiedJobURL, type Feed, type Job } from './types.js';

function get<T extends HTMLElement = HTMLElement>(id:string) {
  return document.getElementById(id) as T;
}
function make<K extends keyof HTMLElementTagNameMap>(tag:K, text = '', css = '') {
  const node = document.createElement(tag);
  node.textContent = text;
  node.className = css;
  return node;
}

let language: 'en' | 'ru' = 'en';
try {
  if (localStorage.getItem('grid-language') === 'ru') language = 'ru';
} catch {}
const t = (en: string, ru: string) => language === 'ru' ? ru : en;
const staticText = [...document.querySelectorAll<HTMLElement>('[data-ru]')].map(element => ({
  element, en:element.textContent ?? '', ru:element.dataset.ru ?? '',
}));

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
  'IT Support': /\b(?:technical support|support engineer|it support|help[ -]?desk|it technician|desktop support)\b|техническо[йия] поддержк/i,
};
const internshipCategory = 'Internships & Apprenticeships';

const categoryLabels: Record<string, string> = {
  'AI & Machine Learning':'ИИ и машинное обучение',
  'Software Engineering':'Разработка ПО',
  'Data & Analytics':'Данные и аналитика',
  'DevOps & Infrastructure':'DevOps и инфраструктура',
  'Cybersecurity':'Кибербезопасность',
  'UX & UI Design':'UX/UI-дизайн',
  'Product & Project Management':'Управление продуктами и проектами',
  'IT Support':'IT-поддержка',
  [internshipCategory]:'Стажировки и программы обучения',
};

function checkboxFilter(id: string, options: string[], defaultLabel: () => string, optionLabel = (value: string) => value) {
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
    const caption = make('span', optionLabel(value));
    label.append(box, caption);
    panel.append(label);
    return {box,caption};
  });

  function values() {
    return boxes.filter(({box}) => box.checked).map(({box}) => box.value);
  }

  function updateSummary() {
    const selected = values();
    summary.textContent = selected.length > 1 ? t(`${selected.length} selected`, `Выбрано: ${selected.length}`) :
      selected.length ? optionLabel(selected[0]) : defaultLabel();
    clear.disabled = !selected.length;
  }

  menu.addEventListener('input', updateSummary);
  clear.onclick = () => {
    boxes.forEach(({box}) => { box.checked = false; });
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
  return {values, translate() {
    for (const {box,caption} of boxes) caption.textContent = optionLabel(box.value);
    updateSummary();
  }};
}

const categoryFilter = checkboxFilter(
  'category', [...Object.keys(categories), internshipCategory], () => t('All categories','Все направления'),
  value => t(value, categoryLabels[value] ?? value),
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

function card(job:Job, direct:URL) {
  const article = make('article','','job');
  const head = make('div','','metadata');
  const date = new Date(job.date);
  const bookmark = make('button','','bookmark');
  function updateBookmark() {
    bookmark.textContent = saved.has(job.id) ? '★' : '☆';
    bookmark.setAttribute('aria-pressed',String(saved.has(job.id)));
  }
  bookmark.setAttribute('aria-label',t('Save job: ','Сохранить вакансию: ') + job.title);
  bookmark.type = 'button';
  bookmark.onclick = () => {
    if (saved.has(job.id)) saved.delete(job.id);
    else saved.set(job.id,job);
    try { localStorage.setItem('grid-saved',JSON.stringify([...saved.values()])); } catch {}
    if (favourites) { draw(); get('saved-link').focus(); }
    else { updateBookmark(); get('saved-count').textContent = String([...saved.values()].filter(job => isTechJob(job) && verifiedJobURL(job)).length); }
  };
  updateBookmark();
  const provider = make('strong',job.ats_provider || t('Employer','Работодатель'));
  head.append(provider,make('span',Number.isNaN(+date) ? '' : date.toLocaleDateString(language,{month:'short',day:'numeric'})),bookmark);
  const title = make('div','','job-title');
  title.append(make('h3',job.title),make('p',job.company));
  const chips = make('div','','chips');
  job.tags.slice(0,3).forEach(tag => chips.append(make('span',tag)));
  const foot = make('div','','job-footer');
  foot.append(make('span',job.salary || t('Salary not listed','Зарплата не указана')));
  const link = make('a',t('View listing ↗','К работодателю ↗'));
  link.href = direct.href;
  link.target = '_blank';
  link.rel = 'noopener';
  link.setAttribute('aria-label',t('View employer listing: ','Вакансия у работодателя: ') + job.title);
  foot.append(link);
  if (['Remote OK','We Work Remotely','Remote First Jobs','4dayweek.io'].includes(job.source)) {
    const source = listingURL(job.source,job.source_url ?? job.url);
    if (source) {
      const credit = make('a',job.source);
      credit.href = source.href;
      credit.target = '_blank';
      credit.rel = 'noopener';
      provider.append(' · ',credit);
    }
  }
  article.append(head,title,make('p',job.location || t('Check the listing for location details','Регион указан в объявлении'),'region'),chips,foot);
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

  pageButton(t('Previous','Назад'), currentPage - 1, currentPage === 1);
  let previous = 0;
  for (let page = 1; page <= pageCount; page++) {
    const nearCurrent = Math.abs(page - currentPage) <= 1;
    if (page > 3 && page < pageCount - 1 && !nearCurrent) continue;
    if (page - previous > 1) {
      const gap = make('span', '…');
      gap.setAttribute('aria-hidden', 'true');
      pagination.append(gap);
    }
    const button = pageButton(String(page), page, page === currentPage);
    button.setAttribute('aria-label', t(`Page ${page}`, `Страница ${page}`));
    if (page === currentPage) button.setAttribute('aria-current', 'page');
    previous = page;
  }
  pageButton(t('Next','Далее'), currentPage + 1, currentPage === pageCount);
}

function draw() {
  const terms = query.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const geo = locationFilter.value.toLowerCase().trim();
  const categoryNames = categoryFilter.values();
  const patterns = categoryNames.flatMap(name => {
    const pattern = categories[name as keyof typeof categories];
    return pattern ? [pattern] : [];
  });
  const includeInternships = categoryNames.includes(internshipCategory);
  const savedTechJobs = [...saved.values()].filter(job => isTechJob(job) && verifiedJobURL(job));
  const list = (favourites ? savedTechJobs : jobs).flatMap(job => {
    const target = verifiedJobURL(job);
    if (!target) return [];
    const text = [job.title,job.company,...job.tags].join(' ').toLowerCase();
    const matchesCategory = !categoryNames.length ||
      (includeInternships && isInternship(job)) ||
      patterns.some(pattern => pattern.test([job.title,...job.tags].join(' ')));
    const matches = matchesCategory && (!salary.checked || job.salary) &&
      job.location.toLowerCase().includes(geo) && terms.every(term => text.includes(term));
    return matches ? [{job,target}] : [];
  });
  const pageCount = Math.max(1, Math.ceil(list.length / pageSize));
  currentPage = Math.min(currentPage, pageCount);
  const start = (currentPage - 1) * pageSize;
  const end = Math.min(start + pageSize, list.length);
  get('saved-count').textContent = String(savedTechJobs.length);
  get('board-title').textContent = favourites ? t('Saved jobs','Избранное') : t('Jobs','Вакансии');
  get('count').textContent = loading && !favourites ? '' :
    list.length ? t(`Showing ${start + 1}–${end} of ${list.length}`, `Показано ${start + 1}–${end} из ${list.length}`) : t('Results: 0','Найдено: 0');
  const results = get('results');
  results.replaceChildren(...list.slice(start,end).map(({job,target}) => card(job,target)));
  if (!list.length) results.append(make('p', !favourites && loading ? t('Loading jobs…','Загружаем вакансии…') :
    !favourites && failed ? t('Job feeds are temporarily unavailable.','Источники вакансий временно недоступны.') :
    !favourites && !jobs.length ? t('No verified employer listings yet.','Пока нет подтверждённых вакансий работодателей.') :
    t('No jobs match these filters.','По этим фильтрам вакансий нет.'),'empty'));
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
  draw();
  try {
    const response = await fetch('/api/jobs',{signal:AbortSignal.timeout(24000)});
    const feed = await response.json() as Feed;
    jobs = feed.jobs;
    let migrated = false;
    for (const job of jobs) {
      const existing = [job.id,...job.alternate_ids ?? []].filter(id => saved.has(id));
      if (existing.length) {
        migrated ||= existing.some(id => id !== job.id);
        existing.forEach(id => saved.delete(id));
        saved.set(job.id,job);
      }
    }
    if (migrated) {
      try { localStorage.setItem('grid-saved',JSON.stringify([...saved.values()])); } catch {}
    }
    failed = !response.ok;
    retry.hidden = !failed;
  } catch {
    failed = true;
    retry.hidden = false;
  } finally {
    loading = false;
    draw();
  }
}

const languageButton = get<HTMLButtonElement>('language');
function applyLanguage() {
  document.documentElement.lang = language;
  document.title = t('Grid Jobs — IT jobs','Grid Jobs — IT-вакансии');
  for (const {element,en,ru} of staticText) element.textContent = t(en,ru);
  query.placeholder = t('Role, company, or skill','Должность, компания или навык');
  locationFilter.placeholder = t('e.g. Europe','Например, Бишкек');
  get('main-nav').setAttribute('aria-label',t('Main navigation','Основная навигация'));
  pagination.setAttribute('aria-label',t('Job pages','Страницы вакансий'));
  get('category').querySelector('.clear-filter')?.setAttribute('aria-label',t('Clear category selection','Сбросить выбор направлений'));
  languageButton.textContent = t('RU','EN');
  languageButton.setAttribute('aria-label',t('Switch to Russian','Переключить на английский'));
  categoryFilter.translate();
  draw();
}

languageButton.onclick = () => {
  language = language === 'en' ? 'ru' : 'en';
  try { localStorage.setItem('grid-language',language); } catch {}
  applyLanguage();
};

get('all-link').onclick = () => tab(false);
get('saved-link').onclick = () => tab(true);
get('filters').onsubmit = event => event.preventDefault();
get('filters').oninput = () => { currentPage = 1; draw(); };
retry.onclick = load;
tab(false);
applyLanguage();
void load();
