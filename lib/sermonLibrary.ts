/**
 * Tribes Sermon Library (Dec 2026). Reads PLCC sermons (Canaan → Sermon Manager, plus new
 * @plccgracelove YouTube uploads copied in every 6 hours). Hidden sermons are never shown.
 * Works before Canaan's sermon_library.sql is run (falls back to the older columns).
 */
import { supabasePublic } from './supabasePublic';

export const SERMONS_PAGE_SIZE = 12;

export type LibrarySermon = {
  id: string;
  title: string;
  speaker: string | null;
  date: string | null;
  scripture: string | null;
  body: string | null;
  summaryLg: string | null;
  videoId: string | null;
  thumbnailUrl: string | null;
};

const ID_RE = /^[A-Za-z0-9_-]{11}$/;

export function toLibrarySermon(row: Record<string, any>): LibrarySermon {
  const videoId = ID_RE.test(String(row.youtube_video_id || '')) ? String(row.youtube_video_id) : null;
  return {
    id: String(row.id),
    title: String(row.title || 'Sermon'),
    speaker: row.speaker ? String(row.speaker) : null,
    date: row.date ? String(row.date) : null,
    scripture: row.scripture ? String(row.scripture) : null,
    body: row.body ? String(row.body) : null,
    summaryLg: row.summary_lg ? String(row.summary_lg) : null,
    videoId,
    thumbnailUrl: row.thumbnail_url ? String(row.thumbnail_url) : videoId ? `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg` : null,
  };
}

/** "John 3:16; Psalm 23:1-4" → ["John 3:16", "Psalm 23:1-4"] (each opens in the Bible). */
export function scriptureRefs(raw: string | null | undefined): string[] {
  return String(raw || '')
    .split(/\s*;\s*|\s*\|\s*|\n+/)
    .map((s) => s.trim())
    .filter((s) => /\d/.test(s) && s.length <= 40)
    .slice(0, 8);
}

/** Search text safe to put inside a PostgREST or() filter. */
export function cleanSearch(q: string): string {
  return String(q || '').replace(/[%,()*\\:"']/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
}

function missingColumn(err: any): boolean {
  return /hidden|column|schema cache/i.test(String(err?.message || ''));
}

export async function fetchSermonPage(page: number, search: string): Promise<{ sermons: LibrarySermon[]; more: boolean }> {
  const from = Math.max(0, page) * SERMONS_PAGE_SIZE;
  const q = cleanSearch(search);
  const build = (withHidden: boolean) => {
    let query = supabasePublic.from('sermons').select('*').order('date', { ascending: false }).range(from, from + SERMONS_PAGE_SIZE);
    if (withHidden) query = query.not('hidden', 'is', true);
    if (q) query = query.or(`title.ilike.%${q}%,speaker.ilike.%${q}%,scripture.ilike.%${q}%`);
    return query;
  };
  let { data, error } = await build(true);
  if (error && missingColumn(error)) ({ data, error } = await build(false));
  if (error) throw new Error('Could not load sermons. Please try again.');
  const rows = (data || []).filter((r: any) => r.hidden !== true && String(r.title || '').trim());
  return { sermons: rows.slice(0, SERMONS_PAGE_SIZE).map(toLibrarySermon), more: (data || []).length > SERMONS_PAGE_SIZE };
}

export async function fetchSermon(id: string): Promise<LibrarySermon | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data, error } = await supabasePublic.from('sermons').select('*').eq('id', id).maybeSingle();
  if (error || !data || (data as any).hidden === true) return null;
  return toLibrarySermon(data as any);
}
