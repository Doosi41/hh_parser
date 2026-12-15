import {test} from 'node:test';
import assert from 'node:assert/strict';
import {portalRows} from '../resolver/portals.ts';

test('Amazon positions require a matching numeric ID on the employer origin',()=>{
  const job={job_path:'/en/jobs/123/software-engineer',id_icims:123,title:'Software Engineer',basic_qualifications:'<p>Python</p>'};
  const jobs=portalRows('Amazon',JSON.stringify({jobs:[job,{...job,id_icims:12},{...job,job_path:'//other.example/job'}]}));
  assert.equal(jobs.length,1);
  assert.equal(jobs[0].original,'https://www.amazon.jobs/en/jobs/123/software-engineer');
  assert.match(jobs[0].description,/Python/);
});
