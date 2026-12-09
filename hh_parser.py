import argparse
import csv
import json
import os
import sys
from pathlib import Path
from html.parser import HTMLParser
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode, urljoin, urlsplit
from urllib.request import Request, urlopen

import requests
from dotenv import load_dotenv

from main import configure_session, configured_host, report_http_error

ROOT = Path(__file__).resolve().parent
API_URL = "https://api.hh.ru/vacancies"
HH_HOSTS = {"hh.ru", "rabota.by", "hh1.az", "hh.uz", "hh.kz", "headhunter.ge", "headhunter.kg"}


class SavedSearchParser(HTMLParser):
    def __init__(self):
        super().__init__()
        self.vacancies = {}
        self.vacancy_id = None
        self.vacancy_url = None
        self.title = []

    def handle_starttag(self, tag, attrs):
        if tag != "a":
            return
        self.vacancy_id = None
        self.title = []
        url = urlsplit(urljoin("https://hh.ru", dict(attrs).get("href") or ""))
        hostname = (url.hostname or "").lower()
        if url.scheme != "https" or not (
            hostname in HH_HOSTS or any(hostname.endswith("." + suffix) for suffix in HH_HOSTS)
        ):
            return
        prefix, _, vacancy_id = url.path.rstrip("/").rpartition("/")
        if prefix == "/vacancy" and vacancy_id.isascii() and vacancy_id.isdecimal():
            self.vacancy_id = vacancy_id
            self.vacancy_url = f"https://{url.hostname}/vacancy/{vacancy_id}"

    def handle_data(self, data):
        if self.vacancy_id:
            self.title.append(data)

    def handle_endtag(self, tag):
        if tag != "a" or not self.vacancy_id:
            return
        title = " ".join("".join(self.title).split())
        if title:
            self.vacancies.setdefault(self.vacancy_id, {
                "name": title,
                "alternate_url": self.vacancy_url,
            })
        self.vacancy_id = None


def read_saved_searches(paths, limit):
    vacancies = {}
    for path in paths:
        parser = SavedSearchParser()
        with open(path, encoding="utf-8-sig") as page:
            parser.feed(page.read())
        parser.close()
        for vacancy_id, vacancy in parser.vacancies.items():
            vacancies.setdefault(vacancy_id, vacancy)
            if len(vacancies) == limit:
                return vacancies.values()
    if not vacancies:
        raise ValueError("В сохранённых файлах нет ссылок на вакансии hh.")
    return vacancies.values()


def search_vacancies(filters, limit, headers, host="hh.ru"):
    per_page = min(limit, 100)
    seen = set()
    for page in range(2000 // per_page):
        params = {**filters, "host": host, "page": page, "per_page": per_page}
        request = Request(
            API_URL + "?" + urlencode(params, doseq=True),
            headers=headers,
        )
        with urlopen(request, timeout=20) as response:
            result = json.load(response)
        for vacancy in result["items"]:
            vacancy_id = vacancy["id"]
            if vacancy_id in seen:
                continue
            seen.add(vacancy_id)
            yield vacancy
            if len(seen) == limit:
                return
        if page + 1 >= result["pages"] or not result["items"]:
            return


def vacancy_row(vacancy):
    salary = vacancy.get("salary") or {}
    return (
        vacancy["name"],
        (vacancy.get("employer") or {}).get("name"),
        (vacancy.get("area") or {}).get("name"),
        salary.get("from"),
        salary.get("to"),
        salary.get("currency"),
        vacancy.get("published_at"),
        vacancy["alternate_url"],
    )


def report_http_error(error):
    print(f"Ошибка API hh: HTTP {error.code}.", file=sys.stderr)
    try:
        payload = json.load(error)
    except (ValueError, OSError):
        payload = {}
    if isinstance(payload, dict):
        description = payload.get("description")
        if isinstance(description, str):
            print(description, file=sys.stderr)
        if any(
            isinstance(item, dict) and item.get("type") == "bad_user_agent"
            for item in (payload.get("errors") or [])
        ):
            print("Проверьте название приложения и контактную почту в HH_USER_AGENT.", file=sys.stderr)
    if error.code in (401, 403):
        if os.environ.get("HH_ACCESS_TOKEN"):
            print("Проверьте срок действия токена и права доступа к API hh.", file=sys.stderr)
        else:
            print(
                "HH_ACCESS_TOKEN не задан. Получите токен приложения hh по инструкции в README.md.",
                file=sys.stderr,
            )


def main():
    parser = argparse.ArgumentParser(description="Выгрузка вакансий HeadHunter в CSV")
    parser.add_argument("text", nargs="?", help="Должность или поисковый запрос")
    parser.add_argument("--html", action="append", metavar="FILE", help="Сохранённая страница поиска hh")
    parser.add_argument("--area", action="append", help="ID региона hh. Можно повторять")
    parser.add_argument("--bishkek", action="store_true", help="Искать вакансии в Бишкеке")
    parser.add_argument("--experience", help="Код опыта из справочника hh")
    parser.add_argument("--remote", action="store_true", help="Только удалённая работа")
    parser.add_argument("--salary", type=int, help="Желаемая зарплата")
    parser.add_argument("--currency", help="Код валюты hh для фильтра по зарплате")
    parser.add_argument("--only-with-salary", action="store_true", help="Только с зарплатой")
    parser.add_argument("--days", type=int, choices=range(1, 31), metavar="1–30")
    parser.add_argument("--limit", type=int, default=50, help="Максимум вакансий (1–2000)")
    parser.add_argument("--output", default="vacancies.csv", help="Путь к CSV")
    args = parser.parse_args()
    if not 1 <= args.limit <= 2000:
        parser.error("--limit должен быть от 1 до 2000")
    if args.salary is not None and args.salary <= 0:
        parser.error("--salary должен быть больше нуля")
    if args.currency and args.salary is None:
        parser.error("для --currency укажите --salary")
    if args.html and any((
        args.text is not None, args.area, args.bishkek, args.experience, args.remote,
        args.salary is not None, args.currency, args.only_with_salary, args.days,
    )):
        parser.error("при --html задайте поисковые фильтры на сайте hh перед сохранением")
    if not args.html and not (args.text or "").strip():
        parser.error("укажите поисковый запрос")

    load_dotenv(ROOT / ".env")
    user_agent = os.environ.get("HH_USER_AGENT", "")
    if not args.html and not user_agent:
        parser.error("задайте HH_USER_AGENT с названием приложения и контактной почтой")
    if not args.html and not user_agent.isascii():
        parser.error("HH_USER_AGENT должен содержать только ASCII-символы; укажите контактную почту латиницей")
    if not args.html and "@example.com" in user_agent.lower():
        parser.error("замените адрес из примера в HH_USER_AGENT на свою контактную почту")
    headers = {"User-Agent": user_agent}
    host = "hh.ru"
    if not args.html:
        host = configured_host()
        session = requests.Session()
        try:
            configure_session(session)
        except requests.HTTPError as error:
            report_http_error(error.response, "HeadHunter")
            session.close()
            return 1
        headers = dict(session.headers)
        session.close()

    areas = list(args.area or [])
    if args.bishkek:
        areas.append("2760")

    filters = {
        "text": args.text,
        "area": areas or None,
        "experience": args.experience,
        "work_format": "REMOTE" if args.remote else None,
        "salary": args.salary,
        "currency": args.currency,
        "only_with_salary": "true" if args.only_with_salary else None,
        "period": args.days,
        "order_by": "publication_time",
    }
    filters = {key: value for key, value in filters.items() if value is not None}

    try:
        if args.html:
            vacancies = read_saved_searches(args.html, args.limit)
        else:
            try:
                vacancies = search_vacancies(filters, args.limit, headers, host)
            except HTTPError as error:
                if error.code not in (401, 403) or not os.environ.get("HH_ACCESS_TOKEN", "").strip() or not all(
                    os.environ.get(key, "").strip() for key in ("HH_CLIENT_ID", "HH_CLIENT_SECRET")
                ):
                    raise
                print("[!] HeadHunter rejected HH_ACCESS_TOKEN; retrying once with application credentials.", file=sys.stderr)
                session = requests.Session()
                configure_session(session, use_saved_token=False)
                headers = dict(session.headers)
                session.close()
                vacancies = search_vacancies(filters, args.limit, headers, host)
        rows = [vacancy_row(item) for item in vacancies]
        with open(args.output, "w", encoding="utf-8-sig", newline="") as output:
            writer = csv.writer(output)
            writer.writerow((
                "Вакансия", "Компания", "Город", "Зарплата от", "Зарплата до",
                "Валюта", "Опубликовано", "Ссылка",
            ))
            writer.writerows(rows)
    except HTTPError as error:
        with error:
            report_http_error(error)
        return 1
    except requests.HTTPError as error:
        if error.response is not None:
            report_http_error(error.response, "HeadHunter")
        else:
            print("Не удалось получить токен HeadHunter.", file=sys.stderr)
        return 1
    except requests.RequestException as error:
        print(f"Не удалось подключиться к HeadHunter: {type(error).__name__}", file=sys.stderr)
        return 1
    except (URLError, OSError, ValueError, KeyError) as error:
        print(f"Не удалось выгрузить вакансии: {error}", file=sys.stderr)
        return 1

    print(f"Выгружено вакансий: {len(rows)}. Файл: {args.output}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
