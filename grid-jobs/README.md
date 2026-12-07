# Grid Jobs

A remote job aggregator built with TypeScript for both the browser and the server.

```sh
./start.sh
```

Open http://127.0.0.1:4176/. Set `PORT` to use another port.
The launcher requires Node.js 24+ and npm. It checks `PATH`, `NODE_BIN_DIR`,
and `~/.local/share/grid-jobs/node/bin`.

Every job card credits its source and opens the original listing.
Bookmarks are stored in your browser. The hero image was created with ImageGen.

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
  supply public posting metadata. The app reads the first page of each board
  and opens the original job when you click a card.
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

**View listing** opens a direct employer or hiring-platform page. If none is
available, the card shows an explicitly labeled link to the job board. **Direct links
only** filters out cards without an employer URL.
