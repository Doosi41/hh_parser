import test from 'node:test';
import assert from 'node:assert/strict';
import { getCentralAsiaFeed, getRegionalFeed } from '../backend/regional-feed.ts';
import { hhCountries, listingURL } from '../shared/types.ts';

test('HeadHunter Kazakhstan vacancy links are accepted',()=>{
  assert.equal(listingURL('HeadHunter','https://hh.kz/vacancy/12345')?.hostname,'hh.kz');
});

test('HH tab publishes only real technical HH vacancy records and labels them source-only',async()=>{
  let requested='';
  const feed=await getRegionalFeed(async url=>{
    requested=url;
    return Response.json({items:[
      {id:'12345',name:'Junior Software Developer',snippet:{responsibility:'Build <highlighttext>apps</highlighttext>.',requirement:'JS &amp; CSS.'},employer:{name:'Example Systems'},area:{name:'Bishkek'},alternate_url:'https://headhunter.kg/vacancy/12345',published_at:'2026-12-08T08:00:00+0600',employment:{id:'full',name:'Полная занятость'}},
      {id:'23456',name:'Account Manager',employer:{name:'Example Systems'},area:{name:'Bishkek'},alternate_url:'https://headhunter.kg/vacancy/23456',published_at:'2026-12-08T08:00:00+0600'},
      {id:'34567',name:'Backend Engineer',employer:{name:'Example Systems'},area:{name:'Bishkek'},alternate_url:'https://headhunter.kg/employer/42',published_at:'2026-12-08T08:00:00+0600'},
    ]});
  });
  assert.match(requested,/^https:\/\/api\.hh\.ru\/vacancies\?/);
  assert.equal(feed.jobs.length,1);
  const [job]=feed.jobs;
  assert.equal(job?.source,'HeadHunter');
  assert.equal(job?.excerpt,'Build apps. JS & CSS.');
  assert.equal(job?.source_url,'https://headhunter.kg/vacancy/12345');
  assert.equal(job?.resolution_status,'source_only');
  assert.equal(job?.is_verified,false);
  assert.equal(job?.original_url,null);
  assert.equal(job?.direct_apply_url,null);
  assert.equal(feed.sources.length,1);
  assert.equal(feed.sources[0]?.name,'HeadHunter');
});

test('HH API errors yield an unavailable HH feed without falling back to other regional employers',async()=>{
  const feed=await getRegionalFeed(async()=>new Response('{}',{status:403}));
  assert.deepEqual(feed.jobs,[]);
  assert.equal(feed.sources.length,1);
  assert.equal(feed.sources[0]?.name,'HeadHunter');
  assert.equal(feed.sources[0]?.status,'unavailable');
});

test('HH feed reads subsequent pages',async()=>{
  const pages:number[]=[];
  const feed=await getRegionalFeed(async url=>{
    const page=Number(new URL(url).searchParams.get('page'));
    pages.push(page);
    return Response.json({pages:2,items:[{id:page?'222':'111',name:'Software Developer',employer:{name:'Example Systems'},area:{name:'Almaty'},alternate_url:`https://hh.kz/vacancy/${page?'222':'111'}`} ]});
  });
  assert.deepEqual(pages,[0,1]);
  assert.equal(feed.jobs.length,2);
});

test('HH keeps published jobs when a later page is rate limited',async()=>{
  const feed=await getRegionalFeed(async url=>{
    if(new URL(url).searchParams.get('page')==='1') return new Response(null,{status:429});
    return Response.json({pages:2,items:[{id:'111',name:'Software Developer',employer:{name:'Example Systems'},alternate_url:'https://hh.kz/vacancy/111'}]});
  });
  assert.equal(feed.jobs.length,1);
  assert.equal(feed.sources[0]?.reason,'Loaded 1 of 2 HeadHunter result pages');
});

test('country tabs request the selected HH area and label cities outside the capitals',async()=>{
  for (const [country,city] of [[hhCountries.kz,'Караганда'],[hhCountries.kg,'Каракол']] as const) {
    const feed=await getRegionalFeed(async url=>{
      const params=new URL(url).searchParams;
      assert.equal(params.get('host'),country.host);
      assert.deepEqual(params.getAll('area'),[country.area]);
      return Response.json({items:[{
        id:'123',name:'Backend Engineer',employer:{name:'Example Systems'},
        area:{name:city},alternate_url:`https://${country.host}/vacancy/123`,
      }]});
    },country);
    assert.equal(feed.jobs[0]?.motorsport?.country,country.name);
    assert.equal(feed.jobs[0]?.location,`${city}, ${country.name}`);
  }
});

test('combined regional feed searches HeadHunter in both Kyrgyzstan and Kazakhstan',async()=>{
  const requested=new Set<string>();
  const feed=await getCentralAsiaFeed(async url=>{
    const params=new URL(url).searchParams;
    const host=params.get('host')!;
    const area=params.get('area')!;
    requested.add(`${host}:${area}`);
    const city=area==='48'?'Bishkek':'Almaty';
    const companies=area==='48'?['MEGA','O! (Nur Telecom)','Mashina.kg']:['Kcell','Example Systems','Kolesa.kz'];
    return Response.json({items:companies.map((company,index)=>{
      const id=String(Number(area)*100+index+1);
      return {
        id,name:'Software Engineer',employer:{name:company},area:{name:city},
        alternate_url:`https://${host}/vacancy/${id}`,
      };
    })});
  });
  assert.deepEqual([...requested].sort(),['headhunter.kg:48','hh.kz:40']);
  assert.deepEqual(new Set(feed.jobs.map(job=>job.motorsport?.country)),new Set(['Kazakhstan','Kyrgyzstan']));
  assert.deepEqual(new Set(feed.jobs.map(job=>job.company)),new Set(['MEGA','O! (Nur Telecom)','Kcell','Example Systems']));
  assert.equal(feed.jobs.length,4);
  assert.equal(feed.sources.length,2);
});
