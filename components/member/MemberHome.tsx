import React, { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { SectionHeader } from '../ui/SectionHeader';
import { ListGroup, ListRow } from '../ui/ListRow';
import { PWAPrompt } from '../PWAPrompt';
import { PhoneAlertsCard } from '../PhoneAlertsCard';
import { MemberHomeDaily } from './MemberHomeDaily';
import { WatchLive } from '../WatchLive';
import { Church } from 'lucide-react';
import { Footer } from '../Footer';
import { SeasonHeroLayer } from '../season/SeasonHeroLayer';
import { HolidayRsvpCard } from '../home/HolidayRsvpCard';
import { MemberHomeHeader } from './MemberHomeHeader';
import { SundayModeBanner } from './SundayModeBanner';
import { MemberHomeLeaderboard } from './MemberHomeLeaderboard';
import { MemberHomeUpcoming } from './MemberHomeUpcoming';
import { MemberHomeCommunity } from './MemberHomeCommunity';
import { MemberHomeInitiatives } from './MemberHomeInitiatives';
import { MemberHomeAnnouncements } from './MemberHomeAnnouncements';
import { MemberHomeVaultNews } from './MemberHomeVaultNews';
import { MemberHomePrayer } from './MemberHomePrayer';
import { MemberHomeSermon } from './MemberHomeSermon';
import { MemberHomeCelebrations } from './MemberHomeCelebrations';

const SCROLL_SECTIONS = new Set(['vault-news', 'leaderboard', 'holiday-rsvp', 'watch-live']);

export const MemberHome: React.FC = () => {
  const location = useLocation();
  useEffect(() => {
    const section = new URLSearchParams(location.search).get('section');
    if (!section || !SCROLL_SECTIONS.has(section)) return;
    const el = document.getElementById(section);
    if (el) el.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }, [location.search]);
  const [live, setLive] = useState(false);

  return (
    <div className="tribes-home" data-mode={live ? 'live' : 'weekday'}>
      <SeasonHeroLayer />
      <MemberHomeHeader onLiveChange={setLive} />
      <main className="relative space-y-7 px-3 pb-6 pt-6 text-ink sm:px-5">
        {/* Nudges + time-sensitive cards (each hides itself when it has nothing to say). */}
        <PWAPrompt />
        <PhoneAlertsCard variant="nudge" />
        <SundayModeBanner />
        <HolidayRsvpCard />

        {/* Today */}
        <MemberHomeDaily />

        {/* This week at PLCC */}
        <MemberHomeUpcoming />
        <MemberHomeAnnouncements />
        <MemberHomeInitiatives />

        {/* Church family */}
        <MemberHomeCelebrations />
        <MemberHomeCommunity />
        <MemberHomePrayer />

        {/* Sunday's message: the video player with the sermon underneath — one card, one Watch. */}
        <section id="watch-live" className="scroll-mt-24 space-y-2" aria-labelledby="watch-live-heading">
          <SectionHeader title="Watch" id="watch-live-heading" className="" />
          <WatchLive />
          <MemberHomeSermon />
        </section>

        <MemberHomeVaultNews />
        <MemberHomeLeaderboard />

        <section id="ministries" className="scroll-mt-24 space-y-2" aria-labelledby="member-ministries-heading">
          <SectionHeader title="Ministry Hubs" id="member-ministries-heading" className="" />
          <ListGroup>
            <ListRow
              to="/ministries"
              title="Explore ministries"
              subtitle="Enter a ministry to see teams, community, and chat."
              icon={Church}
            />
          </ListGroup>
        </section>

        <section id="connect" className="scroll-mt-24 sr-only" aria-hidden>
          {/* Anchor preserved for More → Connect Card deep links if needed later */}
        </section>

        <Footer />
      </main>
    </div>
  );
};
