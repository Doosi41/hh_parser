import { readFile } from 'node:fs/promises';
import type { Feed } from '../shared/types.ts';

export type CatalogName = 'industry'|'regional'|'racing';
export interface CatalogSnapshot {
  generated_at:string;
  catalogs:Partial<Record<CatalogName,Feed>>;
}

const DEFAULT_SNAPSHOT_URL='https://raw.githubusercontent.com/Doosi41/hh_parser/gridjobs-data/grid-jobs/backend/data/catalog.snapshot.json';
const MAX_SNAPSHOT_BYTES=8_000_000;
let cache:{snapshot:CatalogSnapshot;until:number}|undefined;
let pending:Promise<CatalogSnapshot>|undefined;

function validateSnapshot(value:unknown):CatalogSnapshot {
  if (!value || typeof value!=='object') throw new Error('Invalid catalog snapshot');
  const snapshot=value as Partial<CatalogSnapshot>;
  if (typeof snapshot.generated_at!=='string' || !snapshot.catalogs || typeof snapshot.catalogs!=='object') {
    throw new Error('Invalid catalog snapshot metadata');
  }
  for (const feed of Object.values(snapshot.catalogs)) {
    if (!feed || !Array.isArray(feed.jobs) || !Array.isArray(feed.sources)) throw new Error('Invalid catalog snapshot feed');
  }
  return snapshot as CatalogSnapshot;
}

async function bundledSnapshot():Promise<CatalogSnapshot> {
  const response=await readFile(new URL('./data/catalog.snapshot.json',import.meta.url));
  if (response.byteLength>MAX_SNAPSHOT_BYTES) throw new Error('Bundled snapshot exceeds size limit');
  return validateSnapshot(JSON.parse(response.toString('utf8')));
}

export function readBundledCatalogSnapshot():Promise<CatalogSnapshot> {
  return bundledSnapshot();
}

async function remoteSnapshot():Promise<CatalogSnapshot> {
  const configured=process.env.GRIDJOBS_SNAPSHOT_URL;
  const url=new URL(configured || DEFAULT_SNAPSHOT_URL);
  if (url.protocol!=='https:' || url.hostname!=='raw.githubusercontent.com' || url.username || url.password || url.port) {
    throw new Error('Snapshot URL must use the public raw.githubusercontent.com host');
  }
  const response=await fetch(url,{headers:{accept:'application/json'},signal:AbortSignal.timeout(5000)});
  if (!response.ok) throw new Error(`Snapshot fetch returned HTTP ${response.status}`);
  const reader=response.body?.getReader();
  if (!reader) throw new Error('Snapshot response has no readable body');
  const chunks:Uint8Array[]=[];
  let total=0;
  try {
    while (true) {
      const {done,value}=await reader.read();
      if (done) break;
      total+=value.byteLength;
      if (total>MAX_SNAPSHOT_BYTES) {
        await reader.cancel();
        throw new Error('Remote snapshot exceeds size limit');
      }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const body=new Uint8Array(total);
  let offset=0;
  for (const chunk of chunks) { body.set(chunk,offset); offset+=chunk.byteLength; }
  return validateSnapshot(JSON.parse(new TextDecoder().decode(body)));
}

export function readCatalogSnapshot():Promise<CatalogSnapshot> {
  if (cache && cache.until>Date.now()) return Promise.resolve(cache.snapshot);
  pending ??= (async()=>{
    let snapshot:CatalogSnapshot;
    try { snapshot=await remoteSnapshot(); }
    catch (remoteError) {
      try { snapshot=await bundledSnapshot(); }
      catch { throw remoteError; }
    }
    cache={snapshot,until:Date.now()+60_000};
    return snapshot;
  })().finally(()=>{pending=undefined;});
  return pending;
}

export function snapshotFeed(snapshot:CatalogSnapshot,catalog:CatalogName):Feed {
  const feed=snapshot.catalogs[catalog];
  if (!feed) throw new Error(`Snapshot has no ${catalog} catalog`);
  return feed;
}
