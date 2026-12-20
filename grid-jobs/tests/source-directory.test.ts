import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getSourceDirectory } from '../backend/source-directory.ts';
import { employers } from '../backend/resolver/employers.ts';
import { racingSources } from '../backend/resolver/racing-sources.ts';

test('source directory exposes configured employers, motorsport, and Central Asian sources',()=>{
  const groups=getSourceDirectory();
  const employersGroup=groups.find(group=>group.id==='employers');
  const motorsportGroup=groups.find(group=>group.id==='motorsport');
  const kgGroup=groups.find(group=>group.id==='kg');
  const kzGroup=groups.find(group=>group.id==='kz');
  assert.ok(employersGroup);
  assert.ok(motorsportGroup);
  assert.ok(kgGroup);
  assert.ok(kzGroup);
  assert.equal(motorsportGroup.sources.length,racingSources.length+2);
  const allSources=groups.flatMap(group=>group.sources);
  for(const employer of employers)assert.ok(allSources.some(source=>source.name===employer.name),employer.name);
  assert.ok(kgGroup.sources.some(source=>source.name==='HeadHunter — Kyrgyzstan'));
  assert.ok(kgGroup.sources.some(source=>source.name==='DevKG'));
  assert.ok(kgGroup.sources.some(source=>source.name==='Hire.kg'));
  assert.ok(kgGroup.sources.some(source=>source.name==='Telegram @devkg'));
  assert.ok(kgGroup.sources.some(source=>source.name==='Telegram @hirekg'));
  assert.ok(kzGroup.sources.some(source=>source.name==='HeadHunter — Kazakhstan'));
  assert.ok(kzGroup.sources.some(source=>source.name==='Telegram @devkz_jobs'));
  assert.ok(kzGroup.sources.some(source=>source.name==='IT Jobs (DSML.KZ)'));
  assert.ok(kzGroup.sources.some(source=>source.name==='Rabota.kz'));
  assert.ok(kzGroup.sources.some(source=>source.name==='Tele2 Kazakhstan'));
  assert.ok(kzGroup.sources.some(source=>source.name==='BTS Digital'));
  for(const group of groups) {
    for(const source of group.sources) {
      assert.equal(new URL(source.url).protocol,'https:');
      assert.equal(new URL(source.logo).protocol,'https:');
      assert.ok(source.name && source.provider);
    }
  }
});
