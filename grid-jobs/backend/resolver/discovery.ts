import { applicationURL } from '../../shared/types.ts';
import { atsRef } from './ats.ts';
import { list, pageLinks, postingData, record, text } from './html.ts';
import { companyKey } from './text.ts';

const hireDomain = 'hire.kg';

function hireURL(value:string) {
  const url = URL.parse(value);
  return url?.protocol === 'https:' && url.hostname === hireDomain && !url.port && !url.username && !url.password ? url : null;
}

export function classifyHirePosting(html: string, capturedURL: string) {
  const captured = hireURL(capturedURL);
  if (!captured || !/^\/ru\/vakansiya-[\w-]+-\d+$/.test(captured.pathname)) return undefined;
  const posting = postingData(html).find(item => hireURL(text(item.url))?.pathname === captured.pathname);
  if (!posting) return undefined;
  const organization = record(posting.hiringOrganization);
  const name = text(organization.name);
  const profile = hireURL(text(organization.url));
  const links = new Set([text(posting.applicationUrl),text(posting.applyUrl), ...pageLinks(text(posting.description),captured)
    .filter(link => atsRef(link.url)?.id || /^(?:apply|откликнуться|подать заявку)/i.test(link.label)).map(link => link.url)]);
  const external = [...links].flatMap(url => applicationURL('Hire.kg',url)?.href ?? []);
  return {
    name, evidence:captured.href,
    publisherEvidence: profile && /^\/ru\/kompaniya-[\w-]+-\d+$/.test(profile.pathname) ? 'company_profile' : 'unknown',
    destination: external.length ? 'external_candidate' : 'hire_only',
    websites: list(organization.sameAs).flatMap(value => applicationURL('Hire.kg',text(value))?.href ?? [])
      .filter(value => !/(?:^|\.)(?:instagram\.com|facebook\.com|t\.me|youtube\.com|wa\.me)$/.test(new URL(value).hostname)),
    external,
  };
}

export function discoverCareerLinks(html:string, official:URL) {
  const careers = new Set<string>();
  const ats = new Set<string>();
  for (const link of pageLinks(html,official)) {
    const url = applicationURL('Employer',link.url);
    if (!url) continue;
    if (atsRef(url.href)) ats.add(url.href);
    else if (url.origin === official.origin && /career|jobs|vacanc|карьер|ваканси/i.test(link.label+' '+url.pathname)) careers.add(url.href);
  }
  return {careers:[...careers],ats:[...ats]};
}

export function uniqueLeads<T extends {name:string}>(leads:T[]) {
  const unique = new Map<string,T>();
  for (const lead of leads) {
    const key = companyKey(lead.name.replace(/[«»“”"]/g,''));
    if (key && !unique.has(key)) unique.set(key,lead);
  }
  return [...unique.values()];
}
