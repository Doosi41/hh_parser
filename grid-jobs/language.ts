const languages = [
  {locale:'en', code:'EN', name:'English'},
  {locale:'ru', code:'RU', name:'Русский'},
  {locale:'kk', code:'KZ', name:'Қазақша'},
  {locale:'ky', code:'KG', name:'Кыргызча'},
];

// English source text maps to Russian, Kazakh and Kyrgyz.
const translations: Record<string, [string,string,string]> = {
  "Language": ["Язык","Тіл","Тил"],
  "Skip to vacancies": ["Перейти к вакансиям","Бос орындарға өту","Бош орундарга өтүү"],
  "GridJobs home": ["Главная GRIDJOBS","GRIDJOBS басты беті","GRIDJOBS башкы бети"],
  "Main navigation": ["Главное меню","Басты мәзір","Башкы меню"],
  "Vacancies": ["Вакансии","Бос орындар","Бош орундар"],
  "Saved": ["Избранное","Сақталған","Сакталган"],
  "Customize": ["Настроить","Баптау","Жөндөө"],
  "Customization": ["Настройки","Баптаулар","Жөндөөлөр"],
  "Switch theme": ["Сменить тему","Тақырыпты ауыстыру","Теманы алмаштыруу"],
  "Switch to dark theme": ["Включить тёмную тему","Қараңғы тақырыпты қосу","Караңгы теманы күйгүзүү"],
  "Switch to light theme": ["Включить светлую тему","Жарық тақырыпты қосу","Жарык теманы күйгүзүү"],
  "Explore vacancies": ["Смотреть вакансии","Бос орындарды көру","Бош орундарды көрүү"],
  "Job catalog": ["Каталог вакансий","Бос орындар каталогы","Бош орундар каталогу"],
  "All industries": ["Все отрасли","Барлық сала","Бардык тармактар"],
  "Motorsport": ["Автоспорт","Автоспорт","Автоспорт"],
  "Independent global IT careers directory": ["Независимый каталог IT-вакансий по всему миру","Әлемдегі IT бос орындарының тәуелсіз каталогы","Дүйнө жүзүндөгү IT жумуштарынын көз карандысыз каталогу"],
  "Saved vacancies": ["Избранные вакансии","Сақталған бос орындар","Сакталган бош орундар"],
  "Project": ["Проект","Жоба","Долбоор"],
  "Contribute": ["Участвовать в проекте","Жобаға үлес қосу","Долбоорго салым кошуу"],
  "Report an issue": ["Сообщить об ошибке","Қате туралы хабарлау","Ката тууралуу билдирүү"],
  "Project policies and navigation": ["Правила и навигация","Ережелер мен навигация","Эрежелер жана навигация"],
  "MIT License": ["Лицензия MIT","MIT лицензиясы","MIT лицензиясы"],
  "Content policy": ["Правила публикации","Жариялау ережелері","Жарыялоо эрежелери"],
  "Security": ["Безопасность","Қауіпсіздік","Коопсуздук"],
  "Back to top ↑": ["Наверх ↑","Жоғары ↑","Өйдө ↑"],
  "Sponsor space": ["Место для спонсора","Демеушіге арналған орын","Демөөрчү үчүн орун"],
  "Your logo": ["Ваш логотип","Сіздің логотипіңіз","Сиздин логотип"],
  "Close": ["Закрыть","Жабу","Жабуу"],
  "Your ad": ["Здесь могла быть","Сіздің жарнамаңыз","Жарнамаңыз"],
  "could be here": ["ваша реклама","осында болуы мүмкін","бул жерде болушу мүмкүн"],
  "Continue": ["Продолжить","Жалғастыру","Улантуу"],
  "Global technology industries": ["Технологии по всему миру","Әлемдік технологиялар","Дүйнөлүк технологиялар"],
  "Formula 1 & motorsport careers": ["Карьера в Формуле-1 и автоспорте","Формула-1 мен автоспорттағы мансап","Формула-1 жана автоспорттогу карьера"],
  "WORK IN": ["РАБОТА В","ЖҰМЫС","ЖУМУШ"],
  "TECH INDUSTRIES.": ["ТЕХНОЛОГИЯХ.","IT САЛАСЫНДА.","IT ТАРМАГЫНДА."],
  "MOTORSPORT.": ["АВТОСПОРТЕ.","АВТОСПОРТТА.","АВТОСПОРТТО."],
  "Browse IT vacancies and apply directly on HeadHunter.": ["Ищите IT-вакансии и откликайтесь на HeadHunter.","IT бос орындарын іздеп, HeadHunter арқылы өтінім беріңіз.","IT жумуштарын издеп, HeadHunter аркылуу арыз бериңиз."],
  "Explore IT careers across aerospace, infrastructure, manufacturing, science, space and emerging technology.": ["Ищите работу в IT, авиации, инфраструктуре, производстве, науке, космонавтике и новых технологиях.","Авиация, инфрақұрылым, өндіріс, ғылым, ғарыш және жаңа технологиялар саласындағы IT жұмыстарын табыңыз.","Авиация, инфраструктура, өндүрүш, илим, космос жана жаңы технологиялар тармагындагы IT жумуштарын табыңыз."],
  "Find open roles across racing teams, championships and the companies behind them.": ["Ищите вакансии в гоночных командах, чемпионатах и компаниях автоспорта.","Жарыс командалары мен автоспорт компанияларынан бос орындар табыңыз.","Жарыш командаларынан жана автоспорт компанияларынан бош орундарды табыңыз."],
};

let language = 0;
const storageKey = 'gridjobs-language';
try {
  const saved = localStorage.getItem(storageKey);
  language = Math.max(0, languages.findIndex(item => item.locale === saved));
} catch {}

export function t(source:string, values:Record<string,string | number> = {}):string {
  const text = translations[source]?.[language - 1] ?? source;
  return text.replace(/\{(\w+)\}/g, (_, key) => String(values[key]));
}

const countryCodes = new Map<string,string>();
const english = new Intl.DisplayNames(['en'], {type:'region',fallback:'none'});
for (const code of 'US GB AE KR CZ RU TR NZ KZ KG UZ DE NL JP CN SG CA AU IN FR PL CH AT IE ES IT BR SE MX BE FI GE AR CO IL KW SA SI RS QA CY LK PT EE HR DK UA NO GR HU RO BG LV LT SK ZA EG KE NG MA DZ UG RW ET GH TN PK TH PH TW VN HK ID MY BD TJ TM AM AZ MN NP CL PE VE BO EC PY UY PA CR JM GT DO TT FJ LU MC IS MT MD AL ME BY JO BH OM'.split(' ')) {
  const name = english.of(code);
  if (name) countryCodes.set(name,code);
}
countryCodes.set('Turkey','TR');
let regions = english;
export function locationLabel(name:string) {
  if (!language && name === 'United States') return 'United States (USA)';
  const code = countryCodes.get(name);
  return code ? regions.of(code) ?? name : t(name);
}

export function setupLanguage(refresh:()=>void) {
  const control = document.querySelector<HTMLSelectElement>('#language')!;
  const code = document.querySelector<HTMLElement>('#language-code')!;
  for (const item of languages) {
    const option = new Option(item.name,item.locale);
    option.lang = item.locale;
    control.add(option);
  }

  // Capture only the initial interface, before employer content is rendered.
  const bindings: Array<()=>void> = [];
  const walker = document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const node = walker.currentNode as Text;
    const original = node.data;
    const key = original.trim();
    if (Object.hasOwn(translations,key)) {
      bindings.push(()=>{node.data = original.replace(key,t(key));});
    } else if (/^\d+ (columns?|vacancies)$/.test(key)) {
      bindings.push(()=>{node.data = language ? key.split(' ')[0] : original;});
    }
  }
  for (const attr of ['placeholder','aria-label','title']) {
    for (const element of document.querySelectorAll('['+attr+']')) {
      const source = element.getAttribute(attr)!;
      if (Object.hasOwn(translations,source)) bindings.push(()=>element.setAttribute(attr,t(source)));
    }
  }
  function apply() {
    const item = languages[language];
    document.documentElement.lang = item.locale;
    regions = new Intl.DisplayNames([item.locale],{type:'region'});
    control.value = item.locale;
    code.textContent = item.code;
    for (const update of bindings) update();
  }
  control.onchange = () => {
    language = control.selectedIndex;
    try { localStorage.setItem(storageKey,control.value); } catch {}
    apply();
    refresh();
  };
  apply();
}
