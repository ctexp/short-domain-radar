import { clearSessionCookie } from '../../_lib/admin-auth.js';

export async function onRequestPost({ request }) {
  return new Response(JSON.stringify({ ok: true }), {
    headers: { 'content-type': 'application/json; charset=utf-8', 'set-cookie': clearSessionCookie(request), 'cache-control': 'no-store' },
  });
}
