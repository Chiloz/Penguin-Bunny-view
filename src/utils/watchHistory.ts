/**
 * "Continue watching": per-device progress, stored in localStorage (no Firestore writes, no rules).
 * Keyed by media id so a series remembers the last episode you were on.
 */

export interface WatchProgress {
  mediaId: string;
  title: string;
  /** Room / episode display name, e.g. "Show - S1E3: Pilot". */
  label: string;
  streamUrl: string;
  seasonNumber?: number;
  episodeNumber?: number;
  position: number;
  duration: number;
  updatedAt: number;
}

const KEY = 'pv_watch_history_v1';
const MAX_ITEMS = 40;
const listeners = new Set<() => void>();

function readAll(): Record<string, WatchProgress> {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function writeAll(map: Record<string, WatchProgress>): void {
  try {
    const entries = Object.values(map).sort((a, b) => b.updatedAt - a.updatedAt).slice(0, MAX_ITEMS);
    localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(entries.map((e) => [e.mediaId, e]))));
  } catch {
    /* storage full / private mode: progress is a convenience, never an error */
  }
  listeners.forEach((l) => l());
}

export function saveProgress(p: Omit<WatchProgress, 'updatedAt'>): void {
  if (!p.mediaId || !isFinite(p.position) || p.position < 5) return;
  const map = readAll();
  // Finished (last ~4% or last 90s): drop it from "continue watching" unless more episodes follow.
  const nearEnd = p.duration > 0 && (p.position / p.duration > 0.96 || p.duration - p.position < 90);
  if (nearEnd && !p.episodeNumber) {
    delete map[p.mediaId];
  } else {
    map[p.mediaId] = { ...p, updatedAt: Date.now() };
  }
  writeAll(map);
}

export function getProgress(mediaId: string): WatchProgress | null {
  return readAll()[mediaId] || null;
}

export function listProgress(): WatchProgress[] {
  return Object.values(readAll()).sort((a, b) => b.updatedAt - a.updatedAt);
}

export function removeProgress(mediaId: string): void {
  const map = readAll();
  delete map[mediaId];
  writeAll(map);
}

export function subscribeProgress(cb: () => void): () => void {
  listeners.add(cb);
  const onStorage = (e: StorageEvent) => { if (e.key === KEY) cb(); };
  window.addEventListener('storage', onStorage);
  return () => { listeners.delete(cb); window.removeEventListener('storage', onStorage); };
}

/** Where should "Resume" start? Only resume if it's worth it. */
export function resumePoint(p: WatchProgress | null): number {
  if (!p || p.position < 30) return 0;
  if (p.duration > 0 && p.duration - p.position < 60) return 0;
  return Math.floor(p.position);
}
