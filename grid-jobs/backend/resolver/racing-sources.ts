export interface RacingSource {
  name:string;
  careers:string;
  provider:string;
  indexes?:string[];
  board?:string;
  seedPostings?:string[];
  oracle?:string;
  redBullIT?:boolean;
  personio?:string[];
  hosts?:string[];
  posting?:RegExp;
  country?:string;
  scope?:RegExp;
  reason?:string;
}

export const redBullITSource:RacingSource = {
  name:'Red Bull', careers:'https://jobs.redbull.com/en/results?locations=&functions=4', provider:'Red Bull Jobs',
  redBullIT:true, hosts:['jobs.redbull.com'], posting:/^\/en\/[a-z0-9-]+-ref[a-z0-9]+\/?$/i,
};

export const racingSources:RacingSource[] = [
  {name:'Formula 1',careers:'https://corp.formula1.com/careers-at-formula-1/all-jobs/',provider:'Workday',
    seedPostings:['https://formulaone.wd3.myworkdayjobs.com/en-US/F1/job/Biggin-Hill/Track-Systems-Engineer_JR101093'],
    hosts:['corp.formula1.com','formulaone.wd3.myworkdayjobs.com'],posting:/\/(?:job|careers-at-formula-1\/all-jobs)\/[^/]+/i,country:'United Kingdom'},
  {name:'FIA',careers:'https://www.fia.com/careers',provider:'FIA eRecruiting',
    indexes:['https://careers.fia.com/?page=advertisement&lng=en'],hosts:['careers.fia.com'],posting:/[?&](?:id|offer|ref)=\d+/i},
  {name:'Scuderia Ferrari',careers:'https://jobs.ferrari.com/search/?q=Scuderia',provider:'SAP SuccessFactors',
    indexes:['https://jobs.ferrari.com/search/?q=Scuderia','https://jobs.ferrari.com/search/?q=motorsport','https://jobs.ferrari.com/search/?q=Formula+1'],
    posting:/^\/job\/.+\/\d+\/?$/,scope:/\b(?:scuderia|formula[ -]?1|formula one|motorsport|race engineering)\b/i},
  {name:'Mercedes-AMG F1',careers:'https://www.mercedesamgf1.com/careers/vacancies',provider:'SAP SuccessFactors',
    indexes:['https://www.mercedesamgf1.com/careers/vacancies','https://www.mercedesamgf1.com/careers/vacancies?page=2'],
    posting:/^\/careers\/vacancies\/\d+\/?$/,country:'United Kingdom'},
  {name:'Red Bull Racing',careers:'https://careers.redbullracing.com/',provider:'Oracle Recruiting',
    oracle:'https://iagtme.fa.ocs.oraclecloud.com/hcmUI/CandidateExperience/en/sites/CX_2/',
    hosts:['iagtme.fa.ocs.oraclecloud.com','careers.redbullracing.com'],posting:/\/job\/\d+\/?$/,country:'United Kingdom'},
  {name:'McLaren Racing',careers:'https://racingcareers.mclaren.com/jobs',provider:'SmartRecruiters Attrax',
    posting:/^\/job\/[\w-]+-jid-\d+\/?$/},
  {name:'Aston Martin F1',careers:'https://www.astonmartinf1.com/en-GB/careers',provider:'Pinpoint',
    board:'https://astonmartinf1.pinpointhq.com/',country:'United Kingdom'},
  {name:'Williams Racing',careers:'https://careers.williamsf1.com/jobs',provider:'SmartRecruiters Attrax',
    posting:/^\/job\/[\w-]+-jid-\d+\/?$/,country:'United Kingdom'},
  {name:'Alpine F1',careers:'https://www.alpine-cars.co.uk/careers/alpine-f1-careers.html',provider:'Renault Group careers',
    reason:'The official site did not expose a verified public venue for the current Enstone vacancies.'},
  {name:'Haas F1',careers:'https://www.haasf1team.com/work-with-us',provider:'BambooHR',
    indexes:['https://www.haasf1team.com/united-kingdom','https://www.haasf1team.com/italy','https://www.haasf1team.com/united-states'],
    hosts:['haasf1team.bamboohr.com'],posting:/^\/careers\/\d+(?:\?|$)/},
  {name:'Racing Bulls',careers:'https://www.visacashapprb.com/int-en/careers',provider:'Red Bull Jobs',
    indexes:['https://jobs.redbull.com/sitemap.xml'],hosts:['jobs.redbull.com'],
    seedPostings:['https://jobs.redbull.com/en/vcarb-f1-team-brand-campaign-activation-coordinator-fixed-term-contract--ref35938r'],
    posting:/^\/en\/[^/]*(?:vcarb|racing-bulls)[^/]*-ref\w+\/?$/i,scope:/vcarb|racing bulls/i},
  {name:'Audi F1',careers:'https://www.audif1.com/en/careers',provider:'Personio',
    personio:['https://audif1.jobs.personio.de/xml?language=en','https://audi-formula-racing.jobs.personio.com/xml?language=en'],
    hosts:['audif1.jobs.personio.de','audi-formula-racing.jobs.personio.com'],posting:/^\/job\/\d+(?:\?|$)/},
  {name:'Cadillac F1',careers:'https://careers.cadillacf1team.com/positions/',provider:'Workable/Voyse',
    hosts:['opportunities.cadillacf1team.com'],posting:/^\/(?:en\/)?jobs\/[a-f0-9]+-[^/?]+\/?$/},
  {name:'Formula E',careers:'https://careers.fiaformulae.com/jobs',provider:'Teamtailor',posting:/^\/jobs\/\d+-[^/?]+\/?$/},
  {name:'Porsche Motorsport',careers:'https://jobs.porsche.com/',provider:'Porsche Jobs',
    reason:'The public career search did not expose a verifiable, motorsport-only feed.'},
  {name:'Prodrive Motorsport',careers:'https://careers.prodrive.com/vacancies/filter/motorsport',provider:'Official careers',
    posting:/^\/vacancies\/(?!filter(?:\/|$))[\w-]+\/?$/,country:'United Kingdom'},
  {name:'Motorsport Network',careers:'https://www.motorsportnetwork.com/careers',provider:'Official careers',
    reason:'The careers page links to an industry job board. No employer-only feed was confirmed.'},
];
