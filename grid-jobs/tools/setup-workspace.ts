import { randomBytes } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
await mkdir('.grid-private',{recursive:true,mode:0o700});
try {
  await writeFile('.grid-private/access-key',randomBytes(32).toString('base64url')+'\n',{flag:'wx',mode:0o600});
} catch (error) {
  if ((error as NodeJS.ErrnoException).code!=='EEXIST') throw error;
}
console.log('Local workspace key is in .grid-private/access-key. Keep it private. Restart npm start to load it.');
