import {test} from 'node:test';
import assert from 'node:assert/strict';
import {matchesSearch,type JobSearch,type Job} from '../shared/types.ts';
import {alertMatches} from '../backend/workspace-api.ts';
const job:Job={id:'job1',source:'Employer',catalog:'industry',company:'Example',title:'Junior Python Developer',location:'Lisboa, Portugal',tags:[],salary:'',date:'2026-12-14T10:00:00Z',url:'https://jobs.example.org/1',original_url:'https://jobs.example.org/1',is_verified:true,resolution_status:'verified',verified_at:'2026-12-14T12:00:00Z',motorsport:{categories:['Data & AI'],work:'Hybrid',country:'Portugal'}};
const filter:JobSearch={catalog:'industry',query:'Python example',country:'Europe',category:'Data & AI',companies:[],experience:['Junior'],skills:['Python'],work:'Hybrid',employment:'',days:0,internships:false,allSkills:true,unseen:true,order:'default'};
test('saved searches use rolling age limits, skills and catalog restrictions',()=>{
  const now=Date.parse('2026-12-15T11:00:00Z');
  assert.ok(matchesSearch(job,{...filter,days:3},[],undefined,now));
  assert.ok(!matchesSearch(job,{...filter,days:1},[],undefined,now));
  assert.ok(!matchesSearch(job,{...filter,catalog:'regional'}));
  assert.ok(!matchesSearch(job,{...filter,internships:true}));
  assert.ok(!matchesSearch(job,{...filter,skills:['C++']}));
});
test('HeadHunter searches include only HeadHunter jobs from the regional catalog',()=>{
  const hh:Job={...job,id:'hh1',source:'HeadHunter',catalog:'regional',location:'Bishkek, Kyrgyzstan'};
  const devkg:Job={...job,id:'devkg1',source:'DevKG',catalog:'regional',location:'Bishkek, Kyrgyzstan'};
  const hhFilter:JobSearch={...filter,catalog:'hh',query:'',country:'',category:'',companies:[],experience:[],skills:[],work:'',employment:''};
  assert.ok(matchesSearch(hh,hhFilter));
  assert.ok(!matchesSearch(devkg,hhFilter));
});
test('country catalog searches keep Kyrgyzstan and Kazakhstan jobs separate',()=>{
  const kg:Job={...job,id:'kg1',source:'DevKG',catalog:'regional',company:'KG employer',location:'Bishkek, Kyrgyzstan',
    motorsport:{...job.motorsport!,country:'Kyrgyzstan'}};
  const kz:Job={...job,id:'kz1',source:'HeadHunter',catalog:'regional',company:'KZ employer',location:'Almaty, Kazakhstan',
    motorsport:{...job.motorsport!,country:'Kazakhstan'}};
  const countryFilter={...filter,query:'',country:'',category:'',companies:[],experience:[],skills:[],work:'',employment:''};
  assert.ok(matchesSearch(kg,{...countryFilter,catalog:'kg'}));
  assert.ok(!matchesSearch(kz,{...countryFilter,catalog:'kg'}));
  assert.ok(matchesSearch(kz,{...countryFilter,catalog:'kz'}));
  assert.ok(!matchesSearch(kg,{...countryFilter,catalog:'kz'}));
});
test('internship catalog combines early-career roles independently of their source catalog',()=>{
  const internship:Job={...job,id:'intern1',title:'Software Engineering Internship Program'};
  const trainee:Job={...job,id:'trainee1',title:'Graduate Trainee - Data Engineering',catalog:'regional'};
  const bishkek:Job={...job,id:'kg-intern1',company:'Local KG Tech',catalog:'industry',title:'Стажировка: разработчик ПО',location:'Bishkek, Kyrgyzstan'};
  const internshipFilter={...filter,catalog:'internships' as const,query:'',country:'',category:'',experience:[],skills:[],work:'',employment:''};
  assert.ok(matchesSearch(internship,internshipFilter));
  assert.ok(matchesSearch(trainee,internshipFilter));
  assert.ok(matchesSearch(bishkek,internshipFilter));
  assert.ok(!matchesSearch(job,internshipFilter));
});
test('alerts deduplicate overlapping filters and respect hidden and viewed listings',()=>{
  const snapshot={generated_at:'',catalogs:{industry:{jobs:[job,job],sources:[]}}};
  const rules={filters:[filter,filter],seen:[],blocked:[],following:[]};
  assert.equal(alertMatches(snapshot,rules).size,1);
  assert.equal(alertMatches(snapshot,{...rules,seen:[job.id]}).size,0);
  assert.equal(alertMatches(snapshot,{...rules,following:['Example'],blocked:['Example']}).size,0);
  assert.equal(alertMatches(snapshot,{...rules,filters:[],following:['Example']}).size,1);
});
