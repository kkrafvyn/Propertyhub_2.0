# Secret scanning and Cloudflare

## TruffleHog

```sh
npm run security:install-trufflehog
npm run security:trufflehog:strict
```

TruffleHog 3.100.1 is downloaded from the official release with a pinned SHA-256 checksum. Scans cover available local Git history plus tracked and unignored current files, including uncommitted work. Ignored local environment files, backups and generated BLA output are excluded from the current-file snapshot. Tracked files remain in scope even if an ignore rule matches them.

Credential verification and update checks are disabled. The scanner does not log in with discovered keys. Raw scanner output and credential values are never printed or saved. The report contains detector names, file paths, line numbers and commit IDs in `security-results/trufflehog.json`.

Potential secrets fail the check. Scanner errors, timeouts and shallow history remain `UNVERIFIED`; strict mode fails. Three reviewed fixture entries match an exact file, detector and value hash. They cover the literal database password placeholder and an intentionally invalid CORS test URL, including their historical occurrences. Changing the value or moving it to another file requires review. Entire directories and detectors are not exempted.

The existing Gitleaks check remains enabled. The security workflow also runs TruffleHog and uploads only the redacted report.

## Cloudflare

```sh
npm run security:cloudflare
npm run security:cloudflare:strict
```

The audit reads public DNS/HTTPS evidence and, when credentials are present, the Cloudflare zone, TLS settings, web DNS proxy flags and rule entrypoints. It never changes live settings. Missing access remains `UNVERIFIED`. Strict mode fails incomplete checks. Rule presence alone does not prove effective protection; optional custom/rate-limit rule counts are informational.

Sign in to Cloudflare, or create an account at [Cloudflare signup](https://dash.cloudflare.com/sign-up) if needed. Start with the Free plan. Add `baytmiftah.com` and review its imported DNS records against the current provider before changing nameservers. Preserve mail, MX, SPF, DKIM, DMARC, verification and Vercel domain records. A public DNS lookup cannot inventory every subdomain or private DNS record. Check DNSSEC at the registrar before switching nameservers and plan its transition to avoid validation failures.

After the DNS inventory is reviewed and the owner approves the live switch, verify origin certificates before selecting Full (strict) TLS. Review proxy coverage for the root, `www` and `app` hosts. Keep authentication, API and payment responses out of broad cache rules; scope bot challenges so they do not interrupt callbacks and webhooks. Origin protection and compatibility with Vercel require a separate review. This integration does not migrate DNS or purchase services.

For the account audit, create a token restricted to this zone with read permissions for Zone, Zone Settings, DNS and the WAF/Rulesets APIs. Store `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ZONE_ID` in the ignored `.env.cloudflare.local` file or the process environment. Use the same names as GitHub Actions secrets for CI. Never use a `VITE_` prefix or commit the token. The Cloudflare CI job runs outside pull requests and reports missing configuration honestly.

Sources: [TruffleHog release](https://github.com/trufflesecurity/trufflehog/releases/tag/v3.100.1), [zone settings API](https://developers.cloudflare.com/api/resources/zones/subresources/settings/methods/get/), [Full (strict) TLS](https://developers.cloudflare.com/ssl/origin-configuration/ssl-modes/full-strict/).
