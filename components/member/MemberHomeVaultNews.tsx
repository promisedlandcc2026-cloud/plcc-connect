import React, { useCallback, useEffect, useState } from 'react';
import { Mail, MessageCircle, Share2, ShieldCheck, Smartphone } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { ErrorState, LoadingState } from '../ui/States';
import { ModalShell } from '../ui/ModalShell';
import { MemberHomeSection } from './MemberHomeSection';
import {
  canPostVaultNews,
  formatVaultNewsWhen,
  VAULT_NEWS_KIND_LABEL,
  vaultNewsRoleLabel,
  vaultNewsShareText,
  type VaultNewsItem,
  type VaultNewsKind,
} from '../../lib/vaultNews';
import {
  fetchDatabaseHealth,
  fetchVaultNews,
  postVaultNews,
  type DatabaseHealth,
} from '../../lib/vaultNewsClient';

function emailShareHref(item: VaultNewsItem): string {
  return `mailto:?subject=${encodeURIComponent(`Canaan News: ${item.title}`)}&body=${encodeURIComponent(vaultNewsShareText(item))}`;
}

function whatsappShareHref(item: VaultNewsItem): string {
  return `https://wa.me/?text=${encodeURIComponent(vaultNewsShareText(item))}`;
}

function messagesShareHref(item: VaultNewsItem): string {
  return `sms:?&body=${encodeURIComponent(vaultNewsShareText(item))}`;
}

export const MemberHomeVaultNews: React.FC = () => {
  const { identity } = useAuth();
  const canPost = canPostVaultNews(identity?.role);
  const [managementOpen, setManagementOpen] = useState(false);
  const [database, setDatabase] = useState<DatabaseHealth>('checking');
  const [news, setNews] = useState<VaultNewsItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [kind, setKind] = useState<VaultNewsKind>('church');
  const [posting, setPosting] = useState(false);
  const [formError, setFormError] = useState('');
  const [shareOpenId, setShareOpenId] = useState<string | null>(null);
  const [shareNote, setShareNote] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await fetchVaultNews();
      setNews(list.news);
      setNeedsSetup(list.needsSetup);
    } catch (err) {
      setNews([]);
      setError(err instanceof Error ? err.message : 'Canaan News is temporarily unavailable.');
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!canPost || !managementOpen) return;
    let active = true;
    const recheck = () => {
      if (document.visibilityState !== 'visible') return;
      void fetchDatabaseHealth().then((health) => {
        if (active) setDatabase(health);
      });
    };
    recheck();
    const timer = window.setInterval(recheck, 60_000);
    document.addEventListener('visibilitychange', recheck);
    window.addEventListener('online', recheck);
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', recheck);
      window.removeEventListener('online', recheck);
    };
  }, [canPost, managementOpen]);

  const shareViaMessengers = async (item: VaultNewsItem) => {
    const text = vaultNewsShareText(item);
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: item.title, text });
        setShareNote('');
        return;
      } catch (err: unknown) {
        if ((err as { name?: string })?.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(text);
      setShareNote('Copied. Paste it into Messages or Messenger if the app did not open.');
    } catch {
      setShareNote('Open Messages and paste this news if the app did not open.');
    }
    window.location.href = messagesShareHref(item);
  };

  const onPost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canPost || posting) return;
    setFormError('');
    setPosting(true);
    try {
      const item = await postVaultNews({ title, body, kind });
      setTitle('');
      setBody('');
      setKind('church');
      setManagementOpen(false);
      setNews((prev) => [item, ...prev]);
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : 'Could not save that news item.');
    } finally {
      setPosting(false);
    }
  };

  return (
    <MemberHomeSection
      id="vault-news"
      title="Canaan News"
      aside={canPost ? (
        <button type="button" onClick={() => {
          setDatabase('checking');
          setManagementOpen(true);
        }} className="min-h-[44px] rounded-xl bg-gold-light px-3 text-sm font-semibold text-burgundy">
          Manage News
        </button>
      ) : undefined}
    >
      {canPost && managementOpen ? (
        <ModalShell isOpen onClose={() => setManagementOpen(false)} title="Manage Canaan News">
          <p role="status" className="flex items-center gap-2 rounded-xl bg-eggshell px-3 py-2 text-sm text-ink-muted">
            <ShieldCheck size={16} aria-hidden />
            {database === 'checking' ? 'Checking database health…' : database === 'healthy' ? 'Database healthy' : 'Database unavailable'}
          </p>
          {database === 'unavailable' ? (
            <p className="mt-2 text-sm text-ink-muted">
              Eligible recent participants can still reconnect to a Ka Link through its backup connection.
            </p>
          ) : null}
          <form onSubmit={(e) => void onPost(e)} className="pt-4 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="sm:col-span-2 block">
                <span className="text-xs font-black uppercase tracking-widest text-gray-500">Title</span>
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  maxLength={120}
                  required
                  className="mt-1.5 w-full min-h-[44px] px-3 rounded-xl border border-gray-200 text-sm font-medium outline-none focus:border-burgundy"
                  placeholder="A short headline"
                />
              </label>
              <label className="block">
                <span className="text-xs font-black uppercase tracking-widest text-gray-500">Kind</span>
                <select
                  value={kind}
                  onChange={(e) => setKind(e.target.value as VaultNewsKind)}
                  className="mt-1.5 w-full min-h-[44px] px-3 rounded-xl border border-gray-200 text-sm font-medium outline-none focus:border-burgundy bg-white"
                >
                  <option value="church">Church</option>
                  <option value="database">Database</option>
                  <option value="celebration">Celebration</option>
                  <option value="sympathy">Sympathy</option>
                </select>
              </label>
            </div>
            <label className="block">
              <span className="text-xs font-black uppercase tracking-widest text-gray-500">Note</span>
              <textarea
                value={body}
                onChange={(e) => setBody(e.target.value)}
                maxLength={1000}
                required
                rows={3}
                className="mt-1.5 w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm font-medium outline-none focus:border-burgundy resize-y"
                placeholder="An engagement, a sympathy note, or a database update"
              />
            </label>
            {formError ? <p className="text-xs font-bold text-rose-700">{formError}</p> : null}
            {needsSetup ? (
              <p className="text-xs font-medium text-amber-900">
                Canaan News isn’t switched on yet. Post from PLCC Canaan once setup is finished.
              </p>
            ) : null}
            <button
              type="submit"
              disabled={posting}
              className="min-h-[44px] px-4 py-2.5 rounded-xl bg-gold text-burgundy text-xs font-black uppercase tracking-widest disabled:opacity-50"
            >
              {posting ? 'Posting…' : 'Post news'}
            </button>
          </form>
        </ModalShell>
      ) : null}

      <div className="space-y-3">
          {loading ? <div className="p-4"><LoadingState message="Loading news…" /></div> : null}
          {!loading && error ? <div className="p-4"><ErrorState message={error} onRetry={() => void load()} /></div> : null}
          {!loading && !error && news.length === 0 ? (
            <p className="px-4 py-4 text-sm font-medium text-gray-500">No news yet.</p>
          ) : null}
          {!loading && !error
            ? news.map((item) => (
                <article key={item.id} className="rounded-2xl border border-gold-light bg-white p-4 shadow-card">
                  <div className="flex flex-wrap items-center gap-2 mb-1">
                    <span className="text-xs font-black uppercase tracking-wider text-burgundy/70">
                      {VAULT_NEWS_KIND_LABEL[item.kind] || 'Church'}
                    </span>
                    <span className="text-xs font-semibold text-gray-500">
                      {formatVaultNewsWhen(item.created_at)}
                    </span>
                  </div>
                  <h3 className="break-words font-display text-xl font-bold text-burgundy">{item.title}</h3>
                  <p className="mt-1 text-sm text-gray-600 font-medium leading-relaxed whitespace-pre-wrap break-words">
                    {item.body}
                  </p>
                  <p className="mt-2 text-xs font-bold text-gray-500">
                    {item.author_name || 'Leader'}
                    {item.author_role ? ` · ${vaultNewsRoleLabel(item.author_role)}` : ''}
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setShareNote('');
                        setShareOpenId((current) => (current === item.id ? null : item.id));
                      }}
                      className="inline-flex items-center gap-1.5 min-h-[44px] px-3 rounded-xl border border-gray-200 text-xs font-black uppercase tracking-widest text-[#1A1A1A]"
                      aria-expanded={shareOpenId === item.id}
                    >
                      <Share2 size={14} aria-hidden />
                      Share
                    </button>
                    {shareOpenId === item.id ? (
                      <>
                        <a
                          href={emailShareHref(item)}
                          className="inline-flex items-center gap-1.5 min-h-[44px] px-3 rounded-xl bg-burgundy text-white text-xs font-black uppercase tracking-widest"
                        >
                          <Mail size={14} aria-hidden />
                          Email
                        </a>
                        <a
                          href={whatsappShareHref(item)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 min-h-[44px] px-3 rounded-xl bg-[#128C7E] text-white text-xs font-black uppercase tracking-widest"
                        >
                          <MessageCircle size={14} aria-hidden />
                          WhatsApp
                        </a>
                        <button
                          type="button"
                          onClick={() => void shareViaMessengers(item)}
                          className="inline-flex items-center gap-1.5 min-h-[44px] px-3 rounded-xl bg-gold text-burgundy text-xs font-black uppercase tracking-widest"
                        >
                          <Smartphone size={14} aria-hidden />
                          Messengers
                        </button>
                      </>
                    ) : null}
                  </div>
                  {shareOpenId === item.id && shareNote ? (
                    <p className="mt-2 text-xs font-medium text-gray-500">{shareNote}</p>
                  ) : null}
                </article>
              ))
            : null}
      </div>
    </MemberHomeSection>
  );
};
