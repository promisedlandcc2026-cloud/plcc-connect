/**
 * Prayer testimonies bridge:
 *   GET  /api/testimonies?view=mine|public|review
 *   POST /api/testimonies?action=answer  { id, testimony, share }
 *   POST /api/testimonies?action=review  { id, decision }   (Pastor / Super Admin; Canaan checks)
 * → PLCC Canaan /api/vault?resource=prayer-testimony.
 * Rides on api/vault-news.js (bridge=testimonies) for the Hobby function limit.
 * Fixed upstream; forwards only the member's Bearer token; never logs it or the testimony.
 */
import { parseBearerAuthorization } from './memberIdentity.js';
import { parseVaultApiOrigin } from './vaultOrigin.js';

const TIMEOUT_MS = 20000;
const MAX_BODY_BYTES = 4096;
const UNAVAILABLE = 'Testimonies are not available right now. Please try again.';

/** Allowed reads and writes; everything else stays in Canaan. */
export function testimonyUpstreamQuery(method, query) {
  const view = String(query?.view || '').toLowerCase();
  const action = String(query?.action || '').toLowerCase();
  if (method === 'GET' && ['mine', 'public', 'review'].includes(view || 'public')) {
    return { ok: true, qs: `resource=prayer-testimony&view=${view || 'public'}` };
  }
  if (method === 'POST' && (action === 'answer' || action === 'review')) {
    return { ok: true, qs: 'resource=prayer-testimony' };
  }
  return { ok: false, status: 404, code: 'unknown_action', message: 'Unknown testimonies request.' };
}

export async function handleTestimonyBridge(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  const send = (status, body) => res.status(status).json(body);
  const method = String(req.method || 'GET').toUpperCase();
  if (method !== 'GET' && method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    return send(405, { ok: false, code: 'method_not_allowed', error: 'Method not allowed.' });
  }
  const auth = parseBearerAuthorization(req.headers?.authorization);
  if (!auth.ok) return send(401, { ok: false, code: 'unauthorized', error: 'Please sign in again to continue.' });

  const route = testimonyUpstreamQuery(method, req.query);
  if (!route.ok) return send(route.status, { ok: false, code: route.code, error: route.message });

  const originResult = parseVaultApiOrigin(process.env.VAULT_API_ORIGIN, {
    allowHttpLocal: process.env.NODE_ENV !== 'production',
  });
  if (!originResult.ok) {
    console.error('[testimonies] VAULT_API_ORIGIN invalid:', originResult.reason);
    return send(503, { ok: false, code: 'bridge_unconfigured', error: UNAVAILABLE });
  }

  let body;
  if (method === 'POST') {
    let raw = req.body;
    if (typeof raw !== 'string') raw = JSON.stringify(raw ?? {});
    if (raw.length > MAX_BODY_BYTES) return send(413, { ok: false, code: 'body_too_large', error: 'That request is too large.' });
    let parsed = null;
    try {
      parsed = JSON.parse(raw);
    } catch {
      parsed = null;
    }
    if (!parsed || typeof parsed !== 'object') return send(400, { ok: false, code: 'invalid_body', error: 'Please try again.' });
    body = JSON.stringify({ ...parsed, action: String(req.query?.action || '').toLowerCase() });
  }

  const url = `${String(originResult.origin).replace(/\/+$/, '')}/api/vault?${route.qs}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const upstream = await fetch(url, {
      method,
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${auth.token}`,
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body,
      signal: controller.signal,
      redirect: 'error',
    });
    const data = await upstream.json().catch(() => null);
    if (!data || typeof data !== 'object') {
      console.error('[testimonies] upstream status', upstream.status);
      return send(502, { ok: false, code: 'vault_unavailable', error: UNAVAILABLE });
    }
    return send(upstream.status, data);
  } catch (err) {
    const aborted = err && (err.name === 'AbortError' || err.code === 'ABORT_ERR');
    console.error('[testimonies] error:', aborted ? 'timeout' : 'network');
    return send(502, { ok: false, code: 'vault_unavailable', error: UNAVAILABLE });
  } finally {
    clearTimeout(timer);
  }
}
