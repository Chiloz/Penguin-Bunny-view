import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

interface ContentRowProps {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}

/**
 * Horizontal shelf. Native momentum scrolling + snap on touch; arrow paddles on desktop that only
 * appear when there is actually more content in that direction.
 */
export const ContentRow: React.FC<ContentRowProps> = ({ title, subtitle, action, children }) => {
  const scroller = useRef<HTMLDivElement | null>(null);
  const [canLeft, setCanLeft] = useState(false);
  const [canRight, setCanRight] = useState(false);

  const measure = useCallback(() => {
    const el = scroller.current;
    if (!el) return;
    setCanLeft(el.scrollLeft > 8);
    setCanRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 8);
  }, []);

  useEffect(() => {
    measure();
    const el = scroller.current;
    if (!el) return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [measure, children]);

  const page = (dir: 1 | -1) => {
    const el = scroller.current;
    if (!el) return;
    el.scrollBy({ left: dir * el.clientWidth * 0.85, behavior: 'smooth' });
  };

  return (
    <section className="group/row relative">
      <div className="flex items-end justify-between gap-3 px-4 sm:px-8 lg:px-12 mb-3">
        <div className="min-w-0">
          <h2 className="font-display text-[17px] sm:text-xl font-bold text-fg tracking-tight">{title}</h2>
          {subtitle && <p className="text-xs text-faint mt-0.5">{subtitle}</p>}
        </div>
        {action}
      </div>

      <div className="relative">
        <div
          ref={scroller}
          onScroll={measure}
          className="flex gap-3 sm:gap-4 overflow-x-auto no-scrollbar snap-row px-4 sm:px-8 lg:px-12 pb-2 overscroll-x-contain"
          style={{ ['--row-pad' as any]: 'clamp(16px, 4vw, 48px)' }}
        >
          {children}
          <div className="shrink-0 w-1" aria-hidden />
        </div>

        <button
          type="button"
          aria-label="Scroll left"
          onClick={() => page(-1)}
          className={`hidden md:flex absolute left-0 top-0 bottom-10 w-12 lg:w-14 items-center justify-center bg-gradient-to-r from-ink via-ink/80 to-transparent text-white transition-opacity duration-200 ${
            canLeft ? 'opacity-0 group-hover/row:opacity-100' : 'opacity-0 pointer-events-none'
          }`}
        >
          <ChevronLeft className="w-7 h-7" />
        </button>
        <button
          type="button"
          aria-label="Scroll right"
          onClick={() => page(1)}
          className={`hidden md:flex absolute right-0 top-0 bottom-10 w-12 lg:w-14 items-center justify-center bg-gradient-to-l from-ink via-ink/80 to-transparent text-white transition-opacity duration-200 ${
            canRight ? 'opacity-0 group-hover/row:opacity-100' : 'opacity-0 pointer-events-none'
          }`}
        >
          <ChevronRight className="w-7 h-7" />
        </button>
      </div>
    </section>
  );
};

export const ROW_CARD_WIDTH = 'clamp(118px, 30vw, 180px)';
