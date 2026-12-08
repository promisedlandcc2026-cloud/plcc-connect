import React from 'react';
import { ArrowUpRight } from 'lucide-react';
import { AWC_ONE_URL } from '../../lib/awcOneLink';
import { FeatureImage } from '../ui/FeatureImage';
import { MemberHomeSection } from './MemberHomeSection';

const INITIATIVES = [
  {
    slug: 'building-project',
    title: 'Church Building Project',
    image: '/images/church-programs/plcc-building-dusk.webp',
  },
  {
    slug: 'child-sponsorship',
    title: 'Child Sponsorship',
    image: '/images/church-programs/child-sponsorship.webp',
  },
];

export const MemberHomeInitiatives: React.FC = () => (
  <MemberHomeSection id="church-initiatives" title="Church Initiatives">
    <ul className="grid gap-3 min-[440px]:grid-cols-2">
      {INITIATIVES.map(({ slug, title, image }) => (
        <li key={slug} className="min-w-0">
          <a
            href={new URL(`#/get-involved/${slug}`, AWC_ONE_URL).href}
            target="_blank"
            rel="noopener noreferrer"
            className="group block h-full overflow-hidden rounded-2xl border border-gold-light bg-white shadow-card focus-visible:ring-2 focus-visible:ring-burgundy"
          >
            <FeatureImage src={image} className="aspect-[2/1]" />
            <span className="flex min-h-[56px] items-center justify-between gap-2 px-3 py-2 font-display text-lg font-bold leading-tight text-burgundy group-hover:underline">
              {title} <ArrowUpRight size={18} className="shrink-0" aria-hidden />
            </span>
          </a>
        </li>
      ))}
    </ul>
  </MemberHomeSection>
);
