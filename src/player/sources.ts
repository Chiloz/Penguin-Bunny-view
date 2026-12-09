/**
 * Source resolution for the player.
 *
 * A "stream URL" stored on a room/media item can be many things (Drive link, Archive.org file,
 * HLS playlist, plain MP4...). Instead of betting everything on one URL, we expand it into an
 * ordered list of CANDIDATES. The engine tries them in order and moves to the next one when a
 * candidate fails to decode or load. That chain is what makes playback survive phones whose
 * codecs, networks or browsers reject the first choice.
 */

import { canPlayNativeHls, isMobile } from './device';

export type SourceKind = 'blob' | 'proxy' | 'archive' | 'hls' | 'direct' | 'embed';

export interface Candidate {
  url: string;
  kind: SourceKind;
  /** Short human label, shown in the "try another source" UI. */
  label: string;
}

// ---------------------------------------------------------------------------
// Google Drive
// ---------------------------------------------------------------------------

const DRIVE_ID_RE = /(?:file\/d\/|[?&]id=)([a-zA-Z0-9_-]{20,})/;

export function getGoogleDriveId(rawUrl: string): string | null {
  if (!rawUrl) return null;
  if (rawUrl.includes('drive.google.com') || rawUrl.includes('docs.google.com') || rawUrl.includes('drive.usercontent.google.com')) {
    const m = rawUrl.match(DRIVE_ID_RE);
    return m ? m[1] : null;
  }
  if (rawUrl.includes('/api/drive/stream')) {
    const m = rawUrl.match(/[?&]id=([a-zA-Z0-9_-]{20,})/);
    return m ? m[1] : null;
  }
  return null;
}

// ---------------------------------------------------------------------------
// Archive.org
// ---------------------------------------------------------------------------

const ARCHIVE_NON_H264_EXT = /\.(mkv|avi|mov|wmv|flv|mpg|mpeg|ts|m2ts|ogv|3gp)(\?.*)?$/i;

export function isArchiveUrl(url: string): boolean {
  return /(^|\/\/|\.)archive\.org\//i.test(url);
}

export function isHlsUrl(url: string): boolean {
  return /\.m3u8(\?|#|$)/i.test(url);
}

/**
 * Best-guess web-safe H.264 derivative, used only when the metadata API can't be reached.
 * Archive.org naming: an .mp4 original gets "<name>.ia.mp4"; any other container (.mkv/.avi/.mov...)
 * gets plain "<name>.mp4". (The old code always guessed ".ia.mp4", which 404s for non-mp4 originals.)
 */
export function archiveH264Variant(url: string): string | null {
  if (/\.ia\.mp4(\?|#|$)/i.test(url)) return null;
  if (/\.mp4(\?|#|$)/i.test(url)) return url.replace(/\.mp4(\?.*)?$/i, '.ia.mp4$1');
  if (ARCHIVE_NON_H264_EXT.test(url)) return url.replace(ARCHIVE_NON_H264_EXT, '.mp4$2');
  return null;
}

// ---------------------------------------------------------------------------
// Legacy links that were saved with filenames that never existed on Archive.org (the original
// starter catalog). Rewritten on the fly so old rooms / catalog entries play without a DB migration.
// ---------------------------------------------------------------------------

const LEGACY_URL_FIXES: Record<string, string> = {
  'https://archive.org/download/Sita_Sings_the_Blues/Sita_Sings_the_Blues_720p.mp4':
    'https://archive.org/download/Sita_Sings_the_Blues/Sita_Sings_the_Blues.mp4',
  'https://archive.org/download/night_of_the_living_dead_1968/night_of_the_living_dead_1968.mp4':
    'https://archive.org/download/night_of_the_living_dead_dvd/Night.mp4',
};

export function normalizeStreamUrl(raw: string): string {
  const url = (raw || '').trim();
  if (!url) return url;
  const key = url.replace(/^http:\/\//i, 'https://').split('#')[0];
  return LEGACY_URL_FIXES[key] || url;
}

// ---------------------------------------------------------------------------
// Archive.org metadata resolver. The metadata API is CORS-enabled, so this works on static hosting.
// It turns "whatever link was pasted" into the files that REALLY exist, ordered by how likely the
// current device is to decode them. This is what makes broken / guessed Archive links play.
// ---------------------------------------------------------------------------

export function parseArchiveUrl(url: string): { id: string; file?: string } | null {
  const m = url.match(/archive\.org\/(?:download|details|embed|serve)\/([^/?#]+)(?:\/([^?#]+))?/i);
  if (!m) return null;
  const id = decodeURIComponent(m[1]);
  const file = m[2] ? m[2].split('/').map(decodeURIComponent).join('/') : undefined;
  return { id, file };
}

export function archiveFileUrl(id: string, file: string): string {
  return `https://archive.org/download/${encodeURIComponent(id)}/${file.split('/').map(encodeURIComponent).join('/')}`;
}

/** Item thumbnail service: always returns an image for a real item (great poster fallback). */
export function archiveThumbUrl(url: string): string | null {
  const p = parseArchiveUrl(url);
  return p ? `https://archive.org/services/img/${encodeURIComponent(p.id)}` : null;
}

interface ArchiveFile { name: string; format?: string; size?: string; source?: string; original?: string; length?: string }

const archiveMetaCache = new Map<string, Promise<ArchiveFile[] | null>>();

function fetchArchiveFiles(id: string): Promise<ArchiveFile[] | null> {
  let p = archiveMetaCache.get(id);
  if (!p) {
    p = (async () => {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 7000);
      try {
        const res = await fetch(`https://archive.org/metadata/${encodeURIComponent(id)}/files`, { signal: ctrl.signal });
        if (!res.ok) return null;
        const body = await res.json();
        const files = Array.isArray(body?.result) ? body.result : Array.isArray(body?.files) ? body.files : null;
        return files as ArchiveFile[] | null;
      } catch {
        return null;
      } finally {
        clearTimeout(t);
      }
    })();
    archiveMetaCache.set(id, p);
    // A failed lookup should be retried next time, not cached forever.
    p.then((r) => { if (!r) archiveMetaCache.delete(id); });
  }
  return p;
}

type Playability = 'h264' | 'h264-low' | 'webm' | 'ogv' | 'risky';

function classify(f: ArchiveFile): Playability | null {
  const name = f.name.toLowerCase();
  const fmt = (f.format || '').toLowerCase();
  if (/\.(xml|sqlite|torrent|gif|jpe?g|png|txt|srt|vtt|json|zip|tar|afpk)$/.test(name) || name.includes('.thumbs/')) return null;
  if (fmt.includes('512kb') || /_512kb\.mp4$/.test(name)) return 'h264-low';
  if (fmt.startsWith('h.264') || fmt === 'mpeg4' || name.endsWith('.mp4') || name.endsWith('.m4v')) return 'h264';
  if (fmt.includes('webm') || name.endsWith('.webm')) return 'webm';
  if (fmt.includes('ogg video') || name.endsWith('.ogv')) return 'ogv';
  if (/\.(mkv|avi|mov|wmv|flv|mpe?g|ts|m2ts|3gp)$/.test(name) || fmt.includes('video') || fmt.includes('matroska') || fmt.includes('quicktime')) return 'risky';
  return null;
}

const familyKey = (f: ArchiveFile) => (f.source === 'derivative' && f.original ? f.original : f.name);

/**
 * Resolve an Archive.org link into real, existing files. Returns null when the item can't be looked up
 * (offline, dark item), so the caller can fall back to the filename heuristics.
 */
export async function resolveArchiveCandidates(rawUrl: string, mobile: boolean = isMobile): Promise<Candidate[] | null> {
  const parsed = parseArchiveUrl(normalizeStreamUrl(rawUrl));
  if (!parsed) return null;
  const files = await fetchArchiveFiles(parsed.id);
  if (!files || files.length === 0) return null;

  const videos = files
    .map((f) => ({ f, kind: classify(f) }))
    .filter((x): x is { f: ArchiveFile; kind: Playability } => !!x.kind);
  if (videos.length === 0) return null;

  // Which "family" (one original + its derivatives) did the link mean?
  let family: string | null = null;
  if (parsed.file) {
    const exact = files.find((f) => f.name === parsed.file);
    if (exact) family = familyKey(exact);
    else {
      // Link points at a file that doesn't exist: match by stem ("Movie_720p.mp4" -> "Movie.mp4").
      const stem = parsed.file.replace(/\.[^.]+$/, '').replace(/[_\-. ](\d{3,4}p|hd|sd|ia|512kb)$/i, '').toLowerCase();
      const near = videos.find((v) => v.f.name.toLowerCase().startsWith(stem));
      if (near) family = familyKey(near.f);
    }
  }
  if (!family) {
    // Fall back to the biggest original video in the item (the feature, not a trailer).
    const originals = videos.filter((v) => v.f.source !== 'derivative');
    const pool = originals.length ? originals : videos;
    const biggest = pool.slice().sort((a, b) => Number(b.f.size || 0) - Number(a.f.size || 0))[0];
    family = familyKey(biggest.f);
  }

  const members = videos.filter((v) => familyKey(v.f) === family || v.f.name === family);
  const rank: Record<Playability, number> = mobile
    ? { h264: 0, 'h264-low': 1, webm: 2, ogv: 4, risky: 3 }
    : { h264: 0, webm: 1, 'h264-low': 2, ogv: 3, risky: 4 };
  const isIOSLike = typeof navigator !== 'undefined' && /iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent) && /Safari/.test(navigator.userAgent) && !/Chrome|CriOS|Firefox|FxiOS/.test(navigator.userAgent);

  const ordered = members
    .filter((m) => !(isIOSLike && (m.kind === 'ogv' || (m.kind === 'risky' && !/\.mov$/i.test(m.f.name)))))
    .sort((a, b) => {
      const r = rank[a.kind] - rank[b.kind];
      if (r !== 0) return r;
      // Same class: phones prefer the web derivative (re-encoded, faststart), desktops the original.
      const aDer = a.f.source === 'derivative' ? 0 : 1;
      const bDer = b.f.source === 'derivative' ? 0 : 1;
      return mobile ? aDer - bDer : bDer - aDer;
    });

  const label = (m: { f: ArchiveFile; kind: Playability }) => {
    switch (m.kind) {
      case 'h264': return m.f.source === 'derivative' ? 'Archive · HD (H.264)' : 'Archive · Original MP4';
      case 'h264-low': return 'Archive · Data saver';
      case 'webm': return 'Archive · WebM';
      case 'ogv': return 'Archive · Ogg';
      default: return `Archive · Original ${m.f.name.split('.').pop()?.toUpperCase() || ''}`.trim();
    }
  };

  const out: Candidate[] = [];
  for (const m of ordered) {
    const url = archiveFileUrl(parsed.id, m.f.name);
    if (!out.some((c) => c.url === url)) out.push({ url, kind: 'archive', label: label(m) });
  }
  return out.length ? out : null;
}

/** Warm the metadata cache (call when a title page opens or a room loads) so Play starts instantly. */
export function prefetchSource(rawUrl?: string | null): void {
  if (!rawUrl) return;
  const p = parseArchiveUrl(normalizeStreamUrl(rawUrl));
  if (p) void fetchArchiveFiles(p.id);
}

export function archiveOriginalVariant(url: string): string | null {
  return /\.ia\.mp4(\?|#|$)/i.test(url) ? url.replace(/\.ia\.mp4/i, '.mp4') : null;
}

// ---------------------------------------------------------------------------
// Server API availability
// ---------------------------------------------------------------------------

let apiProbe: Promise<boolean> | null = null;

/**
 * Is the Node streaming server (/api/*) actually behind this origin?
 * On static hosting (Firebase Hosting / Netlify) every unknown path is rewritten to index.html, so
 * /api/drive/stream would "succeed" with an HTML page and the <video> would die with a decode error.
 * We detect that once and skip proxy candidates instead.
 */
export function isServerApiAvailable(): Promise<boolean> {
  if (!apiProbe) {
    apiProbe = (async () => {
      try {
        const ctrl = new AbortController();
        const t = setTimeout(() => ctrl.abort(), 4000);
        const res = await fetch('/api/health', { cache: 'no-store', signal: ctrl.signal });
        clearTimeout(t);
        if (!res.ok) return false;
        const type = res.headers.get('content-type') || '';
        if (!type.includes('json')) return false;
        const body = await res.json();
        return body?.status === 'ok';
      } catch {
        return false;
      }
    })();
  }
  return apiProbe;
}

/** Test hook / manual refresh. */
export function resetServerApiProbe(): void {
  apiProbe = null;
}

// ---------------------------------------------------------------------------
// Candidate building
// ---------------------------------------------------------------------------

export function upgradeToHttps(url: string): string {
  if (typeof location !== 'undefined' && location.protocol === 'https:' && /^http:\/\//i.test(url)) {
    return url.replace(/^http:\/\//i, 'https://');
  }
  return url;
}

export function addCacheBust(url: string): string {
  if (!/^https?:|^\/api\//i.test(url)) return url;
  const clean = url.replace(/([?&])_pv=\d+&?/g, '$1').replace(/[?&]$/, '');
  return `${clean}${clean.includes('?') ? '&' : '?'}_pv=${Date.now()}`;
}

export function stripCacheBust(url: string): string {
  return url.replace(/([?&])_pv=\d+&?/g, '$1').replace(/[?&]$/, '');
}

export function driveEmbedUrl(id: string): string {
  return `https://drive.google.com/file/d/${id}/preview`;
}

/**
 * Expand a stored stream URL into an ordered, de-duplicated candidate list.
 * Pure + synchronous so it can be unit tested; the caller supplies `apiAvailable`.
 */
export function buildCandidates(rawUrl: string, opts: { apiAvailable: boolean; mobile?: boolean } = { apiAvailable: true }): Candidate[] {
  const raw = normalizeStreamUrl(rawUrl);
  if (!raw) return [];
  const mobile = opts.mobile ?? isMobile;
  const out: Candidate[] = [];
  const push = (c: Candidate) => {
    if (!out.some((x) => x.url === c.url)) out.push(c);
  };

  if (raw.startsWith('blob:')) {
    return [{ url: raw, kind: 'blob', label: 'Local file' }];
  }

  const driveId = getGoogleDriveId(raw);
  if (driveId) {
    if (opts.apiAvailable) {
      push({ url: `/api/drive/stream?id=${driveId}`, kind: 'proxy', label: 'Drive (fast proxy)' });
    }
    push({
      url: `https://drive.usercontent.google.com/download?id=${driveId}&export=download&confirm=t`,
      kind: 'direct',
      label: 'Drive (direct)',
    });
    push({ url: driveEmbedUrl(driveId), kind: 'embed', label: 'Drive player (no sync)' });
    return out;
  }

  const url = upgradeToHttps(raw);

  if (isHlsUrl(url)) {
    push({ url, kind: 'hls', label: 'HLS stream' });
    return out;
  }

  if (isArchiveUrl(url)) {
    const h264 = archiveH264Variant(url);
    const original = archiveOriginalVariant(url);
    // Phones: lead with the universally decodable H.264 derivative; originals are often HEVC/MKV.
    // Desktop: lead with the original for quality, fall back to H.264.
    if (mobile && h264) {
      push({ url: h264, kind: 'archive', label: 'Archive.org H.264' });
      push({ url, kind: 'archive', label: 'Archive.org original' });
    } else if (original) {
      push({ url: original, kind: 'archive', label: 'Archive.org original' });
      push({ url, kind: 'archive', label: 'Archive.org H.264' });
    } else {
      push({ url, kind: 'archive', label: 'Archive.org original' });
      if (h264) push({ url: h264, kind: 'archive', label: 'Archive.org H.264' });
    }
    return out;
  }

  if (url.startsWith('/api/')) {
    push({ url, kind: opts.apiAvailable ? 'proxy' : 'direct', label: 'Server stream' });
    return out;
  }

  push({ url, kind: 'direct', label: 'Direct link' });
  return out;
}

/** Backwards-compatible helper used by older call sites. */
export function resolvePlayableStreamUrl(rawUrl: string): string {
  const first = buildCandidates(rawUrl, { apiAvailable: true }).find((c) => c.kind !== 'embed');
  return first ? first.url : rawUrl || '';
}

export function usesNativeHls(): boolean {
  return canPlayNativeHls();
}
