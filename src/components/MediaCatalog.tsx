import React, { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { addDoc, collection, deleteDoc, doc, onSnapshot, orderBy, query, serverTimestamp } from 'firebase/firestore';
import { AlertTriangle, MessageSquarePlus, Play, Search, ShieldCheck, Trash2, Upload, X } from 'lucide-react';
import { MediaEpisode, MediaItem, UserProfile } from '../types';
import { db } from '../firebase';
import { MediaUploadModal } from './MediaUploadModal';
import { MediaRequestModal } from './MediaRequestModal';
import { AdminRequestsDrawer } from './AdminRequestsDrawer';
import { Hero, HeroSkeleton } from './media/Hero';
import { ContentRow, ROW_CARD_WIDTH } from './media/ContentRow';
import { PosterCard, PosterSkeleton } from './media/PosterCard';
import { Artwork } from './media/Artwork';
import { PlayRequest, TitleDetail } from './media/TitleDetail';
import { backdropSources, firstEpisode, matchesQuery, posterSources, topGenres, typeLabel } from './media/mediaUtils';
import { listProgress, removeProgress, resumePoint, subscribeProgress, WatchProgress } from '../utils/watchHistory';

export type CatalogView = 'home' | 'movie' | 'series' | 'anime' | 'search';

interface MediaCatalogProps {
  currentUser: UserProfile;
  view: CatalogView;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onStartRoom: (movieTitle: string, streamUrl?: string, mediaItem?: MediaItem, episode?: MediaEpisode, seasonNumber?: number, startAt?: number) => void;
}

const MASTER_EMAIL = 'josaphatkychiloz@gmail.com';

// Starter catalog, seeded once (by the master admin) into an empty library. Every file below was
// checked against the Archive.org metadata API; the previous starter set pointed at files that never existed.
const STARTER_ITEMS: Omit<MediaItem, 'id' | 'createdAt'>[] = [
  {
    type: 'movie',
    title: 'Night of the Living Dead',
    description: 'A group of strangers barricade themselves in a Pennsylvania farmhouse as the recently dead rise and close in. The 1968 classic that invented the modern zombie film.',
    posterUrl: 'https://archive.org/services/img/night_of_the_living_dead_dvd',
    genres: ['Horror', 'Classic', 'Thriller'],
    releaseYear: 1968,
    rating: 7.8,
    duration: 96,
    streamUrl: 'https://archive.org/download/night_of_the_living_dead_dvd/Night.mp4',
    storageProvider: 'archive_org',
    archiveItemId: 'night_of_the_living_dead_dvd',
    uploadedByUid: 'system',
    uploadedByName: 'Penguin View',
  },
  {
    type: 'movie',
    title: 'Sita Sings the Blues',
    description: 'An animated retelling of the Ramayana, set to the 1920s jazz vocals of Annette Hanshaw and woven together with a modern story of heartbreak.',
    posterUrl: 'https://archive.org/services/img/Sita_Sings_the_Blues',
    genres: ['Animation', 'Musical', 'Fantasy'],
    releaseYear: 2008,
    rating: 7.9,
    duration: 82,
    streamUrl: 'https://archive.org/download/Sita_Sings_the_Blues/Sita_Sings_the_Blues.mp4',
    storageProvider: 'archive_org',
    archiveItemId: 'Sita_Sings_the_Blues',
    uploadedByUid: 'system',
    uploadedByName: 'Penguin View',
  },
  {
    type: 'series',
    title: 'Blender Open Movies',
    description: 'The short films that put open-source animation on the map, from the Blender Institute.',
    posterUrl: 'https://archive.org/services/img/ElephantsDream',
    genres: ['Animation', 'Short', 'Comedy'],
    releaseYear: 2008,
    rating: 7.2,
    status: 'completed',
    storageProvider: 'archive_org',
    uploadedByUid: 'system',
    uploadedByName: 'Penguin View',
    seasons: [
      {
        seasonNumber: 1,
        seasonTitle: 'Season 1',
        episodes: [
          { episodeNumber: 1, title: 'Elephants Dream', streamUrl: 'https://archive.org/download/ElephantsDream/ed_hd.mp4', duration: 11 },
          { episodeNumber: 2, title: 'Big Buck Bunny', streamUrl: 'https://archive.org/download/BigBuckBunny_328/BigBuckBunny_512kb.mp4', duration: 10 },
        ],
      },
    ],
  },
];

const timeOf = (i: MediaItem) => {
  const c: any = i.createdAt;
  if (!c) return 0;
  if (typeof c.toMillis === 'function') return c.toMillis();
  if (typeof c.seconds === 'number') return c.seconds * 1000;
  const t = new Date(c).getTime();
  return isNaN(t) ? 0 : t;
};

export const MediaCatalog: React.FC<MediaCatalogProps> = ({ currentUser, view, searchQuery, onSearchChange, onStartRoom }) => {
  const [mediaItems, setMediaItems] = useState<MediaItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [selected, setSelected] = useState<MediaItem | null>(null);
  const [genreFilter, setGenreFilter] = useState<string | null>(null);

  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [isRequestModalOpen, setIsRequestModalOpen] = useState(false);
  const [isAdminDrawerOpen, setIsAdminDrawerOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<MediaItem | null>(null);
  const [itemToDelete, setItemToDelete] = useState<MediaItem | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [toast, setToast] = useState('');

  const email = (currentUser.email || '').toLowerCase();
  const isMasterAdmin = email === MASTER_EMAIL || currentUser.role === 'master_admin';
  const isUploader = isMasterAdmin || currentUser.role === 'uploader';
  const canManageItem = useCallback((item: MediaItem) => isUploader || item.uploadedByUid === currentUser.uid, [isUploader, currentUser.uid]);

  // "Continue watching" lives in localStorage; re-render when it changes.
  const progressList = useSyncExternalStore(
    subscribeProgress,
    () => localStorage.getItem('pv_watch_history_v1') || '',
    () => ''
  );
  const progress: WatchProgress[] = useMemo(() => listProgress(), [progressList]);

  // Library subscription
  useEffect(() => {
    setLoading(true);
    let seeded = false;
    const q = query(collection(db, 'media_items'), orderBy('createdAt', 'desc'));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const items: MediaItem[] = [];
        snap.forEach((d) => items.push({ id: d.id, ...d.data() } as MediaItem));
        setMediaItems(items);
        setLoading(false);
        setLoadError('');
        // Seed an empty library once. Only the master admin may (Firestore rules enforce it too).
        if (snap.empty && !seeded && isMasterAdmin && !snap.metadata.fromCache) {
          seeded = true;
          (async () => {
            for (const s of STARTER_ITEMS) {
              try { await addDoc(collection(db, 'media_items'), { ...s, createdAt: serverTimestamp() }); } catch (e) { console.warn('Seed failed', e); break; }
            }
          })();
        }
      },
      (err) => {
        console.error('Firestore media error:', err);
        setLoadError('Could not load the library. Check your connection and pull to refresh.');
        setLoading(false);
      }
    );
    return () => unsub();
  }, [isMasterAdmin]);

  // Reset genre filter when switching pages
  useEffect(() => { setGenreFilter(null); }, [view]);

  // Keep the open detail sheet fresh if the item is edited elsewhere.
  useEffect(() => {
    if (!selected) return;
    const fresh = mediaItems.find((m) => m.id === selected.id);
    if (!fresh) setSelected(null);
    else if (fresh !== selected) setSelected(fresh);
  }, [mediaItems]); // eslint-disable-line react-hooks/exhaustive-deps

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 4000);
  };

  // ---------------------------------------------------------------------------
  // Playback
  // ---------------------------------------------------------------------------
  const play = useCallback(({ item, episode, seasonNumber, startAt }: PlayRequest) => {
    setSelected(null);
    if (episode) {
      onStartRoom(item.title, episode.streamUrl, item, episode, seasonNumber || 1, startAt);
    } else if (item.streamUrl) {
      onStartRoom(item.title, item.streamUrl, item, undefined, undefined, startAt);
    } else {
      const first = firstEpisode(item);
      if (first) onStartRoom(item.title, first.episode.streamUrl, item, first.episode, first.seasonNumber, startAt);
      else setSelected(item);
    }
  }, [onStartRoom]);

  const progressFor = useCallback((item: MediaItem) => progress.find((p) => p.mediaId === item.id) || null, [progress]);

  /** Hero "Play": resume when there is progress, otherwise start at the top. */
  const quickPlay = useCallback((item: MediaItem) => {
    const p = progressFor(item);
    const at = resumePoint(p);
    if (p && at > 0) {
      if (p.episodeNumber) {
        const s = item.seasons?.find((x) => x.seasonNumber === p.seasonNumber);
        const ep = s?.episodes.find((e) => e.episodeNumber === p.episodeNumber);
        if (ep && s) return play({ item, episode: ep, seasonNumber: s.seasonNumber, startAt: at });
      } else if (item.streamUrl) {
        return play({ item, startAt: at });
      }
    }
    play({ item });
  }, [play, progressFor]);

  const handleDeleteConfirm = async () => {
    if (!itemToDelete) return;
    try {
      setIsDeleting(true);
      await deleteDoc(doc(db, 'media_items', itemToDelete.id));
      removeProgress(itemToDelete.id);
      showToast(`"${itemToDelete.title}" was removed.`);
      if (selected?.id === itemToDelete.id) setSelected(null);
      setItemToDelete(null);
    } catch (err: any) {
      console.error('Failed to delete media item:', err);
      showToast(err?.code === 'permission-denied' ? "You don't have permission to remove this title." : 'Could not remove the title. Try again.');
    } finally {
      setIsDeleting(false);
    }
  };

  // ---------------------------------------------------------------------------
  // Derived shelves
  // ---------------------------------------------------------------------------
  const byNewest = useMemo(() => mediaItems.slice().sort((a, b) => timeOf(b) - timeOf(a)), [mediaItems]);
  const pageItems = useMemo(() => (view === 'movie' || view === 'series' || view === 'anime' ? byNewest.filter((i) => i.type === view) : byNewest), [byNewest, view]);

  const featured = useMemo(() => {
    const pool = pageItems.filter((i) => posterSources(i).length > 0);
    const withBackdrop = pool.filter((i) => i.backdropUrl);
    const ordered = [...withBackdrop, ...pool.filter((i) => !i.backdropUrl)];
    return (ordered.length ? ordered : pageItems).slice(0, 5);
  }, [pageItems]);

  const continueItems = useMemo(
    () => progress.map((p) => ({ p, item: mediaItems.find((m) => m.id === p.mediaId) })).filter((x): x is { p: WatchProgress; item: MediaItem } => !!x.item).slice(0, 12),
    [progress, mediaItems]
  );

  const topRated = useMemo(() => mediaItems.filter((i) => (i.rating || 0) > 0).sort((a, b) => (b.rating! <= 5 ? b.rating! * 2 : b.rating!) - (a.rating! <= 5 ? a.rating! * 2 : a.rating!)).slice(0, 10), [mediaItems]);
  const genres = useMemo(() => topGenres(pageItems, 8).filter((g) => pageItems.filter((i) => (i.genres || []).some((x) => x.trim().toLowerCase() === g.toLowerCase())).length >= 3).slice(0, 4), [pageItems]);
  const myUploads = useMemo(() => byNewest.filter((i) => i.uploadedByUid === currentUser.uid), [byNewest, currentUser.uid]);

  const searchResults = useMemo(() => (searchQuery.trim() ? byNewest.filter((i) => matchesQuery(i, searchQuery)) : []), [byNewest, searchQuery]);

  const openItem = useCallback((item: MediaItem) => setSelected(item), []);
  const row = (items: MediaItem[], ranked = false) =>
    items.map((it, i) => (
      <PosterCard key={it.id} item={it} onOpen={openItem} width={ROW_CARD_WIDTH} rank={ranked ? i + 1 : undefined} progress={(() => { const p = progressFor(it); return p && p.duration ? p.position / p.duration : undefined; })()} />
    ));

  // ---------------------------------------------------------------------------
  // Render pieces
  // ---------------------------------------------------------------------------
  const toolbar = (
    <div className="px-4 sm:px-8 lg:px-12 flex items-center justify-between gap-3 flex-wrap">
      <p className="text-xs text-faint">
        {loading ? 'Loading library…' : `${mediaItems.length} title${mediaItems.length === 1 ? '' : 's'} in the library`}
      </p>
      <div className="flex items-center gap-2">
        {isMasterAdmin && (
          <button type="button" onClick={() => setIsAdminDrawerOpen(true)} className="btn btn-ghost btn-sm">
            <ShieldCheck className="w-4 h-4" /> Requests
          </button>
        )}
        {isUploader ? (
          <button type="button" onClick={() => { setEditingItem(null); setIsUploadModalOpen(true); }} className="btn btn-secondary btn-sm">
            <Upload className="w-4 h-4" /> Add title
          </button>
        ) : (
          <button type="button" onClick={() => setIsRequestModalOpen(true)} className="btn btn-secondary btn-sm">
            <MessageSquarePlus className="w-4 h-4" /> Request a title
          </button>
        )}
      </div>
    </div>
  );

  const grid = (items: MediaItem[]) => (
    <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-7 gap-x-3 gap-y-6 sm:gap-x-4 px-4 sm:px-8 lg:px-12">
      {items.map((it) => (
        <PosterCard key={it.id} item={it} onOpen={openItem} progress={(() => { const p = progressFor(it); return p && p.duration ? p.position / p.duration : undefined; })()} />
      ))}
    </div>
  );

  const emptyLibrary = (
    <div className="px-6 py-24 text-center max-w-md mx-auto">
      <div className="w-14 h-14 rounded-2xl bg-surface-2 border border-line mx-auto flex items-center justify-center mb-5">
        <Play className="w-6 h-6 text-accent" />
      </div>
      <h2 className="font-display text-2xl font-bold text-white">The library is empty</h2>
      <p className="text-sm text-muted mt-2 leading-relaxed">
        {isUploader ? 'Add your first movie or series from Archive.org, Google Drive, Firebase Storage or a direct link.' : 'Nothing has been added yet. Ask for the movies you want to watch.'}
      </p>
      <button
        type="button"
        onClick={() => (isUploader ? (setEditingItem(null), setIsUploadModalOpen(true)) : setIsRequestModalOpen(true))}
        className="btn btn-primary btn-lg mt-6"
      >
        {isUploader ? <><Upload className="w-5 h-5" /> Add a title</> : <><MessageSquarePlus className="w-5 h-5" /> Request a title</>}
      </button>
    </div>
  );

  let body: React.ReactNode;

  if (view === 'search' || searchQuery.trim()) {
    body = (
      <div className="pt-[calc(env(safe-area-inset-top)+76px)] md:pt-28 pb-8 space-y-6 animate-fade-in">
        {/* Phone search field (desktop search lives in the top bar) */}
        <div className="md:hidden px-4">
          <label className="relative block">
            <Search className="w-5 h-5 text-faint absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="catalog-search-input"
              type="search"
              inputMode="search"
              enterKeyHint="search"
              autoComplete="off"
              placeholder="Movies, series, genres…"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              className="field h-12 pl-11 pr-11 rounded-xl text-[16px]"
            />
            {searchQuery && (
              <button type="button" aria-label="Clear search" onClick={() => onSearchChange('')} className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full flex items-center justify-center text-muted hover:text-white">
                <X className="w-4 h-4" />
              </button>
            )}
          </label>
        </div>

        {searchQuery.trim() ? (
          searchResults.length ? (
            <>
              <p className="px-4 sm:px-8 lg:px-12 text-sm text-muted">
                {searchResults.length} result{searchResults.length === 1 ? '' : 's'} for <span className="text-white font-semibold">“{searchQuery.trim()}”</span>
              </p>
              {grid(searchResults)}
            </>
          ) : (
            <div className="px-6 py-16 text-center max-w-sm mx-auto">
              <Search className="w-8 h-8 mx-auto text-faint" />
              <p className="mt-4 text-white font-semibold">No matches for “{searchQuery.trim()}”</p>
              <p className="text-sm text-muted mt-1">Check the spelling, or ask for it to be added.</p>
              <button type="button" onClick={() => setIsRequestModalOpen(true)} className="btn btn-secondary mt-5"><MessageSquarePlus className="w-4 h-4" /> Request it</button>
            </div>
          )
        ) : (
          <>
            {topGenres(mediaItems, 12).length > 0 && (
              <div className="px-4 sm:px-8 lg:px-12">
                <p className="eyebrow mb-3">Browse by genre</p>
                <div className="flex flex-wrap gap-2">
                  {topGenres(mediaItems, 12).map((g) => (
                    <button key={g} type="button" onClick={() => onSearchChange(g)} className="chip">{g}</button>
                  ))}
                </div>
              </div>
            )}
            {byNewest.length > 0 && (
              <div className="space-y-3">
                <p className="eyebrow px-4 sm:px-8 lg:px-12">Recently added</p>
                {grid(byNewest.slice(0, 18))}
              </div>
            )}
          </>
        )}
      </div>
    );
  } else if (loading) {
    body = (
      <div>
        <HeroSkeleton />
        <div className="mt-8 space-y-10">
          {[0, 1].map((r) => (
            <div key={r} className="px-4 sm:px-8 lg:px-12">
              <div className="h-5 w-40 rounded skeleton mb-4" />
              <div className="flex gap-3 sm:gap-4 overflow-hidden">
                {Array.from({ length: 8 }).map((_, i) => <PosterSkeleton key={i} width={ROW_CARD_WIDTH} />)}
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  } else if (!mediaItems.length) {
    body = <div className="pt-24">{emptyLibrary}</div>;
  } else if (view === 'home') {
    body = (
      <div className="animate-fade-in">
        <Hero items={featured} onPlay={quickPlay} onInfo={openItem} resumeFor={(i) => resumePoint(progressFor(i)) > 0} />
        <div className="relative z-10 space-y-9 sm:space-y-11 md:-mt-14 pt-4 md:pt-0">
          {continueItems.length > 0 && (
            <ContentRow title="Continue watching">
              {continueItems.map(({ p, item }) => (
                <ContinueCard key={p.mediaId} p={p} item={item} onResume={() => quickPlay(item)} onRemove={() => removeProgress(p.mediaId)} />
              ))}
            </ContentRow>
          )}
          <ContentRow title="New on Penguin View">{row(byNewest.slice(0, 16))}</ContentRow>
          {topRated.length >= 4 && <ContentRow title="Top rated">{row(topRated, true)}</ContentRow>}
          {(['movie', 'series', 'anime'] as const).map((t) => {
            const items = byNewest.filter((i) => i.type === t);
            if (items.length < 2) return null;
            return <ContentRow key={t} title={t === 'movie' ? 'Movies' : t === 'series' ? 'Series' : 'Anime'}>{row(items.slice(0, 20))}</ContentRow>;
          })}
          {genres.map((g) => {
            const items = byNewest.filter((i) => (i.genres || []).some((x) => x.trim().toLowerCase() === g.toLowerCase()));
            return items.length >= 3 ? <ContentRow key={g} title={g}>{row(items.slice(0, 20))}</ContentRow> : null;
          })}
          {isUploader && myUploads.length > 0 && <ContentRow title="Added by you">{row(myUploads.slice(0, 20))}</ContentRow>}
          {toolbar}
        </div>
      </div>
    );
  } else {
    // Movies / Series / Anime pages
    const typeName = view === 'movie' ? 'Movies' : view === 'series' ? 'Series' : 'Anime';
    const filtered = genreFilter ? pageItems.filter((i) => (i.genres || []).some((g) => g.trim().toLowerCase() === genreFilter.toLowerCase())) : pageItems;
    body = pageItems.length ? (
      <div className="animate-fade-in">
        <Hero items={featured} onPlay={quickPlay} onInfo={openItem} resumeFor={(i) => resumePoint(progressFor(i)) > 0} />
        <div className="relative z-10 md:-mt-10 pt-4 md:pt-0 space-y-5">
          <div className="px-4 sm:px-8 lg:px-12 flex items-center gap-3 flex-wrap">
            <h2 className="font-display text-2xl font-bold text-white mr-2">{typeName}</h2>
            {topGenres(pageItems, 10).length > 0 && (
              <div className="flex gap-2 overflow-x-auto no-scrollbar -mx-4 px-4 sm:mx-0 sm:px-0 w-full sm:w-auto">
                <button type="button" className="chip" aria-pressed={!genreFilter} onClick={() => setGenreFilter(null)}>All</button>
                {topGenres(pageItems, 10).map((g) => (
                  <button key={g} type="button" className="chip" aria-pressed={genreFilter === g} onClick={() => setGenreFilter(g)}>{g}</button>
                ))}
              </div>
            )}
          </div>
          {grid(filtered)}
          <div className="pt-6">{toolbar}</div>
        </div>
      </div>
    ) : (
      <div className="pt-28 px-6 text-center max-w-sm mx-auto">
        <h2 className="font-display text-2xl font-bold text-white">No {typeName.toLowerCase()} yet</h2>
        <p className="text-sm text-muted mt-2">Once {typeName.toLowerCase()} are added they’ll show up here.</p>
        <button type="button" onClick={() => (isUploader ? setIsUploadModalOpen(true) : setIsRequestModalOpen(true))} className="btn btn-secondary mt-5">
          {isUploader ? <><Upload className="w-4 h-4" /> Add {typeLabel(view as MediaItem['type']).toLowerCase()}</> : <><MessageSquarePlus className="w-4 h-4" /> Request one</>}
        </button>
      </div>
    );
  }

  return (
    <div className="relative">
      {loadError && (
        <div className="fixed top-[calc(env(safe-area-inset-top)+72px)] inset-x-4 md:left-auto md:right-6 md:w-96 z-50 px-4 py-3 rounded-xl bg-rose-950/90 border border-rose-500/30 text-rose-100 text-sm flex gap-2.5 items-start backdrop-blur-md">
          <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" /> {loadError}
        </div>
      )}

      {body}

      {/* Toast */}
      {toast && (
        <div className="fixed left-1/2 -translate-x-1/2 bottom-[calc(env(safe-area-inset-bottom)+84px)] md:bottom-8 z-[80] px-4 py-3 rounded-xl bg-surface-3 border border-line text-sm text-white shadow-2xl animate-fade-up max-w-[92vw]">
          {toast}
        </div>
      )}

      {selected && (
        <TitleDetail
          item={selected}
          currentUser={currentUser}
          canManage={canManageItem(selected)}
          onClose={() => setSelected(null)}
          onPlay={play}
          onEdit={(item) => { setEditingItem(item); setIsUploadModalOpen(true); }}
          onDelete={(item) => setItemToDelete(item)}
          onRequest={() => setIsRequestModalOpen(true)}
        />
      )}

      {isUploadModalOpen && (
        <MediaUploadModal
          isOpen={isUploadModalOpen}
          onClose={() => { setIsUploadModalOpen(false); setEditingItem(null); }}
          currentUser={currentUser}
          existingMediaItem={editingItem}
        />
      )}

      <MediaRequestModal isOpen={isRequestModalOpen} onClose={() => setIsRequestModalOpen(false)} currentUser={currentUser} />
      <AdminRequestsDrawer isOpen={isAdminDrawerOpen} onClose={() => setIsAdminDrawerOpen(false)} currentUser={currentUser} />

      {itemToDelete && (
        <div className="fixed inset-0 z-[90] flex items-end sm:items-center justify-center sm:p-4" role="alertdialog" aria-modal="true">
          <button type="button" aria-label="Cancel" className="absolute inset-0 bg-black/70 backdrop-blur-sm animate-fade-in cursor-default" onClick={() => setItemToDelete(null)} />
          <div className="relative w-full sm:max-w-sm bg-surface-2 border border-line rounded-t-2xl sm:rounded-2xl p-6 pb-[max(env(safe-area-inset-bottom),24px)] shadow-2xl max-sm:animate-sheet-up sm:animate-scale-up">
            <div className="w-11 h-11 rounded-xl bg-rose-500/12 border border-rose-500/25 flex items-center justify-center text-rose-300 mb-4">
              <Trash2 className="w-5 h-5" />
            </div>
            <h3 className="font-display text-lg font-bold text-white">Remove “{itemToDelete.title}”?</h3>
            <p className="text-sm text-muted mt-1.5 leading-relaxed">It disappears from the library for everyone. The video file itself isn’t deleted, so you can add it again later.</p>
            <div className="mt-6 grid grid-cols-2 gap-2.5">
              <button type="button" onClick={() => setItemToDelete(null)} className="btn btn-secondary">Cancel</button>
              <button type="button" onClick={handleDeleteConfirm} disabled={isDeleting} className="btn btn-danger">{isDeleting ? 'Removing…' : 'Remove'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const ContinueCard: React.FC<{ p: WatchProgress; item: MediaItem; onResume: () => void; onRemove: () => void }> = ({ p, item, onResume, onRemove }) => {
  const pct = p.duration > 0 ? Math.min(1, p.position / p.duration) : 0;
  const left = p.duration > 0 ? Math.max(0, Math.round((p.duration - p.position) / 60)) : 0;
  return (
    <div className="group relative shrink-0" style={{ width: 'clamp(220px, 62vw, 300px)' }}>
      <button type="button" onClick={onResume} className="block w-full text-left">
        <div className="relative aspect-video rounded-xl overflow-hidden ring-1 ring-white/[0.06] transition-all duration-300 md:group-hover:ring-white/25">
          <Artwork sources={backdropSources(item)} title={item.title} variant="backdrop" className="absolute inset-0" imgClassName="transition-transform duration-700 md:group-hover:scale-[1.04]" />
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/10 to-transparent" />
          <span className="absolute inset-0 flex items-center justify-center">
            <span className="w-12 h-12 rounded-full bg-black/55 border border-white/50 backdrop-blur-sm flex items-center justify-center transition-transform md:group-hover:scale-110">
              <Play className="w-5 h-5 text-white fill-current ml-0.5" />
            </span>
          </span>
          <div className="absolute inset-x-0 bottom-0 h-1 bg-white/20"><div className="h-full bg-accent" style={{ width: `${Math.max(3, pct * 100)}%` }} /></div>
        </div>
        <div className="pt-2 pr-8">
          <p className="text-[13px] font-semibold text-fg line-clamp-1">{item.title}</p>
          <p className="text-[11.5px] text-faint mt-0.5 line-clamp-1">
            {p.episodeNumber ? `S${p.seasonNumber || 1}:E${p.episodeNumber}` : 'Movie'}{left ? ` · ${left} min left` : ''}
          </p>
        </div>
      </button>
      <button type="button" onClick={onRemove} aria-label={`Remove ${item.title} from continue watching`} className="absolute right-0 bottom-1 w-8 h-8 rounded-full flex items-center justify-center text-faint hover:text-white hover:bg-white/10 transition-colors">
        <X className="w-4 h-4" />
      </button>
    </div>
  );
};
