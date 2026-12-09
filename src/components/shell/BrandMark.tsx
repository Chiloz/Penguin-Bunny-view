import React from 'react';

/** The penguin logo cropped to its circle, optionally with the wordmark. */
export const BrandMark: React.FC<{ size?: number; withWordmark?: boolean; className?: string }> = ({ size = 32, withWordmark = false, className = '' }) => (
  <span className={`inline-flex items-center gap-2.5 select-none ${className}`}>
    <span className="relative rounded-full overflow-hidden shrink-0 ring-1 ring-white/10 bg-[#2e4560]" style={{ width: size, height: size }}>
      <img src="/penguin_logo.jpg" alt="" draggable={false} className="absolute inset-0 w-full h-full object-cover scale-[1.3]" />
    </span>
    {withWordmark && (
      <span className="font-display font-extrabold tracking-[-0.02em] text-white leading-none" style={{ fontSize: Math.max(16, size * 0.56) }}>
        Penguin<span className="text-accent">View</span>
      </span>
    )}
  </span>
);
