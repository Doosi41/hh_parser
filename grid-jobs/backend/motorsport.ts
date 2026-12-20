import { isInternship, type Job } from '../shared/types.ts';

const disciplines: [string,RegExp][] = [
  ['Software Engineering',/software|developer|programmer|coding|softwareentwicklung|full.stack|front.end|back.end/i],
  ['IT & Infrastructure',/\bIT\b|infrastructure|service desk|systems? (?:administrator|analyst|engineer)|database|networks?|telemetry/i],
  ['Cybersecurity',/cyber|information security|security engineer|infosec/i],
  ['DevOps / SRE',/devops|\bsre\b|reliability|cloud platform/i],
  ['Data Science & Analytics',/data|analytics|analyst|machine learning|\bAI\b/i],
  ['Aerodynamics',/aero|wind tunnel|\bcfd\b|fluid dynamics/i],
  ['Mechanical Engineering',/mechanic|composite|laminat|machin|tooling|design engineer|stress engineer|thermo|fabricat|assembly|powertrain|cnc/i],
  ['Motorsport Engineering',/engineer|calibration|simulat|vehicle performance|chassis|motorsport|powertrain|track technology/i],
  ['Race Engineering',/race engin|race team|race strategy|trackside|performance engineer|race mechanic|track technology/i],
  ['Electronics',/electric|electronic|wiring|sensor|embedded|battery|motor generator/i],
  ['Marketing & Media',/market|communicat|graphic|design content|broadcast|media|brand|partnership|social|creative/i],
  ['Operations',/operations?|paddock|logistics|procure|production|planner|stores|facilit|quality|health & safety|coordinator|kit manager/i],
];

export function motorsportCategories(title:string, tags:string[] = []) {
  const value = [title,...tags].join(' ');
  const categories = disciplines.filter(([,pattern])=>pattern.test(value)).map(([name])=>name);
  if (isInternship({title,tags}) || /industrial placement|working student|\bpraktikum\b|stagiaire|\btrainee\b/i.test(value)) categories.push('Internships');
  if (/\bgraduate\b|early careers|graduate programme/i.test(value)) categories.push('Graduate Programs');
  return categories.length ? categories : ['Business & Support'];
}

const countries: [string,RegExp][] = [
  ['United Kingdom',/\b(?:united kingdom|uk|england|silverstone|brackley|brixworth|woking|biggin hill|milton keynes|banbury|grove|wantage|enstone|london|GB)\b/i],
  ['Italy',/\b(?:italy|italia|maranello|modena|faenza|milan|IT)\b/i],
  ['Germany',/\b(?:Germany|Deutschland|Neuburg|Cologne|Köln|Stuttgart|Weissach|DE)\b/i],
  ['Switzerland',/\b(?:Switzerland|Schweiz|Suisse|Hinwil|Geneva|Genève|CH)\b/i],
  ['United States',/\b(?:United States|USA|Indianapolis|Indiana|Kannapolis|Charlotte|US|Concord|Fishers)\b/i],
  ['France',/\b(?:France|Paris|Viry|FR)\b/i],
  ['Spain',/\b(?:Spain|España|Madrid|Barcelona|ES)\b/i],
  ['Austria',/\b(?:Austria|Österreich|Salzburg|Spielberg)\b|(?:^|[,·]\s*)AT$/i],
  ['Monaco',/\b(?:Monaco|Monte Carlo|MC)\b/i],
];

export function racingCountry(location:string,fallback = '') {
  return countries.find(([,pattern])=>pattern.test(location))?.[0] ?? fallback;
}

export function racingWork(location:string, workplace:string): NonNullable<Job['motorsport']>['work'] {
  const evidence = workplace+' '+location;
  if (/\bhybrid\b|hybride/i.test(evidence)) return 'Hybrid';
  if (/\bremote\b|telecommute|home.based/i.test(evidence)) return 'Remote';
  if (/on[ -]?site|office.based|in.person|vor ort/i.test(evidence)) return 'On-site';
  return 'Unspecified';
}


export function racingEmployment(title:string, supplied:readonly string[]) {
  const value = [title,...supplied].join(' ').replaceAll('_',' ');
  if (/\bintern(?:ship)?\b|industrial placement|working student|praktikum/i.test(value)) return 'Internship';
  if (/\bgraduate\b/i.test(title)) return 'Graduate program';
  if (/\b(?:fixed[ -]term|FTC|temporary|contract(?:or)?|freelance)\b/i.test(value)) return 'Contract';
  if (/\bpart[ -]?time\b/i.test(value)) return 'Part-time';
  if (/\b(?:full[ -]?time|permanent)\b/i.test(value)) return 'Full-time';
  return 'Unspecified';
}
