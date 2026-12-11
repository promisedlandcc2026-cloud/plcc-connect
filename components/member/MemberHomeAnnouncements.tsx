import { FeatureImage } from '../ui/FeatureImage';
import React, { useEffect, useState } from 'react';
import { AnnouncementDetailModule } from '../AnnouncementDetailModule';
import { MemberHomeSection } from './MemberHomeSection';
import { ErrorState, LoadingState } from '../ui/States';
import {
  fetchMemberHomeAnnouncements,
  type HomeAnnouncement,
} from '../../lib/memberHomeData';
import { truncateText } from '../../lib/memberHomeEvents';
import type { Announcement } from '../../types';

export const MemberHomeAnnouncements: React.FC = () => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [items, setItems] = useState<HomeAnnouncement[]>([]);
  const [selected, setSelected] = useState<Announcement | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const announcements = await fetchMemberHomeAnnouncements({ limit: 12 });
      const now = new Date();
      const today = new Date(now);
      today.setHours(0, 0, 0, 0);
      setItems(announcements.filter(({ raw }) => {
        const eventDate = typeof raw.event_date === 'string' ? raw.event_date : '';
        const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(eventDate);
        const end = Date.parse(dateOnly ? `${eventDate}T00:00:00` : eventDate);
        return !Number.isFinite(end) || end >= (dateOnly ? today : now).getTime();
      }).slice(0, 3));
    } catch {
      setError('Could not load announcements.');
      setItems([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  if (!loading && !error && items.length === 0) {
    return <section id="announcements" className="scroll-mt-24 sr-only" aria-hidden />;
  }

  return (
    <MemberHomeSection id="announcements" title="Announcements">
      {loading ? <LoadingState message="Loading announcements…" /> : null}
      {!loading && error ? <ErrorState message={error} onRetry={() => void load()} /> : null}
      {!loading && !error ? (
        <ul className="space-y-2">
          {items.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                onClick={() =>
                  setSelected({
                    id: item.id,
                    title: item.title,
                    description: item.summary,
                    date: item.dateLabel,
                    imageUrl: item.imageUrl || undefined,
                    link_url: item.raw?.link_url ? String(item.raw.link_url) : null,
                    link_label: item.raw?.link_label ? String(item.raw.link_label) : null,
                  })
                }
                className="w-full overflow-hidden rounded-2xl border border-gold-light bg-white text-left shadow-card"
              >
                {item.imageUrl ? <FeatureImage src={item.imageUrl} /> : null}
                <div className="p-4">
                  {item.dateLabel ? <p className="mb-1 text-xs font-semibold text-ink-muted">{item.dateLabel}</p> : null}
                  <p className="break-words font-display text-xl font-bold text-burgundy">{item.title}</p>
                  {item.summary ? <p className="mt-1 break-words text-sm leading-relaxed text-ink-muted">{truncateText(item.summary, 120)}</p> : null}
                </div>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <AnnouncementDetailModule
        announcement={selected}
        onClose={() => setSelected(null)}
      />
    </MemberHomeSection>
  );
};
