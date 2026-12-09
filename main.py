import argparse
import json
import os
import re
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

import requests
from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parent
API_URL = "https://api.hh.ru"
TIMEOUT = 20
HH_HOSTS = {
    "hh.ru", "rabota.by", "hh1.az", "hh.uz", "hh.kz", "headhunter.ge", "headhunter.kg"
}


def configured_host():
    host = os.getenv("HH_HOST", "hh.ru").strip().lower()
    if host == "hh.kg":
        host = "headhunter.kg"
    if host not in HH_HOSTS:
        raise ValueError(f"Неподдерживаемый HH_HOST: {host}")
    return host


def load_config():
    with (ROOT / "config.json").open(encoding="utf-8") as file:
        config = json.load(file)
    if not isinstance(config, dict):
        raise ValueError("В config.json ожидается объект JSON.")
    queries = config.get("title_queries")
    if not isinstance(queries, list) or not queries or not all(
        isinstance(query, str) and query.strip() for query in queries
    ):
        raise ValueError("title_queries должен содержать поисковые запросы.")
    filters = config.get("filters", {})
    if not isinstance(filters, dict):
        raise ValueError("filters должен быть объектом JSON.")
    limit = config.get("limit", 30)
    if type(limit) is not int or not 1 <= limit <= 2000:
        raise ValueError("limit должен быть целым числом от 1 до 2000.")
    return queries, filters, limit


def configure_session(session, use_saved_token=True):
    user_agent = os.getenv("HH_USER_AGENT", "").strip()
    if not user_agent or not user_agent.isascii() or "@example.com" in user_agent.lower():
        raise ValueError("Задай HH_USER_AGENT в .env с реальной контактной почтой латиницей.")
    session.headers["User-Agent"] = user_agent
    token = os.getenv("HH_ACCESS_TOKEN", "").strip() if use_saved_token else ""
    if not token:
        client_id = os.getenv("HH_CLIENT_ID", "").strip()
        client_secret = os.getenv("HH_CLIENT_SECRET", "").strip()
        if bool(client_id) != bool(client_secret):
            raise ValueError("Задай оба поля: HH_CLIENT_ID и HH_CLIENT_SECRET.")
        if client_id:
            host = configured_host()
            response = session.post(
                f"{API_URL}/token",
                params={"host": host},
                data={
                    "grant_type": "client_credentials",
                    "client_id": client_id,
                    "client_secret": client_secret,
                },
                timeout=TIMEOUT,
            )
            response.raise_for_status()
            token = response.json()["access_token"]
    if token:
        session.headers["Authorization"] = f"Bearer {token}"


def search(session, queries, filters, limit, host="hh.ru"):
    per_page = min(limit, 100)
    text = "NAME:(" + " OR ".join(queries) + ")"
    params = {**filters, "host": host, "text": text, "order_by": "publication_time", "per_page": per_page}
    vacancies = {}
    for page in range(2000 // per_page):
        response = session.get(
            f"{API_URL}/vacancies", params={**params, "page": page}, timeout=TIMEOUT
        )
        response.raise_for_status()
        result = response.json()
        if page == 0:
            print("[+] Connected to HeadHunter API")
            print("[+] Searching vacancies...")
        items = result["items"]
        for vacancy in items:
            vacancies.setdefault(vacancy["id"], vacancy)
            if len(vacancies) == limit:
                return vacancies.values()
        if not items or page + 1 >= result["pages"]:
            break
    return vacancies.values()


def search_with_token_fallback(session, queries, filters, limit, host="hh.ru"):
    try:
        return search(session, queries, filters, limit, host)
    except requests.HTTPError as error:
        response = error.response
        has_saved_token = bool(os.getenv("HH_ACCESS_TOKEN", "").strip())
        has_credentials = all(os.getenv(key, "").strip() for key in ("HH_CLIENT_ID", "HH_CLIENT_SECRET"))
        if not response or response.status_code not in (401, 403) or not has_saved_token or not has_credentials:
            raise
        print("[!] HeadHunter rejected HH_ACCESS_TOKEN; retrying once with application credentials.", file=sys.stderr)
        session.headers.pop("Authorization", None)
        configure_session(session, use_saved_token=False)
        return search(session, queries, filters, limit, host)


def format_salary(salary):
    if isinstance(salary, str):
        return salary.strip() or "Not specified"
    salary = salary or {}
    lower, upper = salary.get("from"), salary.get("to")
    if lower is None and upper is None:
        return "Not specified"
    amounts = [f"{amount:,}".replace(",", " ") for amount in (lower, upper) if amount is not None]
    if lower == upper:
        bounds = amounts[0]
    elif lower is None:
        bounds = f"up to {amounts[0]}"
    elif upper is None:
        bounds = f"from {amounts[0]}"
    else:
        bounds = " – ".join(amounts)
    currency = salary.get("currency") or ""
    if currency == "RUR":
        currency = "RUB"
    return f"{bounds} {currency}".strip()


def search_remotive(queries, filters, limit):
    keywords = "|".join(re.escape(query.strip().strip('"')) for query in queries)
    matches_query = re.compile(rf"(?<![\w+#])(?:{keywords})(?![\w+#])", re.IGNORECASE)
    cutoff = datetime.now(timezone.utc) - timedelta(days=filters.get("period", 14))
    response = requests.get("https://remotive.com/api/remote-jobs", timeout=TIMEOUT)
    response.raise_for_status()
    vacancies = {}
    for job in response.json()["jobs"]:
        published = datetime.fromisoformat(job["publication_date"].replace("Z", "+00:00"))
        if published.tzinfo is None:
            published = published.replace(tzinfo=timezone.utc)
        if published < cutoff:
            continue
        tags = [tag.strip() for tag in job.get("tags") or [] if matches_query.search(tag)]
        if not matches_query.search(job["title"]) and not tags:
            continue
        vacancies.setdefault(job["id"], {
            "name": job["title"],
            "employer": {"name": job.get("company_name")},
            "area": {"name": job.get("candidate_required_location")},
            "work_format": [{"id": "REMOTE"}],
            "salary": job.get("salary"),
            "alternate_url": job["url"],
            "matching_tags": tags,
        })
        if len(vacancies) == limit:
            break
    return vacancies.values()


def print_vacancies(vacancies):
    print(f"[+] Found {len(vacancies)} vacancies")
    for number, vacancy in enumerate(vacancies, start=1):
        company = (vacancy.get("employer") or {}).get("name")
        city = (vacancy.get("area") or {}).get("name")
        experience = (vacancy.get("experience") or {}).get("name")
        remote = any(item.get("id") == "REMOTE" for item in vacancy.get("work_format") or [])
        remote = remote or (vacancy.get("schedule") or {}).get("id") == "remote"
        location = f"Remote ({city})" if remote and city else "Remote" if remote else city
        print(f"\n[{number:02d}] {vacancy['name']}")
        print(f"Company: {company or 'Not specified'}")
        print(f"Location: {location or 'Not specified'}")
        print(f"Salary: {format_salary(vacancy.get('salary'))}")
        print(f"Experience: {experience or 'Not specified'}")
        if vacancy.get("matching_tags"):
            print("Matching tags: " + ", ".join(vacancy["matching_tags"]))
        print(f"Link: {vacancy['alternate_url']}")
    print("\n[+] Search completed.")


def report_http_error(response, source):
    message = f"Ошибка {source} API: HTTP {response.status_code}"
    try:
        payload = response.json()
    except ValueError:
        payload = {}
    if isinstance(payload, dict):
        description = payload.get("description") or payload.get("error")
        if not description and isinstance(payload.get("errors"), list):
            description = ", ".join(
                item["type"] for item in payload["errors"]
                if isinstance(item, dict) and isinstance(item.get("type"), str)
            )
        if isinstance(description, str):
            if description:
                message += f" — {description}"
                if description == "invalid_client":
                    message += ". Проверь, что Client ID и Client Secret скопированы из одной одобренной заявки HeadHunter и без пробелов."
    print(message, file=sys.stderr)
    if source == "HeadHunter" and response.status_code in (401, 403):
        if response.request and response.request.url.split("?", 1)[0] == f"{API_URL}/token":
            print("hh отклонил запрос токена. Проверь OAuth-данные приложения в .env.", file=sys.stderr)
        elif response.request and response.request.headers.get("Authorization"):
            print("Проверь срок действия токена и права приложения.", file=sys.stderr)
        else:
            print("Запрос отправлен без OAuth-токена. Укажи HH_ACCESS_TOKEN или пару HH_CLIENT_ID и HH_CLIENT_SECRET в .env.", file=sys.stderr)
    if request_id := response.headers.get("X-Request-ID"):
        print(f"Request ID: {request_id.split(',')[0].strip()}", file=sys.stderr)


def main():
    parser = argparse.ArgumentParser(description="Поиск вакансий через API")
    parser.add_argument("--source", choices=("hh", "remotive"), default="hh")
    args = parser.parse_args()
    source = "Remotive" if args.source == "remotive" else "HeadHunter"
    load_dotenv(ROOT / ".env")
    try:
        queries, filters, limit = load_config()
        if args.source == "remotive":
            print("[+] Searching vacancies on Remotive...")
            vacancies = search_remotive(queries, filters, limit)
        else:
            host = configured_host()
            with requests.Session() as session:
                configure_session(session)
                vacancies = search_with_token_fallback(session, queries, filters, limit, host)
        print_vacancies(vacancies)
    except requests.HTTPError as error:
        report_http_error(error.response, source)
        return 1
    except (requests.RequestException, OSError, ValueError, KeyError) as error:
        print(f"Не удалось получить вакансии: {error}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
