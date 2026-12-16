import { isAdmin } from '../_lib/admin-auth.js';
import { consumeQuota, queryProvider, saveOverride, PROVIDERS } from './check.js';

const TARGETS = [
  ['freedns', 'kz.ci'], ['freedns', 'xyz.ci'], ['freedns', 'pvf.cc'],
  ['dnshe', 'bbroot.com'], ['dnshe', 'l.cd'], ['dnshe', 'bot.cd'],
  ['seus', 'fs.kg'], ['seus', 'bg5.net'], ['seus', 'is-a.si'],
  ['zerexa', 'fj.kg'], ['furrydns', 'xwx.me'], ['yunamo', 'loc.cc'], ['yunamo', 'gv.uy'], ['wwxx', 'wwxx.uk'],
];

function json(body, status = 200, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers },
  });
}

function normalizeName(value) {
  return String(value || '').trim().toLowerCase().replace(/\.$/, '');
}

function validName(name) {
  return name.length > 0 && name.length <= 63 && /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(name);
}

function manualResult(provider, zone, name) {
  return {
    provider,
    providerName: PROVIDERS[provider].name,
    zone,
    domain: `${name}.${zone}`,
    status: 'manual',
    message: '该服务商暂未接入免 Key 自动查询，请打开官方页面复核。',
    officialUrl: PROVIDERS[provider].officialUrl,
    registerUrl: PROVIDERS[provider].registerUrl,
  };
}

export async function onRequestPost({ request, env }) {
  let payload;
  try { payload = await request.json(); } catch { return json({ error: '请求格式无效。' }, 400); }
  const name = normalizeName(payload.name);
  if (!validName(name)) return json({ error: '请输入只包含字母、数字或连字符的单标签名称。' }, 400);

  const admin = await isAdmin(request, env);
  const quota = admin ? { allowed: true, remaining: null } : await consumeQuota(env, request);
  if (!quota.allowed) return json({ error: '匿名查询次数已用完，请明天再试。', remaining: 0 }, 429, { 'retry-after': '86400' });

  const results = new Array(TARGETS.length);
  let index = 0;
  async function worker() {
    while (true) {
      const current = index++;
      if (current >= TARGETS.length) return;
      const [provider, zone] = TARGETS[current];
      const domain = `${name}.${zone}`;
      if (provider === 'dnshe') {
        results[current] = manualResult(provider, zone, name);
        continue;
      }
      try {
        const value = await queryProvider(provider, domain, env);
        await saveOverride(env, domain, provider, value.status);
        results[current] = { ...value, providerName: PROVIDERS[provider].name, zone };
      } catch (error) {
        results[current] = {
          provider,
          providerName: PROVIDERS[provider].name,
          zone,
          domain,
          status: 'unknown',
          message: error instanceof Error && error.message === 'UPSTREAM_RATE_LIMITED'
            ? `${PROVIDERS[provider].name} 暂时限制了服务器查询，请打开官方页面复核。`
            : '服务商查询暂时不可用，请稍后重试或打开官方页面确认。',
          officialUrl: PROVIDERS[provider].officialUrl,
          registerUrl: PROVIDERS[provider].registerUrl,
        };
      }
    }
  }
  await Promise.all(Array.from({ length: 3 }, worker));
  results.sort((a, b) => {
    const rank = { available: 0, manual: 1, unknown: 2, unavailable: 3, registered: 4 };
    return (rank[a.status] ?? 9) - (rank[b.status] ?? 9) || a.domain.localeCompare(b.domain);
  });
  return json({ name, results, remaining: quota.remaining, admin });
}
