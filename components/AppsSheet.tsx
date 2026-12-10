/**
 * "Apps" in the bottom bar: jump between PLCC apps with the same sign-in
 * (Ka Link opens already signed in). During a call the other app opens in a new
 * tab so the call keeps going.
 */
import React, { useState } from 'react';
import { ExternalLink, Loader2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { awcChatSignedInUrl, AWC_CHAT_ORIGIN } from '../lib/awcChatMove';
import { AWC_ONE_URL, PLCC_GAMES_URL } from '../lib/awcOneLink';
import { canOpenVaultStaffLink, VAULT_PUBLIC_ORIGIN } from '../lib/staffVaultAccess';
import { isCallActive } from '../lib/staleBuild';
import { ModalShell } from './ui/ModalShell';

function go(url: string) {
  if (isCallActive()) window.open(url, '_blank', 'noopener');
  else window.location.href = url;
}

export const AppsSheet: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const { identity } = useAuth();
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const apps: Array<{ label: string; note: string; open: () => void | Promise<void> }> = [
    {
      label: 'PLCC Ka Link',
      note: 'Chats, messages, calls and prayer rooms',
      open: async () => {
        setError(null);
        const separate = isCallActive();
        const tab = separate ? window.open('about:blank', '_blank') : null;
        if (separate && !tab) {
          setError('Allow pop-ups to open Ka Link without leaving your call.');
          return;
        }
        if (tab) tab.opener = null;
        setOpening(true);
        try {
          const url = await awcChatSignedInUrl('/community/chat').catch(() => `${AWC_CHAT_ORIGIN}/community/chat`);
          if (tab) {
            if (!tab.closed) tab.location.replace(url);
          } else {
            window.location.href = url;
          }
        } finally {
          setOpening(false);
        }
      },
    },
    ...(canOpenVaultStaffLink(identity?.role)
      ? [{ label: 'PLCC Canaan', note: 'Staff and leadership tools', open: () => go(VAULT_PUBLIC_ORIGIN) }]
      : []),
    { label: 'PLCC Games', note: 'Word of Faith and Bible trivia', open: () => go(PLCC_GAMES_URL) },
    { label: 'All PLCC apps', note: 'The PLCC ONE home screen', open: () => go(AWC_ONE_URL) },
  ];
  return (
    <ModalShell isOpen onClose={onClose} title="PLCC apps">
      {error ? <p role="alert" className="pb-3 text-sm text-burgundy">{error}</p> : null}
      <ul className="space-y-2">
        {apps.map((a) => (
          <li key={a.label}>
            <button
              type="button"
              onClick={() => void a.open()}
              disabled={opening}
              className="w-full flex items-center justify-between gap-3 rounded-2xl border border-gold-light bg-white px-4 min-h-[64px] text-left hover:bg-eggshell disabled:opacity-60"
            >
              <span>
                <span className="block font-bold text-[#12301f]">{a.label}</span>
                <span className="block text-xs text-[#5B6658]">{a.note}</span>
              </span>
              {opening && a.label === 'PLCC Ka Link' ? (
                <Loader2 size={18} className="motion-safe:animate-spin text-[#1d372c] shrink-0" aria-hidden />
              ) : (
                <ExternalLink size={18} className="text-[#1d372c] shrink-0" aria-hidden />
              )}
            </button>
          </li>
        ))}
      </ul>
    </ModalShell>
  );
};
