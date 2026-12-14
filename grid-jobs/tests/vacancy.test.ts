import test from 'node:test';
import assert from 'node:assert/strict';
// @ts-expect-error browser modules are built before running tests
import {splitDescription,cleanText,skillMatch,relatedJobs,publishedDate,convertPay,salaryLines,evidence} from '../dist/vacancy.js';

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
