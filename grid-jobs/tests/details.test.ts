import test from 'node:test';
import assert from 'node:assert/strict';
import {descriptionText} from '../backend/resolver/details.ts';
import {atsCandidates} from '../backend/resolver/ats.ts';

test('full descriptions preserve lists and text beyond the preview',()=>{
  const body='Long description. '.repeat(100).trim();
  const html='&lt;p&gt;Role &amp;amp; team&lt;/p&gt;<ul><li>First</li><li>Second</li></ul><script>ignore()</script><p>'+body+'</p>';
  const result=descriptionText(html);
  assert.match(result,/Role & team\n+• First\n• Second/);
  assert.ok(result.endsWith(body));
  assert.ok(!result.includes('ignore'));
});

test('Lever detail includes responsibilities and benefits for the selected ID',async()=>{
  const id='00000000-0000-0000-0000-000000000001';
  const ref={provider:'Lever' as const,board:'org',id};
  const row={hostedUrl:'https://jobs.lever.co/org/'+id,descriptionPlain:'Intro',lists:[{text:'Work',content:'<li>Build</li>'}],additionalPlain:'Benefits'};
  const [candidate]=await atsCandidates(ref,async()=>row,{full:true});
  assert.match(candidate.description,/Intro.*Work.*Build.*Benefits/s);
  assert.deepEqual(await atsCandidates({...ref,id:id.slice(0,-1)+'2'},async()=>row,{full:true}),[]);
});
