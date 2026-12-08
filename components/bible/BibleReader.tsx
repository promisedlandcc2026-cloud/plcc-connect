import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bookmark, ChevronDown, ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';
import { ErrorState, SkeletonRows } from '../ui/States';
import { VerseSheet } from './VerseSheet';
import { BIBLE_BOOKS, bookById, formatReference, stepChapter } from '../../lib/bibleBooks';
import { BibleError, loadChapter, TEXT_SIZES, translationLabel, type BibleChapter, type BiblePrefs, type BibleTranslation, type TranslationInfo } from '../../lib/bibleClient';
import { TranslationSheet } from './TranslationSheet';
import {
  getMarks,
  HIGHLIGHT_BG,
  onMarksChange,
  pushRecent,
  setHighlight,
  toggleBookmarks,
  verseKey,
  type HighlightColor,
} from '../../lib/bibleMarks';
import { readAloud, speechSupported, type Reading } from '../../lib/bibleSpeech';

export type Highlight = { from: number; to: number } | null;

type Props = {
  prefs: BiblePrefs;
  translation: BibleTranslation;
  /** Every Bible the church offers (from the website). */
  translations: TranslationInfo[];
  highlight: Highlight;
  onPrefs: (update: (p: BiblePrefs) => BiblePrefs) => void;
  onGoTo: (bookId: string, chapter: number, hl?: Highlight) => void;
  onBack: () => void;
  onPicker: () => void;
  onToast: (msg: string) => void;
};

const WORDS_PER_MINUTE = 200;

export const BibleReader: React.FC<Props> = ({ prefs, translation, translations, highlight, onPrefs, onGoTo, onBack, onPicker, onToast }) => {
  const navigate = useNavigate();
  const book = bookById(prefs.bookId)!;
  const [data, setData] = useState<BibleChapter | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [marks, setMarks] = useState(() => getMarks());
  const [sizeOpen, setSizeOpen] = useState(false);
  const [bibleOpen, setBibleOpen] = useState(false);
  const [comparison, setComparison] = useState<BibleChapter | null>(null);
  const [comparisonError, setComparisonError] = useState(false);
  const [comparisonLoading, setComparisonLoading] = useState(false);
  const underText = useMemo(() => comparison ? Object.fromEntries(comparison.verses.map((v) => [v.n, v.text])) : null, [comparison]);
  const sideBySide = prefs.comparisonLayout !== 'under';
  const under = prefs.under && prefs.under !== translation ? prefs.under : null;
  const [speakingVerse, setSpeakingVerse] = useState<number | null>(null);
  const [listening, setListening] = useState(false);
  const readingRef = useRef<Reading | null>(null);
  const topRef = useRef<HTMLDivElement>(null);
  const canListen = speechSupported() && translation === 'kjv';
  // Bottom menu tucks away while reading (scroll down) and returns on scroll up.

  useEffect(() => onMarksChange(() => setMarks(getMarks())), []);

  const stopListening = useCallback(() => {
    readingRef.current?.stop();
    readingRef.current = null;
  }, []);

  // Stop reading aloud when leaving the chapter or the page.
  useEffect(() => stopListening, [stopListening, prefs.bookId, prefs.chapter, translation]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    setSelected(new Set());
    try {
      setData(await loadChapter(translation, prefs.bookId, prefs.chapter));
      pushRecent(prefs.bookId, prefs.chapter);
    } catch (err) {
      setData(null);
      setError(err instanceof BibleError ? err.message : 'We couldn’t load this chapter. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [translation, prefs.bookId, prefs.chapter]);

  // A second Bible under each verse (e.g. Luganda under English), like the website.
  useEffect(() => {
    let alive = true;
    setComparison(null);
    setComparisonError(false);
    setComparisonLoading(Boolean(under));
    if (!under) return;
    loadChapter(under, prefs.bookId, prefs.chapter)
      .then((c) => {
        if (alive) setComparison(c);
      })
      .catch(() => {
        if (alive) setComparisonError(true);
      })
      .finally(() => { if (alive) setComparisonLoading(false); });
    return () => {
      alive = false;
    };
  }, [under, prefs.bookId, prefs.chapter]);

  useEffect(() => {
    void load();
  }, [load]);

  const chapterReady = !loading && data?.bookId === book.id
    && data.chapter === prefs.chapter && data.translation === translation;

  useEffect(() => {
    if (!chapterReady) return;
    const target = highlight ? document.getElementById(`v${highlight.from}`) : null;
    if (target) target.scrollIntoView({ block: 'center', behavior: 'smooth' });
    else topRef.current?.scrollIntoView({ block: 'start' });
  }, [chapterReady, data, highlight]);

  // Follow along while listening.
  useEffect(() => {
    if (speakingVerse) document.getElementById(`v${speakingVerse}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [speakingVerse]);

  const fontPx = TEXT_SIZES[prefs.textSize];
  const minutes = useMemo(() => {
    if (!data) return 0;
    const words = data.verses.reduce((n, v) => n + v.text.split(/\s+/).length, 0);
    return Math.max(1, Math.round(words / WORDS_PER_MINUTE));
  }, [data]);

  const prev = stepChapter(book.id, prefs.chapter, -1);
  const next = stepChapter(book.id, prefs.chapter, 1);

  const nums = useMemo(() => [...selected].sort((a, b) => a - b), [selected]);
  const keys = useMemo(() => nums.map((n) => verseKey(book.id, prefs.chapter, n)), [nums, book.id, prefs.chapter]);
  const reference = useMemo(() => {
    if (!nums.length) return '';
    const contiguous = nums.every((n, i) => i === 0 || n === nums[i - 1] + 1);
    return contiguous ? formatReference(book, prefs.chapter, nums[0], nums[nums.length - 1]) : `${book.name} ${prefs.chapter}:${nums.join(',')}`;
  }, [nums, book, prefs.chapter]);
  const selectionText = useMemo(() => {
    if (!data || !nums.length) return '';
    const body = data.verses
      .filter((v) => selected.has(v.n))
      .map((v) => (nums.length > 1 ? `${v.n} ${v.text}` : v.text))
      .join(' ');
    return `“${body}”\n— ${reference} ${translationLabel(data.translation)}`;
  }, [data, nums, selected, reference]);

  const selColor: HighlightColor | null = useMemo(() => {
    const colors = keys.map((k) => marks.highlights[k]?.color);
    return colors.length && colors.every((c) => c && c === colors[0]) ? colors[0]! : null;
  }, [keys, marks]);
  const selBookmarked = keys.length > 0 && keys.every((k) => marks.bookmarks[k]);

  const toggleVerse = (n: number) => {
    setSelected((s) => {
      const nextSet = new Set(s);
      if (nextSet.has(n)) nextSet.delete(n);
      else nextSet.add(n);
      return nextSet;
    });
  };

  const clear = () => setSelected(new Set());

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(selectionText);
      onToast('Copied');
      clear();
    } catch {
      onToast('Couldn’t copy on this device');
    }
  };

  const share = async () => {
    if (!navigator.share) return void copy();
    try {
      await navigator.share({ text: selectionText });
      clear();
    } catch {
      /* cancelled */
    }
  };

  const addToNotes = () => {
    const q = new URLSearchParams({ title: reference, text: selectionText });
    stopListening();
    navigate(`/notes/new?${q.toString()}`);
  };

  const toggleListen = () => {
    if (!data) return;
    if (readingRef.current) {
      stopListening();
      return;
    }
    // Start from the first selected verse, else from the top.
    const startAt = nums.length ? Math.max(0, data.verses.findIndex((v) => v.n === nums[0])) : 0;
    clear();
    setListening(true);
    readingRef.current = readAloud(
      `${book.name}, chapter ${prefs.chapter}.`,
      data.verses,
      startAt,
      setSpeakingVerse,
      () => {
        setListening(false);
        readingRef.current = null;
      }
    );
  };

  const currentLanguage = translations.find((t) => t.id === translation)?.language ?? 'eng';
  const languages = translations.filter((t, i, all) => all.findIndex((v) => v.language === t.language) === i);
  // PLCC Bible look: deep-green pickers with cream text, gold accents.
  const selectClass = 'w-full h-12 cursor-pointer appearance-none rounded-2xl bg-burgundy pl-3.5 pr-9 text-[15px] font-semibold text-[#fbf7ee] border border-[#E4C36A]/45 shadow-[0_4px_12px_rgba(18,36,28,0.18)] focus:outline-none focus-visible:ring-2 focus-visible:ring-gold [&>option]:text-[#16251f]';
  const iconBtn = 'h-11 rounded-full bg-gold-light text-burgundy inline-flex items-center justify-center active:bg-gold-light/80';

  return (
    <>
      <div ref={topRef} className="scroll-mt-4">
        <div className="-mx-5 -mt-6 mb-4 flex items-center justify-between gap-3 rounded-b-[24px] border-b border-gold-light bg-white px-4 py-3 text-burgundy shadow-card">
          <button type="button" onClick={onBack} className="inline-flex min-h-[44px] items-center gap-2 text-[15px] font-bold text-burgundy">
            <span className="grid h-10 w-10 place-items-center rounded-full bg-eggshell"><ChevronLeft size={20} aria-hidden /></span>
            <span className="leading-tight"><span className="block font-display text-[19px]">{book.name} {book.chapters > 1 ? prefs.chapter : ''}</span><span className="block text-[12px] font-semibold text-gold-ink">Bible tools</span></span>
          </button>
          <div className="relative">
            <button type="button" onClick={() => setSizeOpen((o) => !o)} aria-expanded={sizeOpen} aria-label="Text size" className={`${iconBtn} w-11 font-display text-[15px] font-bold`}>Aa</button>
            {sizeOpen ? <div className="absolute right-0 top-12 z-30 flex rounded-xl bg-white border border-gray-200 shadow-lift" role="group" aria-label="Text size">
              <button type="button" aria-label="Smaller text" disabled={prefs.textSize === 0} onClick={() => onPrefs((p) => ({ ...p, textSize: Math.max(0, p.textSize - 1) }))} className="h-12 w-12 font-bold disabled:text-gray-300">A</button>
              <button type="button" aria-label="Larger text" disabled={prefs.textSize === TEXT_SIZES.length - 1} onClick={() => onPrefs((p) => ({ ...p, textSize: Math.min(TEXT_SIZES.length - 1, p.textSize + 1) }))} className="h-12 w-12 text-xl font-bold disabled:text-gray-300 border-l">A</button>
            </div> : null}
          </div>
        </div>
        <div className="grid grid-cols-6 gap-3">
          <label className="relative col-span-3 min-w-0 text-[13px] font-bold text-ink-soft">Language
            <select className={`${selectClass} mt-1`} value={currentLanguage} onChange={(e) => { const first = translations.find((t) => t.language === e.target.value); if (first) onPrefs((p) => ({ ...p, translation: first.id, under: p.under === first.id ? null : p.under })); }}>
              {languages.map((t) => <option key={t.language} value={t.language}>{t.languageLabel}</option>)}
            </select>
            <ChevronDown size={18} className="pointer-events-none absolute right-3 bottom-[15px] text-[#f3d27a]" aria-hidden />
          </label>
          <label className="relative col-span-3 min-w-0 text-[13px] font-bold text-ink-soft">Bible
            <select className={`${selectClass} mt-1`} value={translation} onChange={(e) => onPrefs((p) => ({ ...p, translation: e.target.value, under: p.under === e.target.value ? null : p.under }))}>
              {translations.filter((t) => t.language === currentLanguage).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
            <ChevronDown size={18} className="pointer-events-none absolute right-3 bottom-[15px] text-[#f3d27a]" aria-hidden />
          </label>
          <label className="relative col-span-2 min-w-0 text-[13px] font-bold text-ink-soft">Book
            <select className={`${selectClass} mt-1`} value={book.id} onChange={(e) => onGoTo(e.target.value, 1)}>
              {BIBLE_BOOKS.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
            <ChevronDown size={18} className="pointer-events-none absolute right-3 bottom-[15px] text-[#f3d27a]" aria-hidden />
          </label>
          <label className="relative col-span-2 min-w-0 text-[13px] font-bold text-ink-soft">Chapter
            <select className={`${selectClass} mt-1`} value={prefs.chapter} onChange={(e) => onGoTo(book.id, Number(e.target.value))}>
              {Array.from({ length: book.chapters }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}</option>)}
            </select>
            <ChevronDown size={18} className="pointer-events-none absolute right-3 bottom-[15px] text-[#f3d27a]" aria-hidden />
          </label>
          <label className="relative col-span-2 min-w-0 text-[13px] font-bold text-ink-soft">Verse
            <select
              className={`${selectClass} mt-1 disabled:cursor-default disabled:opacity-60`}
              disabled={!chapterReady || !data.verses.length}
              value={chapterReady && data.verses.some((v) => v.n === highlight?.from) ? highlight?.from ?? '' : ''}
              onChange={(e) => {
                const verse = Number(e.target.value);
                onGoTo(book.id, prefs.chapter, verse ? { from: verse, to: verse } : null);
              }}
            >
              <option value="">All</option>
              {chapterReady && data.verses.map((v) => <option key={v.n} value={v.n}>{v.n}</option>)}
            </select>
            <ChevronDown size={18} className="pointer-events-none absolute right-3 bottom-[15px] text-[#f3d27a]" aria-hidden />
          </label>
        </div>
        <label className="mt-3 flex items-center gap-2 rounded-2xl border border-[#d9b86a] bg-[#FBF7EE] px-3 text-sm font-semibold text-[#19261f]">
          <span className="shrink-0">Compare with</span>
          <select className="min-w-0 flex-1 h-11 bg-transparent text-sm text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-gold" value={under ?? ''} onChange={(e) => onPrefs((p) => ({ ...p, under: e.target.value || null }))}>
            <option value="">None</option>
            {translations.filter((t) => t.id !== translation).map((t) => <option key={t.id} value={t.id}>{t.languageLabel} · {t.name}</option>)}
          </select>
        </label>
        {under ? (
          <div className="mt-3 flex flex-wrap items-center gap-2" role="group" aria-label="Comparison layout">
            <span className="mr-1 text-sm font-semibold text-ink-soft">Display</span>
            {([['side', 'Side by side'], ['under', 'Under each verse']] as const).map(([value, label]) => (
              <button key={value} type="button" aria-pressed={(prefs.comparisonLayout ?? 'side') === value}
                onClick={() => onPrefs((p) => ({ ...p, comparisonLayout: value }))}
                className={`min-h-[44px] rounded-full border px-4 py-2 text-sm font-bold ${ (prefs.comparisonLayout ?? 'side') === value ? 'bg-leaf border-leaf text-[#12231c]' : 'bg-white border-gray-200 text-[#19261f]' }`}>
                {label}
              </button>
            ))}
          </div>
        ) : null}
      </div>

      <article className="mt-4 rounded-[24px] bg-white border border-[#ece3cf] px-4 py-6 shadow-[0_6px_20px_rgba(29,55,44,0.06)] sm:px-7" aria-live="polite" aria-busy={loading}>
        <header className="mb-5">
          <h2 className="font-display text-[34px] font-bold leading-none text-[#1d372c]">{book.name} {prefs.chapter}</h2>
          <span aria-hidden className="mt-3 block h-[3px] w-14 rounded-full bg-gradient-to-r from-[#c9a35a] to-[#c9a35a]/30" />
          <p className="mt-2 text-sm font-semibold text-ink-soft">{translations.find((t) => t.id === translation)?.name ?? translationLabel(translation)}{data && !loading ? ` · ${minutes} min read` : ''}</p>
        </header>

        {loading ? (
          <SkeletonRows rows={6} />
        ) : error ? (
          <ErrorState message={error} onRetry={() => void load()} />
        ) : data ? (
          <>
            {under && comparisonLoading ? <p role="status" className="mb-3 text-sm text-ink-soft">Loading comparison…</p> : null}
            {under && comparisonError ? <p role="status" className="mb-3 text-sm text-ink-soft">The comparison translation could not be loaded for this chapter. Please choose another translation or try again.</p> : null}
            {under && sideBySide && underText ? <div className="grid grid-cols-2 gap-4 border-b border-gray-200 pb-2 text-sm font-bold text-ink-soft"><span>{translations.find((t) => t.id === translation)?.shortName ?? translationLabel(translation)}</span><span>{translations.find((t) => t.id === under)?.shortName ?? translationLabel(under)}</span></div> : null}
            <div className="font-display text-ink leading-[1.65]" style={{ fontSize: fontPx + 1 }}>
              {data.verses.map((v) => {
                const key = verseKey(book.id, prefs.chapter, v.n);
                const isSel = selected.has(v.n);
                const isSpeaking = speakingVerse === v.n;
                const isLinked = highlight && v.n >= highlight.from && v.n <= highlight.to;
                const color = marks.highlights[key]?.color;
                const bg = color ? HIGHLIGHT_BG[color] : isLinked || isSpeaking ? '#F4E7B3B3' : undefined;
                return (
                  <span
                    key={v.n}
                    id={`v${v.n}`}
                    role="button"
                    tabIndex={0}
                    aria-pressed={isSel}
                    onClick={() => toggleVerse(v.n)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        toggleVerse(v.n);
                      }
                    }}
                    className={`${under && sideBySide && underText ? 'grid grid-cols-2 gap-4' : 'block'} my-0.5 px-2.5 py-2 cursor-pointer rounded-xl scroll-mt-32 transition-colors ${
                      isSel ? 'font-semibold underline decoration-gold decoration-[3px] underline-offset-[5px] shadow-[inset_3px_0_0_#c9a35a]' : ''
                    }`}
                    style={bg ? { background: bg } : isSel ? { background: '#fbecc4' } : undefined}
                  >
                    <span className="min-w-0 break-words"><sup className="mr-1.5 ml-0.5 font-sans font-extrabold text-[#a8833c]" style={{ fontSize: Math.round(fontPx * 0.6) }}>
                      {v.n}
                    </sup>
                    {marks.bookmarks[key] ? (
                      <Bookmark size={Math.round(fontPx * 0.7)} className="inline -mt-1 mr-1 text-burgundy" fill="currentColor" aria-label="Bookmarked" />
                    ) : null}
                    {v.text}</span>
                    {underText ? (
                      <span className={`${sideBySide ? 'min-w-0 break-words border-l border-gray-200 pl-3' : 'mt-1 block border-l-2 border-gold pl-3'} font-sans text-ink-soft leading-relaxed`} style={{ fontSize: Math.round(fontPx * 0.82) }}>
                        {underText[v.n] ?? 'Verse unavailable in this translation.'}
                      </span>
                    ) : null}
                  </span>
                );
              })}
            </div>
            {data.copyright ? <p className="mt-6 text-[11px] leading-snug text-ink-soft">{data.copyright}</p> : null}
            {data.translation === 'kjv' ? <p className="mt-6 text-[11px] text-ink-soft">King James Version (public domain)</p> : null}
            {under && comparison ? <p className="mt-2 text-[11px] text-ink-soft">Comparison: {translationLabel(under)}{comparison.copyright ? ` · ${comparison.copyright}` : comparison.translation === 'kjv' ? ' · King James Version (public domain)' : ''}</p> : null}
          </>
        ) : null}
      </article>

      {/* Chapter bar: previous · Listen · next. Hidden while verses are selected (the verse panel takes its place). */}
      {!loading && selected.size === 0 ? (
        <div
          className="fixed bottom-[calc(4rem+env(safe-area-inset-bottom))] left-1/2 z-[120] w-full max-w-[500px] -translate-x-1/2 px-4"
        >
          <div className="flex items-center gap-1.5 rounded-[20px] border border-gold-light bg-white text-burgundy shadow-card p-1.5">
            <button
              type="button"
              disabled={!prev}
              onClick={() => prev && onGoTo(prev.bookId, prev.chapter)}
              aria-label={prev ? `Previous chapter: ${bookById(prev.bookId)!.name} ${prev.chapter}` : 'No previous chapter'}
              className="h-11 w-11 shrink-0 rounded-[14px] inline-flex items-center justify-center disabled:opacity-30 active:bg-gold-light/60"
            >
              <ChevronLeft size={20} aria-hidden />
            </button>
            {canListen ? (
              <button
                type="button"
                onClick={toggleListen}
                aria-pressed={listening}
                className="flex-1 h-11 rounded-[14px] bg-gradient-to-b from-[#f3cd6b] to-[#d9a83a] text-[#12241c] inline-flex items-center justify-center gap-2 text-[14px] font-extrabold"
              >
                {listening ? <Pause size={16} fill="currentColor" aria-hidden /> : <Play size={16} fill="currentColor" aria-hidden />}
                <span className="truncate">{listening ? 'Stop listening' : `Listen to ${book.name} ${book.chapters > 1 ? prefs.chapter : ''}`}</span>
              </button>
            ) : (
              <span className="flex-1 text-center text-[13px] font-semibold text-ink-muted truncate">
                {book.name} {book.chapters > 1 ? prefs.chapter : ''}
              </span>
            )}
            <button
              type="button"
              disabled={!next}
              onClick={() => next && onGoTo(next.bookId, next.chapter)}
              aria-label={next ? `Next chapter: ${bookById(next.bookId)!.name} ${next.chapter}` : 'No next chapter'}
              className="h-11 w-11 shrink-0 rounded-[14px] inline-flex items-center justify-center disabled:opacity-30 active:bg-gold-light/60"
            >
              <ChevronRight size={20} aria-hidden />
            </button>
          </div>
        </div>
      ) : null}

      {selected.size > 0 ? (
        <VerseSheet
          reference={reference}
          activeColor={selColor}
          bookmarked={selBookmarked}
          onHighlight={(c) => {
            setHighlight(keys, c);
            clear();
          }}
          onCopy={() => void copy()}
          onShare={() => void share()}
          onBookmark={() => {
            const on = toggleBookmarks(keys);
            onToast(on ? 'Bookmarked' : 'Bookmark removed');
            clear();
          }}
          onAddToNotes={addToNotes}
          onClose={clear}
        />
      ) : null}

      {bibleOpen ? (
        <TranslationSheet
          list={translations}
          current={translation}
          under={under}
          onPick={(id) => {
            onPrefs((p) => ({ ...p, translation: id, under: p.under === id ? null : p.under }));
            setBibleOpen(false);
          }}
          onUnder={(id) => onPrefs((p) => ({ ...p, under: id }))}
          onClose={() => setBibleOpen(false)}
        />
      ) : null}
    </>
  );
};
