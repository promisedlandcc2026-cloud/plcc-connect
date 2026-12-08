import React, { useEffect, useState } from 'react';
import { Calendar, MapPin } from 'lucide-react';
import { EventDetailModule } from '../EventDetailModule';
import { MemberHomeSection } from './MemberHomeSection';
import { ErrorState, LoadingState } from '../ui/States';
import { fetchMemberHomeEvents } from '../../lib/memberHomeData';
import {
  filterUpcomingEvents,
  formatEventDateShort,
  formatEventTime,
} from '../../lib/memberHomeEvents';
import { useNow } from '../../lib/useNow';
import { pickNextUp } from '../../lib/nextUp';
import type { ChurchEvent } from '../../types';

export const MemberHomeUpcoming: React.FC = () => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [calendar, setEvents] = useState<ChurchEvent[]>([]);
  const [selected, setSelected] = useState<ChurchEvent | null>(null);

  const load = async (silent = false) => {
    if (!silent) {
      setLoading(true);
      setError(null);
    }
    try {
      setEvents(await fetchMemberHomeEvents({ limit: 12 }));
    } catch {
      // A quiet refresh that fails keeps what is already on screen.
      if (!silent) {
        setError('Could not load upcoming events.');
        setEvents([]);
      }
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // Pick up events added or deleted in the Vault while Connect sat open in the background.
    const onVisible = () => {
      if (document.visibilityState === 'visible') void load(true);
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, []);

  const now = useNow(60_000);
  const next = pickNextUp(calendar, now);
  const excludeIds = next.kind === 'event' ? new Set([next.event.id]) : undefined;
  const events = filterUpcomingEvents(calendar, { now, excludeIds, limit: 3 });

  return (
    <MemberHomeSection
      id="events"
      title="Upcoming events"
      action={{ to: '/events', label: 'View All Events' }}
    >
      {loading ? <LoadingState message="Loading events…" /> : null}
      {!loading && error ? <ErrorState message={error} onRetry={() => void load()} /> : null}
      {!loading && !error && events.length === 0 ? <p className="rounded-2xl bg-white p-4 text-sm text-ink-muted">No upcoming events to display.</p> : null}
      {!loading && !error && events.length > 0 ? (
        <ul className="space-y-2">
          {events.map((event) => (
            <li key={event.id}>
              <button
                type="button"
                onClick={() => setSelected(event)}
                className="w-full text-left flex items-center gap-3 rounded-2xl border border-gray-100 bg-white px-3 py-3 shadow-sm min-h-[64px] active:scale-[0.99] transition-transform"
              >
                <div className="w-12 h-12 rounded-xl bg-gold-light text-burgundy flex flex-col items-center justify-center shrink-0">
                  <span className="text-xs font-black uppercase tracking-wider opacity-80">
                    {formatEventDateShort(event.starts_at, event.date).split(' ')[1] || ''}
                  </span>
                  <span className="text-lg font-black leading-none">
                    {event.starts_at
                      ? new Date(event.starts_at).getDate()
                      : event.date
                        ? new Date(event.date).getDate()
                        : '—'}
                  </span>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold break-words text-ink">{event.title}</p>
                  <p className="text-xs text-gray-500 flex items-center gap-1">
                    <Calendar size={11} aria-hidden />
                    {formatEventDateShort(event.starts_at, event.date)}
                    {' · '}
                    {formatEventTime(event.starts_at, event.time)}
                  </p>
                  {event.location ? (
                    <p className="text-xs text-gray-500 break-words">
                      <MapPin size={11} aria-hidden />
                      {event.location}
                    </p>
                  ) : null}
                </div>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <EventDetailModule
        event={selected}
        isOpen={Boolean(selected)}
        onClose={() => setSelected(null)}
      />
    </MemberHomeSection>
  );
};
