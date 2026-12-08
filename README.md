# CLI-парсер вакансий HeadHunter

`main.py` получает JSON через `GET https://api.hh.ru/vacancies` и выводит
подходящие вакансии со ссылками в терминал.

## Запуск

```sh
python -m venv .venv
. .venv/bin/activate
python -m pip install -r requirements.txt
python main.py
```

Перед первым запуском откройте `.env` и подставьте свою контактную почту
в `HH_USER_AGENT`. Для авторизации задайте готовый токен в `HH_ACCESS_TOKEN`
либо заполните `HH_CLIENT_ID` и `HH_CLIENT_SECRET`. Во втором случае скрипт
запросит токен приложения по OAuth2 при запуске. Значения из терминала
имеют приоритет над `.env`.

Данные приложения выдаёт [кабинет разработчика hh](https://dev.hh.ru/admin).
Без токена hh может запросить CAPTCHA. [Документация API](https://api.hh.ru/openapi/redoc)

## Поиск без токена через Remotive

```sh
python main.py --source remotive
```

Этот режим получает JSON из [публичного API Remotive](https://remotive.com/remote-jobs/api)
и выводит удалённые вакансии. Ключевые слова из `title_queries` ищутся в
названиях и тегах вакансий. Режим использует `filters.period`
и `limit`. Остальные поля `filters` относятся к hh. Географические ограничения
Remotive показывает в строке `Location`. Опыт работы отдельным полем API не отдаёт.

## Фильтры

В `config.json` измените `title_queries` (варианты названий вакансий),
`filters` (параметры поиска API hh) и `limit` (количество в выводе).
По умолчанию поиск охватывает 14 дней и две категории опыта: без опыта и
1–3 года. Чтобы искать только удалённые вакансии, добавьте в `filters`
`"work_format": "REMOTE"`. Для поиска в Бишкеке добавьте `"area": "2760"`.
