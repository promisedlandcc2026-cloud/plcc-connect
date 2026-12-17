import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, ChevronDown, ChevronUp, Loader2, Sparkles } from 'lucide-react';
import {
  TESTIMONY_MAX,
  fetchMyPrayers,
  fetchTestimonies,
  fetchTestimoniesToReview,
  markAnswered,
  reviewTestimony,
  testimonyStatusLabel,
  type MyPrayer,
  type PublicTestimony,
  type ReviewTestimony,
} from '../lib/testimonyClient';

/**
 * Prayer page (Dec 2026): Testimonies the Pastor approved, "My prayer requests" with
 * "God answered this", and — for Pastors / Super Admins — testimonies waiting for approval.
 * Signed-out visitors see nothing here.
 */

function when(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

const AnswerForm: React.FC<{ prayer: MyPrayer; onDone: () => void; onCancel: () => void }> = ({ prayer, onDone, onCancel }) => {
  const [text, setText] = useState(prayer.testimony || '');
  const [share, setShare] = useState(prayer.testimony ? prayer.testimony_share : true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="mt-3 space-y-2 rounded-xl bg-[#F6F1E7] p-3">
      <label className="block text-sm font-bold text-[#0E2A1C]" htmlFor={`t-${prayer.id}`}>
        Your testimony (optional)
      </label>
      <textarea
        id={`t-${prayer.id}`}
        value={text}
        onChange={(e) => setText(e.target.value.slice(0, TESTIMONY_MAX))}
        rows={4}
        placeholder="Tell the church what God has done."
        className="w-full rounded-xl border border-[#C9A35A]/60 bg-white p-3 text-[15px]"
      />
      <p className="text-right text-xs text-gray-500">
        {text.length}/{TESTIMONY_MAX}
      </p>
      <label className="flex items-start gap-2 text-sm text-[#0E2A1C]">
        <input type="checkbox" checked={share} onChange={(e) => setShare(e.target.checked)} className="mt-1" disabled={!text.trim()} />
        <span>Share my testimony with the church (the Pastor approves it first; only your first name is shown)</span>
      </label>
      {error ? <p className="text-sm font-semibold text-red-700">{error}</p> : null}
      <div className="flex gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            setError(null);
            try {
              await markAnswered(prayer.id, text, share && Boolean(text.trim()));
              onDone();
            } catch (err) {
              setError(err instanceof Error ? err.message : 'Could not save. Please try again.');
            } finally {
              setBusy(false);
            }
          }}
          className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-full bg-[#0B3322] px-4 font-bold text-[#F6E7B8] disabled:opacity-60"
        >
          {busy ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle2 size={16} />}
          {prayer.answered_at ? 'Save testimony' : 'God answered this'}
        </button>
        <button type="button" onClick={onCancel} className="min-h-[44px] rounded-full border border-[#0E2A1C]/30 px-4 font-bold text-[#0E2A1C]">
          Cancel
        </button>
      </div>
    </div>
  );
};

export const PrayerTestimonies: React.FC = () => {
  const [signedIn, setSignedIn] = useState(true);
  const [testimonies, setTestimonies] = useState<PublicTestimony[]>([]);
  const [mine, setMine] = useState<MyPrayer[] | null>(null);
  const [review, setReview] = useState<ReviewTestimony[]>([]);
  const [canReview, setCanReview] = useState(false);
  const [mineOpen, setMineOpen] = useState(false);
  const [answering, setAnswering] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [pub, my] = await Promise.all([fetchTestimonies(), fetchMyPrayers()]);
      setTestimonies(pub.testimonies);
      setMine(my.requests);
      setCanReview(my.canReview);
      if (my.canReview) setReview((await fetchTestimoniesToReview().catch(() => ({ testimonies: [] }))).testimonies);
    } catch (err: any) {
      if (err?.status === 401 || err?.status === 403 || /sign in/i.test(String(err?.message))) setSignedIn(false);
      setMine((m) => m ?? []);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (!signedIn) return null;

  return (
    <div className="mb-8 space-y-6" data-testid="prayer-testimonies">
      {canReview && review.length ? (
        <section aria-labelledby="t-review-h" className="rounded-2xl border border-[#C9A35A] bg-[#FFF9EA] p-4">
          <h2 id="t-review-h" className="text-lg font-black text-[#0E2A1C]">
            Testimonies to approve ({review.length})
          </h2>
          <p className="mb-3 text-xs text-gray-600">Only approved testimonies are shown to the church, with the member’s first name.</p>
          <ul className="space-y-3">
            {review.map((t) => (
              <li key={t.id} className="rounded-xl bg-white p-3 shadow-sm">
                <p className="text-sm font-bold text-[#0E2A1C]">
                  {t.name}
                  {t.anonymous ? ' (asked to stay anonymous)' : ''} · {when(t.at)}
                </p>
                {t.request ? <p className="mt-1 text-xs text-gray-500 line-clamp-2">Prayed for: {t.request}</p> : null}
                <p className="mt-2 whitespace-pre-line text-[15px] text-[#0E2A1C]">{t.testimony}</p>
                <div className="mt-3 flex gap-2">
                  {(['approve', 'hide'] as const).map((d) => (
                    <button
                      key={d}
                      type="button"
                      disabled={busy === t.id}
                      onClick={async () => {
                        setBusy(t.id);
                        try {
                          await reviewTestimony(t.id, d);
                          await load();
                        } catch (err) {
                          setNote(err instanceof Error ? err.message : 'Could not save.');
                        } finally {
                          setBusy(null);
                        }
                      }}
                      className={`min-h-[40px] rounded-full px-4 text-sm font-bold ${
                        d === 'approve' ? 'bg-[#0B3322] text-[#F6E7B8]' : 'border border-[#0E2A1C]/30 text-[#0E2A1C]'
                      }`}
                    >
                      {d === 'approve' ? 'Approve' : "Don't share"}
                    </button>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {testimonies.length ? (
        <section aria-labelledby="t-public-h">
          <h2 id="t-public-h" className="mb-3 flex items-center gap-2 text-lg font-black text-[#0E2A1C]">
            <Sparkles size={18} className="text-[#B8893A]" aria-hidden /> Testimonies
          </h2>
          <ul className="space-y-3">
            {testimonies.slice(0, 10).map((t) => (
              <li key={t.id} className="rounded-2xl border border-[#C9A35A]/60 bg-white p-4 shadow-sm">
                <p className="whitespace-pre-line text-[15px] leading-snug text-[#0E2A1C]">“{t.testimony}”</p>
                <p className="mt-2 text-xs font-bold uppercase tracking-[0.18em] text-[#3F5246]">
                  {t.name} · {when(t.at)}
                </p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {mine && mine.length ? (
        <section aria-labelledby="t-mine-h" className="rounded-2xl border border-gray-200 bg-white p-4">
          <button type="button" className="flex w-full items-center justify-between" onClick={() => setMineOpen((o) => !o)} aria-expanded={mineOpen}>
            <span id="t-mine-h" className="text-lg font-black text-[#0E2A1C]">
              My prayer requests ({mine.length})
            </span>
            {mineOpen ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
          </button>
          {mineOpen ? (
            <ul className="mt-3 divide-y divide-gray-100">
              {mine.map((p) => (
                <li key={p.id} className="py-3">
                  <p className="text-[15px] text-[#0E2A1C] line-clamp-3">{p.content}</p>
                  <p className="mt-1 text-xs text-gray-500">
                    {when(p.created_at)}
                    {p.answered_at ? ' · ✅ Answered' : ''}
                    {testimonyStatusLabel(p) ? ` · ${testimonyStatusLabel(p)}` : ''}
                  </p>
                  {answering === p.id ? (
                    <AnswerForm
                      prayer={p}
                      onCancel={() => setAnswering(null)}
                      onDone={() => {
                        setAnswering(null);
                        setNote('Praise God! Saved.');
                        void load();
                      }}
                    />
                  ) : (
                    <button
                      type="button"
                      onClick={() => setAnswering(p.id)}
                      className="mt-2 min-h-[40px] rounded-full border border-[#0B3322] px-4 text-sm font-bold text-[#0B3322]"
                    >
                      {p.answered_at ? (p.testimony ? 'Edit testimony' : 'Add a testimony') : 'God answered this'}
                    </button>
                  )}
                </li>
              ))}
            </ul>
          ) : null}
        </section>
      ) : null}

      {note ? (
        <p className="text-sm font-semibold text-[#0B3322]" role="status">
          {note}
        </p>
      ) : null}
    </div>
  );
};
