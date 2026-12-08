import { motorsportCategories, racingEmployment, racingWork } from './motorsport.ts';
import { collectEmployers, employers } from './resolver/employers.ts';
import { deduplicate } from './resolver/dedupe.ts';
import { jobCountries, type Feed, type Job } from './types.ts';

const region = ['Kyrgyzstan','Kazakhstan','Uzbekistan'];
const sources = employers.filter(employer=>region.includes(employer.country ?? '') ||
  employer.regions?.some(country=>region.includes(country)));

function categories(job:Job) {
  const result = new Set(motorsportCategories(job.title,job.tags).filter(category=>!['Motorsport Engineering','Race Engineering'].includes(category)));
  if (/engineer|инженер|технолог/i.test(job.title) && !result.size) result.add('Engineering');
  if (/sales|продаж|account manager/i.test(job.title)) result.add('Sales');
  if (/finance|bank|accountant|бухгалтер|кредит|финанс/i.test(job.title)) result.add('Finance & Banking');
  if (/customer support|customer service|contact cent|клиент|колл-центр/i.test(job.title)) result.add('Customer Service');
  if (/recruit|talent acquisition|human resources|рекрутер/i.test(job.title)) result.add('HR');
  if (result.size > 1) result.delete('Business & Support');
  return result.size ? [...result] : ['Business & Support'];
}

export async function getRegionalFeed():Promise<Feed> {
  const results = await collectEmployers(sources,true);
  const jobs = deduplicate(results.flatMap(({jobs,employer})=>jobs.map((job):Job=>({
    ...job,catalog:'regional',motorsport:{
      categories:categories(job),
      country:jobCountries(job.location).find(country=>region.includes(country)) ?? employer.country ?? '',
      work:racingWork(job.location,''),
      employment:racingEmployment(job.title,job.tags),
    },
  }))));
  return {jobs,sources:results.map(({employer,status,collected,jobs:records})=>({
    name:employer.name,careers:employer.careers,status,collected,verified:records.length,
    published:jobs.filter(job=>job.company === employer.name).length,
  }))};
}
