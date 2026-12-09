import React from 'react';
import { Play, Star } from 'lucide-react';
import { MediaItem } from '../../types';
import { Artwork } from './Artwork';
import { metaParts, posterSources, score10 } from './mediaUtils';

interface PosterCardProps {
  item: MediaItem;
  onOpen: (item: MediaItem) => void;
  /** Fixed width inside rows; omit to fill a grid cell. */
  width?: string;
  rank?: number;
  progress?: number;
}

export const PosterCard: React.FC<PosterCardProps> = ({ item, onOpen, width, rank, progress }) => {
  const score = score10(item.rating);
  const meta = metaParts(item).slice(0, 2).join(' · ');

  return (
    <button
      type="button"
      onClick={() => onOpen(item)}
      className="group relative text-left shrink-0 focus-visible:outline-none"
      style={width ? { width } : undefined}
      aria-label={`${item.title}${meta ? `, ${meta}` : ''}`}
    >
      <div className="relative aspect-[2/3] rounded-xl overflow-hidden ring-1 ring-white/[0.06] shadow-[0_10px_30px_-12px_rgba(0,0,0,0.8)] transition-all duration-300 ease-out md:group-hover:-translate-y-1 md:group-hover:ring-white/25 md:group-hover:shadow-[0_24px_40px_-16px_rgba(0,0,0,0.9)] group-focus-visible:ring-2 group-focus-visible:ring-accent group-active:scale-[0.98]">
        <Artwork
          sources={posterSources(item)}
          title={item.title}
          className="absolute inset-0"
          imgClassName="transition-transform duration-700 ease-out md:group-hover:scale-[1.04]"
        />

        {/* Hover veil + play affordance (desktop) */}
        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/0 to-black/0 opacity-0 md:group-hover:opacity-100 transition-opacity duration-300" />
        <span className="absolute left-2.5 bottom-2.5 w-9 h-9 rounded-full bg-white text-black flex items-center justify-center opacity-0 translate-y-1 md:group-hover:opacity-100 md:group-hover:translate-y-0 transition-all duration-300 shadow-lg">
          <Play className="w-4 h-4 fill-current ml-0.5" />
        </span>

        {item.type !== 'movie' && (
          <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded-md bg-black/60 backdrop-blur-sm text-[10px] font-semibold text-white/90 tracking-wide">
            {item.type === 'anime' ? 'ANIME' : 'SERIES'}
          </span>
        )}
        {score && (
          <span className="absolute top-2 right-2 px-1.5 py-0.5 rounded-md bg-black/60 backdrop-blur-sm text-[10px] font-semibold text-white flex items-center gap-0.5 tabular">
            <Star className="w-2.5 h-2.5 fill-amber-300 text-amber-300" />
            {score}
          </span>
        )}
        {typeof progress === 'number' && progress > 0 && (
          <div className="absolute inset-x-0 bottom-0 h-1 bg-white/20">
            <div className="h-full bg-accent" style={{ width: `${Math.min(100, Math.max(3, progress * 100))}%` }} />
          </div>
        )}
        {typeof rank === 'number' && (
          <span className="absolute left-2 bottom-2 h-6 min-w-6 px-1.5 rounded-md bg-white text-black text-[12px] font-extrabold flex items-center justify-center tabular shadow-lg">
            {rank}
          </span>
        )}
      </div>
      <div className="pt-2 px-0.5">
        <p className="text-[13px] font-semibold text-fg leading-snug line-clamp-1">{item.title}</p>
        {meta && <p className="text-[11.5px] text-faint mt-0.5 line-clamp-1">{meta}</p>}
      </div>
    </button>
  );
};

export const PosterSkeleton: React.FC<{ width?: string }> = ({ width }) => (
  <div className="shrink-0" style={width ? { width } : undefined}>
    <div className="aspect-[2/3] rounded-xl skeleton" />
    <div className="h-3 w-3/4 rounded skeleton mt-2.5" />
    <div className="h-2.5 w-1/2 rounded skeleton mt-1.5" />
  </div>
);
