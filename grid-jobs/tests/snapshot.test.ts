import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { IncomingMessage, ServerResponse } from 'node:http';
import jobsHandler from '../backend/jobs-handler.ts';

test('Vercel API reads a saved snapshot and does not crawl employer feeds per request',async()=>{
  const oldVercel=process.env.VERCEL;
  const oldURL=process.env.GRIDJOBS_SNAPSHOT_URL;
  const oldFetch=globalThis.fetch;
  process.env.VERCEL='1';
  process.env.GRIDJOBS_SNAPSHOT_URL='https://raw.githubusercontent.com/Doosi41/hh_parser/gridjobs-data/grid-jobs/backend/data/catalog.snapshot.json';
  const listing='https://jobs.lever.co/acme/123';
  const validJob={id:'test:1',source:'Employer',title:'Software Engineer',company:'Acme',location:'Remote, Worldwide',tags:[],salary:'',date:'',url:listing,source_url:listing,original_url:listing,direct_apply_url:null,ats_provider:'Lever',resolution_status:'verified',is_verified:true,verified_at:new Date().toISOString()};
  const payload={generated_at:new Date().toISOString(),catalogs:{industry:{jobs:[validJob],sources:[{name:'Acme',status:'live'}]}}};
  let reads=0;
  globalThis.fetch=async input=>{
    reads++;
    assert.equal(new URL(String(input)).hostname,'raw.githubusercontent.com');
    return Response.json(payload);
  };
  try {
    const result=await new Promise<{status:number;body:Record<string,unknown>}>((resolve,reject)=>{
      const req={url:'/api/jobs?catalog=industry'} as IncomingMessage;
      const res={status:0,writeHead(this:{status:number},status:number){this.status=status;return this;},end(this:{status:number},body:string){resolve({status:this.status,body:JSON.parse(body)});}} as unknown as ServerResponse & {status:number};
      void jobsHandler(req,res).catch(reject);
    });
    assert.equal(result.status,200);
    assert.equal((result.body.jobs as unknown[]).length,1);
    assert.equal(result.body.snapshot_status,'fresh');
    assert.equal(reads,1);
  } finally {
    globalThis.fetch=oldFetch;
    if(oldVercel===undefined) delete process.env.VERCEL; else process.env.VERCEL=oldVercel;
    if(oldURL===undefined) delete process.env.GRIDJOBS_SNAPSHOT_URL; else process.env.GRIDJOBS_SNAPSHOT_URL=oldURL;
  }
});

test('local API serves the bundled HH catalog without falling back to other regional employers',async()=>{
  const oldVercel=process.env.VERCEL;
  const oldLive=process.env.GRIDJOBS_LIVE_LOCAL;
  const oldFetch=globalThis.fetch;
  delete process.env.VERCEL;
  delete process.env.GRIDJOBS_LIVE_LOCAL;
  let requests=0;
  globalThis.fetch=async()=>{requests++;throw new Error('unexpected network request');};
  try {
    const result=await new Promise<{status:number;body:Record<string,unknown>}>((resolve,reject)=>{
      const req={url:'/api/jobs?catalog=regional'} as IncomingMessage;
      const res={status:0,writeHead(this:{status:number},status:number){this.status=status;return this;},end(this:{status:number},body:string){resolve({status:this.status,body:JSON.parse(body)});}} as unknown as ServerResponse & {status:number};
      void jobsHandler(req,res).catch(reject);
    });
    assert.equal(result.status,503);
    assert.deepEqual(result.body.jobs,[]);
    assert.equal((result.body.sources as {name:string}[])[0]?.name,'HeadHunter');
    const age=Date.now()-Date.parse(String(result.body.snapshot_generated_at));
    assert.equal(result.body.snapshot_status,age<=30*60*60_000?'fresh':'stale');
    assert.equal(requests,0);
  } finally {
    globalThis.fetch=oldFetch;
    if(oldVercel===undefined) delete process.env.VERCEL; else process.env.VERCEL=oldVercel;
    if(oldLive===undefined) delete process.env.GRIDJOBS_LIVE_LOCAL; else process.env.GRIDJOBS_LIVE_LOCAL=oldLive;
  }
});

test('authenticated Vercel HH route attempts OAuth and reports the upstream error when the snapshot has no backup',async t=>{
  const previous={...process.env};
  process.env.VERCEL='1';
  delete process.env.HH_ACCESS_TOKEN;
  process.env.HH_CLIENT_ID='test-client';
  process.env.HH_CLIENT_SECRET='test-secret';
  t.after(()=>{process.env=previous;});
  let oauthRequests=0;
  t.mock.method(globalThis,'fetch',async (input:string)=>{
    if(new URL(input).origin==='https://api.hh.ru') {
      oauthRequests++;
      return new Response(null,{status:401});
    }
    return new Response(null,{status:404});
  });
  let status=0;
  let payload='';
  const res={writeHead(code:number){status=code;},end(body:string){payload=body;}} as unknown as ServerResponse;
  await jobsHandler({url:'/api/jobs?catalog=regional'} as IncomingMessage,res);
  assert.equal(oauthRequests,1);
  assert.equal(status,503);
  assert.match(JSON.parse(payload).sources[0].reason,/token endpoint returned HTTP 401/);
});
