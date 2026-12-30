# Free subdomain providers — research for the Cloudflare-hosted short-domain radar

Research date: 2026-12-07. Official sources first; forum posts only as secondary and labelled as such.
Facts that could not be verified from an official source are marked **UNVERIFIED**.

## Public Suffix List status (live check, 2026-12-07; `nl0.net` / `furry.biz` added 2026-12-30)

Checked against the live list at
`https://raw.githubusercontent.com/publicsuffix/list/master/public_suffix_list.dat`
(crawled 2026-12-07 04:18 UTC, 31,899 lines). The twelve zones configured at
that time are expected to be present as
bare entries in the PRIVATE section, i.e. each zone is itself a public suffix.
A subdomain of any of them can therefore be added as a regular Cloudflare zone
(or NS-delegated) — the PSL is not a blocker for any of them.

On 2026-12-30 the two newly added zones were re-checked against the live list
(`curl -sSL https://publicsuffix.org/list/public_suffix_list.dat`):
`nl0.net` (line 13996, FreeDNS block) and `furry.biz` (line 16852, TransFur.io
block). Both are bare PRIVATE-section entries, like `kz.ci` (line 13994) and
`xwx.me` (line 16853). The radar now covers 17 zones.

| Zone | In PSL? | PSL context (comment block in the list) |
| --- | --- | --- |
| kz.ci | Yes (L26136) | FreeDNS block (with pvf.cc, xyz.ci) |
| pvf.cc | Yes (L26134) | FreeDNS block |
| xyz.ci | Yes (L26138) | FreeDNS block |
| nl0.net | Yes (checked 2026-12-30) | FreeDNS block (same provider as kz.ci) |
| bbroot.com | Yes | DNSHE block (configured from the current DNSHE PSL update) |
| l.cd | Yes | DNSHE block (configured from the current DNSHE PSL update) |
| bot.cd | Yes | DNSHE block (configured from the current DNSHE PSL update) |
| fs.kg | Yes (L29525) | `// PublicFreeSuffix : https://publicfreesuffix.org`, submitted by Ethan Walker `<contact@fs5.net>` |
| bg5.net | Yes (L29527) | Same PublicFreeSuffix block |
| is-a.si | Yes (L29529) | Same PublicFreeSuffix block |
| fj.kg | Yes (L31835) | `// Zerexa domains : https://nic.fj.kg`, submitted by Zerexa Team `<admin@zerexa.net>` |
| xwx.me | Yes (L31162) | `// TransFur.io : https://www.transfur.io`, submitted by Aether `<furry@org.digital>` |
| furry.biz | Yes (line 16852, checked 2026-12-30) | TransFur.io / FurryDNS block (same provider as xwx.me) |

## DNSHE — bbroot.com, l.cd, bot.cd

These three DNSHE zones use DNS candidates with standard reserved-word
exclusions during scheduled scans. The provider's public WHOIS API is used
only for user-initiated precise queries, because bulk requests hit the API
rate limit.

### DNSHE WHOIS browser investigation — 2026-12-16

The authenticated DNSHE page at `https://my.dnshe.com/index.php?m=domain_hub&view=whois` performs this request when the user clicks “查询 WHOIS”. The radar does not use the separate “copy domain and open official page” form because it cannot preserve the queried domain:

```http
POST https://my.dnshe.com/index.php?m=domain_hub&module_action=ajax_whois_lookup
Content-Type: application/json
X-Csrf-Token: <session-specific token>
Cookie: <logged-in DNSHE session cookies>

{"domain":"vip.l.cd"}
```

The response contains `data.registered`, `data.status`, `data.created_at`,
`data.expires_at`, `data.name_servers`, and redacted registrant fields. A
request without the logged-in Cookie and CSRF session returned HTTP 401 with
`auth_required: true`. The documented server-to-server path is:
`GET https://api005.dnshe.com/index.php?m=domain_hub&endpoint=whois&domain=...`.
With replacement credentials tested on 2026-12-16, it returned
`registered: true` for `vip.l.cd` and `neo.bbroot.com`, and
`registered: false` / `status: unregistered` for `foo.example.com`. The
account-scoped `subdomains/list` endpoint remains unsuitable for global WHOIS.

## 1. freedns.my — kz.ci, pvf.cc, xyz.ci, nl0.net

| Item | Finding |
| --- | --- |
| Operator website | https://freedns.my/ |
| Registration / application page | Console "New name" flow after sign-in; sign-in page https://freedns.my/request.php (shows GitHub / NodeLoc / VC.CI NIC sign-in buttons). Public list https://freedns.my/domains.php. Policy/docs https://freedns.my/doc.php. WHOIS https://freedns.my/whois.php. Source https://github.com/KevinWhite-387/freedns-my. Contact support@freedns.my / master@freedns.my. |
| Label length (min / max) | No length restriction published in the policy/docs. Short labels are issued (the public list contains 1-letter `x.asia.ci` and 2-letter names such as `it.asia.ci`, `lp.asia.ci`, `cd.kz.ci`). Single-character names are in the reserved category (per the request form; doc Step 8 says only "a few names are kept"). |
| Quota | Tension between sources. Homepage FAQ (read 2026-12-07) claims "unlimited domain quotas". Policy doc rule 7 says the registry "may limit how many names one address may hold" (no number published). Secondary — operator post on NodeLoc t/120885 (2026-12-05, read 2026-12-05): after deleting 12,000 bot accounts, NEW accounts must bind GitHub + NodeLoc and Star the GitHub repo, after which quota is unlimited; without binding only 2 domains; the operator says the rule is "not yet formally in effect" and old accounts are explicitly unaffected. Treat the 2-domain cap as a pending new-account rule, not a current limit on existing accounts. |
| PSL | Yes — all three zones (see table above). |
| Cloudflare-hosted | Yes, verified live 2026-12-07 (both Google and Cloudflare DoH): `psl.pvf.cc` NS = `jake.ns.cloudflare.com` + `karina.ns.cloudflare.com`. Doc Step 6: for PSL zones the holder can point the name at their own name servers in the console ("My own name servers"), applied immediately, no review. Zone NS: kz.ci → a.ns.dnshe.org / b.ns.dnshe.org; pvf.cc → ns1/ns2.freedns.my; xyz.ci → a.nic.dnshe.org / b.nic.dnshe.org. |
| Review | None. Doc Step 4: "No manual review is involved" — the name is checked against reserved/block lists and issued immediately. (An earlier NodeLoc note claimed review had become automatic; the official doc says immediate issuance, which matches.) |
| Records required | At least one A, AAAA or CNAME for the name itself; 1–4 rows at registration. After activation the console also edits MX, SRV, CAA, TXT (up to 120 records per name), sub-names (e.g. www), wildcards, TTL 60s–24h, dynamic DNS and API tokens. Private/loopback/link-local/CGNAT/documentation addresses are refused. |
| Expiry / renewal | Free including renewals; no expiry concept published. Names stay free "for as long as you use it"; the registry asks that DNS keep resolving and the contact mailbox stay reachable. No renewal action documented. |
| Reserved names | "A few names are kept by the registry and cannot be self-served. Ask the operator with a short explanation." (doc Step 8). Single-character names are in the reserved category. Policy rule 2: trademark-infringing / impersonating names are suspended. Rule 7: names registered only to resell or park are refused. |
| Public list of registered names | YES — https://freedns.my/domains.php, 703 active names as of 2026-12-07 (was 591 on 2026-12-05), 4 pages, with zone, records and registration date. Pending/rejected/suspended requests are not listed. Caveat: the list includes names that publish NO DNS records (e.g. `club.kz.ci`, `ee.kz.ci`, `io.kz.ci`, `kg.kz.ci`, `demo.kz.ci`, `forum.kz.ci`, `freedns.kz.ci`, all registered 2026-11-21, shown with `-` records) — these answer NXDOMAIN but are NOT free. The radar must exclude list members from "free" even when DNS says NXDOMAIN. Note the list appears to cover only the new-system names; older DNSHE-era names with records are caught by DNS Status 0. |
| Counts (homepage, 2026-12-07) | 703 names registered, 16 open suffixes, $0 forever, 1 operator. Per-zone active counts from the Dec 5 read: kz.ci 3,123; pvf.cc 3,100; xyz.ci 3,986 (homepage counters at the time; re-check at build time). |

## 2. s.eus (PublicFreeSuffix) — fs.kg, bg5.net, is-a.si

Operator: Public Free Suffix (PFS), run by the SEUS Community, since 2025-01-01.
Non-profit, community-run. Website https://www.publicfreesuffix.org/;
code/docs repo https://github.com/PublicFreeSuffix/PublicFreeSuffix (the README
is the main official rule source); registration via the SEUS domain console at
https://s.eus/ (the console path `s.eus/domains` comes from a secondary source
only — a direct fetch returned no readable text, so it is not confirmed).
Machine-readable suffix list:
https://raw.githubusercontent.com/PublicFreeSuffix/PublicFreeSuffix/main/public_sld_list.json
(lists only `status`, operator, `created_at` per zone — no label-length or
quota fields). Zone creation dates: is-a.si 2026-10-04; bg5.net 2026-10-20;
fs.kg 2026-11-14. Zone-count discrepancy between official sources: the
website says "6 live suffixes" (bg5.net, is-a.si, nastu.net, us.mw, fs.kg,
pfsdns.org); the README says "Seven live zones" (adds tun.re).

### Verdict on the user's label-length claims — none supported by official sources

The official rule stated everywhere (site, README, all three zone launch posts)
is only: **one single label under the suffix** — e.g. `myname.is-a.si` works,
`my.name.is-a.si` does not. **No minimum or maximum label length per zone is
published anywhere official.** The README's BYOS section notes min/max label
length is a control BYOS suffix owners can set — implying lengths are
configurable per suffix — but no values are published for the PFS-owned zones.

| User's claim | Verdict |
| --- | --- |
| fs.kg allows ONLY 4-letter labels | **FALSE — contradicted by official source.** The official fs.kg launch post (2026-11-14, https://www.publicfreesuffix.org/blog/introducing-fs-kg/) says: "three-letter names, four-letter names, your project name spelled the way you actually wanted it." |
| is-a.si allows ONLY 3-letter labels | **No official support.** The official is-a.si launch post (2026-10-04, https://www.publicfreesuffix.org/blog/introducing-is-a-si/) uses generic names only (`yourname.is-a.si`, `llm.yourname.is-a.si`, `blog.yourname.is-a.si`). No length restriction stated. |
| bg5.net allows 2- and 3-letter labels | **No official support.** No dedicated bg5.net intro post was found; site/README describe it only generically ("a familiar, stable .net ending that works for any project", one label only). No length restriction stated. |

Consequence for the radar: do NOT scope fs.kg to 4-letter-only, is-a.si to
3-letter-only, or bg5.net to 2–3-letter-only on the basis of these claims.
The safe default is the same 2-letter + popular-3-letter scope as freedns.my
until the console's actual validation is observed. (The earlier
short-domain-radar seed data is consistent with this: fs.kg had 546 free
2-letter and 683 free 3-letter names in its 2026-12-04 snapshot.)

| Item | fs.kg | bg5.net | is-a.si |
| --- | --- | --- | --- |
| Operator / registration | Public Free Suffix; console at s.eus; launched 2026-11-14 | Same; created 2026-10-20 | Same; launched 2026-10-04 |
| Registration page | Console at https://s.eus/ (path s.eus/domains secondary-only) | Same | Same |
| Label length (min / max) | No official min/max; "only 4-letter" is false per official blog | No official min/max; "2- and 3-letter only" unsupported | No official min/max; "only 3-letter" unsupported |
| Quota per account | UNVERIFIED. Official wording "Claim one label under any suffix" / "One label under any suffix" is ambiguous between "one label per name" and "one name per account". Secondary source reads it as "one free label" but notes the number per account is not stated. | UNVERIFIED (same wording) | UNVERIFIED (same wording) |
| PSL | Yes (L29525), confirmed by official blog 2026-12-04: https://www.publicfreesuffix.org/blog/fs-kg-is-a-si-and-bg5-net-join-the-public-suffix-list/ | Yes (L29527), same blog post | Yes (L29529), same blog post |
| Cloudflare-hosted | Via CNAME: yes, officially supported (FAQ: "Can I connect my domain to Vercel or Cloudflare Workers? — Yes. Add the record your platform gives you (CNAME, A, or AAAA) in the console"; Deploy-anywhere section: Cloudflare Workers via CNAME, Cloudflare Pages via CNAME). As its own Cloudflare zone via NS delegation: UNVERIFIED — conflicting secondary reports (see below). | Same as fs.kg | Same as fs.kg |
| Review | Instant, not manual review ("From search to a resolving name takes minutes"; "No waiting"). Manual review is stated only for BYOS suffix-owner applications, not for registering under PFS zones. | Same | Same |
| Identity gate | SEUS account + GitHub account **at least 2 years old**, verified in the console (README + site FAQ). | Same | Same |
| Must publish / deploy | Deploy something real within **30 days**; names with no content for 30 consecutive days are reclaimed. | Same | Same |
| Expiry / renewal | Official FAQ: "no renewal fees, no expiry date, no interruptions" as long as the name stays in use. CONFLICT (secondary, UNVERIFIED): SEUS Community users report registration/renewal costing community points — "Registering is free, but it costs 100 platform points" and a post "Why did fs.kg registration/renewal increase from 10 SEC/yr to 100 SEC/yr?" This contradicts the official "no annual fees, ever" marketing — check in the console before relying on "free". | Same | Same |
| Reserved names | One published list for all zones: https://raw.githubusercontent.com/PublicFreeSuffix/PublicFreeSuffix/main/reserved_words.txt (1,059 lines — includes `api`, `www`, `mail`, `admin`, `google`, `cloudflare`, `free`, brand names, etc.). "The name must not hit the reserved words list, and standard trademark rules apply" (README/site). | Same list | Same list |
| Prohibited uses (AUP) | Phishing, fraud, gambling, pornography, malware, trademark impersonation; abuse reports at s.eus/report / abuse-report@publicfreesuffix.org. | Same | Same |
| DNS | SEUS DNS anycast (36+ nodes); records A, AAAA, MX, NS, CAA, TXT, CNAME, ALIAS, HTTPS in the console. Free hosting is a separate quota: up to 3 SEUS hosting instances per account (official blog) — hosting, not a domain quota. | Same | Same |
| Public list of registered names | NO — no equivalent of freedns.my/domains.php was found. What exists: per-name WHOIS lookup only ("the whois lookup shows the public registration info of every name on the platform"; no standalone list URL exposed). The GitHub repo has a `whois/` directory of per-name JSON files (https://github.com/PublicFreeSuffix/PublicFreeSuffix/tree/main/whois) but it is a legacy archive from the old pull-request flow — the first 100 entries are mostly `no.kg`, `tun.re`, `nastu.net`, `htu.edu.kg` names, with no fs.kg / bg5.net / is-a.si entries visible on the first page. Not a current, browsable full list. Consequence for the radar: no register cross-check is possible for these three zones; DNS-only availability with the usual false-free risk on system/reserved labels (mitigated in part by the published reserved-words list). | Same | Same |

NS-delegation detail (all three zones): no official PFS statement found.
Official docs list NS as an available record type in the console and say "No
third-party DNS setup, nothing to delegate" (README) — i.e. the default is
SEUS DNS (a.ns.fs5.net / b.ns.fs5.net). Secondary evidence conflicts:
**against** — SEUS Community user post, 2026-12-01
(https://s.eus/en/post/2954790975281328120): for `theworld.fs.kg` — "I can
only make CNAME transfers; I can't change the NS records." **For** — another
post in the same thread: "CloudFlare has synchronized the PSL. The domain
names that were previously submitted to PSL have now been properly hosted on
CloudFlare." — single user claim, UNVERIFIED, no zone/name or screenshot
evidence in the fetched text. Net: PSL listing (the usual prerequisite for
adding a subdomain as its own Cloudflare zone) is now satisfied for all three,
but whether NS delegation actually works in the console is unconfirmed and
contradicted by one user report. A live test in the console is needed to
settle it. Legacy flow: GitHub pull-request registration retired; allocations
via console from 2026-10-07 onward.

## 3. nic.fj.kg (Zerexa) — fj.kg

| Item | Finding |
| --- | --- |
| Operator website | https://nic.fj.kg/ — "Zerexa Domains", operated by ZEREXA LTD (https://www.zerexa.net/; incorporated England & Wales 2026-08-07, Companies House no. 17387793; ~2,600 users, ~1,700 in fj.kg as of Nov 2026). Note: the site is a JS app — a text fetch returns almost nothing, so most rules below rest on operator-authored NodeLoc announcements (secondary, but written by the operator), labelled as such. |
| Registration / application page | The homepage itself is the registration entry — search a name, enter email + NS, captcha, submit. No separate /register URL was found; none is reported here. |
| Label length (min / max) | Min: 1 character works in practice — live-zone scans list `1.fj.kg`, `2.fj.kg`, `a.fj.kg`, `d.fj.kg`, `f.fj.kg`, `g.fj.kg`, `q.fj.kg` (C99 subdomain scan, 276 names, 2026-11-15); a forum roundup says single-character prefixes are openly allowed. UNVERIFIED as a stated policy — no official rule found. Max: no fj.kg-specific figure found anywhere (UNVERIFIED; do not cite the generic 63-char DNS label ceiling as an operator rule). Open issue: a NodeLoc bug report says numeric prefixes error out on submit ("says it's available, but throws an error once you get redirected there") even though `1.fj.kg`, `66.fj.kg` exist — unresolved. |
| Quota | Changed Nov 2026; current default unclear. Pre-PSL blog (2026-11-16): 5 free per account, extra quota purchasable. Post-PSL operator announcement (NodeLoc t/118663, 2026-11-20): a separate PSL quota system — GitHub accounts ≥5 years old get 5 PSL quotas; holders of paid regular quota can top up by paying the difference; early ¥1 registrants refunded + 1 extra PSL quota. The operator also grants quota manually on request in forum replies. Whether a brand-new account today gets any free PSL quota without a 5-year GitHub account or payment is UNVERIFIED from readable sources — the live site (JS app) would need a browser check. |
| PSL | Yes — `fj.kg` at lines 31831–31835 of the live list (see table above); added ~2026-11-20. |
| Cloudflare-hosted | NS delegation to Cloudflare: yes, operator-supported. Operator (2026-11-20): "if you prefer Cloudflare, DNSPod, or another DNS provider, we still support custom NS." Blog: change NS to Cloudflare's in the console. Many fj.kg names resolve to Cloudflare IPs (172.66.x.x, 188.114.x.x) in zone scans. Adding as a regular Cloudflare zone: claimed but NOT verified. NodeLoc's domains list (2026-12-03) marks fj.kg "(支持CF)" and a NodeLoc thread claims CF's newest PSL pull brings 13 free domains that can all be hosted on CF now — but that thread returned HTTP 403 when opened, so the claim could not be checked directly. Against it: the operator commented ~2026-11-22 "Cloudflare hasn't pulled it yet." A live Cloudflare add-zone test is the only way to settle it. |
| Review | Appears instant/self-service (availability check → email + captcha → success message; email-code login to console). No manual review mentioned in any source found. UNVERIFIED (absence of evidence, not proof). |
| Records required | No longer mandatory. Originally the platform had no DNS at all — external NS was required at registration (Nov 16 blog). Since 2026-11-20, built-in Zerexa DNS (`ns1.dns.zerexa.net`, `ns2.dns.zerexa.net`) is the default, supporting A/AAAA/CNAME/MX/TXT/CAA/SRV; custom NS still allowed and switchable anytime. |
| Expiry / renewal | UNVERIFIED — no term length, renewal window or grace period stated in any readable source for fj.kg subdomains. Do NOT assume "free forever" or "1-year renewable". (.kg parent-registry rules — 1 year, ~30-day grace — are a different thing and must not be applied to fj.kg subdomains.) |
| Reserved names | UNVERIFIED — no reserved-name list or policy found. |
| Public list of registered names | NO — the operator publishes none that could be found (nothing on nic.fj.kg or zerexa.net). Third-party partial scans exist but are incomplete and not operator-published: C99 Subdomain Finder, 276 names on 2026-11-15 (https://subdomainfinder.c99.nl/scans/2026-11-15/fj.kg); Primitive Host lists only 16 (https://primitive.host/lists/fj.kg/). Consequence for the radar: no register cross-check is possible for fj.kg; DNS-only availability with the usual false-free risk on system/reserved labels. |
| Other | Zone scope: fj.kg is the flagship/original suffix, but the platform now offers 10+ suffixes (e.g. awa.bz, ccp.tw, 844880.xyz) and third-party domain onboarding — not fj.kg-only any more. Auth: email + password / email verification-code login; WHOIS privacy on by default (secondary, tutorial). |

## 4. furrydns (TransFur.io) — xwx.me, furry.biz

| Item | Finding |
| --- | --- |
| Operator website | https://www.furrydns.com/ (operator site). Suffix page https://www.xwx.me/. Related brand site https://www.transfur.io ("TransFur: free subdomains with real DNS on FurryDNS"). The operator also appears as "FurryBox" in videos/forums. PSL entry is submitted under TransFur.io by Aether `<furry@org.digital>`. |
| Registration / application page | "Sign up for free" on furrydns.com points to id.transfur.io (no full sign-up URL displayed on the page). Secondary (YouTube tutorial): sign-up via GitHub one-click login, no invite code. |
| Label length (min / max) | UNVERIFIED from any official source — no min/max stated on furrydns.com, xwx.me or transfur.io. Indirect evidence only: 2-character labels exist (`bx.xwx.me`, `fr.xwx.me`) and 3-character ones (`owo.xwx.me`, `wow.xwx.me`), so the practical minimum is ≤ 2. Maximum unknown (the generic 63-char DNS label limit is not the operator's stated rule). |
| Quota | Official (furrydns.com, 2026-12-07): "Hold up to 5 domains per account." Paid in internal "boxes" credit, no card: `.xwx.me` = 10 boxes to register, 5 to renew (other suffixes: .net.fly 50/5, .site.tv 50/20); daily sign-in gives 5 boxes. Conflict: a secondary YouTube tutorial (~Nov 2026) says "30 domains per account" — outdated or changed; current official page says 5. |
| PSL | Yes — `xwx.me` at line 31162 of the live list (see table above). The operator's other suffixes .net.fly and .site.tv were NOT found in the PSL. |
| Cloudflare-hosted | No official Cloudflare-specific statement. Official support for the mechanism: furrydns.com lists "delegation to your own name servers" alongside A/AAAA/CNAME/MX/TXT/SRV/CAA. Secondary (NodeLoc thread 2026-12-03): a user asked why xwx.me won't let them change NS records; another replied they had just moved theirs to CF hosting; the first user corrected himself ("NS can be changed"). A NodeLoc snippet also claims xwx.me and loc.cc can both be added to Cloudflare and Resend. Verdict: NS delegation to Cloudflare is reported working by users; adding it as a regular Cloudflare zone is plausible given the PSL listing but NOT officially confirmed — treat as secondary-supported. Caveat (secondary, unverified): a NodeLoc snippet says xwx.me is blocked in multiple regions. |
| Review | Instant, not manual review (official wording): "ready in seconds", "Full DNS management the moment you register" — no review step mentioned. |
| Records required | Official: "Domains must have at least one DNS record within 7 days of registration, or they are removed automatically." |
| Expiry / renewal | Official: renew from 90 days before to 30 days after expiry; "DNS records survive expiry." Registration term length UNVERIFIED officially; secondary (yoabocc.pages.dev) says 365 days per registration. |
| Reserved names | UNVERIFIED — no reserved-names list found on official pages. Abuse policy (xwx.me): phishing/malware/impersonation/spam reports are investigated against the registrant's account. |
| Public list of registered names | NO — no operator-published list found on furrydns.com, xwx.me or transfur.io. (TransFur shows a "Domains 35" counter and a few example domains — marketing/demo content, not a registry list.) Third-party aggregators exist but are not operator-published and disagree: primitive.host claims 87 xwx.me domains, webatla claims 9 active — neither count is reliable. Consequence for the radar: no register cross-check is possible for xwx.me; DNS-only availability with the usual false-free risk on system/reserved labels. |
| Other | Suffix status: .xwx.me and .net.fly open; .site.tv closed to new registrations (existing names keep working). Small zone: the operator ("FurryBox" account) said total registrations were under 100 as of 2026-11-15 (secondary, sb.sb forum). |

## 5. Public facts audit — 2026-12-15

This addendum is the source-of-truth review used by the provider pages. “UNVERIFIED” means that no sufficiently clear, current, public operator statement was found; it is intentionally not presented as a product guarantee. The radar's scan scope is also not evidence that a provider accepts only those label lengths.

Radar implementation note: for both Yunamo zones, the scanner first requires Cloudflare and Google DoH agreement that A and NS lookups are empty, then calls the public `/api/public/whois/{domain}` endpoint for each DNS-free candidate. HTTP 404 is treated as not found / candidate free; a successful record response is treated as registered; timeouts, rate limits and other errors remain unknown and are never recommended.

| Provider | Label length | Entry / invite | Quota | Validity / renewal | Cloudflare hosting | Reserved words |
| --- | --- | --- | --- | --- | --- | --- |
| DNSHE | No public unified min/max; UNVERIFIED | Account required; no public invite requirement found | New accounts from 2025-12-01: 3 basic + 2 referral quotas | New domains from 2026-01-01: 1 year; free renewal in the 180-day window, unlimited renewals | External NS / independent Cloudflare-zone details UNVERIFIED | No complete public list found |
| freedns.my | One label required; operator min/max UNVERIFIED | Confirmed account and at least one A/AAAA/CNAME record; no invite found | Accounts created from 2026-12-07: 3 names; older accounts keep unlimited quota | New accounts: renew every 180 days; older names keep prior “permanent” rule, still revocable | `kz.ci`, `pvf.cc`, `xyz.ci`, `nl0.net` can delegate NS to Cloudflare if the provider console permits | A small reserved set exists; complete list UNVERIFIED |
| PublicFreeSuffix | No official per-zone min/max; previous fixed-length claims unsupported | SEUS account + GitHub account at least 2 years old | “One label under any suffix” is ambiguous; per-account quota UNVERIFIED | Officially no expiry / renewal fee; community points reports conflict and are UNVERIFIED | CNAME to Workers/Pages officially supported; independent-zone NS delegation UNVERIFIED | Official list exists; local copy may differ from upstream |
| FurryDNS | No official min/max; two-character examples exist | TransFur/FurryDNS account; invite requirement not found | Official page: up to 5 domains; xwx.me and furry.biz use boxes | Renewal 90 days before through 30 days after expiry; term length UNVERIFIED | Own NS delegation supported; Cloudflare success is secondary evidence, independent zone UNVERIFIED | No public complete list found |
| Yunamo | Current public docs say 3–63 characters for `loc.cc` and `gv.uy` | GitHub/Google/NodeLoc/email login; invite requirement not found | Depends on account level; current number UNVERIFIED | Free/no-card claim public; exact expiry and recovery rules UNVERIFIED | Custom nameservers supported; `gv.uy` is reported as Cloudflare-hostable and is in PSL; exact control-panel flow should still be verified | No public complete list found |
| Zerexa / nic.fj.kg | One-character names observed; stated max UNVERIFIED | Email + NS + captcha; free-quota eligibility for a new account UNVERIFIED | Public operator announcements changed around PSL; current default UNVERIFIED | UNVERIFIED | Custom NS including Cloudflare supported by operator; independent zone UNVERIFIED | No public list found |
| DNS WWXX | Radar scope for `wwxx.uk` and `kk5.uk`: 3/4; homepage input max observed 30; complete range UNVERIFIED | Account + provider review; invite rewards advertised | Up to 3 domains per account | Long-term use and renewal advertised; exact term/window/reclaim rule UNVERIFIED | Custom NS and full DNS record set supported; independent Cloudflare zone UNVERIFIED | API exposes `reserved`; complete list UNVERIFIED |

### Primary public sources checked

- DNSHE quota announcement: <https://my.dnshe.com/announcements/4/DNSHE-Free-Domain-Registration-Quota-Optimization-Announcement.html>
- DNSHE annual renewal announcement: <https://my.dnshe.com/announcements/6/DNSHE-Free-Domain-Registration-Duration-Adjustment-Notice-Introduction-of-an-Annual-Registration-System.html>
- DNSHE public WHOIS API documentation: <https://my.dnshe.com/knowledgebase/13/DNSHE%E5%85%8D%E8%B4%B9%E5%9F%9F%E5%90%8DAPI%E4%BD%BF%E7%94%A8%E6%96%87%E6%A1%A3V2.0.html?language=chinese>
- DNSHE renewal documentation: <https://my.dnshe.com/knowledgebase/5/DNSHE-Free-Domain-Renewal-and-API-Command-Renewal-Methods.html>
- freedns.my current domain list and rules: <https://freedns.my/domains.php>
- freedns.my current FAQ: <https://freedns.my/faq.php?c=start>
- PublicFreeSuffix site and repository: <https://www.publicfreesuffix.org/> · <https://github.com/PublicFreeSuffix/PublicFreeSuffix>
- Zerexa / nic.fj.kg: <https://nic.fj.kg/>
- FurryDNS and xwx.me: <https://www.furrydns.com/> · <https://www.xwx.me/>
- Yunamo: <https://yunamo.com/>
- Yunamo public WHOIS used by the radar: <https://yunamo.com/api/public/whois/example.gv.uy>
- DNS WWXX: <https://dns.wwxx.uk/> (public availability API: `/api/check`; not a full WHOIS response)
