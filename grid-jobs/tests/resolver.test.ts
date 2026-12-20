import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { locationFilters, extractSkills, verifiedJobURL, type Job } from '../shared/types.ts';
import { atsCandidates, atsRef, type Candidate } from '../backend/resolver/ats.ts';
import { deduplicate } from '../backend/resolver/dedupe.ts';
import { loadHHHints } from '../backend/resolver/headhunter.ts';
import { publicAddress, publicURL, requestPublic, resolvePublicHost } from '../backend/resolver/http.ts';
import { fallback, matchScore, resolveJob, robotsAllows, type ResolverInput } from '../backend/resolver/index.ts';
import { ResolutionStore } from '../backend/resolver/store.ts';
import { isBlacklistedEmployer } from '../backend/resolver/employers.ts';
import { candidateWorkEligibility, reviewEligibility } from '../shared/types.ts';
import { jobIndustries } from '../backend/industry-feed.ts';

const job: ResolverInput = {
  id:'Remote OK:1',source:'Remote OK',title:'Senior Backend Developer', company:'Acme Inc',
  location:'Bishkek',description:'Build TypeScript applications using PostgreSQL, distributed queues, automated deployments and integration testing',
  date:'2026-11-01T00:00:00Z', tags:[], salary:'',url:'https://remoteok.com/remote-jobs/one',
};
const original='https://careers.acme.com/jobs/123';
const candidate:Candidate = {
  title:job.title,company:'Acme',location:'Bishkek, Kyrgyzstan',description:job.description!,original,
};

test('permits only HTTPS public URLs without credentials, IP literals, or non-default ports', () => {
  for (const url of ['http://acme.com/','https://u:p@acme.com/','https://127.0.0.1/','https://0x7f000001/',
    'https://[::1]/','https://acme.com:444/','https://kubernetes.default.svc.internal/','https://acme.com./']) {
    assert.throws(() => publicURL(url));
  }
  assert.equal(publicURL(original+'#apply').href,original);
});

test('strictly excludes prohibited employers and industries', () => {
  for (const name of ['Bakai Bank','MBANK','Kaspi.kz','Kolesa.kz','Krisha.kz','Mashina.kg',
    'Example Casino','Sportsbook Company','Music Streaming Inc','Film Studio',
    'Recording Label','iGaming Group','Mortgage Finance','Spotify','Банк Компаньон','МФО Акча Кредит']) {
    assert.equal(isBlacklistedEmployer(name),true,name);
  }
  for (const name of ['Cloudflare','CERN','Siemens','Airbus','Mercedes-Benz','Epic Games','SpaceX']) {
    assert.equal(isBlacklistedEmployer(name),false,name);
  }
});

test('global request limiter never exceeds three concurrent HTTP hops', async () => {
  let active=0;
  let maximum=0;
  const transport=async(url:URL) => {
    active++;
    maximum=Math.max(maximum,active);
    await new Promise(resolve=>setTimeout(resolve,12));
    active--;
    return {url,status:200,body:'ok'};
  };
  await Promise.all(Array.from({length:9},(_,index)=>requestPublic(`https://host${index}.cloudflare.com/jobs`,AbortSignal.timeout(1000),undefined,transport)));
  assert.equal(maximum,3);
});

test('technology skills are extracted only from explicit vacancy text', () => {
  assert.deepEqual(extractSkills('Junior C++ Qt Developer',['Linux'], 'Build tools with QML and Python.'),['C++','Qt','QML','Python','Linux']);
  assert.deepEqual(extractSkills('IT Engineer',[], 'Work at an aerospace company.'),[]);
});

test('candidate profile records explicit nationality requirements and leaves missing visa data unknown', () => {
  assert.equal(candidateWorkEligibility('Must be a US citizen and be eligible for export controlled work'),'restricted');
  assert.equal(candidateWorkEligibility('Must be a Kazakh citizen'),'eligible');
  assert.equal(candidateWorkEligibility('Applicants must be authorized to work in Germany'),'unknown');
  assert.equal(candidateWorkEligibility('Visa sponsorship is available'),'eligible');
  assert.deepEqual(reviewEligibility(''),{
    citizenship:'unknown',work_authorization:'unknown',export_control:'unknown',
    security_clearance:'unknown',relocation:'unknown',
  });
  assert.deepEqual(reviewEligibility('ITAR controls apply; active Secret clearance required'),{
    citizenship:'unknown',work_authorization:'unknown',export_control:'possible_restriction',
    security_clearance:'required',relocation:'unknown',
  });
});

test('industry expansion uses a verified live public ATS board and preserves individual job URLs', async () => {
  const {employers:registry} = await import('../backend/resolver/employers.ts');
  for (const [company,provider] of [['Mozilla','Greenhouse'],['Sysdig','Lever'],['Supabase','Ashby'],['inDrive','Pinpoint']] as const) {
    const entry = registry.find(employer=>employer.name===company);
    assert(entry,`${company} missing from employer registry`);
    const ref=atsRef(entry.board!);
    assert.equal(ref?.provider,provider,company);
    assert.ok(entry.industries?.length,`${company} has no industry classification`);
  }
});

test('industry counts classify roles without copying every company industry onto each vacancy', () => {
  const result = jobIndustries({title:'HPC Software Engineer',tags:['Slurm','Distributed Systems']} as Job,
    {name:'Example',careers:'https://example.com/careers',industries:['Cloud Computing','Maritime Technology','Gaming']});
  assert.deepEqual(result,['Cloud Computing','HPC','Supercomputers & Clusters','Distributed Systems','Software Engineering']);
});

test('blocks private, mapped, and reserved DNS answers including mixed answer sets', async () => {
  for (const ip of ['127.0.0.1','10.1.0.1','169.254.169.254','100.64.0.1','0.0.0.0',
    '::ffff:127.0.0.1','fd00::1','fe80::1','2001:db8::1']) assert.equal(publicAddress(ip),false,ip);
  assert(publicAddress('8.8.8.8'));
  assert(publicAddress('2606:4700::1111'));
  await assert.rejects(resolvePublicHost('acme.com',(async () =>
    [{address:'8.8.8.8',family:4},{address:'10.0.0.1',family:4}]) as never),/non-public/);
  assert.deepEqual(await resolvePublicHost('acme.com',(async () =>
    [{address:'2606:4700::1111',family:6},{address:'8.8.8.8',family:4}]) as never),
  {address:'8.8.8.8',family:4});
});

test('follows public redirects and validates each hop before the request', async () => {
  const seen:string[] = [];
  const result=await requestPublic('https://redirect.acme.com/open',AbortSignal.timeout(250),undefined, async url => {
    seen.push(url.href);
    return url.hostname === 'redirect.acme.com'
      ? {status:302,location:original,body:''} : {status:200,body:'Job'};
  });
  assert.equal(result.url.href,original);
  assert.equal(seen.length,2);
  let hops=0;
  await assert.rejects(requestPublic(original,AbortSignal.timeout(250),undefined,async () => {
    hops++;
    return {status:302,location:'https://169.254.169.254/',body:''};
  }),/Unsafe/);
  assert.equal(hops,1);
  await assert.rejects(requestPublic(original,AbortSignal.timeout(250),undefined,
    async () => ({status:302,location:original,body:''})),/loop/);
  await assert.rejects(requestPublic(original,AbortSignal.timeout(250),(from,to) => from.origin === to.origin,
    async () => ({status:302,location:'https://other.com/job',body:''})),/allowed site/);
});

test('uses scoped robots rules with wildcard, allow override and end anchor', () => {
  const body='User-agent: *\nDisallow: /jobs/*\nAllow: /jobs/public$\nUser-agent: SomeBot\nDisallow: /';
  assert(!robotsAllows(body,'/jobs/123'));
  assert(robotsAllows(body,'/jobs/public'));
  assert(!robotsAllows(body,'/jobs/public/hidden'));
});

test('maps Greenhouse, Lever, Ashby and SmartRecruiters using their documented returned URLs', async () => {
  const uuid='17a25b21-6a3d-4d63-8b1e-fe54e33b56f9';
  const samples = [
    ['https://job-boards.greenhouse.io/acme/jobs/123','boards-api.greenhouse.io',
      {id:123,title:job.title,absolute_url:'https://job-boards.greenhouse.io/acme/jobs/123'}],
    [`https://jobs.eu.lever.co/acme/${uuid}`,'api.eu.lever.co',
      {id:uuid,text:job.title,hostedUrl:`https://jobs.eu.lever.co/acme/${uuid}`,applyUrl:`https://jobs.eu.lever.co/acme/${uuid}/apply`}],
    [`https://jobs.ashbyhq.com/acme/${uuid}`,'api.ashbyhq.com',
      {jobs:[{title:job.title,jobUrl:`https://jobs.ashbyhq.com/acme/${uuid}`,applyUrl:`https://jobs.ashbyhq.com/acme/${uuid}/application`}]}],
    ['https://jobs.smartrecruiters.com/Acme/123-senior-backend','api.smartrecruiters.com',
      {id:'123',name:job.title,jobAdUrl:'https://jobs.smartrecruiters.com/Acme/123-senior-backend'}],
  ] as const;
  for (const [url,host,body] of samples) {
    const ref=atsRef(url);
    assert(ref);
    const [entry] = await atsCandidates(ref,async requested => {
      assert.equal(new URL(requested).hostname,host);
      return body;
    });
    assert.equal(entry.original,url);
    assert.equal(entry.title,job.title);
  }
  const listed = await atsCandidates({provider:'Ashby',board:'acme'}, async () => ({jobs:[
    {title:job.title,isListed:false,jobUrl:`https://jobs.ashbyhq.com/acme/${uuid}`},
  ]}));
  assert.deepEqual(listed,[]);
});

test('rejects wrong company, location, seniority, and requisition ID', () => {
  assert(matchScore(job,candidate,false,false)>0);
  assert.equal(matchScore(job,{...candidate,company:'Other Company'},true,false),0);
  assert.equal(matchScore(job,{...candidate,location:'Berlin'},true,false),0);
  assert.equal(matchScore(job,{...candidate,title:'Junior Backend Developer'},true,false),0);
  assert.equal(matchScore({...job,reference:'REQ-123'},{...candidate,reference:'REQ-124'},true,false),0);
});

test('finds a specific official careers page via JSON-LD and verifies its Apply button', async () => {
  const employer='https://careers.acme.com/';
  const apply=original+'/apply';
  const resolved = await resolveJob({...job,employerUrl:employer},AbortSignal.timeout(1000),async input => {
    const url=new URL(input);
    if (url.pathname === '/robots.txt') return {url,status:404,body:''};
    if (url.href === employer) return {url,status:200,body:'<a href="/careers">Careers</a>'};
    if (url.pathname === '/careers') return {url,status:200,body:`<a href="${original}">${job.title}</a>`};
    if (url.href === apply) return {url,status:200,body:'Application'};
    assert.equal(url.href,original);
    return {url,status:200,body:`<script type="application/ld+json">${JSON.stringify({
      '@type':'JobPosting',title:job.title,url:original,description:job.description,
      hiringOrganization:{name:'Acme'},jobLocation:{address:{addressLocality:'Bishkek'}},
    })}</script><button data-apply-url="${apply}">Apply now</button>`};
  });
  assert.equal(resolved.original_url,original);
  assert.equal(resolved.direct_apply_url,apply);
  assert.equal(resolved.company_url,employer);
  assert.equal(resolved.resolution_status,'verified');
  assert(resolved.verified_at);
});

test('retains the aggregator on blocked pages and never treats a homepage as a vacancy', async () => {
  const employer='https://othercareers.acme.com/';
  const result=await resolveJob({...job,employerUrl:employer},AbortSignal.timeout(1000),async value => ({
    url:new URL(value),status:200,type:'text/plain',body:'User-agent: *\nDisallow: /',
  }));
  assert.equal(result.original_url,null);
  assert.equal(result.direct_apply_url,null);
  assert.equal(result.company_url,employer);
  assert.equal(result.source_url,job.url);
  assert.equal(result.resolution_status,'source_only');
});

test('loads HeadHunter vacancy and employer hints with the same documented client', async () => {
  const calls:string[]=[];
  const headers={Authorization:'Bearer fixture'};
  const result=await loadHHHints('123','77',headers,async (url,options) => {
    calls.push(url);
    assert.equal(options,headers);
    return Response.json(url.endsWith('/vacancies/123')
      ? {response_url:original,code:'REQ-123',employer:{id:'77'},description:job.description}
      : {site_url:'https://careers.acme.com/'});
  });
  assert.deepEqual(calls,['https://api.hh.ru/vacancies/123','https://api.hh.ru/employers/77']);
  assert.equal(result.applyUrl,original);
  assert.equal(result.employerUrl,'https://careers.acme.com/');
  assert.equal(result.reference,'REQ-123');
});

test('deduplicates cross-source copies and keeps distinct verified postings', () => {
  const verified:Job={...job,is_verified:true,original_url:original,verified_at:new Date().toISOString()};
  const cross:Job={...job,source:'Jobicy',id:'Jobicy:2',url:'https://jobicy.com/jobs/2'};
  const other:Job={...cross,id:'Jobicy:3',is_verified:true,original_url:original+'4'};
  const result=deduplicate([cross,verified,other]);
  assert.equal(result.length,2);
  assert.deepEqual(result.find(row => row.id === job.id)?.alternate_sources,[{source:'Jobicy',source_url:cross.url}]);
});

test('migrates the SQLite cache, persists resolutions, and rejects stale data', async () => {
  const dir=await mkdtemp(join(tmpdir(),'grid-resolver-test-'));
  const filename=join(dir,'cache.sqlite');
  const old=new DatabaseSync(filename);
  old.exec(`CREATE TABLE job_resolutions (
    id TEXT PRIMARY KEY, fingerprint TEXT NOT NULL, source_url TEXT NOT NULL, original_url TEXT,
    direct_apply_url TEXT, ats_provider TEXT, is_verified INTEGER NOT NULL, verified_at TEXT, expires_at INTEGER NOT NULL
  )`);
  old.close();
  try {
    const store=new ResolutionStore(filename);
    const result={...fallback(job),original_url:original,is_verified:true,resolution_status:'verified' as const,verified_at:new Date().toISOString()};
    store.write(job,'v1',result,10000);
    store.close();
    const reopened=new ResolutionStore(filename);
    assert.deepEqual(reopened.read(job,'v1',9000),result);
    assert.equal(reopened.read(job,'v1',10000),undefined);
    assert.equal(reopened.read(job,'v2',9000),undefined);
    reopened.close();
  } finally { await rm(dir,{recursive:true,force:true}); }
});

test('resolves an exact ATS posting and drops an apply URL redirected to another posting', async () => {
  const uuid='17a25b21-6a3d-4d63-8b1e-fe54e33b56f9';
  const page=`https://jobs.ashbyhq.com/acme/${uuid}`;
  const apply=page+'/application';
  const other='https://jobs.ashbyhq.com/acme/27a25b21-6a3d-4d63-8b1e-fe54e33b56f9/application';
  const read: Parameters<typeof resolveJob>[2] = async input => {
    if (input === apply) return {url:new URL(other),status:200,body:''};
    assert.equal(input,'https://api.ashbyhq.com/posting-api/job-board/acme');
    return {url:new URL(input),status:200,body:JSON.stringify({jobs:[
      {title:job.title,location:job.location,descriptionPlain:job.description,jobUrl:page,applyUrl:apply},
    ]})};
  };
  const result=await resolveJob({...job,applyUrl:page},AbortSignal.timeout(1000),read);
  assert.equal(result.original_url,page);
  assert.equal(result.direct_apply_url,null);
  assert.equal(result.ats_provider,'Ashby');
  assert.equal(result.is_verified,true);
});

test('accepts a matching official HTML opening with an explicit apply link', async () => {
  const employer='https://htmlcareers.acme.com/';
  const position=employer+'jobs/123';
  const apply=position+'/apply';
  const resolved=await resolveJob({...job,employerUrl:employer},AbortSignal.timeout(1000),async input => {
    const url=new URL(input);
    if (url.pathname === '/robots.txt') return {url,status:404,body:''};
    if (input === employer) return {url,status:200,body:`<a href="${position}">${job.title}</a>`};
    if (input === position) return {url,status:200,body:`<h1>${job.title}</h1><a href="${apply}">Apply</a>`};
    assert.equal(input,apply);
    return {url,status:200,body:''};
  });
  assert.equal(resolved.original_url,position);
  assert.equal(resolved.direct_apply_url,apply);
});


test('public catalog only admits verified links to an employer or ATS', () => {
  assert.equal(verifiedJobURL({...job,...fallback(job)}),null);
  const verified: Job={...job,...fallback(job),is_verified:true,resolution_status:'verified',
    verified_at:new Date().toISOString(),original_url:original,direct_apply_url:original+'/apply'};
  assert.equal(verifiedJobURL(verified)?.href,original+'/apply');
  assert.equal(verifiedJobURL({...verified,direct_apply_url:'https://jobicy.com/jobs/123'})?.href,original);
  assert.equal(verifiedJobURL({...verified,direct_apply_url:null,original_url:job.url}),null);
});

test('SmartRecruiters uses the URL from active posting details and skips on-site summaries', async () => {
  const ref = atsRef('https://jobs.smartrecruiters.com/Acme')!;
  const postingUrl = 'https://jobs.smartrecruiters.com/Acme/123-software-engineer';
  const endpoints: string[] = [];
  const candidates = await atsCandidates(ref,async endpoint => {
    endpoints.push(endpoint);
    if (endpoint.endsWith('?limit=100')) return {content:[
      {id:'123',location:{remote:true}},{id:'124',location:{remote:true}},{id:'125',location:{remote:false}},
    ]};
    if (endpoint.endsWith('/123')) return {
      id:'123',postingUrl,name:'Software Engineer',active:true,visibility:'PUBLIC',location:{remote:true},
    };
    if (endpoint.endsWith('/124')) return {id:'124',active:false,postingUrl};
    throw new Error('Unexpected detail request');
  },{remoteOnly:true});
  assert.deepEqual(candidates.map(entry => entry.original),[postingUrl]);
  assert.equal(endpoints.length,3);
});

test('Hire.kg capture tracks publisher evidence independently of external destinations', async () => {
  const {classifyHirePosting,discoverCareerLinks} = await import('../backend/resolver/discovery.ts');
  const url = 'https://hire.kg/ru/vakansiya-example-1';
  const data = {'@type':'JobPosting',url,hiringOrganization:{name:'Acme',
    url:'https://hire.kg/ru/kompaniya-acme-2',sameAs:['https://acme.com','https://www.instagram.com/acme']}};
  const capture = (value:object) => `<script type="application/ld+json">${JSON.stringify(value)}</script>`;
  const only = classifyHirePosting(capture(data),url)!;
  assert.equal(only.publisherEvidence,'company_profile');
  assert.equal(only.destination,'hire_only');
  assert.deepEqual(only.websites,['https://acme.com/']);
  assert.equal(classifyHirePosting(capture({...data,applyUrl:'https://jobs.lever.co/acme'}),url)?.destination,'external_candidate');
  assert.equal(classifyHirePosting(capture(data),'https://unrelated.com/ru/vakansiya-example-1'),undefined);
  assert.deepEqual(discoverCareerLinks('<a href="/careers">Jobs</a><a href="https://jobs.lever.co/acme">Apply</a>',
    new URL('https://acme.com')),{careers:['https://acme.com/careers'],ats:['https://jobs.lever.co/acme']});
});

test('local career adapters accept job-specific pages and preserve geographic priority', async () => {
  const {careerURLs,publishedCareerJob} = await import('../backend/resolver/careers.ts');
  const {localJobPriority} = await import('../shared/types.ts');
  const source = {name:'O!',careers:'https://o.kg/ru/o-kompanii/job/professional/',adapter:'telecom' as const};
  const url = new URL('engineer',source.careers);
  assert.deepEqual(careerURLs(source,`<a href="${url.href}">Job</a><a href="/">Home</a>`,new URL(source.careers)),[url.href]);
  assert.equal(publishedCareerJob(source,'<h1>Главная</h1>',url),undefined);
  assert.equal(publishedCareerJob(source,'<span class="detail-page__title">Инженер опорной сети</span><div class="cv-form-wrapper">Прикрепить резюме</div>',url)?.title,'Инженер опорной сети');
  assert.ok(localJobPriority({location:'Bishkek'}) > localJobPriority({location:'Remote, Worldwide'}));
  assert.equal(localJobPriority({location:'Remote, United States'}),0);
});

test('experience levels use explicit labels and support mixed levels', async () => {
  const {jobExperience} = await import('../shared/types.ts');
  assert.deepEqual(jobExperience({title:'Junior+/Middle Backend Developer',tags:[]}),['Junior','Middle']);
  assert.deepEqual(jobExperience({title:'Стажёр-разработчик',tags:[]}),['Internship']);
  assert.deepEqual(jobExperience({title:'Lead/Senior Data Engineer',tags:[]}),['Senior','Lead']);
  assert.deepEqual(jobExperience({title:'Backend Engineer',tags:[]}),[]);
});

test('Kyrgyzstan availability distinguishes explicit geography, restrictions and missing evidence', async () => {
  const {kyrgyzstanEligibility} = await import('../shared/types.ts');
  assert.equal(kyrgyzstanEligibility('Remote Worldwide'),'eligible');
  assert.equal(kyrgyzstanEligibility('Remote Worldwide','Candidates must be based in Canada.'),'restricted');
  assert.equal(kyrgyzstanEligibility('Remote US Only'),'restricted');
  assert.equal(kyrgyzstanEligibility('Remote EU Only'),'restricted');
  assert.equal(kyrgyzstanEligibility('Remote anywhere in Germany'),'restricted');
  assert.equal(kyrgyzstanEligibility('Remote'),'unknown');
  assert.equal(kyrgyzstanEligibility('Remote: Central Asia'),'eligible');
  assert.equal(kyrgyzstanEligibility('Remote: Kyrgyzstan'),'eligible');
  assert.equal(kyrgyzstanEligibility('Bishkek'),'eligible');
  assert.equal(kyrgyzstanEligibility('Remote Worldwide','This position is not available in Kyrgyzstan.'),'restricted');
});

test('Pinpoint public API accepts active posting URLs for the configured tenant', async () => {
  const board = atsRef('https://example.pinpointhq.com/')!;
  const url = 'https://example.pinpointhq.com/en/postings/4779ae60-6a87-4768-bfda-823c8f11d410';
  const item = {title:'Middle QA Engineer',url,location:{name:'Kazakhstan'},workplace_type:'hybrid'};
  const result = await atsCandidates(board,async endpoint => {
    assert.equal(endpoint,'https://example.pinpointhq.com/postings.json');
    return {data:[item,{...item,deadline_at:'2000-01-01'}, {...item,url:url.replace('//example.','//other.')}]};
  });
  assert.equal(result.length,1);
  assert.equal(result[0].original,url);
  assert.equal(result[0].location,'Kazakhstan');
  assert.equal(result[0].remote,false);
});

test('location filters cover multiple regions and city-only listings without guessing a remote country', () => {
  const places = locationFilters('London, UK | San Francisco, CA', 'United Kingdom');
  assert.deepEqual(places.countries, new Set(['United Kingdom','United States']));
  assert.deepEqual(places.regions, new Set(['Europe','North America']));
  assert.deepEqual(locationFilters('Remote · North America','Global').countries, new Set());
  assert.deepEqual(locationFilters('','Kazakhstan').regions, new Set(['Asia']));
  assert.deepEqual(locationFilters('Remote','Global').regions, new Set(['Global']));
});
