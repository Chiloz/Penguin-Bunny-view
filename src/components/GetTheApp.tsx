import { useEffect, useMemo, useState } from 'react';
import { Apple, Download, Laptop, Monitor, Smartphone, X, Bell, Zap, Film } from 'lucide-react';
import { DOWNLOADS, DownloadTarget, detectDownloadTarget, isNativeApp } from '../native/bridge';

const ICONS: Record<DownloadTarget['id'], typeof Monitor> = {
  windows: Monitor,
  mac: Apple,
  linux: Laptop,
  android: Smartphone,
};

const PERKS = [
  { icon: Film, text: 'Same video engine on every device' },
  { icon: Bell, text: 'Invites reach you even with the window closed' },
  { icon: Zap, text: 'Opens room links straight into the app' },
];

/** The four downloads, with the visitor's own platform first and highlighted. */
export function NativeDownloadsPanel({ compact = false }: { compact?: boolean }) {
  const detected = useMemo(() => detectDownloadTarget(), []);
  const ordered = useMemo(
    () => [...DOWNLOADS].sort((a, b) => (a.id === detected ? -1 : b.id === detected ? 1 : 0)),
    [detected],
  );
  const primary = ordered[0];
  const PrimaryIcon = ICONS[primary.id];

  return (
    <div className="space-y-4">
      {detected ? (
        <a
          href={primary.file}
          className="group flex items-center gap-4 p-4 rounded-2xl bg-gradient-to-r from-sky-500/25 via-indigo-500/20 to-purple-500/25 border border-sky-400/40 hover:border-sky-300/70 transition-all"
        >
          <span className="w-12 h-12 rounded-xl bg-sky-400 text-[#06121f] grid place-items-center shrink-0 group-hover:scale-105 transition-transform">
            <PrimaryIcon className="w-6 h-6" />
          </span>
          <span className="flex-1 min-w-0">
            <span className="block text-sm font-bold text-white">Download for {primary.label}</span>
            <span className="block text-xs text-sky-100/70">{primary.size} · {primary.note}</span>
          </span>
          <Download className="w-5 h-5 text-sky-200 shrink-0 group-hover:translate-y-0.5 transition-transform" />
        </a>
      ) : (
        <p className="text-xs text-slate-400">
          iPhone and iPad keep using the web app: tap Share → Add to Home Screen.
        </p>
      )}

      {!compact && (
        <ul className="grid gap-2 sm:grid-cols-3">
          {PERKS.map(({ icon: Icon, text }) => (
            <li key={text} className="flex items-center gap-2 text-[11px] text-slate-300 bg-white/[0.04] border border-white/10 rounded-xl px-3 py-2">
              <Icon className="w-3.5 h-3.5 text-sky-300 shrink-0" />
              {text}
            </li>
          ))}
        </ul>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {(detected ? ordered.slice(1) : ordered).map((d) => {
          const Icon = ICONS[d.id];
          return (
            <a
              key={d.id}
              href={d.file}
              title={d.note}
              className="flex flex-col items-center gap-1.5 p-3 rounded-xl bg-white/[0.04] border border-white/10 hover:bg-white/[0.08] hover:border-white/20 transition-all text-center"
            >
              <Icon className="w-5 h-5 text-slate-200" />
              <span className="text-xs font-semibold text-white">{d.label}</span>
              <span className="text-[10px] text-slate-400">{d.size}</span>
            </a>
          );
        })}
      </div>
      <p className="text-[10px] text-slate-500 text-center">
        macOS build runs on Apple Silicon (M1 and newer) and Intel. The apps update themselves.
      </p>
    </div>
  );
}

function GetAppSheet({ onClose }: { onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center p-3 sm:p-6 bg-black/70 backdrop-blur-xl animate-in fade-in duration-200" onClick={onClose}>
      <div
        className="w-full max-w-lg rounded-3xl bg-[#0c1018] border border-white/10 shadow-2xl p-5 sm:p-7 space-y-5"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Get the Penguin View app"
      >
        <div className="flex items-start gap-3">
          <img src="/brand/app-icon-1024-rounded.png" alt="" className="w-12 h-12 rounded-2xl" />
          <div className="flex-1">
            <h3 className="text-lg font-bold text-white">Get the Penguin View app</h3>
            <p className="text-xs text-slate-400">Smoother playback and invites that actually reach you.</p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white" aria-label="Close">
            <X className="w-5 h-5" />
          </button>
        </div>
        <NativeDownloadsPanel />
      </div>
    </div>
  );
}

const DISMISS_KEY = 'pv_get_app_dismissed_at';
const DISMISS_DAYS = 14;

/**
 * A small pill for people using the web app on a computer or Android phone. Hidden inside the
 * apps themselves, on iPhone, during a movie, and for two weeks after it's dismissed.
 * ?get-app=1 opens the download sheet straight away (the desktop app links here for updates).
 */
export function GetAppBanner({ hidden = false }: { hidden?: boolean }) {
  const [sheetOpen, setSheetOpen] = useState(() => new URLSearchParams(window.location.search).get('get-app') === '1');
  const [dismissed, setDismissed] = useState(() => {
    try {
      const at = Number(localStorage.getItem(DISMISS_KEY) || 0);
      return Date.now() - at < DISMISS_DAYS * 86400000;
    } catch {
      return false;
    }
  });
  const target = useMemo(() => detectDownloadTarget(), []);

  if (isNativeApp()) return null;

  const closeSheet = () => {
    setSheetOpen(false);
    const url = new URL(window.location.href);
    if (url.searchParams.has('get-app')) {
      url.searchParams.delete('get-app');
      window.history.replaceState(window.history.state, '', url.pathname + url.search);
    }
  };

  const dismiss = () => {
    try { localStorage.setItem(DISMISS_KEY, String(Date.now())); } catch { /* private mode */ }
    setDismissed(true);
  };

  return (
    <>
      {!hidden && !dismissed && target && !sheetOpen && (
        <div className="fixed z-[55] inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+84px)] md:bottom-6 md:left-auto md:right-6 md:inset-x-auto flex justify-center md:justify-end pointer-events-none">
          <div className="pointer-events-auto flex items-center gap-2 pl-2 pr-1.5 py-1.5 rounded-full bg-[#0c1018]/95 border border-white/10 shadow-2xl backdrop-blur-xl animate-fade-up">
            <img src="/brand/app-icon-1024-rounded.png" alt="" className="w-7 h-7 rounded-lg" />
            <button onClick={() => setSheetOpen(true)} className="text-xs font-semibold text-white px-1.5 hover:text-sky-200">
              Get the app for {DOWNLOADS.find((d) => d.id === target)?.label}
            </button>
            <button
              onClick={() => setSheetOpen(true)}
              className="text-xs font-bold px-3 py-1.5 rounded-full bg-sky-400 text-[#06121f] hover:bg-sky-300"
            >
              Download
            </button>
            <button onClick={dismiss} className="p-1 rounded-full text-slate-400 hover:text-white hover:bg-white/10" aria-label="Dismiss">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
      {sheetOpen && <GetAppSheet onClose={closeSheet} />}
    </>
  );
}
