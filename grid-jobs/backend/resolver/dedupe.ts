import type { Job } from '../../shared/types.ts';
import { atsRef } from './ats.ts';
import { companyKey, normalized } from './text.ts';

function canonical(job:Job) {
  if (!job.is_verified || !job.original_url) return undefined;
  try {
    const url = new URL(job.original_url);
    const ats = atsRef(url.href);
    if (ats?.id) return [ats.provider,ats.region ?? '',ats.board.toLowerCase(),ats.id].join(':');
    for (const key of [...url.searchParams.keys()]) {
      if (/^utm_|^(?:ref|source)$/i.test(key)) url.searchParams.delete(key);
    }
    url.searchParams.sort();
    url.hash = '';
    return url.href.replace(/\/$/,'');
  } catch { return undefined; }
}

function equivalent(first:Job,second:Job) {
  if (first.id === second.id) return true;
  const left=canonical(first);
  const right=canonical(second);
  if (left && right) return left === right;
  return first.source !== second.source && Boolean(companyKey(first.company) && normalized(first.location)) &&
    companyKey(first.company) === companyKey(second.company) && normalized(first.title) === normalized(second.title) &&
    normalized(first.location) === normalized(second.location);
}

export function deduplicate(jobs:Job[]) {
  const records:Job[] = [];
  const quality = (job:Job) => job.is_verified ? (job.source === 'Employer' ? 3 : job.direct_apply_url ? 2 : 1) : 0;
  for (const item of [...jobs].sort((a,b) => quality(b)-quality(a) || b.date.localeCompare(a.date))) {
    const match=records.find(job => equivalent(job,item));
    if (!match) records.push({...item,alternate_sources:[]});
    else if (item.id !== match.id) {
      match.alternate_ids ??= [];
      if (!match.alternate_ids.includes(item.id)) match.alternate_ids.push(item.id);
      if (!match.direct_apply_url && item.original_url && canonical(match) === canonical(item)) {
        match.direct_apply_url = item.direct_apply_url;
      }
      const source_url = item.source_url ?? item.url;
      if (!match.alternate_sources?.some(entry => entry.source === item.source && entry.source_url === source_url)) {
        match.alternate_sources?.push({source:item.source,source_url});
      }
    }
  }
  return records.sort((a,b) => b.date.localeCompare(a.date));
}
