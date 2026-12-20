import type {IncomingMessage,ServerResponse} from 'node:http';
import {readFile,writeFile,mkdir,rename} from 'node:fs/promises';
import {randomUUID,timingSafeEqual} from 'node:crypto';
import {readBundledCatalogSnapshot,readCatalogSnapshot,type CatalogSnapshot} from './catalog-snapshot.ts';
import {verifiedJobURL,listingURL,matchesSearch,type JobSearch} from '../shared/types.ts';

interface Rules {
  filters:JobSearch[];following:string[];blocked:string[];seen:string[];
}
type Subscriptions=Rules & {known:string[]};
const folder='.grid-private';
async function storage(key:'backup'|'alerts',value?:unknown) {
  const remote=process.env.UPSTASH_REDIS_REST_URL;
  const token=process.env.UPSTASH_REDIS_REST_TOKEN;
  if(remote && token && remote.startsWith('https://')){
    const name='gridjobs:v1:'+key;
    const r=await fetch(remote,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
      body:JSON.stringify(value===undefined?['GET',name]:['SET',name,JSON.stringify(value)])});
    if(!r.ok)throw Error();
    const {result,error}=await r.json();
    if(error)throw Error();
    return value===undefined && result ? JSON.parse(result):null;
  }
  if(process.env.VERCEL)throw Error('Private storage not configured');
  const file=folder+'/'+key+'.json';
  if(value===undefined){
    try{return JSON.parse(await readFile(file,'utf8'));}catch(e){if((e as NodeJS.ErrnoException).code==='ENOENT')return null;throw e;}
  }
  await mkdir(folder,{recursive:true,mode:0o700});
  const temp=file+'.'+randomUUID();
  await writeFile(temp,JSON.stringify(value),{mode:0o600});await rename(temp,file);
}
function catalog(){return process.env.VERCEL?readCatalogSnapshot():readBundledCatalogSnapshot();}
export function alertMatches(snapshot:CatalogSnapshot,rules:Rules){
  const found=new Map<string,{title:string;url:string}>();
  const excluded=new Set(rules.blocked);
  const seen=new Set(rules.seen);
  for(const feed of Object.values(snapshot.catalogs))for(const j of feed?.jobs??[]){
    if(excluded.has(j.company))continue;
    if(!rules.following.includes(j.company)&&!rules.filters.some(s=>(!s.unseen||!seen.has(j.id))&&matchesSearch(j,s)))continue;
    const url=verifiedJobURL(j)??(j.source==='HeadHunter'?listingURL(j.source,j.url):null);
    if(url)found.set(j.id,{title:j.company+' · '+j.title+' · '+j.location,url:url.href});
  }
  return found;
}
const telegramReady=()=>Boolean(process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID);
export async function sendAlerts(){
  if(!telegramReady())return 0;
  const rules:Subscriptions|null=await storage('alerts');
  if(!rules || (!rules.filters.length&&!rules.following.length))return 0;
  const known=new Set(rules.known);
  let sent=0;
  for(const [id,item] of alertMatches(await catalog(),rules)){
    if(known.has(id))continue;
    const url='https://api.telegram.org/bot'+process.env.TELEGRAM_BOT_TOKEN+'/sendMessage';
    const res=await fetch(url,{method:'POST',signal:AbortSignal.timeout(8000),headers:{'content-type':'application/json'},
      body:JSON.stringify({chat_id:process.env.TELEGRAM_CHAT_ID,text:item.title+'\n'+item.url,disable_web_page_preview:true})});
    if(!res.ok)throw Error('Telegram delivery unavailable');
    known.add(id);await storage('alerts',{...rules,known:[...known].slice(-20000)});
    if(++sent>=10)break;
    await new Promise(resolve=>setTimeout(resolve,1100));
  }
  return sent;
}
export async function workspace(req:IncomingMessage,res:ServerResponse,action:string) {
  const reply=(status:number,data:unknown={})=>{
    res.writeHead(status,{'content-type':'application/json','cache-control':'no-store'});res.end(JSON.stringify(data));
  };
  const key=process.env[action==='cron'?'CRON_SECRET':'GRIDJOBS_SYNC_TOKEN'];
  if(!key || key.length<24)return reply(503);
  const expected=Buffer.from('Bearer '+key);
  const auth=Buffer.from(req.headers.authorization??'');
  if(auth.length!==expected.length||!timingSafeEqual(auth,expected))return reply(401);
  try{
    if(action==='cron' && req.method==='GET')return reply(200,{sent:await sendAlerts()});
    if(action==='download' && req.method==='GET')return reply(200,await storage('backup'));
    if(req.method!=='POST')return reply(405);
    const chunks:Buffer[]=[];
    let size=0;
    for await (const chunk of req){
      size+=chunk.length;
      if(size>3000000)return reply(413);
      chunks.push(Buffer.from(chunk));
    }
    const body=JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if(action==='upload' && body && Object.values(body).every(v=>typeof v==='string'))await storage('backup',body);
    else if(action==='alerts'){
      if(![body.filters,body.following,body.blocked,body.seen].every(Array.isArray))return reply(400);
      if((body.filters.length||body.following.length)&&!telegramReady())return reply(503);
      await storage('alerts',{...body,known:[...alertMatches(await catalog(),body).keys()]});
    }else return reply(400);
    return reply(200);
  }catch{return reply(503);}
}
