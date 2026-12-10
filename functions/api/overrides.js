import { memoryOverrides } from '../_lib/overrides.js';

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
}

function zonesFromRequest(request) {
  return new Set((new URL(request.url).searchParams.get('zones') || '').split(',').map((zone) => zone.trim()).filter(Boolean));
}

export async function onRequestGet({ request, env }) {
  const zones = zonesFromRequest(request);
  const overrides = {};
  const now = Date.now();

  if (env.DOMAIN_OVERRIDES) {
    const listed = await env.DOMAIN_OVERRIDES.list({ prefix: 'domain-status:' });
    await Promise.all(listed.keys.map(async ({ name }) => {
      const item = await env.DOMAIN_OVERRIDES.get(name, 'json');
      if (!item) return;
      if (item.status === 'registered' && !item.permanent) {
        item.permanent = true;
        delete item.expiresAt;
        await env.DOMAIN_OVERRIDES.put(name, JSON.stringify(item));
      }
      if (!zones.size || [...zones].some((zone) => item.domain.endsWith(`.${zone}`))) overrides[item.domain] = item;
    }));
  }

  for (const [key, item] of memoryOverrides) {
    if (item.expiresAt && item.expiresAt <= now) { memoryOverrides.delete(key); continue; }
    if (!zones.size || [...zones].some((zone) => item.domain.endsWith(`.${zone}`))) overrides[item.domain] = item;
  }
  return json({ overrides });
}
