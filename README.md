<a href="https://workparser.vercel.app/"><img src="docs/readme/hero.svg" alt="GRIDJOBS — Motorsport, Technology and HeadHunter careers" width="100%"></a>

**Открытый каталог вакансий в автоспорте и гражданских технологических отраслях.**

GRIDJOBS собирает реальные вакансии гоночных команд, работодателей Центральной Азии и международных технологических компаний. Вакансии работодателей ведут на их карьерные страницы или в системы найма; вакансии вкладки HH открываются на HeadHunter.

[Открыть GRIDJOBS](https://workparser.vercel.app/) · [Как внести вклад](CONTRIBUTING.md) · [Лицензия MIT](LICENSE)

## Команды Motorsport

| Red Bull Racing | Scuderia Ferrari |
| --- | --- |
| ![Болид Red Bull Racing на трассе](grid-jobs/frontend/public/team-photos/red-bull.jpg) | ![Красный болид Ferrari](grid-jobs/frontend/public/team-photos/ferrari.jpg) |
| **Mercedes-AMG F1** | **Aston Martin F1** |
| ![Кузов болида Mercedes-AMG](grid-jobs/frontend/public/team-photos/mercedes.jpg) | ![Колесо и кузов болида Aston Martin](grid-jobs/frontend/public/team-photos/aston-martin.jpg) |

[Вакансии команд](https://workparser.vercel.app/?catalog=racing#vacancies) · [Авторы фотографий](grid-jobs/frontend/public/team-photos/CREDITS.md)

<img src="docs/readme/overview.svg" alt="The grid — возможности" width="100%">

## Возможности

- Каталоги Motorsport, HH и All industries.
- Поиск и фильтры по работодателю, категории, стране, опыту и формату работы.
- Избранные вакансии сохраняются в браузере.
- Источники включают публичные ATS API и официальные карьерные страницы.
- Ссылки на главную страницу компании не выдаются за прямые ссылки на вакансию.
- Неизвестные требования к гражданству, разрешению на работу, визе или релокации обозначаются как `Unknown`.

<br>

<img src="docs/readme/start.svg" alt="Get started — запуск и API" width="100%">

## GRIDJOBS: локальный запуск

Нужен Node.js 24 или новее.

```sh
cd grid-jobs
npm install
npm run build
PORT=4189 npm start
```

Откройте [http://127.0.0.1:4189](http://127.0.0.1:4189). Альтернативно из `grid-jobs/` можно запустить `./start.sh`.

Если порт 4189 уже занят, в терминале работающего сервера нажмите `Ctrl+C`, затем запустите его снова.

### Каталоги и API

| Каталог | Endpoint |
| --- | --- |
| Motorsport | `/api/jobs` |
| HH | `/api/jobs?catalog=regional` |
| All industries | `/api/jobs?catalog=industry` |

### Команды разработки

```sh
cd grid-jobs
npm run build
npm test
npm run test:live
npm run test:industry
npm run discover -- audit
npm run report
```

Live-проверки зависят от доступности внешних источников и соблюдают их публичные ограничения. Состав работодателей и вакансий меняется со временем; актуальные счётчики возвращает API каталога.

## Структура репозитория

```text
.
├── tools/
│   └── hh-parser/           # CLI для HeadHunter и Remotive, конфигурация и CSV
└── grid-jobs/
    ├── frontend/            # интерфейс, стили и статические ресурсы
    ├── backend/             # API-логика, источники вакансий и сервер
    ├── shared/              # общие типы
    └── api/                 # тонкие Vercel entrypoints
```

<br>

<img src="docs/readme/cli.svg" alt="Command line — HeadHunter и Remotive" width="100%">

## JavaScript CLI-парсер HeadHunter

Отдельный CLI-парсер хранится в `tools/hh-parser/`. Он получает вакансии через API HeadHunter и умеет искать удалённые вакансии через Remotive.

```sh
cd tools/hh-parser
npm ci
node main.js
```

Перед первым запуском настройте корневой `.env` по образцу `.env.example`: укажите контактную почту в `HH_USER_AGENT`, домен каталога в `HH_HOST` (например, `hh.kz` или `headhunter.kg`) и задайте **токен приложения** в `HH_ACCESS_TOKEN` либо пару `HH_CLIENT_ID` и `HH_CLIENT_SECRET`. `HH_ACCESS_TOKEN` — это OAuth access token из кабинета приложения, не ID пользователя, не ID приложения и не Client ID. Если сохранённый токен будет отвергнут, парсер один раз попробует получить новый через Client ID/Secret. Значения из окружения имеют приоритет над `.env`. Данные приложения и токен находятся в [кабинете разработчика hh.kz](https://dev.hh.kz/admin); документация — [API HeadHunter](https://api.hh.ru/openapi/redoc).

Для поиска без токена через публичный API Remotive:

```sh
node main.js --source remotive
```

Для HeadHunter CLI получает роли из категории «Информационные технологии» в справочнике HH и ищет вакансии по каждой роли без ограничения по опыту и ключевым словам. Регион выбирается через `HH_HOST`; чтобы ограничить поиск конкретным регионом, задайте `HH_AREA` в `.env` (например, `2760` для Бишкека). API HH возвращает не более 2000 результатов на один запрос по роли; если результатов больше, CLI сообщит об этом. `title_queries`, `filters.period` и `limit` в `config.json` используются для Remotive. Географические ограничения удалённых вакансий указывает источник.

### Выгрузка в CSV

Команды выполняются из `tools/hh-parser/`. Для поиска через API используются те же настройки HeadHunter. Сохранённые страницы можно обрабатывать без токена.

```sh
node hh_parser.js "Backend" --bishkek --remote --limit 100 --output backend.csv
node hh_parser.js --html page1.html --html page2.html --output saved.csv
node hh_parser.js --help
```

<br>

<img src="docs/readme/contribute.svg" alt="Open source — вклад в проект" width="100%">

## Источники и вклад в проект

Мы не принимаем фиктивные вакансии и ссылки, подмену ссылки на вакансию ссылкой на сайт компании. Для GRIDJOBS действуют ограничения по источникам и содержанию: см. [CONTRIBUTING.md](CONTRIBUTING.md).

Изменения GRIDJOBS вносятся в `grid-jobs/`; README веб-каталога находится в [grid-jobs/README.md](grid-jobs/README.md). Клиентский код находится в `grid-jobs/frontend/`, серверная реализация — в `grid-jobs/backend/`, общие типы — в `grid-jobs/shared/`. Для CLI нужен Node.js 24 или новее.

## Лицензия

Проект распространяется по лицензии [MIT](LICENSE).
