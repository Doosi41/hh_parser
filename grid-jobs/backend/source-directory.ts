import { getCentralAsiaSourceDirectory } from './regional-feed.ts';
import { employers } from './resolver/employers.ts';
import { atsRef } from './resolver/ats.ts';
import { racingSources, redBullITSource } from './resolver/racing-sources.ts';
import { vwSource } from './resolver/volkswagen.ts';

export interface DirectorySource {
  name:string;
  url:string;
  logo:string;
  provider:string;
  regions:string[];
}

export interface SourceDirectoryGroup {
  id:'employers'|'motorsport'|'kg'|'kz';
  sources:DirectorySource[];
}

function source(name:string,url:string,provider:string,regions:string[]=[]):DirectorySource {
  const parsed=new URL(url);
  if(parsed.protocol!=='https:' || parsed.username || parsed.password) {
    throw new Error(`Invalid public source URL for ${name}`);
  }
  return {name,url:parsed.href,logo:new URL('/favicon.ico',parsed.origin).href,provider,regions};
}

export function getSourceDirectory():SourceDirectoryGroup[] {
  const employerSource=(employer:typeof employers[number])=>source(
    employer.name,
    employer.careers,
    employer.board ? atsRef(employer.board)?.provider ?? 'Official ATS' : 'Official careers page',
    employer.country ? [employer.country] : employer.regions ?? ['Global'],
  );
  const inCountry=(employer:typeof employers[number],country:'Kyrgyzstan'|'Kazakhstan')=>
    employer.country===country || employer.regions?.includes(country)===true;
  const employerSources=employers
    .filter(employer=>!inCountry(employer,'Kyrgyzstan')&&!inCountry(employer,'Kazakhstan'))
    .map(employerSource);
  const motorsportSources=[
    ...racingSources.map(item=>source(item.name,item.careers,item.provider,item.country?[item.country]:[])),
    source(redBullITSource.name,redBullITSource.careers,redBullITSource.provider),
    source(vwSource.name,vwSource.careers,vwSource.provider),
  ];
  const localSources=getCentralAsiaSourceDirectory();
  const kgSources=[
    ...employers.filter(employer=>inCountry(employer,'Kyrgyzstan')).map(employerSource),
    ...localSources.filter(item=>item.regions.includes('Kyrgyzstan')).map(item=>
      source(item.name,item.url,item.provider,item.regions),
    ),
  ];
  const kzSources=[
    ...employers.filter(employer=>inCountry(employer,'Kazakhstan')).map(employerSource),
    ...localSources.filter(item=>item.regions.includes('Kazakhstan')).map(item=>
      source(item.name,item.url,item.provider,item.regions),
    ),
  ];
  return [
    {id:'employers',sources:employerSources},
    {id:'motorsport',sources:motorsportSources},
    {id:'kg',sources:kgSources},
    {id:'kz',sources:kzSources},
  ];
}
