import { isAdmin } from '../../_lib/admin-auth.js';

export async function onRequestGet({ request, env }) {
  const authenticated = await isAdmin(request, env);
  return new Response(JSON.stringify({ authenticated, username: authenticated ? 'admin' : null }), {
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
}
