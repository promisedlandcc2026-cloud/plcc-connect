import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, Heart, PlayCircle, QrCode, Sparkles } from 'lucide-react';
import { openAssistant } from '../AWCAssistant';
import { useAuth } from '../../context/AuthContext';
import { lugandaGreeting, memberHomeGreeting } from '../../lib/memberGreeting';
import { SkyArchHero } from '../tribes/SkyArchHero';
import { fetchMemberHomeEvents } from '../../lib/memberHomeData';
import { eventStartMs } from '../../lib/memberHomeEvents';
import { pickNextUp, type NextUp } from '../../lib/nextUp';
import { isServiceEvent, pickNextService } from '../../lib/nextService';
import { isSundayLive } from '../../lib/sanctuary';
import { isYouTubeLiveUrl, resolveLatestVideoUrl } from '../../lib/youtube';
import { prefetchNotesChunks } from '../../lib/prefetchMemberChunks';
import { useNow } from '../../lib/useNow';
import { BackToAwcOne } from '../ui/BackToAwcOne';
import { HomeHeroActions } from '../home/HomeHero';
import { GiveModule } from '../GiveModule';
import { MyPassQrModal } from '../points/MyPassQrModal';
import { TribesMark } from '../tribes/TribesMark';
import { NextUpTicket } from '../sanctuary/NextUpTicket';
import { TodayStories } from '../sanctuary/TodayStories';
import { SundayLiveHome } from '../sanctuary/SundayLiveHome';
import { LiveHuddles } from '../sanctuary/LiveHuddles';
import type { ChurchEvent } from '../../types';

function scrollToId(id: string) {
  document.getElementById(id)?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}

const AskPlccButton: React.FC = () => (
  <button
    type="button"
    onClick={openAssistant}
    className="inline-flex items-center gap-1.5 h-11 rounded-full bg-leaf text-wine justify-center px-3 text-sm font-bold whitespace-nowrap shrink-0 shadow-sm active:scale-95 transition-transform motion-reduce:transition-none"
    aria-label="Ask PLCC Assistant"
  >
    <Sparkles size={16} fill="currentColor" aria-hidden />
    <span>Ask PLCC</span>
  </button>
);

export const MemberHomeHeader: React.FC<{ onLiveChange?: (live: boolean) => void }> = ({ onLiveChange }) => {
  const { identity } = useAuth();
  const now = useNow(60_000);
  const [events, setEvents] = useState<ChurchEvent[] | null>(null);
  const [liveUrl, setLiveUrl] = useState<string | null>(null);
  const [giveOpen, setGiveOpen] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);

  useEffect(() => {
    let alive = true;
    fetchMemberHomeEvents({ limit: 12 })
      .then((list) => alive && setEvents(list))
      .catch(() => alive && setEvents([]));
    resolveLatestVideoUrl()
      .then((url) => {
        if (alive && url && isYouTubeLiveUrl(url)) setLiveUrl(url);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  const next: NextUp | null = useMemo(() => (events ? pickNextUp(events, now) : null), [events, now]);
  const service = useMemo(() => pickNextService(events || [], now), [events, now]);
  const serviceEventId = useMemo(() => {
    if (!events || !service.fromCalendar) return null;
    const match = events.find((e) => isServiceEvent(e) && eventStartMs(e) === service.startsAt.getTime());
    return match ? String(match.id) : null;
  }, [events, service]);

  const live = isSundayLive({ now, serviceStartsAt: events ? service.startsAt : null, streamLive: Boolean(liveUrl) && now.getDay() === 0 });

  useEffect(() => {
    onLiveChange?.(live);
  }, [live, onLiveChange]);

  const quickActions = (
    <TodayStories tone="light" actions={
      <>
        <li><button type="button" onClick={() => setGiveOpen(true)} className="tribes-quick-action"><Heart aria-hidden /> Give</button></li>
        <li><button type="button" onClick={() => setQrOpen(true)} className="tribes-quick-action"><QrCode aria-hidden /> My QR</button></li>
        <li><Link to="/notes" onTouchStart={prefetchNotesChunks} onFocus={prefetchNotesChunks} className="tribes-quick-action"><BookOpen aria-hidden /> Notes</Link></li>
        <li><button type="button" onClick={() => scrollToId('watch-live')} className="tribes-quick-action"><PlayCircle aria-hidden /> Watch</button></li>
      </>
    } />
  );

  return (
    <header>
      <div className="tribes-member-header border-b border-gold-light bg-white px-3 pb-2.5 pt-[max(10px,env(safe-area-inset-top))] sm:px-5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <TribesMark className="h-10 w-auto shrink-0 text-gold-ink" />
            <div className="min-w-0">
              <div className="font-display text-2xl font-bold leading-none text-burgundy">Tribes</div>
              <div className="mt-1 text-xs font-semibold leading-tight text-ink-muted">Promised Land Christian Center</div>
            </div>
          </div>
          <HomeHeroActions showBell />
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <BackToAwcOne />
          <AskPlccButton />
        </div>
      </div>

      <div className="space-y-4 px-3 pt-3 sm:px-5">
          <SkyArchHero bleed={false} minHeight={212} ariaLabel="Welcome" className="tribes-member-hero flex items-end rounded-[24px]">
            <div className="max-w-[350px] px-5 py-6 sm:px-7">
              <p className="text-xs font-bold tracking-widest text-gold-light">{lugandaGreeting(now)}</p>
              <h1 className="mt-2 break-words font-display text-[clamp(1.875rem,7vw,2.5rem)] font-bold leading-[1.08] text-white">
                {memberHomeGreeting(identity?.name ?? null, now)}
              </h1>
              <span aria-hidden className="mt-3 block h-[3px] w-10 rounded-full bg-gold" />
              <p className="mt-3 text-sm font-semibold text-white">One Family. Many Nations. One Purpose.</p>
            </div>
          </SkyArchHero>
        {live ? (
          <div className="rounded-[24px] bg-wine p-4 text-cream">
            <SundayLiveHome title={service.title} startsAt={service.startsAt} eventId={serviceEventId} liveUrl={liveUrl} />
          </div>
        ) : null}
        {quickActions}
        {!live ? <NextUpTicket next={next} liveUrl={liveUrl} /> : null}
        <LiveHuddles tone="light" />
      </div>
      <GiveModule isOpen={giveOpen} onClose={() => setGiveOpen(false)} />
      <MyPassQrModal open={qrOpen} onClose={() => setQrOpen(false)} />
    </header>
  );
};
