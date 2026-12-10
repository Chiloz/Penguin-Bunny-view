import React from 'react';

/**
 * Penguin + Bunny mascot (transparent), optionally with the wordmark.
 * Small sizes use the 128px file so the nav doesn't download the big one.
 */
export const BrandMark: React.FC<{ size?: number; withWordmark?: boolean; className?: string }> = ({ size = 32, withWordmark = false, className = '' }) => (
  <span className={`inline-flex items-center gap-2 select-none ${className}`}>
    <img
      src={size <= 64 ? '/brand/logo-mark-128.webp' : '/brand/logo-mark.webp'}
      alt=""
      draggable={false}
      width={Math.round(size * 1.08)}
      height={size}
      className="shrink-0 object-contain drop-shadow-[0_2px_6px_rgba(0,0,0,0.45)]"
      style={{ width: Math.round(size * 1.08), height: size }}
    />
    {withWordmark && (
      <span className="font-display font-extrabold tracking-[-0.02em] text-white leading-none" style={{ fontSize: Math.max(16, size * 0.56) }}>
        Penguin<span className="text-accent">View</span>
      </span>
    )}
  </span>
);

/** Full logo with the lettering baked in (login, splash-style moments). */
export const BrandLockup: React.FC<{ width?: number; className?: string }> = ({ width = 220, className = '' }) => (
  <img
    src="/brand/logo-lockup.webp"
    alt="Penguin View"
    draggable={false}
    width={width}
    height={Math.round(width * (869 / 888))}
    className={`select-none object-contain drop-shadow-[0_20px_40px_rgba(0,0,0,0.6)] ${className}`}
    style={{ width, height: 'auto' }}
  />
);
