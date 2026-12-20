import type { IncomingMessage, ServerResponse } from 'node:http';
import { getSourceDirectory } from './source-directory.ts';

export default function sources(_req:IncomingMessage,res:ServerResponse) {
  const body=JSON.stringify({groups:getSourceDirectory()});
  res.writeHead(200,{
    'Content-Type':'application/json; charset=utf-8',
    'Cache-Control':'public, max-age=300, s-maxage=3600',
  });
  res.end(body);
}
