import { FeatureImage } from '../ui/FeatureImage';
import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { fetchDailyWeek, localToday, type DailyDay } from '../../lib/dailyClient';

/** Home: today's devotional at a glance — opens the Daily page. */
export const MemberHomeDaily: React.FC = () => {
  const [day, setDay] = useState<DailyDay | null>(null);

  useEffect(() => {
    let alive = true;
    const today = localToday();
    fetchDailyWeek(today)
      .then((w) => alive && setDay(w.days.find((d) => d.day === today) || null))
      .catch(() => alive && setDay(null));
    return () => {
      alive = false;
    };
  }, []);

  const words = day ? [day.body, day.verseText, day.question, day.prayer].filter(Boolean).join(' ').trim().split(/\s+/).length : 0;
  const minutes = Math.max(1, Math.ceil(words / 200));

  return (
    <Link to="/daily" className="group block overflow-hidden rounded-[24px] border border-gold-light bg-white shadow-card focus-visible:ring-2 focus-visible:ring-burgundy">
      <FeatureImage src="/images/daily-hero.webp" />
      <div className="p-4">
        <p className="text-xs font-bold uppercase tracking-widest text-gold-ink">Today’s devotional</p>
        <h2 className="mt-1 break-words font-display text-2xl font-bold leading-tight text-burgundy">{day?.title || 'Daily devotional'}</h2>
        {day ? <p className="mt-1 text-sm text-ink-muted">{day.ref} · {minutes} min read</p> : null}
        <span className="mt-3 inline-flex min-h-[44px] items-center gap-2 font-bold text-burgundy group-hover:underline">
          Read devotional <ArrowRight size={17} aria-hidden />
        </span>
      </div>
    </Link>
  );
};
