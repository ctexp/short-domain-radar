import { createAdminSession, sessionCookie } from '../../_lib/admin-auth.js';

export async function onRequestPost({ request, env }) {
  if (!env.ADMIN_PASSWORD) {
    return new Response(JSON.stringify({ error: '管理员密码尚未配置。请设置 ADMIN_PASSWORD。' }), { status: 503, headers: { 'content-type': 'application/json; charset=utf-8' } });
  }
  let payload;
  try { payload = await request.json(); } catch { payload = {}; }
  if (typeof payload.password !== 'string' || payload.password !== env.ADMIN_PASSWORD) {
    return new Response(JSON.stringify({ error: '密码错误。' }), { status: 401, headers: { 'content-type': 'application/json; charset=utf-8' } });
  }
  const token = await createAdminSession(env);
  return new Response(JSON.stringify({ ok: true, username: 'admin' }), {
    headers: { 'content-type': 'application/json; charset=utf-8', 'set-cookie': sessionCookie(token, request), 'cache-control': 'no-store' },
  });
}
