import { decode } from './text.ts';

export type Fields = Record<string,unknown>;
export const text = (value:unknown) => typeof value === 'string' ? value.trim() : '';
export const record = (value:unknown): Fields => value && typeof value === 'object' && !Array.isArray(value) ? value as Fields : {};
export const list = (value:unknown): unknown[] => Array.isArray(value) ? value : value == null ? [] : [value];

export function postingData(html:string): Fields[] {
  const found: Fields[] = [];
  for (const [,script] of html.matchAll(/<script\b[^>]*\btype=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      for (const item of list(JSON.parse(script))) {
        for (const entry of [item,...list(record(item)['@graph'])]) {
          const data = record(entry);
          if (list(data['@type']).includes('JobPosting')) found.push(data);
        }
      }
    } catch { /* A malformed block is not evidence. */ }
  }
  return found;
}

export function pageLinks(html: string, base?: URL): {url:string; label:string}[] {
  const links = [];
  for (const [,tag,attrs,label] of html.matchAll(/<(a|button)\b([^>]*)>([\s\S]*?)<\/\1>/gi)) {
    const href = tag.toLowerCase() === 'a' ? attrs.match(/(?:^|\s)href\s*=\s*["']([^"']+)["']/i)?.[1] :
      attrs.match(/(?:^|\s)data-(?:apply-url|href)\s*=\s*["']([^"']+)["']/i)?.[1];
    if (!href) continue;
    try { links.push({url:new URL(decode(href),base).href,label:decode(label.replace(/<[^>]+>/g,' ')).trim()}); } catch {}
  }
  return links;
}
