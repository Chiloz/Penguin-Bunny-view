import React, { useRef, useState } from 'react';
import { ChevronLeft, FolderOpen, HardDrive, Loader2, Play, Smartphone, Users } from 'lucide-react';
import { MediaItem, Room } from '../../types';
import { isMobile } from '../../player/device';
import { Artwork } from '../media/Artwork';
import { backdropSources, metaParts, posterSources } from '../media/mediaUtils';

export const VIDEO_ACCEPT = 'video/*,.mp4,.m4v,.mov,.webm,.mkv,.avi,.3gp,.ts';

interface SourceSetupProps {
  room: Room | null;
  mediaItem?: MediaItem | null;
  loading: boolean;
  onPickFiles: (files: File[]) => void;
  onStreamCloud: () => void;
  onLeave: () => void;
  /** When the room expects a specific local file, we say which one. */
  expectedLocalName?: string;
}

/**
 * Shown before anything plays (people joining a room, or local-file rooms). One tap on the big button
 * starts playback, which also gives the browser the user gesture phones demand before video can start.
 */
export const SourceSetup: React.FC<SourceSetupProps> = ({ room, mediaItem, loading, onPickFiles, onStreamCloud, onLeave, expectedLocalName }) => {
  const fileInput = useRef<HTMLInputElement | null>(null);
  const folderInput = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);

  const hasCloud = !!room?.streamUrl && !room.streamUrl.startsWith('local://');
  const title = mediaItem?.title || room?.videoName || 'Watch together';
  const episodeLine = room?.currentEpisodeName && room.currentEpisodeName !== title ? room.currentEpisodeName.replace(`${title} - `, '') : '';
  const meta = mediaItem ? metaParts(mediaItem) : [];

  const onFiles = (list: FileList | null) => {
    if (list && list.length) onPickFiles(Array.from(list));
  };

  return (
    <div
      className="fixed inset-0 z-30 bg-ink overflow-y-auto"
      onDragOver={isMobile ? undefined : (e) => { e.preventDefault(); setDragging(true); }}
      onDragLeave={isMobile ? undefined : () => setDragging(false)}
      onDrop={isMobile ? undefined : (e) => { e.preventDefault(); setDragging(false); onFiles(e.dataTransfer.files); }}
      data-no-ptr
    >
      {/* Backdrop */}
      <div className="absolute inset-0 overflow-hidden" aria-hidden>
        {mediaItem ? (
          <Artwork sources={backdropSources(mediaItem)} title={title} variant="backdrop" quietFallback className="absolute inset-0 scale-105 blur-[2px] opacity-60" />
        ) : (
          <div className="absolute inset-0 bg-[radial-gradient(80%_60%_at_50%_0%,rgba(90,169,255,0.14),transparent_70%)]" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/85 to-ink/40" />
      </div>

      <div className="relative min-h-full flex flex-col px-5 pt-[max(env(safe-area-inset-top),12px)] pb-[max(env(safe-area-inset-bottom),24px)]">
        <div className="flex items-center h-12 -mx-2">
          <button onClick={onLeave} aria-label="Back" className="icon-btn text-white">
            <ChevronLeft className="w-6 h-6" />
          </button>
        </div>

        <div className="flex-1 flex flex-col items-center justify-center max-w-md w-full mx-auto py-6">
          {mediaItem ? (
            <div className="w-36 sm:w-44 rounded-xl overflow-hidden ring-1 ring-white/10 shadow-[0_30px_60px_-20px_rgba(0,0,0,0.9)] animate-fade-up">
              <Artwork sources={posterSources(mediaItem)} title={title} className="aspect-[2/3]" eager />
            </div>
          ) : (
            <div className="w-16 h-16 rounded-2xl bg-surface-2 border border-line flex items-center justify-center">
              {loading ? <Loader2 className="w-7 h-7 text-accent animate-spin" /> : <Users className="w-7 h-7 text-accent" />}
            </div>
          )}

          <div className="text-center mt-6 animate-fade-up">
            <p className="eyebrow mb-2">{loading ? 'Joining room' : room?.hostName ? `${room.hostName}'s room` : 'Watch party'}</p>
            <h1 className="font-display text-[26px] sm:text-3xl font-extrabold tracking-tight text-white leading-tight text-balance line-clamp-3">{loading ? 'One moment…' : title}</h1>
            {episodeLine && <p className="text-sm text-slate-300 mt-1.5 line-clamp-1">{episodeLine}</p>}
            {meta.length > 0 && <p className="text-xs text-faint mt-2 tabular">{meta.join(' · ')}</p>}
            <p className="text-sm text-muted mt-3 leading-relaxed">
              {expectedLocalName
                ? 'This room plays a video stored on each person’s device. Open the same file to join.'
                : hasCloud
                  ? room?.isPlaying ? 'The movie is playing now. Jump in and you’ll be in sync.' : 'Ready when you are. Everyone stays in sync.'
                  : 'Open the video on your device. Everyone loads their own copy and Penguin View keeps you in sync.'}
            </p>
          </div>

          {expectedLocalName && (
            <div className="w-full mt-5 p-3.5 rounded-xl bg-surface-2 border border-line text-left">
              <p className="eyebrow mb-1">File to open</p>
              <p className="text-sm text-white font-medium break-all">{expectedLocalName}</p>
            </div>
          )}

          <div className="w-full mt-7 space-y-2.5">
            {hasCloud && (
              <button onClick={onStreamCloud} disabled={loading} className="btn btn-primary btn-lg w-full h-14 text-base">
                <Play className="w-5 h-5 fill-current" />
                {room?.isPlaying ? 'Join now' : 'Play'}
              </button>
            )}

            <button
              onClick={() => fileInput.current?.click()}
              disabled={loading}
              className={`btn btn-lg w-full ${hasCloud ? 'btn-secondary' : 'btn-primary h-14 text-base'}`}
            >
              {isMobile ? <Smartphone className="w-5 h-5" /> : <HardDrive className="w-5 h-5" />}
              {hasCloud ? 'Play my own copy instead' : isMobile ? 'Choose video from this phone' : 'Choose video file'}
            </button>

            {!isMobile && (
              <button onClick={() => folderInput.current?.click()} disabled={loading} className="btn btn-ghost w-full">
                <FolderOpen className="w-4 h-4" /> Open a whole folder (series)
              </button>
            )}

            {hasCloud && <p className="text-center text-xs text-faint pt-1">Your own copy uses no mobile data and stays in sync.</p>}
          </div>
        </div>
      </div>

      {dragging && (
        <div className="fixed inset-0 z-50 bg-accent-soft border-2 border-dashed border-accent/60 flex items-center justify-center pointer-events-none">
          <p className="text-xl font-bold text-white">Drop to play</p>
        </div>
      )}

      <input ref={fileInput} type="file" multiple accept={VIDEO_ACCEPT} className="hidden" onChange={(e) => { onFiles(e.target.files); e.target.value = ''; }} />
      {!isMobile && (
        <input
          ref={folderInput}
          type="file"
          // @ts-ignore - non-standard but supported by every desktop browser
          webkitdirectory=""
          multiple
          className="hidden"
          onChange={(e) => { onFiles(e.target.files); e.target.value = ''; }}
        />
      )}
    </div>
  );
};
