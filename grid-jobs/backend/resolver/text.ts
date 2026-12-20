export function decode(value: string) {
  const entities: Record<string,string> = {amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' '};
  return value.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi,(match,entity:string) => {
    if (entity[0] !== '#') return entities[entity.toLowerCase()] ?? match;
    const code = entity[1].toLowerCase() === 'x' ? parseInt(entity.slice(2),16) : Number(entity.slice(1));
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : match;
  });
}

export function normalized(value: string) {
  return decode(value).replace(/<[^>]+>/g,' ').normalize('NFKC').toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu,' ').trim();
}

export function companyKey(value:string) {
  return normalized(value).replace(/^(?:(?:ооо|осоо|зао|оао) )+/,'')
    .replace(/(?: (?:inc|llc|ltd|corp|corporation|gmbh|limited|plc|co|ооо|осоо))+$/,'')
    .replaceAll(' ','');
}

export function jobExcerpt(value = '') {
  const plain = decode(value).replace(/<\/?highlighttext>/gi,'').replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi,' ')
    .replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim();
  if (plain.length <= 600) return plain || undefined;
  return plain.slice(0,600).replace(/\s+\S*$/,'')+'…';
}

export function descriptionText(raw:string) {
  const markup = decode(raw).replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi,'')
    .replace(/<li\b[^>]*>/gi,'\n• ').replace(/<\/?(?:p|div|br|h[1-6]|ul|ol|tr)\b[^>]*>/gi,'\n')
    .replace(/<[^>\n]+>/g,'');
  return decode(markup).replace(/\r/g,'').replace(/[^\S\n]+/g,' ').replace(/ *\n */g,'\n')
    .replace(/\n{3,}/g,'\n\n').trim();
}
