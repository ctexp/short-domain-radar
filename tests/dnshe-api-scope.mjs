#!/usr/bin/env node

// Live, opt-in smoke test. Credentials are supplied through the environment
// and are never written to the repository or printed.
const key = process.env.DNSHE_API_KEY;
const secret = process.env.DNSHE_API_SECRET;
if (!key || !secret) {
  console.log('SKIP: set DNSHE_API_KEY and DNSHE_API_SECRET to run the live DNSHE API test.');
  process.exit(0);
}

const endpoint = 'https://api005.dnshe.com/index.php?m=domain_hub&endpoint=subdomains&action=list';
const headers = { 'X-API-Key': key, 'X-API-Secret': secret, accept: 'application/json' };

async function list(params = {}) {
  const url = new URL(endpoint);
  for (const [name, value] of Object.entries(params)) url.searchParams.set(name, value);
  const response = await fetch(url, { headers });
  if (!response.ok) throw new Error(`DNSHE HTTP ${response.status}`);
  const data = await response.json();
  if (data.success !== true || !Array.isArray(data.subdomains)) throw new Error('unexpected DNSHE response shape');
  return data;
}

const all = await list({ per_page: '10' });
const first = all.subdomains[0];
if (first) {
  const matched = await list({ search: first.subdomain, rootdomain: first.rootdomain, per_page: '10' });
  if (!matched.subdomains.some((item) => item.full_domain === first.full_domain)) {
    throw new Error('account-owned domain was not returned by the scoped search');
  }
}

const probe = `radar-scope-probe-${Date.now()}`;
const absent = await list({ search: probe, rootdomain: 'bbroot.com', per_page: '10' });
if (absent.subdomains.length !== 0) throw new Error('scope probe unexpectedly matched an account domain');

console.log(JSON.stringify({
  ok: true,
  accountDomainCount: all.count,
  accountRootDomains: [...new Set(all.subdomains.map((item) => item.rootdomain))],
  absentProbe: 'not found in this API account; not interpreted as globally available',
}));
