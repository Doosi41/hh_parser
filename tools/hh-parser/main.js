#!/usr/bin/env node
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const projectRoot = __dirname;
const repositoryRoot = path.resolve(projectRoot, '../..');
try {
  process.loadEnvFile(path.join(repositoryRoot, '.env'));
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}
const allowedHeadHunterHosts = new Set([
  'hh.ru',
  'rabota.by',
  'hh1.az',
  'hh.uz',
  'hh.kz',
  'headhunter.ge',
  'headhunter.kg',
]);
class HttpError extends Error {
  constructor(response, data) {
    super(`HTTP ${response.status}`);
    this.response = response;
    this.data = data;
  }
}
async function requestJson(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    signal: AbortSignal.timeout(20000),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new HttpError(response, data);
  return data;
}
function loadConfig() {
  const data = JSON.parse(
    fs.readFileSync(path.join(projectRoot, 'config.json'), 'utf8'),
  );
  if (!data || Array.isArray(data) || typeof data !== 'object')
    throw Error('В config.json ожидается объект JSON.');
  if (
    !Array.isArray(data.title_queries) ||
    !data.title_queries.length ||
    !data.title_queries.every((q) => typeof q === 'string' && q.trim())
  )
    throw Error('title_queries должен содержать поисковые запросы.');
  const filters = data.filters ?? {},
    limit = data.limit ?? 30;
  if (!filters || typeof filters !== 'object' || Array.isArray(filters))
    throw Error('filters должен быть объектом JSON.');
  if (!Number.isInteger(limit) || limit < 1 || limit > 2000)
    throw Error('limit должен быть целым числом от 1 до 2000.');
  return { queries: data.title_queries, filters, limit };
}
function getHeadHunterHost() {
  let host = (process.env.HH_HOST || 'hh.ru').trim().toLowerCase();
  if (host === 'hh.kg') host = 'headhunter.kg';
  if (!allowedHeadHunterHosts.has(host)) throw Error(`Неподдерживаемый HH_HOST: ${host}`);
  return host;
}
async function createHeadHunterHeaders(host, useSaved = true) {
  const agent = (process.env.HH_USER_AGENT || '').trim();
  if (!agent || !/^[\x00-\x7f]+$/.test(agent) || /@example\.com/i.test(agent))
    throw Error(
      'Задай HH_USER_AGENT в .env с реальной контактной почтой латиницей.',
    );
  let token = useSaved ? (process.env.HH_ACCESS_TOKEN || '').trim() : '';
  const id = (process.env.HH_CLIENT_ID || '').trim(),
    secret = (process.env.HH_CLIENT_SECRET || '').trim();
  if (!token && Boolean(id) !== Boolean(secret))
    throw Error('Задай оба поля: HH_CLIENT_ID и HH_CLIENT_SECRET.');
  if (!token && id) {
    const data = await requestJson(
      `https://api.hh.ru/token?host=${encodeURIComponent(host)}`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'HH-User-Agent': agent,
        },
        body: new URLSearchParams({
          grant_type: 'client_credentials',
          client_id: id,
          client_secret: secret,
        }),
      },
    );
    if (typeof data.access_token !== 'string' || !data.access_token)
      throw Error('HeadHunter не вернул access token.');
    token = data.access_token;
  }
  return {
    'User-Agent': agent,
    'HH-User-Agent': agent,
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}
async function searchHeadHunter(_settings, host, headers) {
  const directory = await requestJson('https://api.hh.ru/professional_roles', { headers });
  const category = directory.categories?.find((item) => String(item.id) === '11');
  if (!Array.isArray(category?.roles) || category.roles.length === 0) {
    throw Error('HeadHunter не вернул справочник IT-профессий.');
  }

  const jobs = new Map();
  const perPage = 100;
  console.log('[+] Connected to HeadHunter API');
  console.log(`[+] Searching ${category.roles.length} IT professional roles...`);

  for (const role of category.roles) {
    const params = new URLSearchParams({
      host,
      professional_role: String(role.id),
      order_by: 'publication_time',
      per_page: String(perPage),
    });
    if (process.env.HH_AREA?.trim()) params.set('area', process.env.HH_AREA.trim());

    for (let page = 0; page < 20; page++) {
      params.set('page', String(page));
      const result = await requestJson(`https://api.hh.ru/vacancies?${params}`, { headers });
      if (!Array.isArray(result.items)) throw Error('Некорректный ответ HeadHunter.');
      for (const job of result.items) jobs.set(job.id, job);
      if (page === 0 && result.found > 2000) {
        console.error(`[!] ${role.name}: ${result.found} вакансий; API показывает не более 2000 для одной роли.`);
      }
      if (!result.items.length || page + 1 >= result.pages) break;
    }
  }
  return [...jobs.values()];
}
async function searchRemotive({ queries, filters, limit }) {
  const words = queries
    .map((q) =>
      q
        .trim()
        .replace(/^"|"$/g, '')
        .replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
    )
    .join('|');
  const re = new RegExp(
    `(?<![\\p{L}\\p{N}_+#])(?:${words})(?![\\p{L}\\p{N}_+#])`,
    'iu',
  );
  const cutoff = Date.now() - Number(filters.period ?? 14) * 86400000,
    data = await requestJson('https://remotive.com/api/remote-jobs');
  if (!Array.isArray(data.jobs)) throw Error('Некорректный ответ Remotive.');
  const jobs = new Map();
  for (const job of data.jobs) {
    if (
      !Number.isFinite(Date.parse(job.publication_date)) ||
      Date.parse(job.publication_date) < cutoff
    )
      continue;
    const tags = (job.tags || []).filter((tag) => re.test(tag));
    if (!re.test(job.title || '') && !tags.length) continue;
    if (!jobs.has(job.id))
      jobs.set(job.id, {
        name: job.title,
        employer: { name: job.company_name },
        area: { name: job.candidate_required_location },
        work_format: [{ id: 'REMOTE' }],
        salary: job.salary,
        alternate_url: job.url,
        matching_tags: tags,
      });
    if (jobs.size >= limit) break;
  }
  return [...jobs.values()];
}
function formatSalary(value) {
  if (typeof value === 'string') return value.trim() || 'Not specified';
  if (!value || (value.from == null && value.to == null))
    return 'Not specified';
  const fmt = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' '),
    a = value.from,
    b = value.to;
  const bounds =
    a == null
      ? `up to ${fmt(b)}`
      : b == null
        ? `from ${fmt(a)}`
        : a === b
          ? fmt(a)
          : `${fmt(a)} – ${fmt(b)}`;
  return `${bounds} ${value.currency === 'RUR' ? 'RUB' : value.currency || ''}`.trim();
}
function printVacancies(jobs) {
  console.log(`[+] Found ${jobs.length} vacancies`);
  jobs.forEach((job, i) => {
    const city = job.area?.name,
      remote =
        (job.work_format || []).some((x) => x.id === 'REMOTE') ||
        job.schedule?.id === 'remote';
    console.log(
      `\n[${String(i + 1).padStart(2, '0')}] ${job.name}\nCompany: ${job.employer?.name || 'Not specified'}\nLocation: ${remote ? (city ? `Remote (${city})` : 'Remote') : city || 'Not specified'}\nSalary: ${formatSalary(job.salary)}\nExperience: ${job.experience?.name || 'Not specified'}`,
    );
    if (job.matching_tags?.length)
      console.log('Matching tags: ' + job.matching_tags.join(', '));
    console.log('Link: ' + job.alternate_url);
  });
  console.log('\n[+] Search completed.');
}
async function main() {
  const args = process.argv.slice(2);
  if (args.includes('--help') || args.includes('-h')) {
    console.log('Usage: node main.js [--source hh|remotive]');
    return;
  }
  let source = 'hh';
  if (args.length) {
    if (
      args.length !== 2 ||
      args[0] !== '--source' ||
      !['hh', 'remotive'].includes(args[1])
    )
      throw Error('Usage: node main.js [--source hh|remotive]');
    source = args[1];
  }
  const settings = loadConfig();
  let jobs;
  if (source === 'remotive') {
    console.log('[+] Searching vacancies on Remotive...');
    jobs = await searchRemotive(settings);
  } else {
    jobs = await withHeadHunter((host, headers) => searchHeadHunter(settings, host, headers));
  }
  printVacancies(jobs);
}
async function withHeadHunter(search) {
  const host = getHeadHunterHost(),
    headers = await createHeadHunterHeaders(host);
  try {
    return await search(host, headers);
  } catch (error) {
    if (
      !(error instanceof HttpError) ||
      ![401, 403].includes(error.response.status) ||
      !process.env.HH_ACCESS_TOKEN?.trim() ||
      !process.env.HH_CLIENT_ID?.trim() ||
      !process.env.HH_CLIENT_SECRET?.trim()
    )
      throw error;
    console.error(
      '[!] HeadHunter rejected HH_ACCESS_TOKEN; retrying once with application credentials.',
    );
    return await search(host, await createHeadHunterHeaders(host, false));
  }
}
function reportError(error) {
  if (error instanceof HttpError) {
    const detail =
      error.data?.error ||
      error.data?.description ||
      error.data?.errors?.map((x) => x.type).join(', ') ||
      '';
    console.error(
      `Ошибка API: HTTP ${error.response.status}${detail ? ' — ' + detail : ''}`,
    );
    if (error.data?.error_description === 'app token refresh too early') {
      console.error('HH ограничивает повторную выдачу токена: подожди 5 минут или укажи действующий токен приложения в HH_ACCESS_TOKEN.');
    }
    if (error.data?.error === 'invalid_client')
      console.error('Проверь Client ID и Client Secret в .env.');
  } else console.error('Не удалось получить вакансии:', error.message);
  process.exitCode = 1;
}

module.exports = { allowedHeadHunterHosts, requestJson, withHeadHunter, reportError };
if (require.main === module) main().catch(reportError);
