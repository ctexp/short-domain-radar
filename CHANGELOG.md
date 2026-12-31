# Changelog

## Unreleased

- Added the public DNSHE WHOIS API to the query page; scheduled scanning keeps DNS candidates and performs precise WHOIS checks only for user-initiated queries.
- Documented the distinction between the public `endpoint=whois` lookup and the account-scoped `subdomains/list` management API; credentials are injected only as server-side secrets to avoid bulk-scan rate limits.
- Removed DNSHE's ineffective official import form because it could not preserve the queried domain; the WHOIS query is now the single useful query entry.
- Added WWXX's `kk5.uk` zone using the same public availability API, with three- and four-letter recommendations, direct queries and cross-suffix search; total coverage increased from 14 to 15 zones.
- Added evidence-level labels and warnings to Featured Recommendations, distinguishing WHOIS/API-verified results, public-list filtering, and DNS-only candidates that require provider-page verification.
- Added freedns.my's `nl0.net` and FurryDNS's `furry.biz`, reusing each provider's two-/three-letter scanning, recommendation and query logic; total coverage increased from 15 to 17 zones.
- Made the freedns.my exclusion-list refresh tolerate temporary region blocks, rate limits and network errors by keeping the last valid snapshot.

## v1.1.0 — Provider expansion and verification improvements

- Added Yunamo's `gv.uy` zone by reusing the `loc.cc` DNS validation, reserved-word filtering, public WHOIS verification, direct lookup, and cross-suffix search paths; only popular three- and four-letter words are scanned.
- Corrected Yunamo recommendations so DNS-free candidates must pass the public WHOIS check; registered, timed-out, rate-limited or unknown names are not shown as available. The provider page now displays WHOIS verification statistics.
- Audited and synchronized public provider facts across all seven providers: label lengths, entry/invite requirements, Cloudflare hosting, quotas, validity/renewal, and reserved names.
- Corrected the current freedns.my rule for new accounts (3 names with 180-day renewal) and DNSHE's published 3+2 quota and annual renewal model.
- Marked unresolved fields as `未核实` and recorded the dated sources and findings in `research/providers.md`.
- Corrected README and homepage wording that overstated PFS fixed label lengths, WWXX's complete supported range, or independent Cloudflare-zone support.

- Added the DNS WWXX provider and `wwxx.uk` provider page.
- Added three-letter and four-letter recommendations; two-letter names are intentionally excluded.
- Added public availability API checks through `https://dns.wwxx.uk/api/check` without using the registration endpoint.
- Added WWXX support to the admin query selector, permanent registered-domain overrides and the overview navigation.
- WWXX scheduled scanning uses the provider availability API because the zone returns wildcard-like DNS responses.
- Added cross-suffix and provider search on the homepage; users can compare one name across supported suffixes and reach the provider entry for available results. One search consumes one anonymous quota unit and returns partial results when a provider fails.
- Moved the full featured-name list from the homepage to a dedicated `featured.html` tab to reduce homepage density.
- Added a rotating recent-changes banner to the featured page for newly registered and newly released names.
- Documented the Cloudflare Access production `pages.dev` protection gap as a known issue; no Bulk Redirect was added.

## v1.0.0 — Stable baseline

This is the first stable release of Short Domain Radar. The Git tag points to the last code commit of the stable feature set; deployment secrets and Cloudflare KV data live outside Git and must be preserved separately when rolling back.

### Product scope

- Static radar for 12 free/public suffix zones across six providers.
- Daily DNS-based scanning using Cloudflare and Google DoH cross-checks for A and NS records.
- Provider pages with zone counts, featured names, search filtering, changes, unknown results and registration guidance.
- Copyable full domain names and official provider verification links.

### On-demand WHOIS / registration checks

The Pages Function at `functions/api/check.js` normalizes provider responses into `available`, `registered` or an upstream/unknown error:

- Yunamo: `loc.cc`, public WHOIS API.
- freedns.my: `kz.ci`, `xyz.ci`, `pvf.cc`, official WHOIS page parsing.
- PublicFreeSuffix / SEUS: `fs.kg`, `bg5.net`, `is-a.si`, public WHOIS JSON API.
- Zerexa: `fj.kg`, public WHOIS JSON API.
- FurryDNS: `xwx.me`, its public WHOIS lookup function.
- DNSHE: remains an official-page entry only. Its documented API currently requires API Key + Secret in the real environment, so no credentials are stored in this project.

WHOIS responses are reduced to status information. Registration contact details are not returned to the frontend or stored by the radar.

### Permanent registered-domain exclusion

- A provider response that explicitly confirms `registered` writes `domain-status:<fqdn>` to `DOMAIN_OVERRIDES`.
- The record is permanent and hides the domain from featured names, available lists and overview counts, even after a later daily snapshot refresh.
- An explicit later `available` response removes the override.
- Timeouts, rate limits and unknown responses never change recommendation status.
- Legacy 24-hour override records are migrated to permanent records by `/api/overrides`; the v1.0.0 migration was also applied to the remote KV namespace.

### Anonymous quota and administrator

- Anonymous users receive three queries per IP per UTC day.
- Identical results are cached for 60 seconds and do not consume another query.
- `QUERY_LIMITS` KV makes quota state shared across Worker instances.
- `/admin` provides the fixed `admin` account with an `ADMIN_PASSWORD` Secret.
- Admin sessions use signed HttpOnly cookies and bypass anonymous query limits.
- The admin page currently provides unlimited checks for the supported WHOIS zones; user registration and per-user quota management are intentionally out of scope for v1.0.0.

### Required Cloudflare configuration

- Pages Functions are under `functions/`.
- Secret: `ADMIN_PASSWORD`.
- KV binding: `DOMAIN_OVERRIDES`.
- KV binding: `QUERY_LIMITS`.
- `.dev.vars` is local-only and ignored by Git.

### Known limitations

- freedns.my can rate-limit Cloudflare's shared outbound Worker IP. The UI now explains this and links to official WHOIS instead of presenting it as a domain status.
- FurryDNS support currently covers `xwx.me`; other FurryDNS suffixes are not included in the radar's supported-zone list.
- SEUS and Zerexa official pages do not accept a reliable prefilled-domain URL, so their official fallback links open the query page without auto-filling.

### Rollback

```bash
git fetch origin
git checkout v1.0.0
npx wrangler pages deploy . --project-name short-domain-radar
```

Rolling back code does not roll back `DOMAIN_OVERRIDES` or `QUERY_LIMITS`. Treat KV state as separately managed production data.
