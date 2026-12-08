# Grid Jobs

A remote job aggregator built with TypeScript for both the browser and the server.

```sh
./start.sh
```

Open http://127.0.0.1:4189/. Set `PORT` to use another port.
The launcher requires Node.js 24+ and npm. It checks `PATH`, `NODE_BIN_DIR`,
and `~/.local/share/grid-jobs/node/bin`.

Every job card credits its source and opens the original listing.
Bookmarks are stored in your browser. The hero image was created with ImageGen.

## Employer feeds

`resolver/employers.ts` lists official careers pages and their public boards.
The direct feed reads [Greenhouse](https://docs.greenhouse.io/job-board.html),
[Lever](https://github.com/lever/postings-api), and
[Ashby](https://developers.ashbyhq.com/docs/public-job-posting-api) and verifies
the returned links against the employer board and posting ID. SmartRecruiters
is supported by the adapter. Its current API robots policy blocks automated
access, so the catalog marks that source unavailable.

International feeds take a sample of up to 16 explicitly remote IT roles per
employer at each refresh. A remote role may still have location requirements.
The Kyrgyzstan sources read official careers pages and verify individual
postings. Employer snapshots refresh on demand after 15 minutes. During an
outage, the server can reuse its last successful snapshot for up to one hour.

`GET /api/jobs` includes per-source status and counts. `collected` counts
records returned by an adapter, `verified` counts rows with a verified
destination before deduplication, and `published` counts the source's cards
in the final catalog. Employer API collection counts can include non-IT or
on-site postings before filtering.

## Sources

| Source | Feed and coverage |
| --- | --- |
| [Remote OK](https://remoteok.com/faq) | Public JSON feed |
| [Jobicy](https://jobicy.com/jobs-rss-feed) | Public remote jobs API |
| [We Work Remotely](https://weworkremotely.com/remote-job-rss-feed) | Public jobs RSS |
| [Arbeitnow](https://www.arbeitnow.com/api/job-board-api) | Public API, remote listings only |
| [Remote First Jobs](https://remotefirstjobs.com/jobs-api) | First page of the public API |
| [4dayweek.io](https://4dayweek.io/developers) | Public v2 API, remote listings only |
| [WordPress Jobs](https://jobs.wordpress.net/feed/) | RSS, listings that explicitly mention remote work |
| [Python Job Board](https://www.python.org/jobs/) | RSS, listings with a remote location |
| [Django Jobs](https://djangojobs.net/jobs/feed/) | RSS, listings marked remote |
| [Hacker News](https://hn.algolia.com/api) | The latest Who Is Hiring thread, top-level posts with structured remote job information |

Grid Jobs makes read-only requests and serves a recent sample from each source.
The server caches successful downloads for 15 minutes and can serve cached
listings if a source goes offline. Search and filters operate on this combined
sample. The UI is in English and preserves the wording supplied by job boards.

The server keeps technical roles and IT internships. It identifies them using
job titles and source tags. The category menu includes an **Internships &
Apprenticeships** view. Ambiguous listings without technical signals may be
excluded.

## Local jobs

- [Hire.kg](https://hire.kg/ru/rabota) and [DevKG](https://devkg.com/ru/rabota)
  supply research leads from their public pages. See Kyrgyzstan discovery.
- [HeadHunter](https://api.hh.ru/openapi/en/redoc) uses the official vacancies API.
  The default is Kyrgyzstan. Set `HH_REGION=ru` for Russia or `HH_AREA` to
  override the area within the selected country.
- If HeadHunter rejects anonymous requests, set `HH_ACCESS_TOKEN` and
  `HH_USER_AGENT` in an untracked `.env` file or export them in your shell.
  The token is used only by the server. Restart Grid Jobs after changing these
  settings.

## Deploy on Vercel

Import `Doosi41/hh_parser` and set **Root Directory** to `grid-jobs`.
The checked-in `vercel.json` builds the site into `dist` and exposes the jobs
feed as a Node.js Function at `/api/jobs`. Use Node.js 24.x.

For HeadHunter, set `HH_ACCESS_TOKEN` and `HH_USER_AGENT` as server-side
environment variables and redeploy after changing them.

When a source supplies a direct application URL, the card links to that URL
and retains a separate link to the source listing. For Hacker News, the app
uses a job-specific application link only when the original post contains a
single unambiguous link on a supported hiring platform.

**View listing** opens a verified employer or hiring-platform page. The public
catalog only includes jobs with a verified destination.

## Job URL resolver

`sources.ts` normalizes source records, `job-feed.ts` collects and resolves
them, and `jobs-handler.ts` serves the same JSON feed locally and on Vercel.
The Python scripts in the parent directory are independent CLI exporters.
Their `alternate_url` identifies the HeadHunter posting, and their CSV and
saved HTML are not a database for the web application.

- The resolver uses explicit application links from allowed feeds and searches
  employer career pages only after obtaining an employer URL from source
  metadata, employer links in permitted publication text, or the employer registry. It can verify a
  dedicated posting using JobPosting JSON-LD, a matching official HTML page,
  or public Greenhouse, Lever, Ashby and SmartRecruiters APIs.
- Authenticated HeadHunter enrichment reads `/vacancies/{id}` and
  `/employers/{id}`. It considers `response_url` as a candidate and
  `site_url` as a career search seed. It checks up to four IT vacancies per
  source refresh, rotating across the sample.
- A match requires a compatible title and location and enough evidence that
  the posting belongs to the employer. An incompatible requisition ID or
  ambiguous candidates leave the job unresolved. Company homepages do not
  qualify as postings. The UI prefers `direct_apply_url`, then
  `original_url`. Source-only records remain in the resolver for discovery and
  diagnostics, outside the public catalog.
- Website reads check applicable robots rules. New outbound URLs are
  accepted only over HTTPS on the default port, and DNS results must be
  public. Requests connect to the validated address. Redirects are followed
  manually and checked at every hop. The resolver sends no user cookies or
  credentials to job and careers pages. Jobicy's free feed remains linked to
  Jobicy.
- A normal API call gives the resolver five seconds and up to 18 pending
  records, with at most five workers. Cached successes and misses expire
  after six hours and 30 minutes respectively. Outside of that budget the
  resolver retains the source link internally. Verified copies win during
  deduplication.
- Resolution fields are cached in SQLite. Locally the default file is
  `grid-job-resolver.sqlite`. Set `GRID_RESOLVER_DB` to override it. On Vercel
  the default is temporary and scoped to a function instance. There was no
  existing web vacancy database to migrate. The backfill command populates
  the new cache using the currently collected feed.

```sh
npm test
npm run test:live
npm run backfill
```

## Kyrgyzstan discovery

`npm run discover` reports the size of the research registry and the
separately activated career sources. The research snapshot records employer
identities from the Hire.kg company directory and corporate IT residents from
the Creative Industries Park registry. It contains no vacancy copies or
contact information. A lead does not activate a crawler.

Hire.kg and DevKG prohibit automated extraction in their current terms. Both
are marked `research_only` and receive no automated requests. A manually
reviewed, lawfully obtained copy of one public posting can be checked offline
with `npm run discover -- hire-capture FILE ORIGINAL_URL`. The classifier
distinguishes a linked company profile from an unknown publisher and an
external application candidate from a Hire-only destination. These signals
do not establish the original publication. Verify the employer's career
site before adding it to the active registry in `resolver/employers.ts`.
`npm run discover -- employer NAME` checks an approved career index for
official career and ATS links.

O!, Beeline, Kompanion, and EPAM are read from their own career pages and
public sitemaps. EPAM samples its sitemap and requires explicit Kyrgyzstan
location data on each posting. The direct catalog prioritizes Kyrgyzstan,
Central Asia, and explicitly worldwide remote work in that order. Local
snapshots refresh every 15 minutes while the server runs on port 4189.
