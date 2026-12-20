import assert from 'node:assert/strict';
import { test } from 'node:test';
import { jobsCacheKey, readJobsCache, staleResponseBody, writeJobsCache } from '../backend/response-cache.ts';

test('job cache keys separate catalog, HH country and details',()=>{
  assert.notEqual(jobsCacheKey(new URL('http://localhost/api/jobs')),jobsCacheKey(new URL('http://localhost/api/jobs?catalog=industry')));
  assert.notEqual(jobsCacheKey(new URL('http://localhost/api/jobs?catalog=kg')),jobsCacheKey(new URL('http://localhost/api/jobs?catalog=kz')));
  assert.notEqual(jobsCacheKey(new URL('http://localhost/api/jobs?catalog=industry&detail=1')),jobsCacheKey(new URL('http://localhost/api/jobs?catalog=industry&detail=2')));
});

test('Redis cache keeps successful responses fresh and available for stale fallback',async()=>{
  const previousURL=process.env.UPSTASH_REDIS_REST_URL;
  const previousToken=process.env.UPSTASH_REDIS_REST_TOKEN;
  const previousFetch=globalThis.fetch;
  process.env.UPSTASH_REDIS_REST_URL='https://redis.test';
  process.env.UPSTASH_REDIS_REST_TOKEN='test-token';
  const values=new Map<string,string>();
  const commands:string[][]=[];
  globalThis.fetch=async (_input,init)=>{
    const command=JSON.parse(String(init?.body)) as string[];
    commands.push(command);
    if(command[0]==='GET')return Response.json({result:values.get(command[1]!)??null});
    if(command[0]==='SET'){
      values.set(command[1]!,command[2]!);
      return Response.json({result:'OK'});
    }
    throw new Error('Unexpected Redis command');
  };
  try{
    const key='gridjobs:api:v1:test:feed';
    const entry={status:200 as const,contentType:'application/json',cacheControl:'public',body:'{"sources":[{"status":"live"}]}',storedAt:Date.now()};
    await writeJobsCache(key,entry);
    assert.deepEqual(commands[0],['SET',key,JSON.stringify(entry),'EX','86400']);
    const fresh=await readJobsCache(key);
    assert.equal(fresh?.stale,false);
    values.set(key,JSON.stringify({...entry,storedAt:Date.now()-6*60_000}));
    const stale=await readJobsCache(key);
    assert.equal(stale?.stale,true);
    assert.deepEqual(JSON.parse(staleResponseBody(stale!.entry)).sources,[{
      status:'cached',
      reason:'Using the last successful cached response',
    }]);
  }finally{
    globalThis.fetch=previousFetch;
    if(previousURL===undefined)delete process.env.UPSTASH_REDIS_REST_URL;else process.env.UPSTASH_REDIS_REST_URL=previousURL;
    if(previousToken===undefined)delete process.env.UPSTASH_REDIS_REST_TOKEN;else process.env.UPSTASH_REDIS_REST_TOKEN=previousToken;
  }
});
