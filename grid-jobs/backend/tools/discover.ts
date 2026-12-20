import { readFile } from 'node:fs/promises';
import { classifyHirePosting, discoverCareerLinks, uniqueLeads } from '../resolver/discovery.ts';
import { employers, registeredEmployer } from '../resolver/employers.ts';
import { readAllowed } from '../resolver/index.ts';
import leads from '../resolver/employer-leads.json' with {type:'json'};
import reviews from '../resolver/employer-review.json' with {type:'json'};

const review: Record<string,{status:string;url:string;note?:string}> = reviews;

const [command,input,url] = process.argv.slice(2);
if (command === 'hire-capture' && input && url) {
  const candidate = classifyHirePosting(await readFile(input,'utf8'),url);
  if (!candidate) throw new Error('The capture does not contain a matching public Hire.kg posting');
  console.log(JSON.stringify(candidate,null,2));
} else if (command === 'employer' && input) {
  const employer = registeredEmployer(input);
  if (!employer) throw new Error('Add the reviewed official career URL to the employer registry first');
  const page = await readAllowed(employer.careers,AbortSignal.timeout(8000));
  console.log(JSON.stringify({employer:employer.name,board:employer.board,...discoverCareerLinks(page.body,page.url)},null,2));
} else if (command === 'audit') {
  const audited = leads.flatMap(group => group.employers.map(lead => {
    const employer = registeredEmployer(lead.name);
    const reference = 'evidence' in lead ? String(lead.evidence) : group.source;
    const result = employer ? {status:'configured',url:employer.careers,board:employer.board} : review[lead.name] ??
      {status:'unconfirmed',note:'Public name search did not establish an official job source'};
    return {name:employer?.name ?? lead.name,registryName:lead.name,evidence:reference,...result};
  }));
  for (const employer of employers) {
    if (audited.some(lead => registeredEmployer(lead.name) === employer)) continue;
    audited.push({name:employer.name,registryName:employer.name,evidence:employer.careers,status:'configured',url:employer.careers,board:employer.board});
  }
  const unique = uniqueLeads(audited);
  const counts = Object.fromEntries([...new Set(unique.map(row => row.status))]
    .map(status => [status,unique.filter(row => row.status === status).length]));
  console.log(JSON.stringify({counts,employers:audited},null,2));
} else if (!command) {
  const identities = uniqueLeads([...employers,...leads.flatMap(group => group.employers)
    .map(lead => registeredEmployer(lead.name) ?? lead)]);
  console.log(JSON.stringify({potentialEmployers:identities.length,connectedEmployers:employers.length,
    evidence:leads.map(group => ({source:group.source,records:group.employers.length}))},null,2));
} else {
  throw new Error('Usage: npm run discover -- [hire-capture FILE URL | employer NAME | audit]');
}
