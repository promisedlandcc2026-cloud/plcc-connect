/**
 * Tribes → Sermons (Dec 2026). Library of PLCC sermons with video, English / Luganda notes,
 * and Scripture links that open the Bible. Light on data: small thumbnails, 12 per page,
 * and the YouTube player loads only when a member taps Play.
 */
import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, BookOpen, Loader2, Play, Search } from 'lucide-react';
import { MemberPageHeader } from '../components/member/MemberPageHeader';
import { fetchSermon, fetchSermonPage, scriptureRefs, type LibrarySermon } from '../lib/sermonLibrary';

function niceDate(value: string | null): string {
  if (!value) return '';
  const d = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T12:00:00`) : new Date(value);
  return Number.isFinite(d.getTime()) ? d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) : '';
}

/** Thumbnail first; the YouTube player only loads after a tap (saves mobile data). */
const LiteVideo: React.FC<{ sermon: LibrarySermon }> = ({ sermon }) => {
  const [play, setPlay] = useState(false);
  if (!sermon.videoId) return null;
  return (
    <div className="overflow-hidden rounded-2xl bg-black shadow-md">
      {play ? (
        <div className="relative w-full pt-[56.25%]">
          <iframe
            className="absolute inset-0 h-full w-full"
            src={`https://www.youtube-nocookie.com/embed/${sermon.videoId}?autoplay=1&rel=0`}
            title={sermon.title}
            allow="autoplay; encrypted-media; picture-in-picture"
            allowFullScreen
          />
        </div>
      ) : (
        <button type="button" onClick={() => setPlay(true)} className="relative block w-full" aria-label={`Play ${sermon.title}`}>
          {sermon.thumbnailUrl ? <img src={sermon.thumbnailUrl} alt="" loading="lazy" className="w-full object-cover" /> : <div className="aspect-video" />}
          <span className="absolute inset-0 grid place-items-center bg-black/25">
            <span className="grid h-16 w-16 place-items-center rounded-full bg-[#0B3322]/90 text-[#F6E7B8] ring-2 ring-[#C9A35A]">
              <Play size={28} aria-hidden />
            </span>
          </span>
        </button>
      )}
      <p className="bg-[#0B3322] px-3 py-2 text-xs text-[#F6E7B8]/85">
        Tip: on mobile data, tap the ⚙ in the video and choose a lower quality.
      </p>
    </div>
  );
};

const SermonDetail: React.FC<{ id: string }> = ({ id }) => {
  const [sermon, setSermon] = useState<LibrarySermon | null | undefined>(undefined);
  const [lang, setLang] = useState<'en' | 'lg'>('en');
  useEffect(() => {
    let alive = true;
    fetchSermon(id).then((s) => alive && setSermon(s)).catch(() => alive && setSermon(null));
    return () => {
      alive = false;
    };
  }, [id]);

  if (sermon === undefined) return <Loader2 className="mx-auto mt-10 animate-spin text-burgundy" />;
  if (!sermon) return <p className="mt-6 text-center text-gray-500">This sermon isn’t available.</p>;
  const refs = scriptureRefs(sermon.scripture);
  const notes = lang === 'lg' && sermon.summaryLg ? sermon.summaryLg : sermon.body;

  return (
    <article className="space-y-4" data-testid="sermon-detail">
      <div>
        <p className="text-xs font-semibold text-gray-500">{niceDate(sermon.date)}</p>
        <h1 className="font-display text-2xl font-bold leading-snug text-burgundy">{sermon.title}</h1>
        {sermon.speaker ? <p className="text-sm text-gray-600">{sermon.speaker}</p> : null}
      </div>
      <LiteVideo sermon={sermon} />
      {refs.length ? (
        <div className="flex flex-wrap gap-2" aria-label="Scripture">
          {refs.map((r) => (
            <Link
              key={r}
              to={`/bible?q=${encodeURIComponent(r)}`}
              className="inline-flex min-h-[36px] items-center gap-1 rounded-full border border-[#C9A35A] bg-[#FFF9EA] px-3 text-sm font-bold text-[#0E2A1C]"
            >
              <BookOpen size={14} aria-hidden /> {r}
            </Link>
          ))}
        </div>
      ) : null}
      {sermon.body || sermon.summaryLg ? (
        <section className="rounded-2xl border border-gray-200 bg-white p-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="text-lg font-black text-[#0E2A1C]">Notes</h2>
            {sermon.summaryLg && sermon.body ? (
              <div className="inline-flex rounded-full border border-gray-200 p-0.5 text-sm font-bold" role="group" aria-label="Language">
                {(['en', 'lg'] as const).map((l) => (
                  <button
                    key={l}
                    type="button"
                    aria-pressed={lang === l}
                    onClick={() => setLang(l)}
                    className={`min-h-[34px] rounded-full px-3 ${lang === l ? 'bg-[#0B3322] text-[#F6E7B8]' : 'text-[#0E2A1C]'}`}
                  >
                    {l === 'en' ? 'English' : 'Luganda'}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
          <p className="whitespace-pre-line text-[15px] leading-relaxed text-[#0E2A1C]">{notes || sermon.summaryLg}</p>
        </section>
      ) : null}
    </article>
  );
};

const SermonList: React.FC = () => {
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [items, setItems] = useState<LibrarySermon[]>([]);
  const [more, setMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (p: number, s: string) => {
    setLoading(true);
    setError(null);
    try {
      const r = await fetchSermonPage(p, s);
      setItems((prev) => (p === 0 ? r.sermons : [...prev, ...r.sermons]));
      setMore(r.more);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load sermons.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(page, search);
  }, [page, search, load]);

  return (
    <div className="space-y-4" data-testid="sermon-library">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setPage(0);
          setSearch(query);
        }}
        className="flex gap-2"
        role="search"
      >
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search by title, preacher or Scripture"
          className="min-h-[44px] flex-1 rounded-xl border border-gray-200 bg-white px-3 text-[15px]"
          aria-label="Search sermons"
        />
        <button type="submit" className="grid min-h-[44px] w-12 place-items-center rounded-xl bg-[#0B3322] text-[#F6E7B8]" aria-label="Search">
          <Search size={18} />
        </button>
      </form>
      {error ? <p className="text-sm font-semibold text-red-700">{error}</p> : null}
      <ul className="space-y-3">
        {items.map((s) => (
          <li key={s.id}>
            <Link to={`/sermons/${s.id}`} className="flex gap-3 rounded-2xl border border-gray-200 bg-white p-3 shadow-sm">
              {s.thumbnailUrl ? (
                <img src={s.thumbnailUrl} alt="" loading="lazy" width={120} height={68} className="h-[68px] w-[120px] shrink-0 rounded-lg object-cover" />
              ) : (
                <span className="grid h-[68px] w-[120px] shrink-0 place-items-center rounded-lg bg-[#F6F1E7] text-[#B8893A]">
                  <BookOpen size={22} aria-hidden />
                </span>
              )}
              <span className="min-w-0">
                <span className="block font-bold leading-snug text-[#0E2A1C] line-clamp-2">{s.title}</span>
                <span className="block truncate text-xs text-gray-500">{[niceDate(s.date), s.speaker].filter(Boolean).join(' · ')}</span>
                {s.scripture ? <span className="block truncate text-xs font-semibold text-[#B8893A]">{s.scripture}</span> : null}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {loading ? <Loader2 className="mx-auto animate-spin text-burgundy" /> : null}
      {!loading && !items.length && !error ? <p className="text-center text-sm text-gray-500">No sermons found.</p> : null}
      {more && !loading ? (
        <button type="button" onClick={() => setPage((p) => p + 1)} className="mx-auto block min-h-[44px] rounded-full border border-[#0B3322] px-5 font-bold text-[#0B3322]">
          Load more
        </button>
      ) : null}
    </div>
  );
};

export const MemberSermonsPage: React.FC = () => {
  const { sermonId } = useParams();
  return (
    <main className="flex-1 px-5 pt-10 pb-28">
      {sermonId ? (
        <Link to="/sermons" className="mb-4 inline-flex items-center gap-1 text-sm font-bold text-[#0B3322]">
          <ArrowLeft size={16} /> All sermons
        </Link>
      ) : (
        <MemberPageHeader title="Sermons" subtitle="Watch again, read the notes, open the Scripture." />
      )}
      {sermonId ? <SermonDetail id={sermonId} /> : <SermonList />}
    </main>
  );
};
