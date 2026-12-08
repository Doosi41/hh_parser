# GRIDJOBS — Motorsport careers

GRIDJOBS lists current vacancies from racing teams, championships and
motorsport employers. Each card opens a verified employer or ATS posting.

Start with Node.js 24 or newer.

```sh
./start.sh
```

Open http://127.0.0.1:4189/. Search and filter by employer, discipline, country,
experience or work format. Bookmarks are stored in your browser.

## Sources and refresh

`resolver/racing-sources.ts` is the active source registry. It contains
official career indexes, narrowly scoped ATS tenants and source diagnostics.
The application collects public employer career pages, [Personio XML feeds](https://support.personio.de/hc/en-us/articles/360001674232-Integrate-positions-from-Personio-into-your-website-via-XML),
[Pinpoint posting feeds](https://developers.pinpointhq.com/docs/jobs-json-endpoint)
and [Oracle recruiting requisitions](https://docs.oracle.com/en/cloud/saas/human-resources/farws/api-recruiting-ce-job-requisitions.html).

The collector obeys robots policies, validates public HTTPS destinations and
redirects, checks the individual listing and available expiry information,
and removes duplicate posting URLs and talent pools. Missing work format
and seniority remain unspecified. The feed refreshes every 15 minutes and
may serve a recent verified cache for up to one hour if a source fails.
The public API reports each source status, ATS and counts. Unsupported or
unavailable sources contribute no unverified cards.

```sh
npm test
npm run test:live
npm run backfill
```
