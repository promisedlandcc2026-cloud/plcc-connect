import { MeniscusTabBar } from './ui/meniscus-liquid-tab-bar';
import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  Calendar,
  HandHeart,
  Home,
  LayoutGrid,
  UserRound,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { useNotifications } from '../context/NotificationsContext';
import { useAuth } from '../context/AuthContext';
import { useHuddleLive } from '../context/HuddleLiveContext';
import { HuddleLiveDot } from './huddle/HuddleLiveDot';
import { AppsSheet } from './AppsSheet';
import {
  prefetchCommunityChunks,
  prefetchEventsChunk,
  prefetchMoreChunk,
  prefetchPrayerChunk,
} from '../lib/prefetchMemberChunks';

type MemberNavItem = {
  to: string;
  label: string;
  icon: LucideIcon;
  match: (pathname: string) => boolean;
  onPrefetch?: () => void;
  /** Show unread badge (Me absorbs Alerts). */
  showUnreadBadge?: boolean;
  /** Me tab: show the member's photo instead of the icon when they have one. */
  isMe?: boolean;
  /** Show emerald huddle live pulse (Community). */
  showHuddleLive?: boolean;
};

const ITEMS: MemberNavItem[] = [
  {
    to: '/',
    label: 'Home',
    icon: Home,
    match: (pathname) => pathname === '/',
  },
  {
    to: '/community',
    label: 'Community',
    icon: Users,
    match: (pathname) =>
      pathname === '/community' ||
      pathname.startsWith('/community/post/') ||
      pathname === '/community/chat' ||
      pathname.startsWith('/community/chat/'),
    onPrefetch: prefetchCommunityChunks,
    showHuddleLive: true,
  },
  {
    to: '/events',
    label: 'Events',
    icon: Calendar,
    match: (pathname) => pathname === '/events',
    onPrefetch: prefetchEventsChunk,
  },
  {
    to: '/prayer',
    label: 'Prayer',
    icon: HandHeart,
    match: (pathname) => pathname === '/prayer',
    onPrefetch: prefetchPrayerChunk,
  },
  {
    to: '/me',
    label: 'Me',
    icon: UserRound,
    match: (pathname) =>
      pathname === '/me' ||
      pathname === '/more' ||
      pathname === '/profile' ||
      pathname === '/account' ||
      pathname === '/notifications' ||
      pathname === '/my-attendance' ||
      pathname === '/serve/my' ||
      pathname === '/notes' ||
      pathname === '/bible' ||
      pathname === '/daily' ||
      pathname.startsWith('/notes/') ||
      pathname === '/card' ||
      pathname.startsWith('/card/') ||
      pathname === '/family' ||
      pathname.startsWith('/family/') ||
      pathname === '/kids-plans' ||
      pathname.startsWith('/kids-plans/'),
    onPrefetch: prefetchMoreChunk,
    showUnreadBadge: true,
    isMe: true,
  },
];

export const MemberNav: React.FC = () => {
  const location = useLocation();
  const { unreadBadge } = useNotifications();
  const { identity } = useAuth();
  const avatarUrl = identity?.avatarUrl || null;
  const { anyLive } = useHuddleLive();
  const [appsOpen, setAppsOpen] = useState(false);

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-[110] mx-auto w-full max-w-[500px]">
      <MeniscusTabBar
        label="Member navigation"
        active={appsOpen ? ITEMS.length : ITEMS.findIndex(item => item.match(location.pathname))}
        columns="1fr 1.65fr 1fr 1fr 1fr 1fr"
      >
        {ITEMS.map((item) => {
          const active = item.match(location.pathname);
          const Icon = item.icon;
          const showBadge = Boolean(item.showUnreadBadge && unreadBadge);
          const showHuddle = Boolean(item.showHuddleLive && anyLive);

          return (
            <Link
              key={item.to}
              to={item.to}
              aria-current={active ? 'page' : undefined}
              aria-label={
                showHuddle
                  ? `${item.label}, live Ka Link`
                  : showBadge
                    ? `${item.label}, ${unreadBadge} unread`
                    : item.label
              }
              title={item.label}
              onFocus={() => item.onPrefetch?.()}
              onMouseEnter={() => item.onPrefetch?.()}
              onTouchStart={() => item.onPrefetch?.()}
              className="awc-dock-tab relative flex min-h-[56px] min-w-0 flex-col items-center justify-center gap-1 px-0.5 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-gold"
            >
              <span className="relative inline-flex shrink-0 items-center justify-center">
                {item.isMe && avatarUrl ? (
                  <img
                    src={avatarUrl}
                    alt=""
                    className={`h-[24px] w-[24px] rounded-full object-cover ${active ? 'ring-2 ring-[#E4C36A]' : 'ring-1 ring-white/25'}`}
                  />
                ) : (
                  <Icon size={23} strokeWidth={active ? 2.2 : 1.8} aria-hidden />
                )}
                {showHuddle ? (
                  <span className="absolute -right-1 -top-0.5">
                    <HuddleLiveDot size="md" label="" />
                  </span>
                ) : null}
                {showBadge ? (
                  <span className="absolute -right-3 -top-1.5 min-w-[20px] h-5 px-1 rounded-full bg-[#C9A35A] text-[#12231c] text-xs font-extrabold leading-5 text-center ring-2 ring-white">
                    {unreadBadge}
                  </span>
                ) : null}
              </span>
              {/* Every tab keeps its name under the icon — easier for members who read the words. */}
              <span aria-hidden className={`max-w-full text-xs leading-none tracking-[-0.01em] ${active ? 'font-bold' : 'font-semibold'}`}>
                {item.label}
              </span>

            </Link>
          );
        })}
        {/* Apps: one tap to Ka Link (signed in), Canaan (staff) or all PLCC apps. */}
        <button
          type="button"
          onClick={() => setAppsOpen(true)}
          aria-haspopup="dialog"
          aria-expanded={appsOpen}
          title="Apps"
          data-testid="dock-apps"
          className="awc-dock-tab relative flex min-h-[56px] min-w-0 flex-col items-center justify-center gap-1 font-semibold focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-gold"
        >
          <LayoutGrid size={23} strokeWidth={1.8} aria-hidden />
          <span aria-hidden className="max-w-full text-xs leading-none tracking-[-0.01em] font-semibold">Apps</span>
        </button>
      </MeniscusTabBar>
      {appsOpen ? <AppsSheet onClose={() => setAppsOpen(false)} /> : null}
    </div>
  );
};
