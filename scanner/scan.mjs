#!/usr/bin/env node
/**
 * Short-domain availability scan for 14 zones (port of
 * ~/workspace/freedns-scan/scan3.py, Node edition).
 *
 * Scope (per zone): 2-letter full enumeration (676), popular 3-letter
 * wordlist (741 words), and popular 4-letter wordlist where the zone allows it.
 *
 * Method: conservative DNS validation via multiple DoH resolvers.
 *   Status 3 (NXDOMAIN) -> candidate free
 *   Status 0 (NOERROR)  -> taken
 *   anything else        -> unknown (never free)
 *   A candidate is marked free only when Cloudflare and Google agree on
 *   NXDOMAIN and both resolvers also agree on NXDOMAIN for an NS query.
 *   This still cannot detect every registry-reserved name with no DNS data;
 *   provider registration data is stronger when it is available.
 *
 * Exclusions (applied AFTER DNS, so a DNS-free name can still be excluded):
 *   freedns zones (kz.ci, pvf.cc, xyz.ci): the registry's public list
 *     (data/freedns-domains.json, short_labels) — some registered names
 *     publish no DNS records and answer NXDOMAIN although NOT free.
 *   PFS zones (fs.kg, bg5.net, is-a.si): the operator's published
 *     reserved-words list (data/pfs-reserved-words.txt).
 *   Yunamo zones (loc.cc, gv.uy): standard reserved set plus public WHOIS
 *     verification for DNS-free candidates.
 *   DNSHE zones: standard reserved set plus public WHOIS verification when
 *     server-side credentials are configured.
 *   fj.kg and xwx.me: standard reserved set only (no public list exists).
 *   wwxx.uk: public availability API is used instead of DNS because the zone has wildcard-like DNS responses.
 *   All zones: the standard reserved set (zones.json `reserved`).
 *
 * Counts follow the FreeDNS radar Space convention:
 *   taken2Count = 676 - free2 - unknowns2
 *   taken3Count = 741 - free3 - unknowns3
 * (i.e. "taken" = everything not free and not unknown, which includes
 *  excluded/reserved names; unknowns are listed separately.)
 *
 * Output:
 *   data/snapshot.json          — compact snapshot the site reads
 *   scanner/out/results-<zone>.json — raw per-name status
 *   scanner/out/summary.json    — per-zone counts
 *
 * Usage: node scanner/scan.mjs [zone ...]   (no args = all 14 zones)
 * The scan is network-bound and takes longer with A+NS validation; run
 * detached via scanner/update.sh and poll the logs.
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SCANNER_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(SCANNER_DIR, '..');
const OUT_DIR = path.join(SCANNER_DIR, 'out');
const SNAPSHOT_PATH = path.join(ROOT, 'data', 'snapshot.json');

const cfg = JSON.parse(readFileSync(path.join(SCANNER_DIR, 'zones.json'), 'utf8'));
const RESERVED = new Set(cfg.reserved.map((w) => w.toLowerCase()));
const WORDS3 = readFileSync(path.join(SCANNER_DIR, cfg.words3), 'utf8')
  .split('\n').map((w) => w.trim()).filter(Boolean);
const WORDS4 = cfg.words4
  ? readFileSync(path.join(SCANNER_DIR, cfg.words4), 'utf8')
    .split('\n').map((w) => w.trim()).filter(Boolean)
  : [];
const TWO = [];
for (let a = 97; a <= 122; a++) for (let b = 97; b <= 122; b++) TWO.push(String.fromCharCode(a) + String.fromCharCode(b));
const WORDLISTS = { 2: TWO, 3: WORDS3, 4: WORDS4 };

const DOH_RESOLVERS = [
  'https://cloudflare-dns.com/dns-query?name=%s&type=%t',
  'https://dns.google/resolve?name=%s&type=%t',
];

// Provider-level checks run only after DNS says a name is free. Providers
// without an anonymous, documented check remain DNS-only and are labeled as
// such in the site; an API failure is never treated as available.
const PROVIDER_VERIFIERS = {
  dnshe: {
    method: 'DNSHE public WHOIS',
    isConfigured: () => Boolean(process.env.DNSHE_API_KEY && process.env.DNSHE_API_SECRET),
    async check(label, zone) {
      const url = new URL('https://api005.dnshe.com/index.php');
      url.searchParams.set('m', 'domain_hub');
      url.searchParams.set('endpoint', 'whois');
      url.searchParams.set('domain', `${label}.${zone}`);
      const r = await fetch(url, {
        headers: { 'X-API-Key': process.env.DNSHE_API_KEY, 'X-API-Secret': process.env.DNSHE_API_SECRET, Accept: 'application/json' },
        signal: AbortSignal.timeout(10000),
      });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const j = await r.json();
      if (j.success !== true || typeof j.registered !== 'boolean') throw new Error('invalid WHOIS response');
      if (j.registered === true) return 'taken';
      if (j.registered === false || j.status === 'unregistered') return 'free';
      return 'unknown';
    },
  },
  yunamo: {
    method: 'Yunamo public WHOIS',
    async check(label, zone) {
      const domain = label + '.' + zone;
      const r = await fetch('https://yunamo.com/api/public/whois/' + encodeURIComponent(domain), {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(5000),
      });
      if (r.status === 404) return 'free';
      if (r.ok) return 'taken';
      throw new Error('HTTP ' + r.status);
    },
  },
  fjkg: {
    method: 'Zerexa availability API',
    async check(label, zone) {
      const url = `https://nic.fj.kg/api/check-subdomain?subdomain=${encodeURIComponent(label)}&domain=${encodeURIComponent(zone)}`;
      const r = await fetch(url, { signal: AbortSignal.timeout(10000) });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const j = await r.json();
      if (j.success !== true || typeof j.available !== 'boolean') throw new Error('invalid availability response');
      return j.available ? 'free' : 'taken';
    },
  },
  wwxx: {
    method: 'WWXX availability API',
    async check(label, zone) {
      const url = `https://dns.wwxx.uk/api/check?name=${encodeURIComponent(label)}&suffix=${encodeURIComponent(zone)}`;
      const r = await fetch(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(10000) });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const j = await r.json();
      if (j.ok !== true || typeof j.status !== 'string') throw new Error('invalid availability response');
      if (j.status === 'available') return 'free';
      if (['taken', 'registered', 'reserved'].includes(j.status)) return 'taken';
      return 'unknown';
    },
  },
};

function loadExclusions(zoneCfg) {
  const ex = new Set(RESERVED);
  for (const w of zoneCfg.excluded || []) ex.add(w.toLowerCase());
  if (zoneCfg.exclusion === 'freedns') {
    const data = JSON.parse(readFileSync(path.join(ROOT, 'data', 'freedns-domains.json'), 'utf8'));
    for (const w of data.short_labels[zoneCfg.zone] || []) ex.add(w.toLowerCase());
  } else if (zoneCfg.exclusion === 'pfs') {
    const txt = readFileSync(path.join(ROOT, 'data', 'pfs-reserved-words.txt'), 'utf8');
    for (const line of txt.split('\n')) {
      const w = line.trim().toLowerCase();
      if (w) ex.add(w);
    }
  }
  return ex;
}

async function dohOnce(url, name, type) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 10000);
  try {
    const target = url.replace('%s', encodeURIComponent(name)).replace('%t', type);
    const r = await fetch(target, {
      headers: { Accept: 'application/dns-json' },
      signal: ctl.signal,
    });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return await r.json();
  } finally {
    clearTimeout(t);
  }
}

function isDelegationServfail(name, j) {
  const comments = Array.isArray(j.Comment) ? j.Comment : (j.Comment ? [j.Comment] : []);
  const target = name.toLowerCase();
  return comments.some((c) => {
    const m = String(c).match(/at delegation\s+([^\s.]+(?:\.[^\s.]+)*)\.?/i);
    return m && m[1].toLowerCase() === target;
  });
}

// Returns [name, status] or null when SERVFAIL looks transient and should be retried.
function classify(name, j) {
  const st = j.Status;
  if (st === 3) {
    const auth = Array.isArray(j.Authority) ? j.Authority : [];
    const target = name.toLowerCase();
    const selfSoa = auth.some((a) => a.type === 6 && String(a.name || '').replace(/\.$/, '').toLowerCase() === target);
    return [name, selfSoa ? 'taken' : 'free'];
  }
  if (st === 0) return [name, 'taken'];
  if (st === 2) {
    if (isDelegationServfail(name, j)) return [name, 'taken'];
    return null;
  }
  return [name, 'unknown-' + st];
}

async function queryAll(name, type) {
  return Promise.all(DOH_RESOLVERS.map((url) =>
    dohOnce(url, name, type).then((j) => classify(name, j)).catch(() => null)
  ));
}

// One name: require resolver agreement and validate free candidates with NS.
// A disagreement is deliberately treated as unknown rather than free.
async function check(name) {
  let sawUncertain = false;
  for (let attempt = 0; attempt < 3; attempt++) {
    const aResults = await queryAll(name, 'A');
    const aStatuses = aResults.filter(Boolean).map((r) => r[1]);
    if (aStatuses.includes('taken')) return [name, 'taken'];
    if (aStatuses.length !== DOH_RESOLVERS.length || aStatuses.some((s) => s !== 'free')) {
      sawUncertain = true;
    } else {
      const nsResults = await queryAll(name, 'NS');
      const nsStatuses = nsResults.filter(Boolean).map((r) => r[1]);
      if (nsStatuses.includes('taken')) return [name, 'taken'];
      if (nsStatuses.length === DOH_RESOLVERS.length && nsStatuses.every((s) => s === 'free')) {
        return [name, 'free'];
      }
      sawUncertain = true;
    }
    await sleep(300 * (attempt + 1) + Math.floor(Math.random() * 200));
  }
  return [name, sawUncertain ? 'unknown-2' : 'error'];
}

function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

// Worker pool over a shared index.
async function scanNames(names, workers) {
  const results = {};
  let idx = 0;
  let done = 0;
  async function worker() {
    while (true) {
      const i = idx++;
      if (i >= names.length) return;
      const [name, status] = await check(names[i]);
      results[name] = status;
      done++;
      if (done % 1000 === 0) console.log(`  ... ${done}/${names.length}`, { flush: true });
    }
  }
  await Promise.all(Array.from({ length: workers }, worker));
  return results;
}

async function scanAvailabilityNames(zoneCfg, labels, workers) {
  const verifier = PROVIDER_VERIFIERS[zoneCfg.provider];
  const results = {};
  let idx = 0;
  let done = 0;
  async function worker() {
    while (true) {
      const label = labels[idx++];
      if (!label) return;
      let status = 'unknown';
      try {
        status = await verifier.check(label, zoneCfg.zone);
      } catch {
        // Provider errors and rate limits remain unknown, never available.
      }
      results[`${label}.${zoneCfg.zone}`] = status;
      done++;
      if (done % 500 === 0) console.log(`  ... ${done}/${labels.length}`, { flush: true });
      await sleep(100);
    }
  }
  await Promise.all(Array.from({ length: Math.min(4, workers) }, worker));
  return results;
}

function buildZoneResult(zoneCfg, byLen) {
  const ex = loadExclusions(zoneCfg);
  const lengths = zoneCfg.lengths || [2, 3];
  const free = (res) => Object.keys(res)
    .filter((n) => res[n] === 'free')
    .map((n) => n.split('.')[0])
    .filter((w) => !ex.has(w))
    .sort();
  const unknowns = (res) => Object.keys(res)
    .filter((n) => res[n] !== 'free' && res[n] !== 'taken')
    .map((n) => n.split('.')[0])
    .sort();

  const zr = { lengths, unknowns: [] };
  for (const len of [2, 3, 4]) {
    if (!lengths.includes(len)) continue;
    const res = byLen[len] || {};
    const f = free(res);
    const u = unknowns(res);
    const total = WORDLISTS[len].length;
    zr[`free${len}`] = f;
    zr[`taken${len}Count`] = total - f.length - u.length;
    zr[`total${len}`] = total;
    zr.unknowns.push(...u);
  }
  return zr;
}

async function verifyFreeCandidates(zoneCfg, zr) {
  const verifier = PROVIDER_VERIFIERS[zoneCfg.provider];
  if (!verifier || (verifier.isConfigured && !verifier.isConfigured())) {
    zr.verification = { mode: 'dns-only', method: 'DNS + exclusion lists', checked: 0, registered: 0, unknown: 0 };
    return;
  }

  const candidates = [];
  for (const len of zr.lengths) {
    for (const label of zr[`free${len}`] || []) candidates.push({ len, label });
  }
  const statuses = new Map();
  let index = 0;
  let checked = 0;
  let registered = 0;
  let unknown = 0;
  const workers = zoneCfg.provider === 'yunamo'
    ? Math.min(12, Math.max(1, candidates.length))
    : Math.min(4, Math.max(1, candidates.length));

  async function worker() {
    while (true) {
      const candidate = candidates[index++];
      if (!candidate) return;
      const fqdn = `${candidate.label}.${zoneCfg.zone}`;
      let status = 'unknown';
      try {
        await sleep(150);
        status = await verifier.check(candidate.label, zoneCfg.zone);
      } catch {
        // Provider errors, throttling and malformed replies stay unknown.
      }
      statuses.set(fqdn, status);
      checked++;
      if (status === 'taken') registered++;
      if (status === 'unknown') unknown++;
      if (checked % 500 === 0) console.log('  WHOIS verified ' + checked + '/' + candidates.length, { flush: true });
    }
  }
  await Promise.all(Array.from({ length: workers }, worker));

  for (const len of zr.lengths) {
    const oldFree = zr[`free${len}`] || [];
    const verifiedFree = [];
    const providerUnknown = [];
    for (const label of oldFree) {
      const status = statuses.get(`${label}.${zoneCfg.zone}`);
      if (status === 'free') verifiedFree.push(label);
      else if (status === 'unknown') providerUnknown.push(label);
    }
    zr[`free${len}`] = verifiedFree;
    zr.unknowns.push(...providerUnknown);
    const dnsUnknown = zr.unknowns.filter((label) => label.length === len).length - providerUnknown.length;
    zr[`taken${len}Count`] = WORDLISTS[len].length - verifiedFree.length - dnsUnknown - providerUnknown.length;
  }
  zr.unknowns.sort();
  zr.verification = { mode: 'provider-api', method: verifier.method, checked, registered, unknown };
}

function diffChanges(prev, next) {
  if (!prev || !prev.zones) return null;
  const changes = {};
  let any = false;
  for (const [zone, cur] of Object.entries(next)) {
    const old = prev.zones[zone];
    const c = {
      newlyTaken2: [], newlyFreed2: [],
      newlyTaken3: [], newlyFreed3: [],
      newlyTaken4: [], newlyFreed4: [],
    };
    if (old) {
      const oldLens = old.lengths || [2, 3];
      const curLens = cur.lengths || [2, 3];
      for (const len of [2, 3, 4]) {
        const key = `free${len}`;
        if (!oldLens.includes(len) || !curLens.includes(len) || !old[key] || !cur[key]) continue;
        const oSet = new Set(old[key]);
        const nSet = new Set(cur[key]);
        c[`newlyTaken${len}`] = [...oSet].filter((w) => !nSet.has(w)).sort();
        c[`newlyFreed${len}`] = [...nSet].filter((w) => !oSet.has(w)).sort();
      }
    }
    if (
      c.newlyTaken2.length || c.newlyFreed2.length ||
      c.newlyTaken3.length || c.newlyFreed3.length ||
      c.newlyTaken4.length || c.newlyFreed4.length
    ) any = true;
    changes[zone] = c;
  }
  const emptyChange = () => ({
    newlyTaken2: [], newlyFreed2: [],
    newlyTaken3: [], newlyFreed3: [],
    newlyTaken4: [], newlyFreed4: [],
  });
  return any ? changes : Object.fromEntries(Object.keys(next).map((z) => [z, emptyChange()]));
}

async function main() {
  const wanted = process.argv.slice(2);
  const zones = cfg.zones.filter((z) => !wanted.length || wanted.includes(z.zone));
  if (!zones.length) { console.error('no matching zones:', wanted.join(' ')); process.exit(1); }
  const workers = Number(process.env.RADAR_WORKERS) || cfg.workers;
  console.log(`words3: ${WORDS3.length}, words4: ${WORDS4.length}, workers: ${workers}, zones: ${zones.map((z) => z.zone).join(', ')}`);
  mkdirSync(OUT_DIR, { recursive: true });

  const snapshotZones = {};
  const summary = {};
  for (const zc of zones) {
    const lengths = zc.lengths || [2, 3];
    const byLen = {};
    const all = {};
    for (const len of lengths) {
      const list = WORDLISTS[len] || [];
      console.log(`scanning ${zc.zone} (${len}-letter, ${list.length})...`);
      const res = zc.scanMethod === 'availability-api'
        ? await scanAvailabilityNames(zc, list, workers)
        : await scanNames(list.map((w) => `${w}.${zc.zone}`), workers);
      byLen[len] = res;
      Object.assign(all, res);
    }
    writeFileSync(path.join(OUT_DIR, `results-${zc.zone}.json`), JSON.stringify(all, null, 0));
    const zr = buildZoneResult(zc, byLen);
    if (zc.scanMethod === 'availability-api') {
      const checked = lengths.reduce((sum, len) => sum + (WORDLISTS[len] || []).length, 0);
      const registered = lengths.reduce((sum, len) => sum + (zr[`taken${len}Count`] || 0), 0);
      zr.verification = { mode: 'provider-api', method: PROVIDER_VERIFIERS[zc.provider].method, checked, registered, unknown: zr.unknowns.length };
    } else {
      await verifyFreeCandidates(zc, zr);
    }
    snapshotZones[zc.zone] = zr;
    const s = { lengths };
    for (const len of lengths) {
      s[`free${len}`] = zr[`free${len}`].length;
      s[`taken${len}`] = zr[`taken${len}Count`];
    }
    s.unknown = zr.unknowns.length;
    s.unknowns = zr.unknowns;
    summary[zc.zone] = s;
    console.log(`  ${zc.zone}:`, JSON.stringify(s));
  }

  // Merge with previous snapshot when scanning a subset; full run replaces.
  let prev = null;
  if (existsSync(SNAPSHOT_PATH)) {
    try { prev = JSON.parse(readFileSync(SNAPSHOT_PATH, 'utf8')); } catch { prev = null; }
  }
  const mergedZones = { ...(prev?.zones || {}), ...snapshotZones };
  const changes = diffChanges(prev, mergedZones);
  const snapshot = {
    scannedAt: new Date().toISOString(),
    zones: mergedZones,
    changes,
  };
  writeFileSync(SNAPSHOT_PATH, JSON.stringify(snapshot, null, 1));
  let previousSummary = {};
  if (wanted.length && existsSync(path.join(OUT_DIR, 'summary.json'))) {
    try { previousSummary = JSON.parse(readFileSync(path.join(OUT_DIR, 'summary.json'), 'utf8')); } catch { previousSummary = {}; }
  }
  const mergedSummary = { ...previousSummary, ...summary };
  writeFileSync(path.join(OUT_DIR, 'summary.json'), JSON.stringify(mergedSummary, null, 2));
  console.log('DONE', JSON.stringify(mergedSummary, null, 2));
}

main().catch((e) => { console.error('FATAL', e); process.exit(1); });
