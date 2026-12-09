import React, { useEffect, useMemo, useState } from 'react';
import { addDoc, collection, deleteDoc, doc, getDocs, query, where } from 'firebase/firestore';
import {
  Check,
  ChevronDown,
  ChevronLeft,
  Clapperboard,
  Download,
  Edit3,
  Film,
  MessageSquarePlus,
  Play,
  Plus,
  RotateCcw,
  Star,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { db } from '../../firebase';
import { MediaEpisode, MediaItem, UserProfile } from '../../types';
import { Artwork } from './Artwork';
import {
  backdropSources,
  firstEpisode,
  formatRuntime,
  getEmbedUrl,
  metaParts,
  posterSources,
  primaryStream,
  score10,
  typeLabel,
} from './mediaUtils';
import { getProgress, resumePoint, WatchProgress } from '../../utils/watchHistory';
import { prefetchSource } from '../../player/sources';
import { formatSeconds } from '../player/format';

export interface PlayRequest {
  item: MediaItem;
  episode?: MediaEpisode;
  seasonNumber?: number;
  startAt?: number;
}

interface TitleDetailProps {
  item: MediaItem;
  currentUser: UserProfile;
  canManage: boolean;
  onClose: () => void;
  onPlay: (req: PlayRequest) => void;
  onEdit: (item: MediaItem) => void;
  onDelete: (item: MediaItem) => void;
  onRequest: () => void;
}

export const TitleDetail: React.FC<TitleDetailProps> = ({ item, currentUser, canManage, onClose, onPlay, onEdit, onDelete, onRequest }) => {
  const seasons = useMemo(
    () => (item.seasons || []).filter((s) => (s.episodes || []).length > 0).slice().sort((a, b) => a.seasonNumber - b.seasonNumber),
    [item.seasons]
  );
  const progress: WatchProgress | null = useMemo(() => getProgress(item.id), [item.id]);
  const resumeAt = resumePoint(progress);

  const initialSeason = progress?.seasonNumber
    ? Math.max(0, seasons.findIndex((s) => s.seasonNumber === progress.seasonNumber))
    : 0;
  const [seasonIdx, setSeasonIdx] = useState(initialSeason);
  const [showTrailer, setShowTrailer] = useState(false);
  const [listDocId, setListDocId] = useState<string | null>(null);
  const [listBusy, setListBusy] = useState(false);
  const [expanded, setExpanded] = useState(false);

  const season = seasons[seasonIdx];
  const episodes = useMemo(() => (season?.episodes || []).slice().sort((a, b) => a.episodeNumber - b.episodeNumber), [season]);
  const hasEpisodes = seasons.length > 0;
  const movieStream = item.streamUrl;
  const playable = !!(movieStream || hasEpisodes);
  const score = score10(item.rating);
  const meta = metaParts(item);

  // Lock the page behind the sheet, close on Escape, warm the stream lookup.
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    prefetchSource(progress?.streamUrl || primaryStream(item));
    return () => { document.body.style.overflow = prev; window.removeEventListener('keydown', onKey); };
  }, [item, onClose, progress?.streamUrl]);

  // Is it already on My List?
  useEffect(() => {
    let cancelled = false;
    getDocs(query(collection(db, 'watchlist'), where('userId', '==', currentUser.uid), where('title', '==', item.title)))
      .then((snap) => { if (!cancelled) setListDocId(snap.docs[0]?.id || null); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [currentUser.uid, item.title]);

  const toggleList = async () => {
    setListBusy(true);
    try {
      if (listDocId) {
        await deleteDoc(doc(db, 'watchlist', listDocId));
        setListDocId(null);
      } else {
        const ref = await addDoc(collection(db, 'watchlist'), {
          userId: currentUser.uid,
          title: item.title,
          itemType: item.type === 'movie' ? 'movie' : 'series',
          imageUrl: posterSources(item)[0] || null,
          mediaId: item.id,
          isWatched: false,
          addedAt: new Date(),
        });
        setListDocId(ref.id);
      }
    } catch (e) {
      console.warn('My List update failed', e);
    } finally {
      setListBusy(false);
    }
  };

  const playMain = (fromStart = false) => {
    if (progress && resumeAt > 0 && !fromStart) {
      if (progress.episodeNumber && hasEpisodes) {
        const s = seasons.find((x) => x.seasonNumber === progress.seasonNumber) || seasons[0];
        const ep = s.episodes.find((e) => e.episodeNumber === progress.episodeNumber);
        if (ep) return onPlay({ item, episode: ep, seasonNumber: s.seasonNumber, startAt: resumeAt });
      } else if (movieStream) {
        return onPlay({ item, startAt: resumeAt });
      }
    }
    if (movieStream && !hasEpisodes) return onPlay({ item });
    const first = firstEpisode(item);
    if (first) return onPlay({ item, episode: first.episode, seasonNumber: first.seasonNumber });
    if (movieStream) onPlay({ item });
  };

  const resumeLabel = progress && resumeAt > 0
    ? progress.episodeNumber
      ? `Resume S${progress.seasonNumber || 1}:E${progress.episodeNumber}`
      : `Resume from ${formatSeconds(resumeAt)}`
    : null;

  const genres = (item.genres || []).filter(Boolean);
  const trailer = item.trailerUrl ? getEmbedUrl(item.trailerUrl) : '';
  const isYouTube = trailer.includes('youtube.com/embed');

  return (
    <div className="fixed inset-0 z-[70] flex items-stretch md:items-start justify-center md:py-10 md:px-6" role="dialog" aria-modal="true" aria-label={item.title}>
      <button type="button" aria-label="Close" onClick={onClose} className="absolute inset-0 bg-black/75 backdrop-blur-sm animate-fade-in cursor-default" />

      <div className="relative w-full md:max-w-[880px] bg-surface-1 md:rounded-2xl overflow-y-auto overscroll-contain md:max-h-[calc(100dvh-80px)] max-md:h-[100dvh] shadow-[0_40px_120px_-20px_rgba(0,0,0,0.9)] ring-1 ring-white/[0.06] max-md:animate-sheet-up md:animate-scale-up no-scrollbar">
        {/* ------------ Header art / trailer ------------ */}
        <div className="relative aspect-[16/10] md:aspect-video w-full bg-black">
          {showTrailer && trailer ? (
            isYouTube ? (
              <iframe src={trailer} title={`${item.title} trailer`} className="absolute inset-0 w-full h-full border-0" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen />
            ) : (
              <video src={trailer} className="absolute inset-0 w-full h-full object-contain" controls autoPlay playsInline />
            )
          ) : (
            <>
              <Artwork sources={backdropSources(item)} title={item.title} variant="backdrop" className="absolute inset-0" eager />
              <div className="absolute inset-0 bg-gradient-to-t from-surface-1 via-surface-1/30 to-transparent" />
              <div className="absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-black/60 to-transparent" />
            </>
          )}

          <button
            type="button"
            onClick={showTrailer ? () => setShowTrailer(false) : onClose}
            aria-label={showTrailer ? 'Close trailer' : 'Back'}
            className="md:hidden absolute left-3 top-[max(env(safe-area-inset-top),12px)] w-10 h-10 rounded-full bg-black/55 backdrop-blur-md text-white flex items-center justify-center active:scale-90 transition-transform z-10"
          >
            <ChevronLeft className="w-6 h-6" />
          </button>
          <button
            type="button"
            onClick={showTrailer ? () => setShowTrailer(false) : onClose}
            aria-label={showTrailer ? 'Close trailer' : 'Close'}
            className="hidden md:flex absolute right-4 top-4 w-10 h-10 rounded-full bg-black/60 backdrop-blur-md text-white items-center justify-center hover:bg-black/80 transition-colors z-10"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* ------------ Body ------------ */}
        <div className="relative px-5 md:px-10 -mt-14 md:-mt-24 pb-[max(env(safe-area-inset-bottom),28px)]">
          <div className="flex gap-5 items-end">
            <div className="hidden md:block w-32 shrink-0 rounded-xl overflow-hidden ring-1 ring-white/10 shadow-2xl">
              <Artwork sources={posterSources(item)} title={item.title} className="aspect-[2/3]" />
            </div>
            <div className="min-w-0 flex-1 pb-1">
              <p className="eyebrow mb-2">{typeLabel(item.type)}{item.status === 'ongoing' ? ' · Ongoing' : ''}</p>
              <h2 className="font-display text-[28px] md:text-4xl font-extrabold tracking-tight leading-[1.05] text-white text-balance">{item.title}</h2>
              <div className="mt-2.5 flex items-center flex-wrap gap-x-3 gap-y-1 text-[13px] text-muted">
                {score && (
                  <span className="flex items-center gap-1 text-white font-semibold tabular">
                    <Star className="w-3.5 h-3.5 fill-amber-300 text-amber-300" /> {score}
                  </span>
                )}
                {meta.map((m) => <span key={m} className="tabular">{m}</span>)}
                {item.audioLang && <span className="px-1.5 py-0.5 rounded border border-white/15 text-[11px] text-white/80">{item.audioLang}</span>}
              </div>
            </div>
          </div>

          {/* Actions */}
          <div className="mt-6 flex flex-col sm:flex-row gap-2.5">
            {playable ? (
              <button type="button" onClick={() => playMain(false)} className="btn btn-primary btn-lg sm:min-w-[200px]">
                {resumeLabel ? <RotateCcw className="w-5 h-5" /> : <Play className="w-5 h-5 fill-current" />}
                {resumeLabel || (hasEpisodes && !movieStream ? `Play S${seasons[0].seasonNumber}:E${(firstEpisode(item)?.episode.episodeNumber) || 1}` : 'Play')}
              </button>
            ) : (
              <button type="button" onClick={onRequest} className="btn btn-secondary btn-lg sm:min-w-[200px]">
                <MessageSquarePlus className="w-5 h-5" /> Request this title
              </button>
            )}
            {resumeLabel && (
              <button type="button" onClick={() => playMain(true)} className="btn btn-secondary btn-lg">
                <Play className="w-5 h-5" /> From the start
              </button>
            )}
            <div className="flex gap-2.5">
              {trailer && !showTrailer && (
                <button type="button" onClick={() => setShowTrailer(true)} className="btn btn-secondary btn-lg flex-1 sm:flex-none">
                  <Clapperboard className="w-5 h-5" /> Trailer
                </button>
              )}
              <button
                type="button"
                onClick={toggleList}
                disabled={listBusy}
                className={`btn btn-lg flex-1 sm:flex-none ${listDocId ? 'btn-secondary text-accent' : 'btn-secondary'}`}
                aria-pressed={!!listDocId}
              >
                {listDocId ? <Check className="w-5 h-5" /> : <Plus className="w-5 h-5" />}
                My List
              </button>
            </div>
          </div>

          {playable && (
            <p className="mt-3 text-xs text-faint flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5" /> Every movie opens in its own room. Tap the invite button in the player to watch in sync with friends.
            </p>
          )}

          {item.description && (
            <div className="mt-6">
              <p className={`text-[15px] leading-relaxed text-slate-300 ${expanded ? '' : 'line-clamp-4'}`}>{item.description}</p>
              {item.description.length > 260 && (
                <button type="button" onClick={() => setExpanded((v) => !v)} className="mt-1 text-sm font-semibold text-white/80 hover:text-white">
                  {expanded ? 'Show less' : 'Read more'}
                </button>
              )}
            </div>
          )}

          {genres.length > 0 && (
            <div className="mt-5 flex flex-wrap gap-2">
              {genres.map((g) => (
                <span key={g} className="px-2.5 h-7 inline-flex items-center rounded-full bg-white/[0.06] text-xs font-medium text-slate-300">{g}</span>
              ))}
            </div>
          )}

          {/* Episodes */}
          {hasEpisodes && (
            <div className="mt-9">
              <div className="flex items-center justify-between gap-3 mb-3">
                <h3 className="font-display text-xl font-bold text-white">Episodes</h3>
                {seasons.length > 1 && (
                  <label className="relative">
                    <span className="sr-only">Season</span>
                    <select
                      value={seasonIdx}
                      onChange={(e) => setSeasonIdx(Number(e.target.value))}
                      className="appearance-none h-10 pl-3.5 pr-9 rounded-lg bg-surface-3 border border-line text-sm font-semibold text-white focus:outline-none focus:border-accent/60"
                    >
                      {seasons.map((s, i) => (
                        <option key={s.seasonNumber} value={i}>{s.seasonTitle || `Season ${s.seasonNumber}`}</option>
                      ))}
                    </select>
                    <ChevronDown className="w-4 h-4 text-muted absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </label>
                )}
              </div>
              {seasons.length === 1 && season?.seasonTitle && <p className="text-sm text-faint -mt-1 mb-3">{season.seasonTitle}</p>}

              <ol className="divide-y divide-white/[0.06] border-y border-white/[0.06]">
                {episodes.map((ep) => {
                  const current = progress?.episodeNumber === ep.episodeNumber && progress?.seasonNumber === season.seasonNumber;
                  const rt = formatRuntime(ep.duration);
                  const pct = current && progress!.duration > 0 ? progress!.position / progress!.duration : 0;
                  return (
                    <li key={`${season.seasonNumber}-${ep.episodeNumber}`}>
                      <button
                        type="button"
                        disabled={!ep.streamUrl}
                        onClick={() => onPlay({ item, episode: ep, seasonNumber: season.seasonNumber, startAt: current ? resumeAt : 0 })}
                        className="group w-full flex items-center gap-3.5 py-3 text-left hover:bg-white/[0.03] -mx-2 px-2 rounded-lg transition-colors disabled:opacity-40"
                      >
                        <span className="hidden sm:block w-7 text-center text-lg font-semibold text-faint tabular shrink-0">{ep.episodeNumber}</span>
                        <div className="relative w-32 sm:w-40 shrink-0 aspect-video rounded-lg overflow-hidden ring-1 ring-white/[0.06]">
                          <Artwork
                            sources={[ep.thumbnailUrl || '', ...backdropSources(item)].filter(Boolean)}
                            title={item.title}
                            variant="backdrop"
                            quietFallback
                            className="absolute inset-0"
                          />
                          <span className="absolute inset-0 flex items-center justify-center bg-black/30 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                            <span className="w-9 h-9 rounded-full bg-black/60 border border-white/40 flex items-center justify-center">
                              <Play className="w-4 h-4 text-white fill-current ml-0.5" />
                            </span>
                          </span>
                          {pct > 0 && (
                            <span className="absolute inset-x-0 bottom-0 h-1 bg-white/25"><span className="block h-full bg-accent" style={{ width: `${pct * 100}%` }} /></span>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-[14px] font-semibold text-white leading-snug line-clamp-2">
                            <span className="sm:hidden text-faint mr-1.5">{ep.episodeNumber}.</span>
                            {ep.title || `Episode ${ep.episodeNumber}`}
                          </p>
                          <p className="text-xs text-faint mt-1">{[rt, current ? 'In progress' : null].filter(Boolean).join(' · ') || `Episode ${ep.episodeNumber}`}</p>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ol>
            </div>
          )}

          {/* Details */}
          <div className="mt-9 grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-4 text-sm">
            {item.audioLang && <Detail label="Audio" value={item.audioLang} />}
            {item.subtitles && item.subtitles.length > 0 && <Detail label="Subtitles" value={item.subtitles.join(', ')} />}
            {item.releaseYear && <Detail label="Released" value={String(item.releaseYear)} />}
            {item.type === 'movie' && formatRuntime(item.duration) && <Detail label="Runtime" value={formatRuntime(item.duration)!} />}
            {item.status && item.type !== 'movie' && <Detail label="Status" value={item.status === 'ongoing' ? 'Ongoing' : 'Completed'} />}
            {item.uploadedByName && <Detail label="Added by" value={item.uploadedByName} />}
          </div>

          {/* Manage */}
          {(canManage || movieStream) && (
            <div className="mt-9 pt-5 border-t border-white/[0.06] flex flex-wrap gap-2">
              {movieStream && /^https?:/i.test(movieStream) && (
                <a href={movieStream} target="_blank" rel="noreferrer" download className="btn btn-ghost btn-sm">
                  <Download className="w-4 h-4" /> Download
                </a>
              )}
              {canManage && (
                <>
                  <button type="button" onClick={() => onEdit(item)} className="btn btn-ghost btn-sm"><Edit3 className="w-4 h-4" /> Edit title</button>
                  <button type="button" onClick={() => onDelete(item)} className="btn btn-ghost btn-sm text-rose-300 hover:text-rose-200"><Trash2 className="w-4 h-4" /> Remove</button>
                </>
              )}
              {!playable && <span className="text-xs text-faint flex items-center gap-1.5"><Film className="w-3.5 h-3.5" /> No stream attached yet</span>}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

const Detail: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div className="min-w-0">
    <p className="eyebrow mb-1">{label}</p>
    <p className="text-slate-200 truncate">{value}</p>
  </div>
);

