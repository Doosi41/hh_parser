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
  "Filter vacancies": ["Фильтры вакансий","Бос орын сүзгілері","Бош орун чыпкалары"],
  "Search vacancies": ["Поиск вакансий","Бос орын іздеу","Бош орун издөө"],
  "Job title, employer or location": ["Должность, компания или город","Лауазым, компания немесе қала","Кызмат, компания же шаар"],
  "Clear filters": ["Сбросить фильтры","Сүзгілерді тазарту","Чыпкаларды тазалоо"],
  "Companies": ["Компании","Компаниялар","Компаниялар"],
  "All companies": ["Все компании","Барлық компаниялар","Бардык компаниялар"],
  "Find a company": ["Найти компанию","Компания іздеу","Компания издөө"],
  "Category": ["Категория","Санат","Категория"],
  "Industry": ["Отрасль","Сала","Тармак"],
  "Country or region": ["Страна или регион","Ел немесе аймақ","Өлкө же аймак"],
  "Experience": ["Опыт работы","Жұмыс тәжірибесі","Иш тажрыйбасы"],
  "Any experience": ["Любой опыт","Кез келген тәжірибе","Бардык деңгээлдер"],
  "Work format": ["Формат работы","Жұмыс форматы","Иш форматы"],
  "Employment type": ["Тип занятости","Жұмыспен қамту түрі","Иштин түрү"],
  "Technology skills": ["Навыки","Дағдылар","Көндүмдөр"],
  "Any skills": ["Любые навыки","Барлық дағдылар","Бардык көндүмдөр"],
  "Match": ["Совпадение","Сәйкестік","Дал келүү"],
  "Any selected skill (OR)": ["Хотя бы один навык (ИЛИ)","Кемінде бір дағды (НЕМЕСЕ)","Кеминде бир көндүм (ЖЕ)"],
  "All selected skills (AND)": ["Все выбранные навыки (И)","Барлық таңдалған дағды (ЖӘНЕ)","Бардык тандалган көндүмдөр (ЖАНА)"],
  "Quick discipline filters": ["Быстрые фильтры по направлениям","Бағыттар бойынша жылдам сүзгілер","Багыттар боюнча тез чыпкалар"],
  "Retry employer feeds": ["Загрузить повторно","Қайта жүктеу","Кайра жүктөө"],
  "Vacancy pages": ["Страницы вакансий","Бос орындар беттері","Бош орундардын барактары"],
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
  "All locations": ["Все локации","Барлық аймақтар","Бардык аймактар"],
  "Regions": ["Регионы","Аймақтар","Аймактар"],
  "Countries": ["Страны","Елдер","Өлкөлөр"],
  "All categories": ["Все категории","Барлық санаттар","Бардык категориялар"],
  "Any format": ["Любой формат","Барлық форматтар","Бардык форматтар"],
  "Any employment": ["Любая занятость","Барлық түрлер","Бардык түрлөр"],
  "On-site": ["В офисе","Кеңседе","Кеңседе"],
  "Remote": ["Удалённо","Қашықтан","Алыстан"],
  "Hybrid": ["Гибридный","Аралас","Аралаш"],
  "Unspecified": ["Не указано","Көрсетілмеген","Көрсөтүлгөн эмес"],
  "Full-time": ["Полная занятость","Толық жұмыс күні","Толук иш күнү"],
  "Part-time": ["Частичная занятость","Толық емес жұмыс күні","Жарым күн"],
  "Contract": ["Контракт","Келісімшарт","Келишим"],
  "Internship": ["Стажировка","Тағылымдама","Стажировка"],
  "Graduate": ["Выпускник","Түлек","Бүтүрүүчү"],
  "Selected: {n}": ["Выбрано: {n}","Таңдалды: {n}","Тандалды: {n}"],
  "Remove saved vacancy": ["Убрать из избранного","Сақталғандардан жою","Сакталгандардан алып салуу"],
  "Save vacancy": ["Сохранить вакансию","Бос орынды сақтау","Бош орунду сактоо"],
  "Location not stated": ["Место работы не указано","Жұмыс орны көрсетілмеген","Иш орду көрсөтүлгөн эмес"],
  "VIEW VACANCY": ["ОТКРЫТЬ ВАКАНСИЮ","БОС ОРЫНДЫ КӨРУ","БОШ ОРУНДУ КӨРҮҮ"],
  "HeadHunter vacancies": ["Вакансии HeadHunter","HeadHunter бос орындары","HeadHunter бош орундары"],
  "Global IT jobs": ["IT-вакансии в мире","Әлемдегі IT жұмыстары","Дүйнөдөгү IT жумуштары"],
  "The job grid": ["Вакансии в автоспорте","Автоспорттағы жұмыс","Автоспорттогу жумуш"],
  "Showing {range} of {total}": ["{range} из {total}","Барлығы {total}, көрсетілгені {range}","Жалпы {total}, көрсөтүлгөнү {range}"],
  "0 vacancies": ["Нет вакансий","Бос орын жоқ","Бош орун жок"],
  "No saved vacancies match these filters.": ["В избранном нет подходящих вакансий.","Сақталғандар арасында сәйкес бос орын жоқ.","Сакталгандардын арасында ылайыктуу бош орун жок."],
  "Saved vacancies will appear here.": ["Здесь появятся избранные вакансии.","Сақталған бос орындар осында көрсетіледі.","Сакталган бош орундар бул жерде көрүнөт."],
  "Loading HeadHunter vacancies…": ["Загружаем вакансии HeadHunter…","HeadHunter бос орындары жүктелуде…","HeadHunter бош орундары жүктөлүүдө…"],
  "Loading vacancies from employers…": ["Загружаем вакансии…","Бос орындар жүктелуде…","Бош орундар жүктөлүүдө…"],
  "HeadHunter is temporarily unavailable.": ["HeadHunter временно недоступен.","HeadHunter уақытша қолжетімсіз.","HeadHunter убактылуу жеткиликсиз."],
  "Employer feeds are temporarily unavailable.": ["Источники вакансий временно недоступны.","Бос орындар уақытша қолжетімсіз.","Бош орундар убактылуу жеткиликсиз."],
  "No vacancies match these filters.": ["Нет вакансий по этим фильтрам.","Сүзгілерге сәйкес бос орын жоқ.","Чыпкаларга ылайыктуу бош орун жок."],
  "There are no verified vacancies available right now.": ["Пока нет проверенных вакансий.","Әзірге тексерілген бос орын жоқ.","Азырынча текшерилген бош орун жок."],
  "← Previous": ["← Назад","← Артқа","← Артка"],
  "Next →": ["Далее →","Келесі →","Кийинки →"],
  "Checking HeadHunter": ["Проверяем HeadHunter","HeadHunter тексерілуде","HeadHunter текшерилүүдө"],
  "Checking employer feeds": ["Проверяем источники","Дереккөздер тексерілуде","Булактар текшерилүүдө"],
  "HeadHunter unavailable": ["HeadHunter недоступен","HeadHunter қолжетімсіз","HeadHunter жеткиликсиз"],
  "Employer feeds unavailable": ["Источники недоступны","Дереккөздер қолжетімсіз","Булактар жеткиликсиз"],
  "{n} vacancies": ["Вакансий: {n}","Бос орындар: {n}","Бош орундар: {n}"],
  "{n} employer feeds": ["Источников: {n}","Дереккөздер: {n}","Булактар: {n}"],
  "Global technology industries": ["Технологии по всему миру","Әлемдік технологиялар","Дүйнөлүк технологиялар"],
  "Formula 1 & motorsport careers": ["Карьера в Формуле-1 и автоспорте","Формула-1 мен автоспорттағы мансап","Формула-1 жана автоспорттогу карьера"],
  "WORK IN": ["РАБОТА В","ЖҰМЫС","ЖУМУШ"],
  "TECH INDUSTRIES.": ["ТЕХНОЛОГИЯХ.","IT САЛАСЫНДА.","IT ТАРМАГЫНДА."],
  "MOTORSPORT.": ["АВТОСПОРТЕ.","АВТОСПОРТТА.","АВТОСПОРТТО."],
  "Browse IT vacancies and apply directly on HeadHunter.": ["Ищите IT-вакансии и откликайтесь на HeadHunter.","IT бос орындарын іздеп, HeadHunter арқылы өтінім беріңіз.","IT жумуштарын издеп, HeadHunter аркылуу арыз бериңиз."],
  "Explore IT careers across aerospace, infrastructure, manufacturing, science, space and emerging technology.": ["Ищите работу в IT, авиации, инфраструктуре, производстве, науке, космонавтике и новых технологиях.","Авиация, инфрақұрылым, өндіріс, ғылым, ғарыш және жаңа технологиялар саласындағы IT жұмыстарын табыңыз.","Авиация, инфраструктура, өндүрүш, илим, космос жана жаңы технологиялар тармагындагы IT жумуштарын табыңыз."],
  "Find open roles across racing teams, championships and the companies behind them.": ["Ищите вакансии в гоночных командах, чемпионатах и компаниях автоспорта.","Жарыс командалары мен автоспорт компанияларынан бос орындар табыңыз.","Жарыш командаларынан жана автоспорт компанияларынан бош орундарды табыңыз."],
  "Europe": ["Европа","Еуропа","Европа"],
  "Asia": ["Азия","Азия","Азия"],
  "North America": ["Северная Америка","Солтүстік Америка","Түндүк Америка"],
  "South America": ["Южная Америка","Оңтүстік Америка","Түштүк Америка"],
  "Middle East": ["Ближний Восток","Таяу Шығыс","Жакынкы Чыгыш"],
  "Oceania": ["Океания","Мұхит аралдары","Океания"],
  "Africa": ["Африка","Африка","Африка"],
  "Global": ["Весь мир","Бүкіл әлем","Бүткүл дүйнө"],
  "Software": ["Разработка","Бағдарламалау","Программалоо"],
  "Software Engineering": ["Разработка ПО","Бағдарлама әзірлеу","Программа иштеп чыгуу"],
  "Data": ["Данные","Деректер","Маалыматтар"],
  "Cloud": ["Облако","Бұлт","Булут"],
  "Data & AI": ["Данные и ИИ","Деректер және ЖИ","Маалыматтар жана ЖИ"],
  "Cybersecurity": ["Кибербезопасность","Киберқауіпсіздік","Киберкоопсуздук"],
  "Embedded": ["Встраиваемые системы","Кіріктірілген жүйелер","Камтылган тутумдар"],
  "Embedded Systems": ["Встраиваемые системы","Кіріктірілген жүйелер","Камтылган тутумдар"],
  "Sales": ["Продажи","Сату","Сатуу"],
  "Marketing": ["Маркетинг","Маркетинг","Маркетинг"],
  "Early careers": ["Начало карьеры","Мансап бастауы","Карьеранын башталышы"],
  "Aerodynamics": ["Аэродинамика","Аэродинамика","Аэродинамика"],
  "Race engineering": ["Гоночная инженерия","Жарыс инженериясы","Жарыш инженериясы"],
  "Marketing & Media": ["Маркетинг и медиа","Маркетинг және медиа","Маркетинг жана медиа"],
  "Internships": ["Стажировки","Тағылымдамалар","Стажировкалар"],
  "Data Science & Analytics": ["Аналитика данных","Деректерді талдау","Маалыматтарды талдоо"],
  "Engineering": ["Инженерия","Инженерия","Инженерия"],
  "Business & Support": ["Бизнес и поддержка","Бизнес және қолдау","Бизнес жана колдоо"],
  "Finance & Banking": ["Финансы и банки","Қаржы және банктер","Каржы жана банктар"],
  "Customer Service": ["Обслуживание клиентов","Клиенттерге қызмет көрсету","Кардарларды тейлөө"],
  "Artificial Intelligence": ["Искусственный интеллект","Жасанды интеллект","Жасалма интеллект"],
  "Automotive": ["Автомобилестроение","Автомобиль жасау","Автоөнөр жай"],
  "Autonomous Civil Transport": ["Автономный транспорт","Автономды көлік","Автономдуу транспорт"],
  "Browsers": ["Браузеры","Браузерлер","Браузерлер"],
  "Civil Space": ["Гражданская космонавтика","Азаматтық ғарыш","Жарандык космонавтика"],
  "Cloud & DevOps": ["Облако и DevOps","Бұлт және DevOps","Булут жана DevOps"],
  "Cloud Computing": ["Облачные вычисления","Бұлттық есептеулер","Булут эсептөөлөрү"],
  "Computer Architecture": ["Архитектура компьютеров","Компьютер архитектурасы","Компьютер архитектурасы"],
  "Computer Vision": ["Компьютерное зрение","Компьютерлік көру","Компьютердик көрүү"],
  "Databases": ["Базы данных","Дерекқорлар","Маалымат базалары"],
  "Developer Infrastructure": ["Инфраструктура разработки","Әзірлеу инфрақұрылымы","Иштеп чыгуу инфраструктурасы"],
  "Digital Forensics": ["Цифровая криминалистика","Цифрлық криминалистика","Санариптик криминалистика"],
  "Distributed Systems": ["Распределённые системы","Үлестірілген жүйелер","Бөлүштүрүлгөн тутумдар"],
  "E-commerce": ["Электронная торговля","Электрондық сауда","Электрондук соода"],
  "Electronics": ["Электроника","Электроника","Электроника"],
  "Embedded & Firmware": ["Встроенное ПО","Кіріктірілген бағдарламалар","Камтылган программалар"],
  "Energy": ["Энергетика","Энергетика","Энергетика"],
  "Gaming": ["Игры","Ойындар","Оюндар"],
  "Geospatial": ["Геоданные","Геодеректер","Геомаалымат"],
  "IT & Infrastructure": ["IT и инфраструктура","IT және инфрақұрылым","IT жана инфраструктура"],
  "Industrial Cybersecurity": ["Промышленная кибербезопасность","Өнеркәсіптік киберқауіпсіздік","Өнөр жай киберкоопсуздугу"],
  "Internet Infrastructure": ["Инфраструктура интернета","Интернет инфрақұрылымы","Интернет инфраструктурасы"],
  "IoT & Edge Computing": ["Интернет вещей и периферийные вычисления","Заттар интернеті және шеткі есептеулер","Нерселер интернети жана четки эсептөөлөр"],
  "Linux Kernel": ["Ядро Linux","Linux ядросы","Linux өзөгү"],
  "Mechanical Engineering": ["Машиностроение","Машина жасау","Машина куруу"],
  "Mobility Technology": ["Транспортные технологии","Көлік технологиялары","Транспорт технологиялары"],
  "Motorsport Engineering": ["Инженерия автоспорта","Автоспорт инженериясы","Автоспорт инженериясы"],
  "Observability": ["Наблюдаемость","Бақыланушылық","Байкоо"],
  "Open Source": ["Открытый код","Ашық код","Ачык код"],
  "Operations": ["Операционная деятельность","Операциялық қызмет","Операциялык иш"],
  "Quantum Computing": ["Квантовые вычисления","Кванттық есептеулер","Кванттык эсептөөлөр"],
  "Race Engineering": ["Гоночная инженерия","Жарыс инженериясы","Жарыш инженериясы"],
  "Semiconductors": ["Полупроводники","Жартылай өткізгіштер","Жарым өткөргүчтөр"],
  "Sports Technology": ["Спортивные технологии","Спорт технологиялары","Спорт технологиялары"],
  "Storage Systems": ["Хранение данных","Деректер сақтау","Маалымат сактоо"],
  "Technology": ["Технологии","Технологиялар","Технологиялар"],
  "Telecommunications": ["Телекоммуникации","Телекоммуникациялар","Телекоммуникациялар"],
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
