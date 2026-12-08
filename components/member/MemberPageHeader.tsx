import React from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft } from 'lucide-react';
import { TribesHeader } from '../tribes/TribesHeader';

type MemberPageHeaderProps = {
  title: string;
  eyebrow?: string;
  subtitle?: string;
  backTo?: string;
  backLabel?: string;
  /** e.g. a Refresh or Add button, shown on the banner's right */
  action?: React.ReactNode;
};

export const MemberPageHeader: React.FC<MemberPageHeaderProps> = ({
  title,
  eyebrow,
  subtitle,
  backTo = '/',
  backLabel = 'Home',
  action,
}) => {
  const showBack = backTo !== '/';
  return (
    <header className="-mt-10 mb-5">
      <TribesHeader />
      <div className="mt-4 rounded-3xl border border-gold-light bg-white px-4 py-4 shadow-card sm:px-6">
        {showBack ? (
          <Link to={backTo} className="mb-2 inline-flex min-h-[44px] max-w-full items-center gap-1 rounded-xl bg-eggshell pr-3 text-sm font-semibold text-burgundy">
            <ChevronLeft size={20} className="shrink-0" aria-hidden /> {backLabel}
          </Link>
        ) : null}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            {eyebrow ? <p className="text-xs font-bold uppercase tracking-widest text-gold-ink">{eyebrow}</p> : null}
            <h1 className="break-words font-display text-[clamp(1.75rem,7vw,2.5rem)] font-bold leading-tight text-burgundy">{title}</h1>
          </div>
          {action}
        </div>
        {subtitle ? <p className="mt-2 text-sm text-ink-muted">{subtitle}</p> : null}
      </div>
    </header>
  );
};
