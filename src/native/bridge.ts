// One place that knows whether Penguin View is running inside a native shell, and talks to it.
//
//  - desktop: the Electron shell (Windows / Linux / macOS) exposes window.penguinNative
//  - android: the Capacitor shell injects window.Capacitor; plugins are loaded lazily so the
//             plain web app never downloads them
//  - null:    a normal browser or installed PWA

export type NativeKind = 'desktop' | 'android' | null;

interface DesktopBridge {
  kind: 'desktop';
  platform: string;
  info: () => Promise<{ platform: string; arch: string; version: string; openAtLogin: boolean; closeToTray: boolean } | null>;
  notify: (opts: { title: string; body: string; url?: string }, onClick?: () => void) => Promise<boolean>;
  signInWithBrowser: () => Promise<{ idToken: string; accessToken: string }>;
  setOpenAtLogin: (enabled: boolean) => Promise<boolean>;
  setCloseToTray: (enabled: boolean) => Promise<boolean>;
  setBadge: (count: number) => void;
  retry: () => void;
  openDownloads: () => void;
}

declare global {
  interface Window {
    penguinNative?: DesktopBridge;
  }
}

const ROOM_ID = /^[A-Za-z0-9_-]{1,64}$/;
const APP_ORIGIN = 'https://penguin-view-sync.web.app';

export function nativeKind(): NativeKind {
  if (typeof window === 'undefined') return null;
  if (window.penguinNative?.kind === 'desktop') return 'desktop';
  const cap = (window as any).Capacitor;
  if (cap?.isNativePlatform?.() && cap.getPlatform?.() === 'android') return 'android';
  return null;
}

export const isNativeApp = () => nativeKind() !== null;

export function desktopBridge(): DesktopBridge | null {
  return nativeKind() === 'desktop' ? window.penguinNative! : null;
}

/** Room invite links always use the public https address so they work for anyone. */
export function roomShareUrl(roomId: string) {
  const origin = isNativeApp() ? APP_ORIGIN : window.location.origin;
  return `${origin}/?room=${roomId}`;
}

// ---------------------------------------------------------------------------
// Notifications
// ---------------------------------------------------------------------------
let androidNotifPermission: NotificationPermission | 'unsupported' = 'default';
const androidClickHandlers = new Map<number, () => void>();
let androidNotifId = Math.floor(Date.now() % 100000) * 10;

async function androidNotifications() {
  const mod = await import('@capacitor/local-notifications');
  return mod.LocalNotifications;
}

/** Synchronous permission read that also understands the native shells. */
export function currentNotificationPermission(): NotificationPermission | 'unsupported' {
  const kind = nativeKind();
  if (kind === 'android') return androidNotifPermission;
  if (typeof window !== 'undefined' && 'Notification' in window) return Notification.permission;
  return 'unsupported';
}

export async function requestNativeNotificationPermission(): Promise<NotificationPermission | null> {
  if (nativeKind() !== 'android') return null;
  try {
    const LN = await androidNotifications();
    const res = await LN.requestPermissions();
    androidNotifPermission = res.display === 'granted' ? 'granted' : res.display === 'denied' ? 'denied' : 'default';
  } catch {
    androidNotifPermission = 'denied';
  }
  return androidNotifPermission as NotificationPermission;
}

/**
 * Show an OS notification through the native shell. Returns false when not in a shell
 * (or the shell refused), so callers can fall back to the web Notification API.
 */
export async function nativeNotify(opts: { title: string; body: string; url?: string; onClick?: () => void }): Promise<boolean> {
  const kind = nativeKind();
  try {
    if (kind === 'desktop') {
      return await window.penguinNative!.notify({ title: opts.title, body: opts.body, url: opts.url }, opts.onClick);
    }
    if (kind === 'android') {
      if (androidNotifPermission !== 'granted') return false;
      const LN = await androidNotifications();
      const id = ++androidNotifId % 2147483647;
      if (opts.onClick) androidClickHandlers.set(id, opts.onClick);
      await LN.schedule({
        notifications: [{
          id,
          title: opts.title,
          body: opts.body,
          channelId: 'invites',
          smallIcon: 'ic_stat_penguin',
          extra: { url: opts.url || '' },
        }],
      });
      return true;
    }
  } catch (err) {
    console.warn('[penguin-native] notify failed', err);
  }
  return false;
}

// ---------------------------------------------------------------------------
// Google sign-in through the system browser
// ---------------------------------------------------------------------------
export async function signInWithGoogleViaBrowser(): Promise<{ idToken: string; accessToken: string }> {
  const kind = nativeKind();
  if (kind === 'desktop') return window.penguinNative!.signInWithBrowser();
  if (kind !== 'android') throw new Error('Not running in the Penguin View app.');

  const [{ App }, { Browser }] = await Promise.all([import('@capacitor/app'), import('@capacitor/browser')]);
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  const state = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');

  return new Promise((resolve, reject) => {
    let done = false;
    const finish = (fn: () => void) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      handle.then((h) => h.remove()).catch(() => {});
      Browser.close().catch(() => {});
      fn();
    };
    const timer = setTimeout(() => finish(() => reject(new Error('Sign-in timed out. Try again.'))), 5 * 60 * 1000);
    const handle = App.addListener('appUrlOpen', ({ url }) => {
      let u: URL;
      try { u = new URL(url); } catch { return; }
      if (u.protocol !== 'penguinview:' || u.hostname !== 'auth') return;
      if (u.searchParams.get('state') !== state) return;
      const idToken = u.searchParams.get('idToken') || '';
      const accessToken = u.searchParams.get('accessToken') || '';
      if (!idToken && !accessToken) return finish(() => reject(new Error('Sign-in was cancelled.')));
      finish(() => resolve({ idToken, accessToken }));
    });
    Browser.open({ url: `${APP_ORIGIN}/?native-auth=1&platform=android&state=${state}` }).catch((err) =>
      finish(() => reject(err)),
    );
  });
}

// ---------------------------------------------------------------------------
// Boot-time wiring for the Android shell (deep links, notification taps, back button)
// ---------------------------------------------------------------------------
function openRoomFromLink(raw: string) {
  let u: URL;
  try { u = new URL(raw); } catch { return; }
  let roomId = '';
  if (u.protocol === 'penguinview:' && u.hostname === 'room') roomId = u.pathname.replace(/^\/+/, '');
  else if (/^https?:$/.test(u.protocol)) roomId = u.searchParams.get('room') || '';
  if (!ROOM_ID.test(roomId)) return;
  const target = `/?room=${encodeURIComponent(roomId)}`;
  if (window.location.pathname + window.location.search === target) return;
  window.location.assign(target);
}

let booted = false;
export async function initNativeShell() {
  if (booted) return;
  booted = true;
  const kind = nativeKind();
  if (!kind) return;
  document.documentElement.dataset.native = kind;

  if (kind !== 'android') return;
  try {
    const [{ App }, LN] = await Promise.all([import('@capacitor/app'), androidNotifications()]);

    const launch = await App.getLaunchUrl();
    if (launch?.url && !launch.url.startsWith('penguinview://auth')) openRoomFromLink(launch.url);
    App.addListener('appUrlOpen', ({ url }) => {
      if (!url.startsWith('penguinview://auth')) openRoomFromLink(url);
    });

    // Hardware back: step back through the app instead of closing it straight away.
    App.addListener('backButton', ({ canGoBack }) => {
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
      else if (canGoBack) window.history.back();
      else App.minimizeApp();
    });

    await LN.createChannel({
      id: 'invites',
      name: 'Invites & messages',
      description: 'Room invites and chat messages from friends',
      importance: 4,
      visibility: 1,
      vibration: true,
    }).catch(() => {});
    const perm = await LN.checkPermissions();
    androidNotifPermission = perm.display === 'granted' ? 'granted' : perm.display === 'denied' ? 'denied' : 'default';

    LN.addListener('localNotificationActionPerformed', ({ notification }) => {
      const fn = androidClickHandlers.get(notification.id);
      androidClickHandlers.delete(notification.id);
      if (fn) fn();
      else if (notification.extra?.url) openRoomFromLink(new URL(notification.extra.url, APP_ORIGIN).href);
    });
  } catch (err) {
    console.warn('[penguin-native] android init failed', err);
  }
}

// ---------------------------------------------------------------------------
// "Get the app" helpers for the plain web build
// ---------------------------------------------------------------------------
export type DownloadTarget = {
  id: 'windows' | 'mac' | 'linux' | 'android';
  label: string;
  file: string;
  size: string;
  note: string;
};

const RELEASE = 'https://github.com/Chiloz/Penguin-Bunny-view/releases/latest/download';

export const DOWNLOADS: DownloadTarget[] = [
  { id: 'windows', label: 'Windows', file: `${RELEASE}/PenguinView-Setup-Windows.exe`, size: '~100 MB', note: 'Windows 10 and 11 (64-bit). If SmartScreen appears: More info → Run anyway.' },
  { id: 'mac', label: 'macOS', file: `${RELEASE}/PenguinView-macOS-Universal.dmg`, size: '~230 MB', note: 'One download for Apple Silicon (M1 and newer) and Intel Macs. First open: right-click → Open, or System Settings → Privacy & Security → Open Anyway.' },
  { id: 'linux', label: 'Linux', file: `${RELEASE}/PenguinView-Linux-amd64.deb`, size: '~105 MB', note: 'Ubuntu, Mint, Debian and friends (64-bit). Install: sudo apt install ./PenguinView-Linux-amd64.deb' },
  { id: 'android', label: 'Android', file: `${RELEASE}/PenguinView-Android.apk`, size: '~12 MB', note: 'Android 8 and newer. Allow "Install unknown apps" for your browser when asked.' },
];

export function detectDownloadTarget(): DownloadTarget['id'] | null {
  const ua = navigator.userAgent.toLowerCase();
  if (/iphone|ipad|ipod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) return null;
  if (/android/.test(ua)) return 'android';
  if (/windows/.test(ua)) return 'windows';
  if (/macintosh|mac os x/.test(ua)) return 'mac';
  if (/linux|x11|cros/.test(ua)) return 'linux';
  return null;
}
