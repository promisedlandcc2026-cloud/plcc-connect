import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { ArrowLeft, Loader2, Phone, Radio, Send, ShieldBan, Video } from 'lucide-react';
import { useDmCall } from '../context/DmCallContext';
import { wantsAnswerFromUrl } from '../lib/dmCall';
import { ConductSheet } from '../components/conduct/ConductSheet';
import { canModerateConduct, isConductTargetId, type ConductTarget } from '../lib/memberConduct';
import { useAuth } from '../context/AuthContext';
import {
  CommunityChatError,
  isHuddleChannelLive,
  type CommunityChatMessage,
} from '../lib/communityChatTypes';
import {
  fetchChatMessages,
  canDeleteOtherChatMessages,
  removeChatMessage,
  fetchDmList,
  fetchHuddleStatuses,
  markChatChannelRead,
  sendChatMessage,
} from '../lib/communityChatClient';
import { dmDisplayName } from '../lib/dmRecents';
import { useActiveKaLink } from '../context/ActiveKaLinkContext';
import { Button } from '../components/ui/Button';
import { parseHuddleIntent } from '../lib/liveHuddles';
import { fetchIntercessorsAccess } from '../lib/intercessorsClient';

const POLL_MS = 5000;
const HUDDLE_POLL_MS = 10_000;
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type LocationState = {
  partnerName?: string;
  channelName?: string;
  isDm?: boolean;
  returnTab?: string;
};

function formatTime(iso: string): string {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return '';
  return new Date(t).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export const CommunityChatRoomPage: React.FC = () => {
  const { channelId = '' } = useParams();
  const location = useLocation();
  const locState = (location.state || {}) as LocationState;
  const { user, identity, memberAccessState } = useAuth();
  const ownerId = identity?.id || user?.id || '';
  const [messages, setMessages] = useState<CommunityChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [liveHuddleChannel, setLiveHuddleChannel] = useState<string | null>(null);
  const huddleLive = liveHuddleChannel === channelId;
  const openedInvite = useRef<string | null>(null);
  const [huddleCount, setHuddleCount] = useState(0);
  const { channelId: activeCall, open: openCall } = useActiveKaLink();
  const huddleOpen = activeCall === channelId;
  const bottomRef = useRef<HTMLDivElement>(null);
  /** Moderators: warn, then block, an unruly member (Nov 19). Canaan decides who may. */
  const [deleteChannel, setDeleteChannel] = useState<string | null>(null);
  const [mayWarn, setMayWarn] = useState(false);
  const [conductTarget, setConductTarget] = useState<ConductTarget | null>(null);
  const validChannel = UUID_RE.test(channelId);
  useEffect(() => {
    if (!validChannel) return;
    let alive = true;
    void canDeleteOtherChatMessages(channelId).then((ok) => {
      if (alive) setDeleteChannel(ok ? channelId : null);
    }).catch(() => { if (alive) setDeleteChannel(null); });
    void canModerateConduct(channelId).then((ok) => alive && setMayWarn(ok));
    return () => {
      alive = false;
    };
  }, [channelId, validChannel]);
  /** Arrived from Home "Live Huddles": show a one-tap card (the tap is what lets the mic start). */
  const [huddleIntent, setHuddleIntent] = useState(() => parseHuddleIntent(location.search));
  /** True when this room is the Intercessor Channel and the member can open the Prayer Watch. */
  const [isPrayerWatchRoom, setIsPrayerWatchRoom] = useState(false);

  const [serverDm, setServerDm] = useState<{ channelId: string; ownerId: string; name: string } | null>(null);
  useEffect(() => {
    if (!validChannel || memberAccessState !== 'approved_member' || !ownerId) return;
    let alive = true;
    void fetchDmList().then((list) => {
      const match = list?.find((dm) => dm.channelId === channelId);
      if (alive) setServerDm(match ? { channelId, ownerId, name: match.partnerName } : null);
    });
    return () => { alive = false; };
  }, [channelId, memberAccessState, ownerId]);
  const verifiedDm = serverDm?.channelId === channelId && serverDm.ownerId === ownerId ? serverDm : null;

  const isDm =
    Boolean(verifiedDm) ||
    Boolean(locState.isDm) ||
    Boolean(locState.partnerName) ||
    Boolean(dmDisplayName(channelId, '', ownerId));

  const roomTitle =
    locState.partnerName ||
    verifiedDm?.name ||
    locState.channelName ||
    dmDisplayName(channelId, '', ownerId) ||
    (isDm ? 'Direct message' : 'Channel');

  /** Private voice / video calls (DMs only, every member). */
  const dmCall = useDmCall();
  const callBusy = Boolean(dmCall && dmCall.call.phase !== 'idle' && dmCall.call.phase !== 'ended');
  const placeCall = (video: boolean) => {
    if (!dmCall || !validChannel) return;
    void dmCall.startCall({ channelId, partnerName: roomTitle, video });
  };
  // Opened from a "… is calling you" phone alert: show the ringing screen if it still rings.
  const checkIncomingRef = useRef(dmCall?.checkIncoming);
  checkIncomingRef.current = dmCall?.checkIncoming;
  useEffect(() => {
    if (!isDm || !validChannel || memberAccessState !== 'approved_member') return;
    if (!wantsAnswerFromUrl(location.search)) return;
    void checkIncomingRef.current?.(channelId, roomTitle);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [channelId, isDm, memberAccessState, validChannel, location.search]);

  const load = useCallback(
    async (opts?: { quiet?: boolean }) => {
      if (!validChannel || memberAccessState !== 'approved_member') return;
      if (!opts?.quiet) setLoading(true);
      try {
        const list = await fetchChatMessages(channelId);
        setMessages(list);
        setError(null);
        void markChatChannelRead(channelId).catch(() => {
          /* non-blocking */
        });
      } catch (err) {
        if (!opts?.quiet) {
          const message =
            err instanceof CommunityChatError
              ? err.message
              : 'Chat is temporarily unavailable. Please try again.';
          setError(message);
        }
      } finally {
        if (!opts?.quiet) setLoading(false);
      }
    },
    [channelId, memberAccessState, validChannel]
  );

  const loadHuddle = useCallback(
    async (signal?: AbortSignal) => {
      if (!validChannel || memberAccessState !== 'approved_member' || isDm) {
        setLiveHuddleChannel(null);
        setHuddleCount(0);
        return;
      }
      try {
        const byChannel = await fetchHuddleStatuses([channelId], { signal });
        const status = byChannel[channelId];
        const live = isHuddleChannelLive(status);
        setLiveHuddleChannel(live ? channelId : null);
        setHuddleCount(status?.participantCount || 0);
      } catch {
        /* omit Join bar rather than fail the room */
      }
    },
    [channelId, isDm, memberAccessState, validChannel]
  );

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (isDm || !validChannel || memberAccessState !== 'approved_member') return;
    let alive = true;
    fetchIntercessorsAccess()
      .then((a) => alive && setIsPrayerWatchRoom(a.allowed && a.roomId === channelId))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [channelId, isDm, memberAccessState, validChannel]);

  useEffect(() => {
    if (!validChannel || memberAccessState !== 'approved_member') return;

    let timer: number | null = null;
    const tick = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      void load({ quiet: true });
    };
    const start = () => {
      if (timer != null) return;
      timer = window.setInterval(tick, POLL_MS);
    };
    const stop = () => {
      if (timer != null) {
        window.clearInterval(timer);
        timer = null;
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void load({ quiet: true });
        start();
      } else {
        stop();
      }
    };

    if (document.visibilityState === 'visible') start();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      stop();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [load, memberAccessState, validChannel]);

  useEffect(() => {
    if (!validChannel || memberAccessState !== 'approved_member' || isDm) return;
    const controller = new AbortController();
    let timer: number | null = null;

    const tick = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      void loadHuddle(controller.signal);
    };
    const start = () => {
      if (timer != null) return;
      timer = window.setInterval(tick, HUDDLE_POLL_MS);
    };
    const stop = () => {
      if (timer != null) {
        window.clearInterval(timer);
        timer = null;
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void loadHuddle(controller.signal);
        start();
      } else {
        stop();
      }
    };

    if (document.visibilityState === 'visible') {
      void loadHuddle(controller.signal);
      start();
    }
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      controller.abort();
      stop();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [isDm, loadHuddle, memberAccessState, validChannel]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const deleteMessage = async (id: string) => {
    try {
      await removeChatMessage(id);
      await load();
    } catch {
      setError('Could not remove the message.');
    }
  };

  const onSend = async () => {
    const content = draft.trim();
    if (!content || sending || !validChannel) return;
    setSending(true);
    setError(null);
    try {
      const created = await sendChatMessage(channelId, content);
      setDraft('');
      setMessages((prev) => [...prev, created]);
    } catch (err) {
      const message =
        err instanceof CommunityChatError
          ? err.message
          : 'Could not send. Please try again.';
      setError(message);
    } finally {
      setSending(false);
    }
  };

  const openHuddle = useCallback((mode: 'join' | 'start') => {
    openCall({ channelId, channelName: roomTitle, mode, audioOnly: isPrayerWatchRoom });
    setHuddleIntent(null);
  }, [channelId, isPrayerWatchRoom, openCall, roomTitle]);

  useEffect(() => {
    const query = new URLSearchParams(location.search);
    if (query.get('huddle') !== 'join' || query.get('openHuddle') !== '1') return;
    if (!validChannel || isDm || memberAccessState !== 'approved_member' || liveHuddleChannel !== channelId) return;
    const inviteKey = `${location.key}:${channelId}`;
    if (openedInvite.current === inviteKey) return;
    openedInvite.current = inviteKey;
    if (huddleOpen) return;
    openHuddle('join');
  }, [location.key, location.search, validChannel, isDm, memberAccessState, liveHuddleChannel, channelId, huddleOpen, openHuddle]);

  if (!validChannel) {
    return (
      <main className="flex-1 px-5 pt-10 pb-28">
        <Link
          to={locState.returnTab ? `/community/chat?tab=${encodeURIComponent(locState.returnTab)}` : '/community/chat'}
          className="inline-flex items-center gap-2 text-burgundy text-sm font-bold min-h-[44px]"
        >
          <ArrowLeft size={18} aria-hidden />
          Channels
        </Link>
        <p className="mt-6 text-sm text-burgundy">That channel link is not valid.</p>
      </main>
    );
  }

  return (
    <main className="ka-link-chat-surface chat-conversation min-w-0 flex-1 bg-white px-4 pt-4 pb-28 flex flex-col min-h-[70vh]">
      <div className="mb-4 flex min-w-0 flex-wrap items-center justify-between gap-2 border-b border-[#ded8cb] pb-3">
        <Link
          to={locState.returnTab ? `/community/chat?tab=${encodeURIComponent(locState.returnTab)}` : '/community/chat'}
          className="inline-flex items-center gap-2 text-burgundy text-sm font-bold min-h-[44px]"
        >
          <ArrowLeft size={18} aria-hidden />
          Channels
        </Link>
        <h1 className="min-w-0 flex-1 truncate text-base font-bold text-[#123527]" title={roomTitle}>{!isDm && <span aria-hidden="true" className="mr-2 text-gold-ink">#</span>}{roomTitle}{huddleLive && !isDm && <span className="ml-2 inline-block h-2 w-2 rounded-full bg-emerald-500" role="status" aria-label="Live Ka Link"/>}</h1>
        {isDm && dmCall ? (
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => placeCall(false)}
              disabled={callBusy}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center text-burgundy rounded-xl active:bg-burgundy/10 disabled:opacity-40"
              aria-label={`Audio call ${roomTitle}`}
              title="Audio call"
              data-dm-call="voice"
            >
              <Phone size={19} aria-hidden />
            </button>
            <button
              type="button"
              onClick={() => placeCall(true)}
              disabled={callBusy}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center text-burgundy rounded-xl active:bg-burgundy/10 disabled:opacity-40"
              aria-label={`Video call ${roomTitle}`}
              title="Video call"
              data-dm-call="video"
            >
              <Video size={20} aria-hidden />
            </button>
          </div>
        ) : null}
        {!isDm && !huddleLive && !huddleOpen ? (
          <button
            type="button"
            onClick={() => openHuddle('start')}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#d9ae50] text-[#123527] text-sm font-bold min-h-[44px] px-3"
          >
            <Radio size={16} aria-hidden />
            Start Ka Link
          </button>
        ) : null}
      </div>

      {isPrayerWatchRoom ? (
        <Link
          to="/intercessors"
          className="mb-3 flex items-center justify-center gap-2 min-h-[44px] rounded-2xl bg-gold/20 border border-gold text-sm font-bold text-[#1A1A1A]"
        >
          Open the Intercessors Prayer Watch
        </Link>
      ) : null}



      {huddleIntent && !huddleOpen && !isDm ? (
        <div className="mb-4 rounded-2xl bg-wine p-4 text-cream shadow-lg">
          <p className="text-sm font-semibold text-cream/85">
            {huddleLive || huddleIntent === 'join'
              ? 'A Live Ka Link is running in this channel.'
              : 'Start a Live Ka Link here. Others in this channel can join from Home.'}
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => openHuddle(huddleLive || huddleIntent === 'join' ? 'join' : 'start')}
              className="min-h-[48px] rounded-xl bg-leaf text-wine text-sm font-extrabold inline-flex items-center justify-center gap-1.5"
            >
              <Radio size={16} aria-hidden />
              {huddleLive || huddleIntent === 'join' ? 'Join Ka Link' : 'Start Ka Link'}
            </button>
            <button
              type="button"
              onClick={() => setHuddleIntent(null)}
              className="min-h-[48px] rounded-xl border border-cream/40 text-sm font-bold"
            >
              Not now
            </button>
          </div>
        </div>
      ) : null}

      {huddleLive && !huddleOpen && !isDm ? (
        <div className="sticky top-0 z-20 mb-4 -mx-1 px-1">
          <button
            type="button"
            onClick={() => openHuddle('join')}
            className="w-full flex items-center justify-between gap-3 rounded-2xl bg-burgundy text-white px-4 py-3 shadow-lg min-h-[52px]"
          >
            <span className="flex items-center gap-2 min-w-0">
              <Radio size={18} className="text-gold shrink-0" aria-hidden />
              <span className="text-left min-w-0">
                <span className="block text-xs font-black uppercase tracking-widest text-gold-ink">
                  Live now
                </span>
                <span className="block text-sm font-bold truncate">
                  Join Ka Link
                  {huddleCount > 0 ? ` · ${huddleCount} in room` : ''}
                </span>
              </span>
            </span>
            <span className="shrink-0 inline-flex items-center gap-1 rounded-md bg-emerald-500 text-white text-xs font-black uppercase tracking-wider px-2 py-1">
              <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" aria-hidden />
              Live
            </span>
          </button>
        </div>
      ) : null}

      <div className="flex-1 space-y-2.5 overflow-y-auto no-scrollbar pt-2 pb-5">
        {loading ? (
          <div className="flex items-center justify-center py-16 text-gray-500 gap-2">
            <Loader2 className="animate-spin" size={18} aria-hidden />
            Loading messages…
          </div>
        ) : error && messages.length === 0 ? (
          <div className="bg-white rounded-3xl border border-gray-100 shadow-sm p-6 space-y-4">
            <p className="text-sm text-burgundy font-medium">{error}</p>
            <Button type="button" onClick={() => void load()}>
              Try again
            </Button>
          </div>
        ) : messages.length === 0 ? (
          <p className="text-sm text-gray-500 text-center py-12">
            No messages yet. Say hello to get started.
          </p>
        ) : (
          messages.map((msg) => {
            const mine = Boolean(user?.id && msg.author.id === user.id);
            return (
              <article
                key={msg.id}
                className={`rounded-2xl px-4 py-2.5 max-w-[90%] ${
                  mine
                    ? 'ml-auto bg-burgundy text-white'
                    : 'mr-auto bg-white border border-gray-100 shadow-sm'
                }`}
              >
                <p
                  className={`text-xs font-bold uppercase tracking-wider mb-1 ${
                    mine ? 'text-white/70' : 'text-gray-500'
                  }`}
                >
                  {msg.author.name} · {formatTime(msg.createdAt)}
                  {mayWarn && !mine && !isDm && isConductTargetId(msg.author.id) ? (
                    <button
                      type="button"
                      onClick={() => setConductTarget({ userId: msg.author.id, name: msg.author.name || 'This member', place: 'chat', channelId })}
                      className="ml-2 inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-1 text-xs font-bold normal-case tracking-normal text-amber-800 align-middle"
                      aria-label={`Warn or block ${msg.author.name}`}
                      data-testid="message-warn-block"
                    >
                      <ShieldBan size={12} aria-hidden /> Warn
                    </button>
                  ) : null}
                </p>
                {msg.parent && !msg.parent.isDeleted && msg.parent.content ? (
                  <p
                    className={`text-xs italic mb-2 border-l-2 pl-2 ${
                      mine ? 'border-white/30 text-white/80' : 'border-gray-200 text-gray-500'
                    }`}
                  >
                    {msg.parent.name}: {msg.parent.content}
                  </p>
                ) : null}
                <p
                  className={`text-sm leading-relaxed whitespace-pre-wrap break-words ${
                    mine ? '' : 'text-[#1A1A1A]'
                  }`}
                >
                  {msg.isDeleted ? 'Message removed' : msg.content}
                </p>
                {!msg.isDeleted && (mine || (!isDm && deleteChannel === channelId)) ? (
                  <button type="button" onClick={() => void deleteMessage(msg.id)}
                    className="min-h-9 text-xs font-semibold underline">Remove message</button>
                ) : null}
              </article>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      {error && messages.length > 0 ? (
        <p className="text-xs text-burgundy mb-2">{error}</p>
      ) : null}

      <form
        className="chat-composer sticky bottom-20 mb-2 flex gap-2 items-end rounded-2xl p-2"
        onSubmit={(e) => {
          e.preventDefault();
          void onSend();
        }}
      >
        {!isDm && !huddleOpen ? (
          <button
            type="button"
            onClick={() => openHuddle(huddleLive ? 'join' : 'start')}
            className={`relative min-h-[48px] min-w-[48px] rounded-2xl flex items-center justify-center ${
              huddleLive ? 'bg-emerald-600 text-white' : 'bg-gold/25 text-burgundy'
            }`}
            aria-label={huddleLive ? 'Join live Ka Link' : 'Start a live Ka Link'}
            data-chat-huddle-button="true"
          >
            <Radio size={20} aria-hidden />
            {huddleLive ? (
              <span
                className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-white animate-pulse"
                aria-hidden
              />
            ) : null}
          </button>
        ) : null}
        <label className="sr-only" htmlFor="chat-draft">
          Message
        </label>
        <textarea
          id="chat-draft"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          rows={2}
          placeholder="Write a message…"
          className="chat-composer-input min-w-0 flex-1 resize-none rounded-xl border px-3 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-burgundy/30"
          maxLength={4000}
          disabled={sending}
        />
        <button
          type="submit"
          disabled={sending || !draft.trim()}
          className="min-h-[48px] min-w-[48px] shrink-0 rounded-2xl bg-burgundy text-white flex items-center justify-center disabled:opacity-40"
          aria-label="Send message"
        >
          {sending ? <Loader2 className="animate-spin" size={18} /> : <Send size={18} />}
        </button>
      </form>

      {conductTarget ? <ConductSheet target={conductTarget} onClose={() => setConductTarget(null)} /> : null}

    </main>
  );
};
