import type { IncomingMessage, ServerResponse } from 'node:http';
import { verifiedJobURL } from './types.ts';
import { getFeed } from './job-feed.ts';

export default async function jobs(_req: IncomingMessage, res: ServerResponse) {
  try {
    const feed = await getFeed();
    const unavailable = feed.sources.every(entry => entry.status === 'unavailable' || entry.status === 'research_only');
    res.writeHead(unavailable ? 503 : 200, {'Content-Type': 'application/json; charset=utf-8'});
    res.end(JSON.stringify({...feed,jobs:feed.jobs.filter(verifiedJobURL)}));
  } catch (error) {
    console.error('Grid Jobs feed failed',error instanceof Error ? error.name : 'Unknown error');
    res.writeHead(503, {'Content-Type': 'application/json; charset=utf-8'});
    res.end(JSON.stringify({jobs:[],sources:[]}));
  }
}
