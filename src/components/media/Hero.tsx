import React, { useEffect, useRef, useState } from 'react';
import { Info, Play, RotateCcw, Star } from 'lucide-react';
import { MediaItem } from '../../types';
import { Artwork } from './Artwork';
import { backdropSources, metaParts, posterSources, score10 } from './mediaUtils';

interface HeroProps {
  items: MediaItem[];
  onPlay: (item: MediaItem) => void;
  onInfo: (item: MediaItem) => void;
  resumeFor?: (item: MediaItem) => boolean;
}

const ROTATE_MS = 9000;

export const Hero: React.FC<HeroProps> = ({ items, onPlay, onInfo, resumeFor }) => {
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const touchX = useRef<number | null>(null);
  const count = items.length;

  useEffect(() => { if (active >= count) setActive(0); }, [count, active]);

  useEffect(() => {
    if (count < 2 || paused) return;
    const t = setTimeout(() => setActive((a) => (a + 1) % count), ROTATE_MS);
    return () => clearTimeout(t);
  }, [active, count, paused]);

  if (!count) return null;
  const item = items[Math.min(active, count - 1)];
  const score = score10(item.rating);
  const meta = metaParts(item);
  const genres = (item.genres || []).filter((g) => !/^(anime|movie|series)$/i.test(g)).slice(0, 3);
  const resume = resumeFor?.(item);

  const go = (dir: number) => setActive((a) => (a + dir + count) % count);

  return (
    <section
      className="relative w-full overflow-hidden"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onTouchStart={(e) => { touchX.current = e.touches[0].clientX; setPaused(true); }}
      onTouchEnd={(e) => {
        const start = touchX.current;
        touchX.current = null;
        setPaused(false);
        if (start === null) return;
        const dx = e.changedTouches[0].clientX - start;
        if (Math.abs(dx) > 48) go(dx < 0 ? 1 : -1);
      }}
      aria-roledescription="carousel"
      aria-label="Featured"
    >
      {/* ---------- Phone: poster-led billboard ---------- */}
      <div className="md:hidden relative">
        <div className="relative aspect-[4/5] max-h-[78svh] w-full">
          {items.map((it, i) => (
            <div key={it.id} className={`absolute inset-0 transition-opacity duration-700 ${i === active ? 'opacity-100' : 'opacity-0'}`} aria-hidden={i !== active}>
              <Artwork sources={posterSources(it)} title={it.title} quietFallback className="absolute inset-0" eager={i === 0} />
            </div>
          ))}
          <div className="absolute inset-0 bg-gradient-to-b from-ink/70 via-transparent to-transparent h-32" />
          <div className="absolute inset-0 scrim-bottom" />
        </div>
        <div className="relative -mt-40 px-5 pb-2 flex flex-col items-center text-center animate-fade-up" key={`m-${item.id}`}>
          <h1 className="font-display text-[34px] leading-[1.02] font-extrabold tracking-tight text-white text-balance line-clamp-2 drop-shadow-[0_2px_18px_rgba(0,0,0,0.6)]">
            {item.title}
          </h1>
          {genres.length > 0 && (
            <p className="mt-2.5 text-[13px] text-white/80 flex items-center gap-2 flex-wrap justify-center">
              {genres.map((g, i) => (
                <React.Fragment key={g}>
                  {i > 0 && <span className="w-1 h-1 rounded-full bg-white/40" />}
                  <span>{g}</span>
                </React.Fragment>
              ))}
            </p>
          )}
          <div className="mt-4 grid grid-cols-2 gap-2.5 w-full max-w-sm">
            <button type="button" onClick={() => onPlay(item)} className="btn btn-primary btn-lg w-full">
              {resume ? <RotateCcw className="w-5 h-5" /> : <Play className="w-5 h-5 fill-current" />}
              {resume ? 'Resume' : 'Play'}
            </button>
            <button type="button" onClick={() => onInfo(item)} className="btn btn-secondary btn-lg w-full">
              <Info className="w-5 h-5" />
              Details
            </button>
          </div>
          {count > 1 && <div className="mt-3"><Dots items={items} active={active} onPick={setActive} /></div>}
        </div>
      </div>

      {/* ---------- Tablet / desktop: cinematic backdrop ---------- */}
      <div className="hidden md:block relative h-[min(82vh,780px)] min-h-[520px]">
        {items.map((it, i) => (
          <div key={it.id} className={`absolute inset-0 transition-opacity duration-1000 ${i === active ? 'opacity-100' : 'opacity-0'}`} aria-hidden={i !== active}>
            <Artwork
              sources={backdropSources(it)}
              title={it.title}
              variant="backdrop"
              quietFallback
              className="absolute inset-0"
              imgClassName={i === active ? 'animate-ken-burns origin-center' : ''}
              eager={i === 0}
            />
          </div>
        ))}
        <div className="absolute inset-0 scrim-left" />
        <div className="absolute inset-0 scrim-bottom" />
        <div className="absolute inset-x-0 top-0 h-40 bg-gradient-to-b from-ink/80 to-transparent" />

        <div className="relative h-full max-w-[1600px] mx-auto px-8 lg:px-12 flex items-end pb-[clamp(72px,12vh,140px)]">
          <div className="max-w-xl lg:max-w-2xl animate-fade-up" key={`d-${item.id}`}>
            <p className="eyebrow text-white/60 mb-3">
              {item.type === 'movie' ? 'Featured film' : item.type === 'anime' ? 'Featured anime' : 'Featured series'}
            </p>
            <h1 className="font-display text-5xl lg:text-7xl font-extrabold tracking-[-0.03em] leading-[0.95] text-white text-balance line-clamp-3 drop-shadow-[0_4px_30px_rgba(0,0,0,0.5)]">
              {item.title}
            </h1>
            <div className="mt-5 flex items-center flex-wrap gap-x-3 gap-y-1.5 text-sm text-white/80">
              {score && (
                <span className="flex items-center gap-1 font-semibold text-white tabular">
                  <Star className="w-4 h-4 fill-amber-300 text-amber-300" /> {score}
                </span>
              )}
              {meta.map((m) => <span key={m} className="tabular">{m}</span>)}
              {genres.length > 0 && <span className="text-white/60">{genres.join(' · ')}</span>}
            </div>
            {item.description && (
              <p className="mt-4 text-[15px] lg:text-base leading-relaxed text-white/75 line-clamp-3 max-w-xl">{item.description}</p>
            )}
            <div className="mt-7 flex items-center gap-3">
              <button type="button" onClick={() => onPlay(item)} className="btn btn-primary btn-lg min-w-[140px]">
                {resume ? <RotateCcw className="w-5 h-5" /> : <Play className="w-5 h-5 fill-current" />}
                {resume ? 'Resume' : 'Play'}
              </button>
              <button type="button" onClick={() => onInfo(item)} className="btn btn-secondary btn-lg">
                <Info className="w-5 h-5" />
                More info
              </button>
            </div>
          </div>
        </div>
      </div>

      {count > 1 && (
        <div className="hidden md:flex absolute z-10 right-8 lg:right-12 bottom-[clamp(72px,12vh,140px)]">
          <Dots items={items} active={active} onPick={setActive} />
        </div>
      )}
    </section>
  );
};

const Dots: React.FC<{ items: MediaItem[]; active: number; onPick: (i: number) => void }> = ({ items, active, onPick }) => (
  <div className="flex items-center gap-1.5">
    {items.map((it, i) => (
      <button key={it.id} type="button" aria-label={`Show ${it.title}`} aria-current={i === active} onClick={() => onPick(i)} className="h-6 flex items-center">
        <span className={`block h-1 rounded-full transition-all duration-500 ${i === active ? 'w-6 bg-white' : 'w-2.5 bg-white/35 hover:bg-white/60'}`} />
      </button>
    ))}
  </div>
);

export const HeroSkeleton: React.FC = () => (
  <div className="relative w-full">
    <div className="md:hidden aspect-[4/5] max-h-[78svh] skeleton" />
    <div className="hidden md:block h-[min(82vh,780px)] min-h-[520px] skeleton" />
  </div>
);
