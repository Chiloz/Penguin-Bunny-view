import React, { useEffect, useMemo, useState } from 'react';
import { hueFor } from './mediaUtils';

interface ArtworkProps {
  sources: string[];
  title: string;
  /** Shape only affects the generated fallback layout. */
  variant?: 'poster' | 'backdrop';
  className?: string;
  imgClassName?: string;
  eager?: boolean;
  /** Hide the generated title text (when the card already prints the title). */
  quietFallback?: boolean;
}

/**
 * Image with a fallback chain. Tries each source in order; if all fail (or there are none) it renders
 * generated key art from the title, so the grid never shows a broken-image icon.
 */
export const Artwork: React.FC<ArtworkProps> = ({
  sources,
  title,
  variant = 'poster',
  className = '',
  imgClassName = '',
  eager,
  quietFallback,
}) => {
  const key = sources.join('|');
  const [idx, setIdx] = useState(0);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => { setIdx(0); setLoaded(false); }, [key]);

  const src = sources[idx];
  const hue = useMemo(() => hueFor(title), [title]);

  return (
    <div className={`${/\b(absolute|fixed)\b/.test(className) ? '' : 'relative '}overflow-hidden bg-surface-2 ${className}`}>
      {/* Generated art: always underneath, visible until (or unless) a real image loads */}
      <div
        aria-hidden
        className={`absolute inset-0 transition-opacity duration-500 ${loaded ? 'opacity-0' : 'opacity-100'}`}
        style={{
          background: `radial-gradient(120% 80% at 20% 0%, hsl(${hue} 45% 32% / 0.95), transparent 60%),
                       radial-gradient(90% 70% at 100% 100%, hsl(${(hue + 40) % 360} 50% 22% / 0.9), transparent 65%),
                       linear-gradient(160deg, hsl(${hue} 25% 14%), #0b0d11)`,
        }}
      >
        {!quietFallback && !src && (
          <div className={`absolute inset-0 flex ${variant === 'poster' ? 'items-end p-3' : 'items-center justify-center p-6'}`}>
            <span
              className={`font-display font-bold text-white/90 leading-[1.05] tracking-tight text-balance ${
                variant === 'poster' ? 'text-[15px] line-clamp-4' : 'text-2xl text-center line-clamp-2'
              }`}
            >
              {title}
            </span>
          </div>
        )}
        <div className="absolute inset-0 opacity-[0.07] mix-blend-overlay" style={{ backgroundImage: 'radial-gradient(#fff 1px, transparent 1px)', backgroundSize: '3px 3px' }} />
      </div>

      {src && (
        <img
          key={src}
          src={src}
          alt={title}
          loading={eager ? 'eager' : 'lazy'}
          decoding="async"
          referrerPolicy="no-referrer"
          draggable={false}
          onLoad={(e) => {
            const img = e.currentTarget;
            // Archive's thumbnail service returns a tiny placeholder for items without art.
            if (img.naturalWidth > 0 && img.naturalWidth < 24) { setIdx((i) => i + 1); return; }
            setLoaded(true);
          }}
          onError={() => { setLoaded(false); setIdx((i) => i + 1); }}
          className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-500 ${loaded ? 'opacity-100' : 'opacity-0'} ${imgClassName}`}
        />
      )}
    </div>
  );
};
