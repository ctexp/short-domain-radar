# Security Notes

## Current production protection

### Custom production domain

The custom production hostname has a Cloudflare Access application protecting:

```text
getshort.kz.ci/admin
getshort.kz.ci/admin/*
getshort.kz.ci/api/admin/*
```

The policy allows the configured administrator email through Cloudflare One-Time PIN. The application still requires the radar's own `admin` password after Access authentication.

Public endpoints remain intentionally open:

```text
/api/check
/api/search-name
/api/overrides
/providers/*
```

### Preview deployments

Pages Preview Access is enabled. Random preview deployment URLs are expected to require Cloudflare Access. Preview access and the production custom domain are separate Cloudflare configurations.

## Known issue: stable `pages.dev` administrator path

Status: `known_issue`

The stable Pages hostname is:

```text
short-domain-radar.pages.dev
```

The current Access application configuration can show the `pages.dev` administrator paths in the dashboard, but an unauthenticated request to:

```text
https://short-domain-radar.pages.dev/admin
```

was observed to return the radar admin page directly instead of redirecting to Cloudflare Access. The Pages Preview Access switch protects preview deployment URLs, but Cloudflare documents that it does not automatically protect the stable `*.pages.dev` hostname or custom domains.

Do not treat the stable `pages.dev` admin URL as protected. Use the custom production hostname for administration:

```text
https://getshort.kz.ci/admin
```

### Deferred remediation options

- Add a Pages Function middleware/host guard that denies `/admin` and `/api/admin/*` when the request Host is a `pages.dev` hostname.
- Revisit Cloudflare's Pages `*.pages.dev` Access known-issue workflow and verify the result with a no-cookie request.
- Optionally redirect Pages hostnames to the custom production domain. This was intentionally not configured yet.

### Verification checklist

Use a private window or a request without cookies:

1. `getshort.kz.ci/admin` should redirect to the Cloudflare Access login page.
2. `getshort.kz.ci/api/admin/status` should be behind the same Access policy.
3. Public provider pages and `/api/check` should remain reachable without Access.
4. `short-domain-radar.pages.dev/admin` must be treated as unprotected until this known issue is resolved.

## Application-layer controls

- Admin password is stored as the Cloudflare `ADMIN_PASSWORD` Secret, never in Git.
- Admin sessions use signed HttpOnly cookies.
- Anonymous queries are limited to three per IP per UTC day through `QUERY_LIMITS` KV.
- `DOMAIN_OVERRIDES` stores permanent exclusions for domains explicitly confirmed as registered.
- WHOIS contact fields are not returned to the frontend or stored by the radar.
