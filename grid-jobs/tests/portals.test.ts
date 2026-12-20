import {test} from 'node:test';
import assert from 'node:assert/strict';
import {portalRows} from '../backend/resolver/portals.ts';

test('Amazon positions require a matching numeric ID on the employer origin',()=>{
  const job={job_path:'/en/jobs/123/software-engineer',id_icims:123,title:'Software Engineer',basic_qualifications:'<p>Python</p>'};
  const jobs=portalRows('Amazon',JSON.stringify({jobs:[job,{...job,id_icims:12},{...job,job_path:'//other.example/job'}]}));
  assert.equal(jobs.length,1);
  assert.equal(jobs[0].original,'https://www.amazon.jobs/en/jobs/123/software-engineer');
  assert.match(jobs[0].description,/Python/);
});
test('Eightfold listings stay on the expected board and reject incorrect posting paths',()=>{
  const item={id:456,name:'Software Engineer',locations:['Berlin'],positionUrl:'/careers/job/456'};
  const data=JSON.stringify({data:{positions:[item,{...item,id:789},{...item,positionUrl:'/careers'}]}});
  for(const company of ['Microsoft','NVIDIA'] as const){
    const rows=portalRows(company,data);
    assert.equal(rows.length,1);
    assert.equal(rows[0].original,(company==='Microsoft'?'https://apply.careers.microsoft.com':'https://nvidia.eightfold.ai')+item.positionUrl);
  }
  assert.throws(()=>portalRows('Microsoft','{}'));
});
