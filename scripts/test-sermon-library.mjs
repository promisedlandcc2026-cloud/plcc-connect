// Tribes Sermon Library (Dec 2026).
// Run: node --test scripts/test-sermon-library.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = readFileSync('lib/sermonLibrary.ts', 'utf8');
const page = readFileSync('pages/MemberSermons.tsx', 'utf8');

// Load the pure helpers without the Supabase import.
const pure = src
  .replace(/^import .*$/m, '')
  .replace(/export async function[\s\S]*$/m, '')
  .replace(/: LibrarySermon\b/g, '')
  .replace(/export type LibrarySermon = \{[\s\S]*?\};/, '')
  .replace(/\(row: Record<string, any>\)/, '(row)')
  .replace(/\(raw: string \| null \| undefined\): string\[\]/, '(raw)')
  .replace(/\(q: string\): string/, '(q)')
  .replace(/\(err: any\): boolean/, '(err)');
const mod = await import(`data:text/javascript,${encodeURIComponent(pure)}`);

test('Scripture splits into Bible links', () => {
  assert.deepEqual(mod.scriptureRefs('John 3:16; Psalm 23:1-4'), ['John 3:16', 'Psalm 23:1-4']);
  assert.deepEqual(mod.scriptureRefs('Faith series'), []);
});

test('search text cannot break the filter', () => {
  assert.equal(mod.cleanSearch('grace, (love)%'), 'grace love');
});

test('video id comes only from a real YouTube id', () => {
  assert.equal(mod.toLibrarySermon({ id: 'x', title: 't', youtube_video_id: 'AAAAAAAAAAA' }).thumbnailUrl, 'https://i.ytimg.com/vi/AAAAAAAAAAA/mqdefault.jpg');
  assert.equal(mod.toLibrarySermon({ id: 'x', title: 't', youtube_video_id: '"><script>' }).videoId, null);
});

test('light on data: player loads on tap, no autoplay before, 12 per page, lazy thumbnails', () => {
  assert.match(src, /SERMONS_PAGE_SIZE = 12/);
  assert.match(page, /\{play \? \(/);
  assert.match(page, /youtube-nocookie\.com\/embed/);
  assert.match(page, /loading="lazy"/);
});

test('hidden sermons never show, and it still works before the Canaan SQL', () => {
  assert.match(src, /\.not\('hidden', 'is', true\)/);
  assert.match(src, /missingColumn\(error\)\) \(\{ data, error \} = await build\(false\)\)/);
  assert.match(readFileSync('lib/memberHomeData.ts', 'utf8'), /rec\.hidden === true\) continue/);
});

test('routes, More menu and Home link', () => {
  assert.match(readFileSync('App.tsx', 'utf8'), /path="\/sermons\/:sermonId"/);
  assert.match(readFileSync('pages/MemberMore.tsx', 'utf8'), /to: '\/sermons'/);
  assert.match(readFileSync('components/member/MemberHomeSermon.tsx', 'utf8'), /to="\/sermons"/);
});
