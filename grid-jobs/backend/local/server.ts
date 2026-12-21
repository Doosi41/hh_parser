import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import jobs from '../jobs-handler.ts';
import sources from '../sources-handler.ts';
import { companyIcons } from '../../shared/types.ts';

if (!process.env.GRIDJOBS_SYNC_TOKEN) {
  try { process.env.GRIDJOBS_SYNC_TOKEN=(await readFile(new URL('../../.grid-private/access-key',import.meta.url),'utf8')).trim(); }
  catch (error) { if ((error as NodeJS.ErrnoException).code!=='ENOENT') throw error; }
}

const files = new Map([
  ['/',['dist/index.html','text/html; charset=utf-8']],
  ['/customize',['dist/customize.html','text/html; charset=utf-8']],
  ['/customize.html',['dist/customize.html','text/html; charset=utf-8']],
  ['/sources',['dist/sources.html','text/html; charset=utf-8']],
  ['/sources.html',['dist/sources.html','text/html; charset=utf-8']],
  ['/authors',['dist/authors.html','text/html; charset=utf-8']],
  ['/authors.html',['dist/authors.html','text/html; charset=utf-8']],
  ['/partnership',['dist/partnership.html','text/html; charset=utf-8']],
  ['/partnership.html',['dist/partnership.html','text/html; charset=utf-8']],
  ['/career-guide',['dist/career-guide.html','text/html; charset=utf-8']],
  ['/career-guide.html',['dist/career-guide.html','text/html; charset=utf-8']],
  ['/style.css',['dist/style.css','text/css; charset=utf-8']],
  ['/types.js',['dist/shared/types.js','text/javascript; charset=utf-8']],
  ['/language.js',['dist/frontend/language.js','text/javascript; charset=utf-8']],
  ['/browser.js',['dist/browser.js','text/javascript; charset=utf-8']],
  ['/customize.js',['dist/customize.js','text/javascript; charset=utf-8']],
  ['/sources.js',['dist/sources.js','text/javascript; charset=utf-8']],
  ['/info.js',['dist/info.js','text/javascript; charset=utf-8']],
  ['/themes/registry.js',['dist/frontend/themes/registry.js','text/javascript; charset=utf-8']],
  ['/customization/defaults.js',['dist/frontend/customization/defaults.js','text/javascript; charset=utf-8']],
  ['/customization/storage.js',['dist/frontend/customization/storage.js','text/javascript; charset=utf-8']],
  ['/customization/validation.js',['dist/frontend/customization/validation.js','text/javascript; charset=utf-8']],
  ['/customization/preview.js',['dist/frontend/customization/preview.js','text/javascript; charset=utf-8']],
  ['/hh-skyline.png',['dist/hh-skyline.png','image/png']],
  ['/motorsport-start.png',['dist/motorsport-start.png','image/png']],
  ['/partnership-hero.png',['dist/partnership-hero.png','image/png']],
  ['/sources-background.png',['dist/sources-background.png','image/png']],
  ['/hero.webp',['dist/hero.webp','image/webp']],
  ['/gridjobs-logo-dark.svg',['dist/gridjobs-logo-dark.svg','image/svg+xml']],
  ['/gridjobs-logo-light.svg',['dist/gridjobs-logo-light.svg','image/svg+xml']],
  ['/favicon.svg',['dist/favicon.svg','image/svg+xml']],
]);

for (const icon of Object.values(companyIcons)) {
  files.set('/team-icons/'+icon,['dist/team-icons/'+icon,icon.endsWith('.png') ? 'image/png' : 'image/x-icon']);
}

for (const photo of ['red-bull.jpg','ferrari.jpg','mercedes.jpg','aston-martin.jpg']) {
  files.set('/team-photos/'+photo,['dist/team-photos/'+photo,'image/jpeg']);
}

for(const [file,type] of Object.entries({
  'sw.js':'text/javascript','manifest.webmanifest':'application/manifest+json','world.svg':'image/svg+xml',
  'pdf.min.mjs':'text/javascript','pdf.worker.min.mjs':'text/javascript','icon-192.png':'image/png',
  'icon-512.png':'image/png','pdf-license.txt':'text/plain','map-license.txt':'text/plain',
}))files.set('/'+file,['dist/'+file,type]);

createServer(async (req,res) => {
  const path = (req.url ?? '/').split('?')[0];
  if (path === '/api/jobs') {
    return jobs(req, res);
  }
  if (path === '/api/sources') {
    return sources(req, res);
  }
  const file = files.get(path);
  if (file) {
    try {
      const content = await readFile(new URL('../../'+file[0],import.meta.url));
      res.writeHead(200,{'Content-Type':file[1]});
      return res.end(content);
    } catch {}
  }
  res.writeHead(404).end('Not found');
}).listen(Number(process.env.PORT || 4189),'127.0.0.1',() => console.log(`Grid Jobs → http://127.0.0.1:${process.env.PORT || 4189}`));
