import { MediaEpisode, MediaItem } from '../../types';
import { archiveThumbUrl, isArchiveUrl } from '../../player/sources';

/** Poster images that were saved with filenames that never existed (old starter catalog). */
const BROKEN_ART = new Set([
  'https://archive.org/download/Sita_Sings_the_Blues/sita_poster.jpg',
  'https://archive.org/download/night_of_the_living_dead_1968/notld.jpg',
  'https://archive.org/download/cosmos-carl-sagan/cosmos.jpg',
]);

const LEGACY_ART: Record<string, string> = {
  'Night of the Living Dead': 'https://archive.org/services/img/night_of_the_living_dead_dvd',
  'Sita Sings the Blues': 'https://archive.org/services/img/Sita_Sings_the_Blues',
};

const clean = (u?: string | null) => (u && !BROKEN_ART.has(u.trim()) ? u.trim() : '');

/** First stream URL we can find on the item (movie stream or first episode). */
export function primaryStream(item: MediaItem): string | undefined {
  if (item.streamUrl) return item.streamUrl;
  for (const s of item.seasons || []) {
    const ep = (s.episodes || []).find((e) => e.streamUrl);
    if (ep) return ep.streamUrl;
  }
  return undefined;
}

/** Ordered list of images worth trying for a poster (2:3). */
export function posterSources(item: MediaItem): string[] {
  const out: string[] = [];
  const push = (u?: string | null) => { if (u && !out.includes(u)) out.push(u); };
  push(clean(item.posterUrl));
  push(LEGACY_ART[item.title]);
  push(clean(item.backdropUrl));
  if (item.archiveItemId) push(`https://archive.org/services/img/${encodeURIComponent(item.archiveItemId)}`);
  const s = primaryStream(item);
  if (s && isArchiveUrl(s)) push(archiveThumbUrl(s));
  return out;
}

/** Ordered list of images worth trying for a wide backdrop (16:9). */
export function backdropSources(item: MediaItem): string[] {
  const out: string[] = [];
  const push = (u?: string | null) => { if (u && !out.includes(u)) out.push(u); };
  push(clean(item.backdropUrl));
  posterSources(item).forEach(push);
  return out;
}

export function episodeCount(item: MediaItem): number {
  return (item.seasons || []).reduce((n, s) => n + (s.episodes?.length || 0), 0);
}

export function isEpisodic(item: MediaItem): boolean {
  return item.type !== 'movie' || episodeCount(item) > 1;
}

export function typeLabel(t: MediaItem['type']): string {
  return t === 'movie' ? 'Movie' : t === 'series' ? 'Series' : 'Anime';
}

export function formatRuntime(minutes?: number): string | null {
  if (!minutes || minutes <= 0) return null;
  // Some uploads store seconds; anything over 10 hours is clearly seconds.
  const m = minutes > 600 ? Math.round(minutes / 60) : Math.round(minutes);
  const h = Math.floor(m / 60);
  const r = m % 60;
  return h ? `${h}h ${r ? `${r}m` : ''}`.trim() : `${r}m`;
}

/** Ratings are stored as 0-5 or 0-10. Normalise to a 0-10 score with one decimal. */
export function score10(rating?: number): string | null {
  if (rating === undefined || rating === null || isNaN(rating) || rating <= 0) return null;
  const v = rating <= 5 ? rating * 2 : rating;
  return Math.min(10, v).toFixed(1);
}

export function metaParts(item: MediaItem): string[] {
  const parts: string[] = [];
  if (item.releaseYear) parts.push(String(item.releaseYear));
  if (item.type === 'movie') {
    const rt = formatRuntime(item.duration);
    if (rt) parts.push(rt);
  } else {
    const seasons = item.seasons?.length || 0;
    const eps = episodeCount(item);
    if (seasons > 1) parts.push(`${seasons} Seasons`);
    else if (eps) parts.push(`${eps} Episode${eps === 1 ? '' : 's'}`);
  }
  if (item.type !== 'movie') parts.push(typeLabel(item.type));
  return parts;
}

export function firstEpisode(item: MediaItem): { episode: MediaEpisode; seasonNumber: number } | null {
  const seasons = (item.seasons || []).slice().sort((a, b) => a.seasonNumber - b.seasonNumber);
  for (const s of seasons) {
    const eps = (s.episodes || []).slice().sort((a, b) => a.episodeNumber - b.episodeNumber);
    if (eps[0]) return { episode: eps[0], seasonNumber: s.seasonNumber };
  }
  return null;
}

export function getEmbedUrl(url?: string): string {
  if (!url) return '';
  const yt = url.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{6,})/);
  if (yt) return `https://www.youtube.com/embed/${yt[1]}?autoplay=1&rel=0&modestbranding=1`;
  return url;
}

/** Deterministic colour pair from a string, for generated artwork. */
export function hueFor(text: string): number {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) >>> 0;
  return h % 360;
}

export function matchesQuery(item: MediaItem, q: string): boolean {
  const needle = q.trim().toLowerCase();
  if (!needle) return true;
  return (
    item.title.toLowerCase().includes(needle) ||
    (item.genres || []).some((g) => g.toLowerCase().includes(needle)) ||
    (item.description || '').toLowerCase().includes(needle) ||
    String(item.releaseYear || '').includes(needle)
  );
}

/** Genres ranked by how many titles use them. */
export function topGenres(items: MediaItem[], limit = 6): string[] {
  const counts = new Map<string, number>();
  items.forEach((i) => (i.genres || []).forEach((g) => {
    const k = g.trim();
    if (!k || /^(anime|movie|series)$/i.test(k)) return;
    counts.set(k, (counts.get(k) || 0) + 1);
  }));
  return [...counts.entries()].filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]).slice(0, limit).map(([g]) => g);
}
