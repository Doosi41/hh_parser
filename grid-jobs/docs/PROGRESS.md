# GRIDJOBS implementation progress

## Governing specification and safeguards

- The complete 188-line `GRIDJOBS_CODEX.md` was read from `/home/doosi41/.local/share/Trash/files/GRIDJOBS_CODEX.md` and is the technical source of truth.
- Existing uncommitted work and branch `gridjobs-kyrgyzstan` are preserved. No deploy, push, commit, or process termination was performed.
- Keep local service on `127.0.0.1:4189`; maximum three concurrent source requests; no persistent local worker; Vercel reads saved snapshots and does not crawl employers on each API request.
- Do not invent vacancies, employer URLs, visa eligibility, or source access. Unknown remains distinct from eligible. Production persistence requires configured GitHub snapshot storage/refresh workflow and is not claimed until remotely tested.

## Stage 1 — architecture audit: complete

- Runtime: Node.js 24 + TypeScript browser application; local Node HTTP server; Vercel API function.
- Source adapters and ATS resolution are under `backend/resolver/`; feed aggregation is in `backend/job-feed.ts`, `backend/regional-feed.ts`, and `backend/industry-feed.ts`.
- Root registry contains 109 general employer candidates; motorsport catalog is a separate 17-source registry. Candidate count is not the same as connected sources.
- Before changes, serverless API requests collected sources at read time, risking function timeouts and relying on process or `/tmp` cache. Local server also ran a 15-minute all-catalog refresh interval.
- Existing Formula 1 visual theme, filters, pagination, catalog tabs, and localStorage saved jobs were retained.

## Stage 2 — policy and report: implemented, coverage still needs discovery

- Added/retained strict IT-role selection, prohibited employer/industry exclusions, direct verified job URL checks, public URL/redirect protections and candidate eligibility review.
- Generated live source/industry coverage matrix at `docs/INDUSTRY_COVERAGE.json`. It distinguishes live, unavailable, unsupported and robots-blocked sources; configured registry rows are not counted as connected.
- Current saved snapshot: 483 unique verified jobs after cross-catalog ID deduplication, 514 rows across the catalogs; 151 source-feed records (126 industry, 8 regional, 17 racing), of which 116 are reported live/cached across the three catalogs. Feed-record counts can include the same organization in different catalogs.
- 27 jobs have explicit Kyrgyzstan availability evidence; 456 remain unknown; incompatible restrictions are excluded. Location counts and experience counts are in the coverage JSON. Experience categories can overlap when a title explicitly signals mixed levels.
- Snapshot technology evidence currently uses title and tags only; vacancy descriptions are not retained in the public snapshot. Current keyword evidence counts are in the coverage JSON.

## Stage 3 — bounded source expansion: partially complete

- Kept the configured 109-company and 17-team source registries and their direct ATS/career adapters. Industry matrix includes 87 represented industry labels; each line reports investigated employers, live sources, unavailable/blocked sources, verified vacancies, reasons, and next action.
- Global sources were refreshed live on 2026-12-08 UTC and the last-good catalog snapshot saved. Industry integration checks passed for official/ATS links and robots-aware SmartRecruiters behavior.
- Not all 109 candidates have been newly researched in this pass, and source gaps remain (see matrix). No unsupported/blocked source was bypassed.

## Stage 4 — persistent snapshot and Vercel read API: implemented locally, remote automation pending owner setup

- Vercel requests load a bounded JSON snapshot from a fixed public raw GitHub host, fall back to the bundled last-known snapshot, cache briefly in process, and expose freshness metadata. They do not scrape employers per request.
- Added atomic snapshot refresh that retains the prior snapshot if a run yields no live sources or no verified jobs; refresh is bounded to three concurrent public requests.
- Added a daily scheduled/manual GitHub Actions workflow that writes only to the non-deploying `gridjobs-data` branch. This is defined but cannot be confirmed operational until the repo's Actions token/permissions and branch setup are tested remotely.
- Removed the local periodic worker. No paid storage was added.

## Stage 5 — UI, tests, local service: partially complete

- Added profile-specific technology skill picker with AND/OR matching, visa sponsorship status, and relocation status filters. Skill matching uses explicit vacancy title/tag/description evidence and does not narrow the default catalog.
- New parser records `skills_mentioned` from available vacancy fields. `skills_required` and `skills_preferred` remain optional and are not fabricated when source evidence does not distinguish them.
- Build passed; all 33 unit tests passed. `npm run test:industry` passed 2/2 live source checks. The first motorsport live test timed out at 26 seconds; after raising the test limit, it passed 1/1 in about 44 seconds.
- Updated local build smoke-tested on temporary port 4190: home 200 and industry API 200 with 483 jobs and fresh snapshot metadata. The current 4189 page also serves the updated HTML filters, but its API is still the already-running old process.
- Requested port 4189 was already occupied by a Grid Jobs server and returned 200, but its older API response still showed 682 jobs/109 sources. I did not stop it without owning its process; the modified build is not currently loaded at 4189.

## Next checkpoints

1. Restart the existing Grid Jobs service on port 4189 so it loads this build; the current listener could not be safely identified/stopped from this workspace.
2. Audit remaining unverified employer candidates in small batches and add only documented, allowed feeds.
3. Test the GitHub Actions snapshot path with maintainer-controlled repo configuration before claiming remote persistence.
4. Re-run build/unit checks after later edits; update the coverage JSON only from an actual source refresh.
