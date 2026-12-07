import type { IncomingMessage, ServerResponse } from 'node:http';
import { getFeed } from '../job-feed.ts';

export default async function jobs(_req: IncomingMessage, res: ServerResponse) {
  const feed = await getFeed();
  const unavailable = feed.sources.every(entry => entry.status === 'unavailable');
  res.writeHead(unavailable ? 503 : 200, {'Content-Type': 'application/json; charset=utf-8'});
  res.end(JSON.stringify(feed));
}
