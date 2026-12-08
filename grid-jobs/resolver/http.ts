import { lookup } from 'node:dns/promises';
import { request } from 'node:https';
import { isIP } from 'node:net';
import { addAbortListener } from 'node:events';
import ipaddr from 'ipaddr.js';

const MAX_BYTES = 2_500_000;
const agent = 'GridJobsResolver/1.0';
const nextRequest = new Map<string,number>();
const blockedUntil = new Map<string,number>();

export function publicAddress(address: string): boolean {
  try {
    const parsed = ipaddr.parse(address);
    if (parsed.kind() === 'ipv4') return parsed.range() === 'unicast';
    const v6 = parsed as ipaddr.IPv6;
    return v6.match(ipaddr.IPv6.parse('2000::'),3) && v6.range() === 'unicast';
  } catch { return false; }
}

export function publicURL(value: string): URL {
  const url = new URL(value);
  const host = url.hostname.replace(/^\[|\]$/g,'').replace(/\.$/,'');
  if (url.protocol !== 'https:' || url.username || url.password || url.port || url.href.length > 2048 ||
      !host.includes('.') || url.hostname.endsWith('.') || isIP(host) ||
      /(?:^|\.)(?:localhost|local|internal|onion|test|invalid|example|home|lan)$/i.test(host)) {
    throw new Error('Unsafe job URL');
  }
  url.hash = '';
  return url;
}

export async function resolvePublicHost(hostname: string, dns = lookup) {
  const addresses = await dns(hostname,{all:true,verbatim:true});
  if (!addresses.length || addresses.some(({address}) => !publicAddress(address))) {
    throw new Error('Target resolved to a non-public address');
  }
  return addresses.find(item => item.family === 4) ?? addresses[0];
}

type Hop = { status: number; location?: string; type?: string; body: string };
type Transport = (url: URL, signal: AbortSignal) => Promise<Hop>;

async function rateLimit(host: string, signal: AbortSignal) {
  const now = Date.now();
  if ((blockedUntil.get(host) ?? 0) > now) throw new Error('Upstream rate limited');
  if (nextRequest.size > 512) for (const [key,until] of nextRequest) if (until <= now) nextRequest.delete(key);
  if (blockedUntil.size > 512) for (const [key,until] of blockedUntil) if (until <= now) blockedUntil.delete(key);
  const at = Math.max(now, nextRequest.get(host) ?? now);
  if (at - now > 1500) throw new Error('Host request budget exceeded');
  nextRequest.set(host,at+180);
  if (at > now) await new Promise<void>((resolve,reject) => {
    const abort = () => { clearTimeout(timer); reject(signal.reason); };
    const timer = setTimeout(() => { signal.removeEventListener('abort',abort); resolve(); },at-now);
    signal.addEventListener('abort',abort,{once:true});
    if (signal.aborted) abort();
  });
  signal.throwIfAborted();
}

async function fetchHop(url:URL,signal:AbortSignal,method = 'GET'): Promise<Hop> {
  await rateLimit(url.hostname,signal);
  let subscription: ReturnType<typeof addAbortListener> | undefined;
  const abort = new Promise<never>((_resolve,reject) => {
    subscription = addAbortListener(signal,() => reject(signal.reason));
  });
  const pinned = await Promise.race([resolvePublicHost(url.hostname),abort])
    .finally(() => subscription?.[Symbol.dispose]());
  signal.throwIfAborted();
  return new Promise((resolve,reject) => {
    const req = request(url,{
      signal, agent:false, family:pinned.family, method,
      lookup: (_host,_opts,done) => done(null,pinned.address,pinned.family),
      headers:{'User-Agent':agent, Accept:'text/html, application/json, application/xml, text/plain', 'Accept-Encoding':'identity'},
    }, res => {
      const status = res.statusCode ?? 500;
      const { location, 'content-type':type, 'retry-after':retry } = res.headers;
      if (status === 429 || status === 503 && retry) {
        const delay = retry && /^\d+$/.test(retry) ? Number(retry)*1000 : Date.parse(retry ?? '')-Date.now();
        blockedUntil.set(url.hostname,Date.now()+Math.max(60_000,delay || 0));
      }
      res.on('error',reject);
      if (method === 'HEAD' || status < 200 || status >= 300 || !type || !/^(?:text\/(?:html|plain)|application\/(?:json|ld\+json|xhtml\+xml|rss\+xml|atom\+xml|vnd\.oracle\.adf\.resourcecollection\+json|xml)|text\/xml)\b/i.test(type)) {
        res.destroy();
        resolve({status,location,type,body:''});
        return;
      }
      let size = 0;
      const chunks: Buffer[] = [];
      res.on('data',(chunk: Buffer) => {
        size += chunk.length;
        if (size > MAX_BYTES) req.destroy(new Error('Response too large'));
        else chunks.push(chunk);
      });
      res.on('end',() => resolve({status,location,type,body:Buffer.concat(chunks).toString('utf8')}));
    });
    req.on('error',reject);
    req.end();
  });
};

export async function requestPublic(value: string, signal: AbortSignal,
    redirectAllowed: (from:URL,to:URL) => boolean = () => true, transport: Transport = fetchHop) {
  let url = publicURL(value);
  const visited = new Set<string>();
  for (let hop = 0; hop <= 4; hop++) {
    signal.throwIfAborted();
    if (visited.has(url.href)) throw new Error('Redirect loop');
    visited.add(url.href);
    const result = await transport(url,signal);
    if ([301,302,303,307,308].includes(result.status) && result.location) {
      const next = publicURL(new URL(result.location,url).href);
      if (!redirectAllowed(url,next)) throw new Error('Redirect leaves the allowed site');
      url = next;
      continue;
    }
    return {...result,url};
  }
  throw new Error('Redirect limit exceeded');
}

export function headPublic(value:string,signal:AbortSignal,allow?: (from:URL,to:URL)=>boolean) {
  return requestPublic(value,signal,allow,(url,abort) => fetchHop(url,abort,'HEAD'));
}
