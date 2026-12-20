import test from 'node:test';
import assert from 'node:assert/strict';
// @ts-expect-error browser modules are built before running tests
import {splitDescription,cleanText,skillMatch,relatedJobs,publishedDate,convertPay,salaryLines,evidence} from '../dist/frontend/vacancy.js';

const job={id:'a',title:'Backend Developer',company:'First',tags:[],skills_mentioned:['React','Python']};

test('separates required skills from optional mentions and ignores profile case',()=>{
  const body='What You Bring:\nPython, SQL\nWhat Makes You Stand Out:\nReact';
  const match=skillMatch(job,body,'React, PYTHON, python');
  assert.deepEqual(match.basis,['Python','SQL']);
  assert.equal(match.matched,1);
  assert.equal(match.required,true);
  assert.equal(skillMatch(job,'','').required,false);
  assert.equal(splitDescription(body)[1].label,'Nice to have');
});

test('respects salary periods and converts a range without changing its units',()=>{
  const body=cleanText('US hourly rates\nUndergraduate Rate\n$40&mdash;$40 USD');
  assert.deepEqual(salaryLines('',body),['Undergraduate Rate · $40 USD / hour']);
  assert.equal(convertPay('1,000–2,000 USD / month',{usd:{usd:1,kgs:88}},'KGS','en'),'88,000–176,000 KGS / month');
  assert.equal(convertPay('100 RUR',{usd:{rub:100,usd:1}},'USD','en'),'1 USD');
  assert.deepEqual(salaryLines('','No pay disclosed'),[]);
});

test('keeps evidence in context and leaves missing information empty',()=>{
  assert.deepEqual(evidence('Requirements:\nNo additional details'),[]);
  const facts=evidence('EAR/ITAR Requirements:\nAccess to export-controlled information required.\nEnglish B2 required.');
  assert.equal(facts.length,2);
  assert.equal(facts[1].body,'Access to export-controlled information required.');
});

test('uses calendar days and excludes unrelated positions from suggestions',()=>{
  assert.equal(publishedDate('2026-05-01T23:59:00','en',new Date('2026-05-04T01:00:00')),'3 days ago');
  assert.equal(publishedDate('','en'),'');
  const org={...job,title:'QA',id:'b'};
  const similar={...job,company:'Next',id:'c'};
  const other={...job,company:'Last',id:'d',title:'Dentist',skills_mentioned:[]};
  assert.deepEqual(relatedJobs(job,[job,org,similar,other]),{same:[org],similar:[similar]});
});

test('local recommendations prioritize distinctive matches, normalize aliases and explain gaps',async()=>{
  // @ts-expect-error built before tests
  const {recommendations}=await import('../dist/frontend/vacancy.js');
  const rows=[['Python'],['Python'],['Kubernetes'],['Python','SQL']].map((skills_mentioned,i)=>({...job,id:String(i),skills_mentioned}));
  const picks=recommendations(rows,'python, k8s');
  assert.deepEqual(picks[0].hits,['Kubernetes']);
  assert.deepEqual(picks.find((v:{job:{id:string}})=>v.job.id==='3').gaps,['SQL']);
  assert.deepEqual(recommendations(rows,''),[]);
  assert.deepEqual(recommendations(rows,'Swift'),[]);
  assert.deepEqual(recommendations([{...job,skills_required:['SQL']}],'React'),[]);
});
