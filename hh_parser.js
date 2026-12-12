#!/usr/bin/env node
'use strict';
const fs = require('node:fs/promises');
const { parseArgs } = require('node:util');
const { Parser } = require('htmlparser2');
const { allowedHeadHunterHosts, requestJson, withHeadHunter, reportError } = require('./main.js');

const options = {
  html: { type: 'string', multiple: true },
  area: { type: 'string', multiple: true },
  bishkek: { type: 'boolean' },
  experience: { type: 'string' },
  remote: { type: 'boolean' },
  salary: { type: 'string' },
  currency: { type: 'string' },
  'only-with-salary': { type: 'boolean' },
  days: { type: 'string' },
  limit: { type: 'string', default: '50' },
  output: { type: 'string', default: 'vacancies.csv' },
  help: { type: 'boolean', short: 'h' },
};

function integer(value, name, min, max) {
  const number = Number(value);
  if (!/^\+?\d+$/.test(value) || !Number.isSafeInteger(number) || number < min || number > max)
    throw Error(`Недопустимое значение --${name}: ${value}`);
  return number;
}

function vacancyLink(href) {
  const url = URL.parse(href, 'https://hh.ru');
  if (!url || url.protocol !== 'https:') return;
  const supported = [...allowedHeadHunterHosts].some(
    host => url.hostname === host || url.hostname.endsWith('.' + host),
  );
  const match = /^\/vacancy\/(\d+)\/*$/.exec(url.pathname);
  if (supported && match) return { id: match[1], url: `https://${url.hostname}/vacancy/${match[1]}` };
}

async function readSavedSearches(files, limit) {
  const jobs = new Map();
  for (const file of files) {
    let link, title;
    const parser = new Parser({
      onopentag(tag, attrs) {
        if (tag === 'a') {
          link = vacancyLink(attrs.href);
          title = '';
        }
      },
      ontext(text) {
        if (link) title += text;
      },
      onclosetag(tag) {
        if (tag !== 'a' || !link) return;
        const name = title.trim().replace(/\s+/g, ' ');
        if (name && jobs.size < limit && !jobs.has(link.id))
          jobs.set(link.id, { name, alternate_url: link.url });
        link = undefined;
      },
    });
    parser.end(await fs.readFile(file, 'utf8'));
    if (jobs.size === limit) break;
  }
  if (!jobs.size) throw Error('В сохранённых файлах нет ссылок на вакансии hh.');
  return jobs.values();
}

async function searchVacancies(args, text, limit, host, headers) {
  const perPage = Math.min(limit, 100);
  const params = new URLSearchParams({ text, host, order_by: 'publication_time', per_page: perPage });
  for (const area of args.area || []) params.append('area', area);
  if (args.bishkek) params.append('area', '2760');
  if (args.remote) params.set('work_format', 'REMOTE');
  if (args['only-with-salary']) params.set('only_with_salary', 'true');
  for (const key of ['experience', 'salary', 'currency']) {
    if (args[key] !== undefined) params.set(key, args[key]);
  }
  if (args.days !== undefined) params.set('period', args.days);

  const jobs = new Map();
  for (let page = 0; page < Math.floor(2000 / perPage); page++) {
    params.set('page', page);
    const result = await requestJson(`https://api.hh.ru/vacancies?${params}`, { headers });
    if (!Array.isArray(result.items)) throw Error('Некорректный ответ HeadHunter.');
    for (const job of result.items) {
      if (!job.id || !job.name || !job.alternate_url) throw Error('Неполные данные вакансии.');
      if (!jobs.has(job.id)) jobs.set(job.id, job);
      if (jobs.size === limit) return jobs.values();
    }
    if (!result.items.length || page + 1 >= result.pages) break;
  }
  return jobs.values();
}

function csvCell(value) {
  const text = String(value ?? '');
  return /[",\r\n]/.test(text) ? '"' + text.replaceAll('"', '""') + '"' : text;
}

async function main() {
  let args, text, limit;
  try {
    const parsed = parseArgs({ options, allowPositionals: true });
    args = parsed.values;
    [text] = parsed.positionals;
    if (args.help) {
      console.log(`Выгрузка вакансий HeadHunter в CSV
node hh_parser.js "запрос" [--area ID ...] [--bishkek] [--experience КОД]
  [--remote] [--salary СУММА] [--currency КОД] [--only-with-salary] [--days 1–30]
node hh_parser.js --html ФАЙЛ [--html ФАЙЛ ...]
Для обоих режимов: --limit 1–2000 (по умолчанию 50), --output ФАЙЛ (vacancies.csv).`);
      return;
    }
    limit = integer(args.limit, 'limit', 1, 2000);
    if (args.html) {
      if (text !== undefined || Object.keys(args).some(key => !['html', 'output', 'limit'].includes(key)))
        throw Error('При --html задайте поисковые фильтры на сайте hh перед сохранением.');
    } else if (!text?.trim() || parsed.positionals.length !== 1) {
      throw Error('Укажите один поисковый запрос.');
    }
    if (args.days !== undefined) integer(args.days, 'days', 1, 30);
    if (args.salary !== undefined) integer(args.salary, 'salary', 1, Number.MAX_SAFE_INTEGER);
    if (args.currency !== undefined && args.salary === undefined) throw Error('Для --currency укажите --salary.');
  } catch (error) {
    console.error(error.message);
    process.exitCode = 2;
    return;
  }

  const jobs = args.html ? await readSavedSearches(args.html, limit)
    : await withHeadHunter((host, headers) => searchVacancies(args, text, limit, host, headers));
  const lines = ['Вакансия,Компания,Город,Зарплата от,Зарплата до,Валюта,Опубликовано,Ссылка'];
  for (const job of jobs) {
    lines.push([job.name, job.employer?.name, job.area?.name, job.salary?.from, job.salary?.to,
      job.salary?.currency, job.published_at, job.alternate_url].map(csvCell).join(','));
  }
  await fs.writeFile(args.output, '\uFEFF' + lines.join('\r\n') + '\r\n', 'utf8');
  console.log(`Выгружено вакансий: ${lines.length - 1}. Файл: ${args.output}`);
}

main().catch(reportError);