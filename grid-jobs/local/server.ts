import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import jobs from '../jobs-handler.ts';
import { racingTeamIcons } from '../types.ts';

const files = new Map([
  ['/',['dist/index.html','text/html; charset=utf-8']],
  ['/customize',['dist/customize.html','text/html; charset=utf-8']],
  ['/customize.html',['dist/customize.html','text/html; charset=utf-8']],
  ['/style.css',['dist/style.css','text/css; charset=utf-8']],
  ['/types.js',['dist/types.js','text/javascript; charset=utf-8']],
  ['/browser.js',['dist/browser.js','text/javascript; charset=utf-8']],
  ['/customize.js',['dist/customize.js','text/javascript; charset=utf-8']],
  ['/themes/registry.js',['dist/themes/registry.js','text/javascript; charset=utf-8']],
  ['/customization/defaults.js',['dist/customization/defaults.js','text/javascript; charset=utf-8']],
  ['/customization/storage.js',['dist/customization/storage.js','text/javascript; charset=utf-8']],
  ['/customization/validation.js',['dist/customization/validation.js','text/javascript; charset=utf-8']],
  ['/customization/preview.js',['dist/customization/preview.js','text/javascript; charset=utf-8']],
  ['/flag-kz.svg',['dist/flag-kz.svg','image/svg+xml']],
  ['/flag-kg.svg',['dist/flag-kg.svg','image/svg+xml']],
  ['/hh-skyline.png',['dist/hh-skyline.png','image/png']],
  ['/motorsport-start.png',['dist/motorsport-start.png','image/png']],
  ['/hero.webp',['dist/hero.webp','image/webp']],
]);

for (const icon of Object.values(racingTeamIcons)) {
  files.set('/team-icons/'+icon,['dist/team-icons/'+icon,icon.endsWith('.png') ? 'image/png' : 'image/x-icon']);
}

for (const photo of ['red-bull.jpg','ferrari.jpg','mercedes.jpg','aston-martin.jpg']) {
  files.set('/team-photos/'+photo,['dist/team-photos/'+photo,'image/jpeg']);
}

createServer(async (req,res) => {
  const path = (req.url ?? '/').split('?')[0];
  if (path === '/api/jobs') {
    return jobs(req, res);
  }
  const file = files.get(path);
  if (file) {
    try {
      const content = await readFile(new URL('../'+file[0],import.meta.url));
      res.writeHead(200,{'Content-Type':file[1]});
      return res.end(content);
    } catch {}
  }
  res.writeHead(404).end('Not found');
}).listen(Number(process.env.PORT || 4189),'127.0.0.1',() => console.log(`Grid Jobs → http://127.0.0.1:${process.env.PORT || 4189}`));
