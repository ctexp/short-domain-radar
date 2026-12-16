import { isAdmin } from '../_lib/admin-auth.js';
import { memoryOverrides } from '../_lib/overrides.js';

export const PROVIDERS = {
  yunamo: { name: 'Yunamo', zones: ['loc.cc', 'gv.uy'], officialUrl: 'https://yunamo.com/', registerUrl: 'https://yunamo.com/' },
  freedns: { name: 'freedns.my', zones: ['kz.ci', 'xyz.ci', 'pvf.cc'], officialUrl: 'https://freedns.my/whois.php', registerUrl: 'https://freedns.my/account/new-domain.php' },
  seus: { name: 'PublicFreeSuffix', zones: ['fs.kg', 'bg5.net', 'is-a.si'], officialUrl: 'https://s.eus/zh/whois', registerUrl: 'https://s.eus/' },
  zerexa: { name: 'Zerexa', zones: ['fj.kg'], officialUrl: 'https://nic.fj.kg/api', registerUrl: 'https://nic.fj.kg/' },
  furrydns: { name: 'FurryDNS', zones: ['xwx.me'], officialUrl: 'https://www.furrydns.com/whois/', registerUrl: 'https://www.furrydns.com/' },
  wwxx: { name: 'DNS WWXX', zones: ['wwxx.uk'], officialUrl: 'https://dns.wwxx.uk/', registerUrl: 'https://dns.wwxx.uk/' },
  dnshe: { name: 'DNSHE', zones: ['bbroot.com', 'l.cd', 'bot.cd'], officialUrl: 'https://dnshe.com/', registerUrl: 'https://dnshe.com/' },
};

const DAILY_ANONYMOUS_LIMIT = 3;
const MEMORY_TTL_MS = 60 * 1000;
const memoryCache = new Map();
const memoryQuota = new Map();

function json(body, status = 200, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers },
  });
}

function normalizeDomain(value) {
  let domain = String(value || '').trim().toLowerCase();
  domain = domain.replace(/^https?:\/\//, '').split('/')[0].split('?')[0];
  return domain.replace(/\.$/, '');
}

function providerFor(domain) {
  return Object.entries(PROVIDERS).find(([, provider]) => provider.zones.some((zone) => domain.endsWith(`.${zone}`)));
}

function isValidDomain(domain, zone) {
  const prefix = domain.slice(0, -(zone.length + 1));
  return prefix && prefix.length <= 63 && /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(prefix);
}

function result(provider, domain, status, extra = {}) {
  return { provider, domain, status, officialUrl: officialUrl(provider, domain), registerUrl: PROVIDERS[provider].registerUrl, checkedAt: new Date().toISOString(), ...extra };
}

function officialUrl(provider, domain) {
  const base = PROVIDERS[provider].officialUrl;
  if (provider === 'freedns') return `${base}?domain=${encodeURIComponent(domain)}`;
  if (provider === 'yunamo') return `https://yunamo.com/whois/${encodeURIComponent(domain)}`;
  if (provider === 'furrydns') return `https://www.furrydns.com/whois/?q=${encodeURIComponent(domain)}`;
  return base;
}

function pruneMemory() {
  const now = Date.now();
  for (const [key, item] of memoryCache) if (item.expiresAt <= now) memoryCache.delete(key);
  const day = new Date().toISOString().slice(0, 10);
  for (const [key, item] of memoryQuota) if (item.day !== day) memoryQuota.delete(key);
  for (const [key, item] of memoryOverrides) if (item.expiresAt && item.expiresAt <= now) memoryOverrides.delete(key);
}

export async function saveOverride(env, domain, provider, status) {
  const key = `domain-status:${domain}`;
  if (status === 'available') {
    memoryOverrides.delete(key);
    if (env.DOMAIN_OVERRIDES) await env.DOMAIN_OVERRIDES.delete(key);
    return;
  }
  if (status !== 'registered') return;
  const value = { domain, provider, status: 'registered', permanent: true, checkedAt: new Date().toISOString() };
  memoryOverrides.set(key, value);
  if (env.DOMAIN_OVERRIDES) await env.DOMAIN_OVERRIDES.put(key, JSON.stringify(value));
}

export async function consumeQuota(env, request) {
  const ip = (request.headers.get('CF-Connecting-IP') || request.headers.get('x-forwarded-for') || 'anonymous').split(',')[0].trim();
  const day = new Date().toISOString().slice(0, 10);
  const key = `domain-check:${day}:${ip}`;
  if (env.QUERY_LIMITS) {
    const current = Number(await env.QUERY_LIMITS.get(key) || 0);
    if (current >= DAILY_ANONYMOUS_LIMIT) return { allowed: false, remaining: 0 };
    await env.QUERY_LIMITS.put(key, String(current + 1), { expirationTtl: 60 * 60 * 24 * 2 });
    return { allowed: true, remaining: DAILY_ANONYMOUS_LIMIT - current - 1 };
  }
  const current = memoryQuota.get(key) || { day, count: 0 };
  if (current.count >= DAILY_ANONYMOUS_LIMIT) return { allowed: false, remaining: 0 };
  current.count += 1;
  memoryQuota.set(key, current);
  return { allowed: true, remaining: DAILY_ANONYMOUS_LIMIT - current.count };
}

async function queryYunamo(domain) {
  const response = await fetch(`https://yunamo.com/api/public/whois/${encodeURIComponent(domain)}`, { headers: { accept: 'application/json' } });
  if (response.status === 404) return result('yunamo', domain, 'available', { message: 'Yunamo 未找到该域名记录，当前看起来可以注册。' });
  if (!response.ok) throw new Error(`Yunamo HTTP ${response.status}`);
  const data = await response.json();
  return result('yunamo', domain, 'registered', {
    message: 'Yunamo 已找到该域名记录。',
    details: { status: data.status, registeredAt: data.registered_at, expiresAt: data.expires_at, nameservers: data.nameservers },
  });
}

function stripHtml(html) {
  return html.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&').replace(/\s+/g, ' ').trim();
}

async function queryFreeDns(domain) {
  const response = await fetch(`https://freedns.my/whois.php?domain=${encodeURIComponent(domain)}`, { headers: { accept: 'text/html', 'user-agent': 'short-domain-radar/1.0' } });
  const text = stripHtml(await response.text()).toLowerCase();
  if (!response.ok || /please wait a moment|temporarily suspended|too many requests|hold-[a-z0-9-]+/.test(text)) throw new Error('UPSTREAM_RATE_LIMITED');
  const available = /no match:\s+.*? is not registered in freedns or in dnshe under/.test(text);
  const registered = /source:\s*(?:dnshe|freedns)|status:\s*(?:active|ok|registered)/.test(text);
  if (available) return result('freedns', domain, 'available', { message: 'freedns.my 未找到该域名记录，当前看起来可以注册。' });
  if (registered) return result('freedns', domain, 'registered', { message: 'freedns.my 已找到该域名记录。' });
  throw new Error('freedns.my 返回了无法识别的查询结果');
}

async function querySeus(domain) {
  const response = await fetch(`https://s.eus/api/whois?domain=${encodeURIComponent(domain)}`, { headers: { accept: 'application/json' } });
  if (!response.ok) throw new Error(`SEUS HTTP ${response.status}`);
  const data = await response.json();
  if (data.state === 'found') return result('seus', domain, 'registered', { message: 'SEUS 已找到该域名记录。' });
  if (data.state === 'nomatch' && data.registrable === true) return result('seus', domain, 'available', { message: 'SEUS 未找到该域名记录，当前看起来可以注册。' });
  throw new Error('SEUS 返回了无法识别的查询结果');
}

async function queryZerexa(domain) {
  const response = await fetch(`https://nic.fj.kg/api/whois?domain=${encodeURIComponent(domain)}&format=json`, { headers: { accept: 'application/json' } });
  if (response.status === 404) return result('zerexa', domain, 'available', { message: 'Zerexa 未找到该域名记录，当前看起来可以注册。' });
  if (!response.ok) throw new Error(`Zerexa HTTP ${response.status}`);
  const data = await response.json();
  if (data.found === true) return result('zerexa', domain, 'registered', { message: 'Zerexa 已找到该域名记录。' });
  if (data.found === false || data.status === 'not_found') return result('zerexa', domain, 'available', { message: 'Zerexa 未找到该域名记录，当前看起来可以注册。' });
  throw new Error('Zerexa 返回了无法识别的查询结果');
}

async function queryFurryDns(domain) {
  const response = await fetch('https://pwfcgdrorwpdzatxavdt.supabase.co/functions/v1/whois/lookup', {
    method: 'POST',
    headers: {
      apikey: 'sb_publishable_KWmBOppH3DRoJf4-g9UCwQ_qLUZojRR',
      'content-type': 'application/json',
      accept: 'application/json',
    },
    body: JSON.stringify({ action: 'lookup', q: domain }),
  });
  if (!response.ok) throw new Error(`FurryDNS HTTP ${response.status}`);
  const data = await response.json();
  const lookup = data.result || data;
  if (lookup.found === true) return result('furrydns', domain, 'registered', { message: 'FurryDNS 已找到该域名记录。' });
  if (lookup.found === false && lookup.reason === 'NOT_REGISTERED') {
    return result('furrydns', domain, 'available', { message: 'FurryDNS 未找到该域名记录，当前看起来可以注册。' });
  }
  throw new Error('FurryDNS 返回了无法识别的查询结果');
}

async function queryDnshe(domain, env) {
  if (!env.DNSHE_API_KEY || !env.DNSHE_API_SECRET) throw new Error('DNSHE_API_NOT_CONFIGURED');
  const zone = PROVIDERS.dnshe.zones.find((candidate) => domain.endsWith(`.${candidate}`));
  const label = domain.slice(0, -(zone.length + 1));
  const url = new URL('https://api005.dnshe.com/index.php');
  url.searchParams.set('m', 'domain_hub');
  url.searchParams.set('endpoint', 'subdomains');
  url.searchParams.set('action', 'list');
  url.searchParams.set('search', label);
  url.searchParams.set('rootdomain', zone);
  url.searchParams.set('per_page', '10');
  url.searchParams.set('fields', 'id,subdomain,rootdomain,full_domain,status,created_at,updated_at,expires_at,never_expires');
  const response = await fetch(url, {
    headers: {
      'X-API-Key': env.DNSHE_API_KEY,
      'X-API-Secret': env.DNSHE_API_SECRET,
      accept: 'application/json',
    },
  });
  if (!response.ok) throw new Error(`DNSHE HTTP ${response.status}`);
  const data = await response.json();
  if (data.success !== true || !Array.isArray(data.subdomains)) throw new Error('DNSHE 返回了无法识别的查询结果');
  const matched = data.subdomains.find((item) => String(item.full_domain || '').toLowerCase() === domain);
  if (matched) {
    return result('dnshe', domain, 'registered', {
      message: 'DNSHE 当前 API 账号中已找到该域名记录。',
      details: {
        status: matched.status,
        registeredAt: matched.created_at,
        updatedAt: matched.updated_at,
        expiresAt: matched.expires_at,
        neverExpires: matched.never_expires,
        scope: 'api-account',
      },
    });
  }
  return result('dnshe', domain, 'unknown', {
    message: 'DNSHE API 仅能确认当前账号名下的域名；当前账号未找到该名称，不能据此判断全局可注册。',
    details: { scope: 'api-account', accountMatch: false },
  });
}

async function queryWwxx(domain) {
  const suffix = 'wwxx.uk';
  const name = domain.slice(0, -(suffix.length + 1));
  const response = await fetch(`https://dns.wwxx.uk/api/check?name=${encodeURIComponent(name)}&suffix=${suffix}`, { headers: { accept: 'application/json' } });
  if (!response.ok) throw new Error(`WWXX HTTP ${response.status}`);
  const data = await response.json();
  if (data.ok !== true || typeof data.status !== 'string') throw new Error('WWXX 返回了无法识别的查询结果');
  if (data.status === 'available') return result('wwxx', domain, 'available', { message: data.msg || 'WWXX 当前可以申请。' });
  if (['registered', 'taken'].includes(data.status)) return result('wwxx', domain, 'registered', { message: data.msg || 'WWXX 已找到该域名记录。' });
  if (['reserved', 'unavailable'].includes(data.status)) return result('wwxx', domain, 'unavailable', { message: data.msg || 'WWXX 当前不可申请。' });
  throw new Error('WWXX 返回了无法识别的查询状态');
}

export async function queryProvider(provider, domain, env) {
  if (provider === 'yunamo') return queryYunamo(domain);
  if (provider === 'freedns') return queryFreeDns(domain);
  if (provider === 'seus') return querySeus(domain);
  if (provider === 'zerexa') return queryZerexa(domain);
  if (provider === 'furrydns') return queryFurryDns(domain);
  if (provider === 'dnshe') return queryDnshe(domain, env);
  if (provider === 'wwxx') return queryWwxx(domain);
  throw new Error('provider has no automated query adapter');
}

export async function onRequestPost({ request, env }) {
  pruneMemory();
  let payload;
  try { payload = await request.json(); } catch { return json({ error: '请求格式无效。' }, 400); }
  const domain = normalizeDomain(payload.domain);
  const entry = providerFor(domain);
  if (!entry) return json({ error: '暂不支持这个域名后缀。目前支持 loc.cc、gv.uy、kz.ci、xyz.ci、pvf.cc、fs.kg、bg5.net、is-a.si、fj.kg、xwx.me、wwxx.uk。' }, 400);
  const [provider, config] = entry;
  const zone = config.zones.find((candidate) => domain.endsWith(`.${candidate}`));
  if (!isValidDomain(domain, zone)) return json({ error: '请输入合法的单标签域名，例如 hello.loc.cc。' }, 400);

  const key = `${provider}:${domain}`;
  const cached = memoryCache.get(key);
  const admin = await isAdmin(request, env);
  if (cached && cached.expiresAt > Date.now()) return json({ ...cached.value, cached: true, remaining: admin ? null : null, admin });
  const quota = admin ? { allowed: true, remaining: null } : await consumeQuota(env, request);
  if (!quota.allowed) return json({ error: '匿名查询次数已用完，请明天再试。', remaining: 0 }, 429, { 'retry-after': '86400' });

  try {
    const value = await queryProvider(provider, domain, env);
    await saveOverride(env, domain, provider, value.status);
    memoryCache.set(key, { value, expiresAt: Date.now() + MEMORY_TTL_MS });
    return json({ ...value, remaining: quota.remaining, admin });
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    const upstreamLimited = detail === 'UPSTREAM_RATE_LIMITED';
    return json({
      error: detail === 'DNSHE_API_NOT_CONFIGURED'
        ? 'DNSHE API 尚未配置，请打开官方页面复核。'
        : upstreamLimited
        ? `${config.name} 暂时限制了服务器查询，请打开官方页面直接复核。`
        : '服务商查询暂时不可用，请稍后重试或打开官方页面确认。',
      code: upstreamLimited ? 'provider_rate_limited' : 'provider_unavailable',
      provider,
      domain,
      officialUrl: officialUrl(provider, domain),
      remaining: quota.remaining,
    }, 503);
  }
}
