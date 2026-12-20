import test from 'node:test';
import assert from 'node:assert/strict';
import { parseRegionalBoardJob, parseTelegramJobs } from '../backend/regional-feed.ts';
import { regionalListingURL, type Job } from '../shared/types.ts';

test('regional board parser keeps active technical postings with a verified country',()=>{
  const html=`<h1>Software Engineer</h1><script type="application/ld+json">${JSON.stringify({
    '@context':'https://schema.org','@type':'JobPosting',title:'Software Engineer',
    hiringOrganization:{name:'Example Systems'},
    jobLocation:{address:{addressLocality:'Bishkek',addressCountry:'Kyrgyzstan'}},
    skills:'TypeScript, Node.js',description:'Build and maintain software services.',
    baseSalary:{currency:'USD',value:{minValue:1500,maxValue:2500}},datePosted:'2026-12-10',
  })}</script>`;
  const job=parseRegionalBoardJob('DevKG','Kyrgyzstan','https://devkg.com/ru/vakansiya-software-engineer-123',html);
  assert.ok(job);
  assert.equal(job.source,'DevKG');
  assert.equal(job.company,'Example Systems');
  assert.equal(job.location,'Bishkek, Kyrgyzstan');
  assert.equal(job.salary,'1500–2500 USD');
  assert.equal(job.resolution_status,'source_only');
  assert.equal(regionalListingURL(job)?.href,job.url);
});

test('regional board parser rejects explicitly foreign vacancies and expired listings',()=>{
  const makeHtml=(country:string,validThrough='')=>`<script type="application/ld+json">${JSON.stringify({
    '@type':'JobPosting',title:'Backend Developer',hiringOrganization:{name:'Example Systems'},
    jobLocation:{address:{addressCountry:country==='United States'?{name:country}:country}},validThrough,
  })}</script>`;
  assert.equal(parseRegionalBoardJob('Hire.kg','Kyrgyzstan','https://hire.kg/ru/vakansiya-backend-developer-12',makeHtml('United States')),null);
  assert.equal(parseRegionalBoardJob('Hire.kg','Kyrgyzstan','https://hire.kg/ru/vakansiya-backend-developer-12',makeHtml('Georgia')),null);
  assert.equal(parseRegionalBoardJob('Hire.kg','Kyrgyzstan','https://hire.kg/ru/vakansiya-backend-developer-12',
    makeHtml('Kyrgyzstan','2000-01-01')),null);
});

test('Telegram parser accepts only technical posts from the configured KG and KZ channels',()=>{
  const html=`
    <div class="tgme_widget_message js-widget_message" data-post="devkg/101">
      <div class="tgme_widget_message_text js-message_text" dir="auto">ExampleTech в поисках кандидата на позицию Python Developer<br>📍 Бишкек<br>#python #backend</div>
      <time datetime="2026-12-10T10:00:00+06:00"></time>
    </div>
    <div class="tgme_widget_message js-widget_message" data-post="devkz_jobs/202">
      <div class="tgme_widget_message_text js-message_text" dir="auto">Example KZ is looking for a Software Engineer<br>Almaty<br>#software</div>
      <time datetime="2026-12-11T10:00:00+05:00"></time>
    </div>
    <div class="tgme_widget_message js-widget_message" data-post="it_jobs_kz/301">
      <div class="tgme_widget_message_text js-message_text" dir="auto">Middle Backend Developer (C#)<br>Quantumx<br>400,000 to 450,000 KZT NET per month<br>Astana / Office<br>Build web services<br>#backend</div>
      <time datetime="2026-12-12T10:00:00+05:00"></time>
    </div>
    <div class="tgme_widget_message js-widget_message" data-post="devkg/103">
      <div class="tgme_widget_message_text js-message_text" dir="auto">Example Systems is looking for a QA Engineer<br>New York, United States<br>#qa</div>
    </div>
    <div class="tgme_widget_message js-widget_message" data-post="unknown/404">
      <div class="tgme_widget_message_text js-message_text" dir="auto">Unknown is looking for a Software Engineer</div>
    </div>`;
  const kg=parseTelegramJobs(html,{handle:'devkg',name:'Telegram @devkg',country:'Kyrgyzstan'});
  const kz=parseTelegramJobs(html,{handle:'devkz_jobs',name:'Telegram @devkz_jobs',country:'Kazakhstan'});
  const itJobsKz=parseTelegramJobs(html,{handle:'it_jobs_kz',name:'IT Jobs (DSML.KZ)',country:'Kazakhstan'});
  assert.equal(kg.collected,5);
  assert.deepEqual(kg.jobs.map(job=>job.company),['ExampleTech']);
  assert.equal(kg.jobs[0]?.location,'Бишкек, Kyrgyzstan');
  assert.equal(kg.jobs[0]?.url,'https://t.me/devkg/101');
  assert.deepEqual(kz.jobs.map(job=>job.company),['Example KZ']);
  assert.equal(kz.jobs[0]?.motorsport?.country,'Kazakhstan');
  assert.deepEqual(itJobsKz.jobs.map(job=>job.company),['Quantumx']);
  assert.equal(itJobsKz.jobs[0]?.title,'Middle Backend Developer (C#)');
  assert.equal(itJobsKz.jobs[0]?.location,'Astana, Kazakhstan');
  assert.equal(regionalListingURL(itJobsKz.jobs[0]!)?.href,'https://t.me/it_jobs_kz/301');
});

test('regional source-only URL validation is limited to known listing paths and channels',()=>{
  const base:Job={
    id:'Telegram:devkg/1',source:'Telegram',title:'Software Engineer',company:'Example',
    location:'Bishkek, Kyrgyzstan',tags:[],salary:'',date:'',url:'https://t.me/devkg/1',
    source_url:'https://t.me/devkg/1',catalog:'regional',resolution_status:'source_only',
    original_url:null,direct_apply_url:null,is_verified:false,verified_at:null,
  };
  assert.equal(regionalListingURL(base)?.href,'https://t.me/devkg/1');
  assert.equal(regionalListingURL({...base,id:'Telegram:it_jobs_kz/301',url:'https://t.me/it_jobs_kz/301',
    source_url:'https://t.me/it_jobs_kz/301'})?.href,'https://t.me/it_jobs_kz/301');
  assert.equal(regionalListingURL({...base,url:'https://t.me/other_channel/1',source_url:'https://t.me/other_channel/1'}),null);
  assert.equal(regionalListingURL({...base,url:'https://example.com/',source_url:'https://example.com/'}),null);
});
