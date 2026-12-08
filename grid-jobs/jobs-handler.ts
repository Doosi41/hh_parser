import type { IncomingMessage, ServerResponse } from 'node:http';
import { verifiedJobURL } from './types.ts';
import { getRegionalFeed } from './regional-feed.ts';
import { getIndustryFeed } from './industry-feed.ts';
import { getFeed } from './job-feed.ts';

export default async function jobs(req: IncomingMessage, res: ServerResponse) {
  try {
    const catalog = new URL(req.url ?? '/', 'http://localhost').searchParams.get('catalog');
    const feed = await (catalog === 'regional' ? getRegionalFeed() :
      catalog === 'industry' ? getIndustryFeed() : getFeed());
    const unavailable = feed.sources.every(entry => entry.status !== 'live' && entry.status !== 'cached');
    res.writeHead(unavailable ? 503 : 200, {'Content-Type': 'application/json; charset=utf-8'});
    res.end(JSON.stringify({...feed,jobs:feed.jobs.filter(verifiedJobURL)}));
  } catch (error) {
    console.error('Grid Jobs feed failed',error instanceof Error ? error.name : 'Unknown error');
    res.writeHead(503, {'Content-Type': 'application/json; charset=utf-8'});
    res.end(JSON.stringify({jobs:[],sources:[]}));
  }
}
