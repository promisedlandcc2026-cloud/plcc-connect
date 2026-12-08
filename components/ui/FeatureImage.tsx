import React from 'react';

export const FeatureImage: React.FC<{ src: string; className?: string }> = ({ src, className = 'aspect-[3/1]' }) => (
  <img
    src={src}
    alt=""
    loading="lazy"
    decoding="async"
    className={`w-full bg-gold-light object-cover ${className}`}
  />
);
