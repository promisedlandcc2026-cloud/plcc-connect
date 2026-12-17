// Prayer testimonies bridge + Prayer page (Dec 2026).
// Run: node --test scripts/test-testimonies.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { handleTestimonyBridge, testimonyUpstreamQuery } from '../api/_utils/testimonyBridge.js';

function fakeRes() {
  const r = { statusCode: 0, body: null, headers: {} };
  r.setHeader = (k, v) => (r.headers[k] = v);
  r.status = (c) => ((r.statusCode = c), r);
  r.json = (b) => ((r.body = b), r);
  return r;
}

test('only testimony reads and member actions are forwarded', () => {
  assert.equal(testimonyUpstreamQuery('GET', { view: 'mine' }).qs, 'resource=prayer-testimony&view=mine');
  assert.equal(testimonyUpstreamQuery('GET', {}).qs, 'resource=prayer-testimony&view=public');
  assert.equal(testimonyUpstreamQuery('POST', { action: 'answer' }).qs, 'resource=prayer-testimony');
  assert.equal(testimonyUpstreamQuery('POST', { action: 'delete' }).ok, false);
  assert.equal(testimonyUpstreamQuery('GET', { view: 'everything' }).ok, false);
});

test('needs a signed-in member', async () => {
  const res = fakeRes();
  await handleTestimonyBridge({ method: 'GET', headers: {}, query: { view: 'public' } }, res);
  assert.equal(res.statusCode, 401);
});

test('forwards the action from the address into the body, to the fixed Canaan address', async () => {
  const prevOrigin = process.env.VAULT_API_ORIGIN;
  process.env.VAULT_API_ORIGIN = 'https://one.plccone.org';
  const prevFetch = globalThis.fetch;
  let seen;
  globalThis.fetch = async (url, init) => {
    seen = { url, init };
    return { status: 200, json: async () => ({ ok: true, testimonyStatus: 'pending' }) };
  };
  try {
    const res = fakeRes();
    const token = 'aaa.bbb.ccc';
    await handleTestimonyBridge(
      { method: 'POST', headers: { authorization: `Bearer ${token}` }, query: { action: 'answer' }, body: { id: 'x', testimony: 'Praise', share: true, action: 'review' } },
      res
    );
    assert.equal(res.statusCode, 200);
    assert.equal(seen.url, 'https://one.plccone.org/api/vault?resource=prayer-testimony');
    assert.equal(JSON.parse(seen.init.body).action, 'answer', 'address wins over body');
    assert.equal(seen.init.headers.Authorization, `Bearer ${token}`);
  } finally {
    globalThis.fetch = prevFetch;
    process.env.VAULT_API_ORIGIN = prevOrigin;
  }
});

test('wired into vercel.json, the shared function, and the Prayer page', () => {
  const vercel = JSON.parse(readFileSync('vercel.json', 'utf8'));
  assert.ok(vercel.rewrites.some((r) => r.source === '/api/testimonies' && r.destination === '/api/vault-news?bridge=testimonies'));
  assert.match(readFileSync('api/vault-news.js', 'utf8'), /bridge \|\| ''\)\.toLowerCase\(\) === 'testimonies'/);
  const page = readFileSync('pages/MemberPrayer.tsx', 'utf8');
  assert.ok(page.indexOf('<PrayerTestimonies />') < page.indexOf('<PrayerWall />'));
});
