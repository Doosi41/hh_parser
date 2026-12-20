import {test} from 'node:test';
import assert from 'node:assert/strict';
import {vwLinks,vwPortal,vwPosting} from '../backend/resolver/volkswagen.ts';

const path='/Volkswagen-Group-Services/job/Lisboa-Junior-AI-&-Data-Engineer-1200-246/1416736933/';
const url=new URL(path+'?locale=en_US',vwPortal);
const page=`<meta itemprop="streetAddress" content="Lisboa, PT, 1200-246">
<meta itemprop="datePosted" content="Sat Dec 12 02:00:00 UTC 2026">
<a href="/talentcommunity/apply/1416736933/?locale=en_US">Apply</a>
<span data-careersite-propertyid="title">Junior AI &amp; Data Engineer</span>
<span data-careersite-propertyid="shift">Full-time</span>
<div><span itemprop="description"><span class="jobdescription">
<p>Annual gross salary range: Min. 18,137€ - Max. 27,577€</p><p>Build <span>Python</span> pipelines.</p>
</span></span></div>`;

test('Volkswagen discovery removes duplicate and tracked URLs and ignores unrelated listings',()=>{
  const link=(href:string,label='Data Engineer')=>`<a href="${href}">${label}</a>`;
  assert.deepEqual(vwLinks(link(path+'?eid=123&utm_source=mail')+link(path)+
    link('https://example.com'+path)+link(path.replace('1416736933','123'),'Sales Manager')+
    link('/VWFS/job/title/123/')+link('/unsubscribe/')), [url.href]);
});

test('Volkswagen detail matches the application ID and extracts metadata and plain text',()=>{
  const posting=vwPosting(url,page);
  assert.equal(posting?.title,'Junior AI & Data Engineer');
  assert.equal(posting?.company,'Volkswagen Group Services');
  assert.equal(posting?.date,'2026-12-12T02:00:00.000Z');
  assert.equal(posting?.location,'Lisboa, Portugal');
  assert.equal(posting?.salary,'18,137–27,577 EUR / year (gross)');
  assert.match(posting!.description,/Build Python pipelines/);
  assert.equal(vwPosting(url,page.replace('1416736933','123')),undefined);
  assert.equal(vwPosting(url,page.replace('Junior AI &amp; Data Engineer','Sales Manager')),undefined);
});
