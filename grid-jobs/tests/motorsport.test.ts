import assert from 'node:assert/strict';
import { test } from 'node:test';
import { motorsportCategories, racingCountry, racingWork } from '../backend/motorsport.ts';
import { discoverRacingPostings, racingPostingURL } from '../backend/resolver/racing.ts';
import { racingSources } from '../backend/resolver/racing-sources.ts';
import { experienceRequirement } from '../shared/types.ts';

test('racing categories preserve technical, commercial and early careers roles', () => {
  assert.ok(motorsportCategories('Graduate Aerodynamics Engineer').includes('Graduate Programs'));
  assert.ok(motorsportCategories('Wind Tunnel Technician').includes('Aerodynamics'));
  assert.ok(motorsportCategories('Media Operations Industrial Placement').includes('Internships'));
  assert.ok(motorsportCategories('Brand Partnerships Manager').includes('Marketing & Media'));
  assert.deepEqual(motorsportCategories('Payroll Accountant'),['Business & Support']);
});

test('country and format facets are separate and missing formats remain unspecified', () => {
  assert.equal(racingCountry('Hinwil, CH'),'Switzerland');
  assert.equal(racingCountry('Silverstone'),'United Kingdom');
  assert.equal(racingCountry('Maranello'),'Italy');
  assert.equal(racingWork('Silverstone','ORA ON SITE'),'On-site');
  assert.equal(racingWork('Hinwil','Hybrid'),'Hybrid');
  assert.equal(racingWork('London',''),'Unspecified');
});

test('experience requirement only shows years stated in the vacancy text', () => {
  const job = {title:'Software Engineer',tags:[]};
  assert.deepEqual(experienceRequirement(job,'At least 3 years of professional experience required'),{status:'required',min_years:3});
  assert.deepEqual(experienceRequirement(job,'3–5 years of experience'),{status:'required',min_years:3,max_years:5});
  assert.deepEqual(experienceRequirement(job,'No prior experience required'),{status:'not_required'});
  assert.deepEqual(experienceRequirement(job,'Experience preferred'),{status:'preferred'});
  assert.deepEqual(experienceRequirement(job,''),{status:'unknown'});
});

test('source policies reject aggregator links and the employer homepage', () => {
  const source = racingSources.find(item=>item.name==='Cadillac F1')!;
  assert.equal(racingPostingURL(source,'https://www.linkedin.com/jobs/dbddd5ef60-cam'),undefined);
  assert.equal(racingPostingURL(source,source.careers),undefined);
  assert.ok(racingPostingURL(source,'https://opportunities.cadillacf1team.com/en/jobs/dbddd5ef60-cam-programming-leader'));
});

test('Racing Bulls sitemap discovery accepts team job URLs only', () => {
  const source = racingSources.find(item=>item.name==='Racing Bulls')!;
  const base = new URL('https://jobs.redbull.com/sitemap.xml');
  const urls = discoverRacingPostings(source,
    '<loc>https://jobs.redbull.com/en/vcarb-f1-team-composites-ref123a</loc><loc>https://jobs.redbull.com/en/sales-ref1b</loc>',base);
  assert.deepEqual(urls.map(item=>item.url),['https://jobs.redbull.com/en/vcarb-f1-team-composites-ref123a']);
});
