# Security policy

Report vulnerabilities privately to the repository owner through GitHub's private vulnerability reporting feature, if enabled. Do not include live credentials or personal data in a public issue.

The source resolver must accept only public HTTPS targets, reject private and metadata addresses, validate every redirect, enforce response-size and timeout limits, and obey robots rules and rate limits. Vercel refresh is not a public endpoint: scheduled refresh uses the GitHub Actions token with repository-scoped write permission. Never execute pull-request code with production secrets or write permissions.

Remove leaked credentials immediately, rotate them at the issuing service, and then remove the exposed value from repository history where practical. Do not paste secrets into issue reports.
