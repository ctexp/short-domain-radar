#!/usr/bin/env node
/**
 * Short-domain availability scan for 8 zones (port of
 * ~/workspace/freedns-scan/scan3.py, Node edition).
 *
 * Scope (per zone): 2-letter full enumeration (676) + popular 3-letter
 * wordlist only (741 words, scanner/words3.txt). No 4-letter scan.
 *
 * Method: DNS via DoH (Cloudflare primary, Google fallback), keep-alive.
 *   Status 3 (NXDOMAIN) -> free
 *   Status 0 (NOERROR)  -> taken
 *   anything else        -> unknown (never free)
 *
 * Exclusions (applied AFTER DNS, so a DNS-free name can still be excluded):
 *   freedns zones (kz.ci, pvf.cc, xyz.ci): the registry's public list
 *     (data/freedns-domains.json, short_labels) — some registered names
 *     publish no DNS records and answer NXDOMAIN although NOT free.
 *   PFS zones (fs.kg, bg5.net, is-a.si): the operator's published
 *     reserved-words list (data/pfs-reserved-words.txt).
 *   fj.kg, xwx.me: standard reserved set only (no public list exists).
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
 * Usage: node scanner/scan.mjs [zone ...]   (no args = all 8 zones)
 * The scan takes ~20 min on this VM (egress caps DoH at ~10/s); run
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

const DOH_CF = 'https://cloudflare-dns.com/dns-query?name=%s&type=A';
const DOH_GOOGLE = 'https://dns.google/resolve?name=%s&type=A';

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

async function dohOnce(url, name) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 10000);
  try {
    const r = await fetch(url.replace('%s', encodeURIComponent(name)), {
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

// One name: Cloudflare first, Google on error or transient SERVFAIL; up to 3 attempts.
async function check(name) {
  let sawServfail = false;
  for (let attempt = 0; attempt < 3; attempt++) {
    for (const url of [DOH_CF, DOH_GOOGLE]) {
      try {
        const j = await dohOnce(url, name);
        const res = classify(name, j);
        if (res) return res;
        sawServfail = true;
      } catch {
        // try fallback / retry
      }
    }
    await sleep(300 * (attempt + 1) + Math.floor(Math.random() * 200));
  }
  return [name, sawServfail ? 'unknown-2' : 'error'];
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
      const res = await scanNames(list.map((w) => `${w}.${zc.zone}`), workers);
      byLen[len] = res;
      Object.assign(all, res);
    }
    writeFileSync(path.join(OUT_DIR, `results-${zc.zone}.json`), JSON.stringify(all, null, 0));
    const zr = buildZoneResult(zc, byLen);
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
  writeFileSync(path.join(OUT_DIR, 'summary.json'), JSON.stringify(summary, null, 2));
  console.log('DONE', JSON.stringify(summary, null, 2));
}

main().catch((e) => { console.error('FATAL', e); process.exit(1); });
