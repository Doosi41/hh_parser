import test from 'node:test';
import assert from 'node:assert/strict';
import {uniqueListings} from '../types.ts';

function listing(id:string,path:string,company='Modal',title='Solutions Architect') {
  return {job:{id,company,title},url:new URL(path,'https://example.org')};
}

test('remove repeated IDs and tracking links without changing real vacancy parameters',()=>{
  const first = listing('a','/job?id=1&utm_source=feed');
  const second = listing('b','/job?id=2');
  assert.deepEqual(uniqueListings([first,listing('a','/other'),listing('c','/job?id=1'),second]),[first,second]);
  assert.equal(first.url.searchParams.get('utm_source'),'feed');
});
