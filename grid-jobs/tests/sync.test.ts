import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {once} from 'node:events';
import type {AddressInfo} from 'node:net';
import {randomUUID} from 'node:crypto';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import jobs from '../backend/jobs-handler.ts';

test('private workspace rejects unauthorized requests and restores a large UTF-8 backup',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'grid-sync-'));
  const prev=process.cwd();
  const before={...process.env};
  const secret=randomUUID();
  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.VERCEL;
  delete process.env.TELEGRAM_BOT_TOKEN;
  delete process.env.CRON_SECRET;
  process.env.GRIDJOBS_SYNC_TOKEN=secret;
  process.chdir(dir);
  const server=createServer(jobs).listen(0,'127.0.0.1');
  try{
    await once(server,'listening');
    const url='http://127.0.0.1:'+(server.address() as AddressInfo).port+'/api/jobs?workspace=';
    const headers={authorization:'Bearer '+secret,'content-type':'application/json'};
    assert.equal((await fetch(url+'download')).status,401);
    const backup={'grid-note:test':'Résumé · заметки '.repeat(8000)};
    const response=await fetch(url+'upload',{method:'POST',headers,body:JSON.stringify(backup)});
    assert.equal(response.status,200);
    assert.deepEqual(await (await fetch(url+'download',{headers})).json(),backup);
    const alerts=await fetch(url+'alerts',{method:'POST',headers,body:JSON.stringify({filters:[],following:['Example'],blocked:[],seen:[]})});
    assert.equal(alerts.status,503);
    assert.equal((await fetch(url+'cron',{headers})).status,503);
  }finally{
    server.close();process.chdir(prev);
    delete process.env.GRIDJOBS_SYNC_TOKEN;Object.assign(process.env,before);
    await rm(dir,{recursive:true,force:true});
  }
});
