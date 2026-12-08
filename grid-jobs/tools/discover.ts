import { readFile } from 'node:fs/promises';
import { classifyHirePosting, discoverCareerLinks, uniqueLeads } from '../resolver/discovery.ts';
import { employers, registeredEmployer } from '../resolver/employers.ts';
import { readAllowed } from '../resolver/index.ts';
import leads from '../resolver/employer-leads.json' with {type:'json'};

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
} else if (!command) {
  const identities = uniqueLeads([...employers,...leads.flatMap(group => group.employers)
    .map(lead => registeredEmployer(lead.name) ?? lead)]);
  console.log(JSON.stringify({potentialEmployers:identities.length,connectedEmployers:employers.length,
    evidence:leads.map(group => ({source:group.source,records:group.employers.length}))},null,2));
} else {
  throw new Error('Usage: npm run discover -- [hire-capture FILE URL | employer NAME]');
}
