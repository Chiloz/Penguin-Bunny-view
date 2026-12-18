// Penguin View desktop shell (Windows .exe, Linux .deb, macOS universal .dmg).
//
// The shell loads the live web app, so every push to main reaches desktop users instantly.
// What the shell adds on top of the browser: its own Chromium (same codecs everywhere),
// tray + launch-at-login so room invites arrive while the window is closed, native
// notifications, penguinview:// deep links, Google sign-in through the system browser,
// and self-updates for the shell itself.

'use strict';

const {
  app, BrowserWindow, Menu, Tray, Notification, shell, ipcMain, nativeImage, session, dialog, net,
} = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const crypto = require('crypto');

const APP_URL = (process.env.PV_APP_URL || 'https://penguin-view-sync.web.app').replace(/\/+$/, '');
const APP_ORIGIN = new URL(APP_URL).origin;
const PROTOCOL = 'penguinview';
const APP_ID = 'com.jokachi.penguinview';
const RELEASES_URL = 'https://github.com/Chiloz/Penguin-Bunny-view/releases/latest';
const DOWNLOAD_PAGE = `${APP_URL}/?get-app=1`;

const isMac = process.platform === 'darwin';
const isWin = process.platform === 'win32';
const isLinux = process.platform === 'linux';
const startedHidden = process.argv.includes('--hidden');

/** @type {BrowserWindow | null} */
let mainWindow = null;
/** @type {Tray | null} */
let tray = null;
let isQuitting = false;
let pendingDeepLink = null;
/** Pending browser sign-in: { state, expires, resolve, reject, timer } */
let pendingAuth = null;
const notificationClicks = new Map();

// ---------------------------------------------------------------------------
// Settings (tiny JSON file in userData)
// ---------------------------------------------------------------------------
const settingsFile = () => path.join(app.getPath('userData'), 'settings.json');
const defaultSettings = { closeToTray: true, trayHintShown: false, bounds: null, maximized: false };
function readSettings() {
  try { return { ...defaultSettings, ...JSON.parse(fs.readFileSync(settingsFile(), 'utf8')) }; }
  catch { return { ...defaultSettings }; }
}
function writeSettings(patch) {
  const next = { ...readSettings(), ...patch };
  try { fs.writeFileSync(settingsFile(), JSON.stringify(next, null, 2)); } catch { /* read-only disk: ignore */ }
  return next;
}

// ---------------------------------------------------------------------------
// Single instance + deep links
// ---------------------------------------------------------------------------
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', (_e, argv) => {
    const link = argv.find((a) => a.startsWith(`${PROTOCOL}://`));
    if (link) handleDeepLink(link);
    else showWindow();
  });
}

if (process.defaultApp && process.argv.length >= 2) {
  // Dev run (`electron .`): register with the script path so the OS can relaunch us.
  app.setAsDefaultProtocolClient(PROTOCOL, process.execPath, [path.resolve(process.argv[1])]);
} else {
  app.setAsDefaultProtocolClient(PROTOCOL);
}

// macOS delivers links through open-url (may fire before ready).
app.on('open-url', (event, url) => {
  event.preventDefault();
  if (app.isReady()) handleDeepLink(url);
  else pendingDeepLink = url;
});

// Windows/Linux cold start: the link is in argv.
const coldLink = process.argv.find((a) => a.startsWith(`${PROTOCOL}://`));
if (coldLink) pendingDeepLink = coldLink;

const ROOM_ID = /^[A-Za-z0-9_-]{1,64}$/;

function handleDeepLink(raw) {
  let url;
  try { url = new URL(raw); } catch { return; }
  if (url.protocol !== `${PROTOCOL}:`) return;

  // penguinview://room/ABC123  (host = "room", path = "/ABC123")
  const kind = url.hostname;
  const rest = url.pathname.replace(/^\/+/, '');

  if (kind === 'room') {
    const roomId = rest || url.searchParams.get('id') || '';
    if (!ROOM_ID.test(roomId)) return showWindow();
    showWindow();
    loadApp(`/?room=${encodeURIComponent(roomId)}`);
    return;
  }

  if (kind === 'auth') {
    finishBrowserSignIn(url.searchParams);
    return;
  }

  showWindow();
}

// ---------------------------------------------------------------------------
// Google sign-in through the system browser
// ---------------------------------------------------------------------------
// Google blocks its sign-in page inside embedded app webviews, so the desktop app hands off to
// the user's normal browser. The web app's ?native-auth page signs in there and bounces back to
// penguinview://auth with the Google credential and the one-time state we generated.
function startBrowserSignIn() {
  if (pendingAuth) {
    clearTimeout(pendingAuth.timer);
    pendingAuth.reject(new Error('superseded'));
  }
  return new Promise((resolve, reject) => {
    const state = crypto.randomBytes(24).toString('hex');
    const timer = setTimeout(() => {
      if (pendingAuth && pendingAuth.state === state) {
        pendingAuth = null;
        reject(new Error('Sign-in timed out. Try again.'));
      }
    }, 5 * 60 * 1000);
    pendingAuth = { state, resolve, reject, timer };
    shell.openExternal(`${APP_URL}/?native-auth=1&platform=desktop&state=${state}`);
  });
}

function finishBrowserSignIn(params) {
  showWindow();
  const state = params.get('state') || '';
  const idToken = params.get('idToken') || '';
  const accessToken = params.get('accessToken') || '';
  if (!pendingAuth) return; // nobody asked: ignore stray or replayed links
  // Constant-time compare so the state can't be probed.
  const a = Buffer.from(state);
  const b = Buffer.from(pendingAuth.state);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return;
  if (!idToken && !accessToken) return;
  clearTimeout(pendingAuth.timer);
  const { resolve } = pendingAuth;
  pendingAuth = null;
  resolve({ idToken, accessToken });
}

// ---------------------------------------------------------------------------
// Window
// ---------------------------------------------------------------------------
function iconPath(name) {
  return path.join(__dirname, 'assets', name);
}

function loadApp(pathAndQuery = '/') {
  if (!mainWindow) return;
  mainWindow.loadURL(`${APP_URL}${pathAndQuery}`).catch(() => { /* did-fail-load handles it */ });
}

function createWindow() {
  const settings = readSettings();
  const bounds = settings.bounds || { width: 1360, height: 860 };

  mainWindow = new BrowserWindow({
    ...bounds,
    minWidth: 900,
    minHeight: 600,
    show: false,
    title: 'Penguin View',
    backgroundColor: '#08090c',
    icon: iconPath('icon-512.png'),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      spellcheck: true,
      // Keep room listeners and invite notifications alive while the window is hidden in the tray.
      backgroundThrottling: false,
    },
  });

  if (settings.maximized) mainWindow.maximize();

  // Tag the user agent so the web app (and Firebase logs) can tell the shell apart.
  const ua = mainWindow.webContents.getUserAgent().replace(/\s*Electron\/\S+/, '');
  mainWindow.webContents.setUserAgent(`${ua} PenguinViewDesktop/${app.getVersion()}`);

  mainWindow.once('ready-to-show', () => {
    if (!startedHidden) mainWindow.show();
  });

  // Anything that is not the app itself opens in the real browser.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (isAppUrl(url)) {
      loadApp(new URL(url).pathname + new URL(url).search);
    } else if (/^https?:\/\//i.test(url)) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (isAppUrl(url) || url.startsWith('file://')) return;
    event.preventDefault();
    if (/^https?:\/\//i.test(url)) shell.openExternal(url);
  });

  mainWindow.webContents.on('did-fail-load', (_e, code, desc, url, isMainFrame) => {
    if (!isMainFrame || code === -3 /* aborted, e.g. a redirect */) return;
    mainWindow.loadFile(path.join(__dirname, 'offline.html'), {
      query: { reason: String(desc || code), target: isAppUrl(url) ? url : APP_URL },
    });
  });

  const saveBounds = () => {
    if (!mainWindow || mainWindow.isMinimized()) return;
    writeSettings({
      maximized: mainWindow.isMaximized(),
      bounds: mainWindow.isMaximized() ? readSettings().bounds : mainWindow.getBounds(),
    });
  };
  mainWindow.on('resize', debounce(saveBounds, 400));
  mainWindow.on('move', debounce(saveBounds, 400));

  mainWindow.on('close', (event) => {
    if (isQuitting) return;
    const s = readSettings();
    if (!s.closeToTray) return;
    event.preventDefault();
    mainWindow.hide();
    if (!s.trayHintShown && Notification.isSupported()) {
      new Notification({
        title: 'Penguin View is still running',
        body: 'It stays in the tray so movie invites still reach you. Quit from the tray icon.',
        icon: iconPath('icon-256.png'),
        silent: true,
      }).show();
      writeSettings({ trayHintShown: true });
    }
  });

  mainWindow.on('closed', () => { mainWindow = null; });

  const initial = pendingDeepLink;
  pendingDeepLink = null;
  loadApp('/');
  if (initial) mainWindow.webContents.once('did-finish-load', () => handleDeepLink(initial));
}

function isAppUrl(url) {
  try { return new URL(url).origin === APP_ORIGIN; } catch { return false; }
}

function showWindow() {
  if (!mainWindow) createWindow();
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
  if (isMac) app.dock?.show();
}

function debounce(fn, ms) {
  let t;
  return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
}

// ---------------------------------------------------------------------------
// Launch at login (Windows/macOS via Electron, Linux via an XDG autostart file)
// ---------------------------------------------------------------------------
const linuxAutostartFile = () => path.join(os.homedir(), '.config', 'autostart', 'penguin-view.desktop');

function getOpenAtLogin() {
  if (isLinux) return fs.existsSync(linuxAutostartFile());
  return app.getLoginItemSettings().openAtLogin;
}

function setOpenAtLogin(enabled) {
  if (isLinux) {
    const file = linuxAutostartFile();
    if (enabled) {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      const exec = process.env.APPIMAGE || process.execPath;
      fs.writeFileSync(file, [
        '[Desktop Entry]',
        'Type=Application',
        'Name=Penguin View',
        `Exec="${exec}" --hidden`,
        'Icon=penguin-view',
        'X-GNOME-Autostart-enabled=true',
        'Comment=Get movie invites from Penguin View',
        '',
      ].join('\n'));
    } else if (fs.existsSync(file)) {
      fs.unlinkSync(file);
    }
    return;
  }
  app.setLoginItemSettings({ openAtLogin: enabled, args: ['--hidden'], openAsHidden: true });
}

// ---------------------------------------------------------------------------
// Tray
// ---------------------------------------------------------------------------
function createTray() {
  const img = isMac
    ? nativeImage.createFromPath(iconPath('trayTemplate.png'))
    : nativeImage.createFromPath(iconPath(isWin ? 'tray-16.png' : 'tray-32.png'));
  if (isMac) img.setTemplateImage(true);
  tray = new Tray(img);
  tray.setToolTip('Penguin View');
  tray.on('click', () => showWindow());
  refreshTrayMenu();
}

function refreshTrayMenu() {
  if (!tray) return;
  const s = readSettings();
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Open Penguin View', click: () => showWindow() },
    { type: 'separator' },
    {
      label: 'Start when I log in',
      type: 'checkbox',
      checked: getOpenAtLogin(),
      click: (item) => { setOpenAtLogin(item.checked); refreshTrayMenu(); },
    },
    {
      label: 'Keep running when the window is closed',
      type: 'checkbox',
      checked: s.closeToTray,
      click: (item) => { writeSettings({ closeToTray: item.checked }); },
    },
    { label: 'Check for updates', click: () => checkForUpdates(true) },
    { type: 'separator' },
    { label: 'Quit Penguin View', click: () => { isQuitting = true; app.quit(); } },
  ]));
}

// ---------------------------------------------------------------------------
// App menu (macOS needs Edit for copy/paste shortcuts; others hide the bar)
// ---------------------------------------------------------------------------
function buildMenu() {
  const template = [
    ...(isMac ? [{
      label: app.name,
      submenu: [
        { role: 'about' },
        { label: 'Check for Updates…', click: () => checkForUpdates(true) },
        { type: 'separator' },
        { role: 'hide' }, { role: 'hideOthers' }, { role: 'unhide' },
        { type: 'separator' },
        { label: 'Quit Penguin View', accelerator: 'Cmd+Q', click: () => { isQuitting = true; app.quit(); } },
      ],
    }] : []),
    { role: 'editMenu' },
    {
      label: 'View',
      submenu: [
        { label: 'Home', accelerator: 'CmdOrCtrl+Shift+H', click: () => loadApp('/') },
        { role: 'reload' },
        { role: 'togglefullscreen' },
        { type: 'separator' },
        { role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' },
        ...(app.isPackaged ? [] : [{ role: 'toggleDevTools' }]),
      ],
    },
    { role: 'windowMenu' },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

// ---------------------------------------------------------------------------
// Updates for the shell itself (the web content updates on its own)
// ---------------------------------------------------------------------------
async function checkForUpdates(userInitiated = false) {
  if (!app.isPackaged) {
    if (userInitiated) dialog.showMessageBox({ message: 'Updates only run in the installed app.' });
    return;
  }
  // Unsigned macOS apps can't self-replace (Squirrel.Mac needs a signature), so on Mac we
  // compare versions with the latest GitHub release and send people to the download.
  if (isMac) return checkForUpdatesManually(userInitiated);
  try {
    const { autoUpdater } = require('electron-updater');
    autoUpdater.autoDownload = true;
    autoUpdater.autoInstallOnAppQuit = true;
    autoUpdater.removeAllListeners();
    autoUpdater.on('update-downloaded', async (info) => {
      const { response } = await dialog.showMessageBox({
        type: 'info',
        buttons: ['Restart now', 'Later'],
        defaultId: 0,
        message: `Penguin View ${info.version} is ready`,
        detail: 'Restart to finish updating. If you pick Later, it installs the next time you quit.',
      });
      if (response === 0) { isQuitting = true; autoUpdater.quitAndInstall(); }
    });
    if (userInitiated) {
      autoUpdater.once('update-not-available', () => dialog.showMessageBox({ message: "You're on the latest version." }));
      autoUpdater.once('error', (err) => dialog.showMessageBox({ type: 'warning', message: 'Update check failed', detail: String(err?.message || err) }));
    }
    await autoUpdater.checkForUpdates();
  } catch (err) {
    if (userInitiated) dialog.showMessageBox({ type: 'warning', message: 'Update check failed', detail: String(err?.message || err) });
  }
}

function compareVersions(a, b) {
  const pa = a.replace(/^v/, '').split('.').map((n) => parseInt(n, 10) || 0);
  const pb = b.replace(/^v/, '').split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) - (pb[i] || 0);
  return 0;
}

async function checkForUpdatesManually(userInitiated) {
  try {
    const res = await net.fetch('https://api.github.com/repos/Chiloz/Penguin-Bunny-view/releases/latest', {
      headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'PenguinViewDesktop' },
    });
    if (!res.ok) throw new Error(`GitHub answered ${res.status}`);
    const latest = (await res.json()).tag_name || '';
    if (latest && compareVersions(latest, app.getVersion()) > 0) {
      const { response } = await dialog.showMessageBox({
        type: 'info',
        buttons: ['Download', 'Later'],
        defaultId: 0,
        message: `Penguin View ${latest.replace(/^v/, '')} is available`,
        detail: 'Download the new version and drag it into Applications to replace this one.',
      });
      if (response === 0) shell.openExternal(RELEASES_URL);
    } else if (userInitiated) {
      dialog.showMessageBox({ message: "You're on the latest version." });
    }
  } catch (err) {
    if (userInitiated) dialog.showMessageBox({ type: 'warning', message: 'Update check failed', detail: String(err?.message || err) });
  }
}

// ---------------------------------------------------------------------------
// IPC from the web app (exposed through preload.cjs as window.penguinNative)
// ---------------------------------------------------------------------------
function fromApp(event) {
  // Only our own pages (the live app or the bundled offline page) may use the bridge.
  const url = event.senderFrame?.url || '';
  return isAppUrl(url) || url.startsWith('file://');
}

ipcMain.handle('pv:info', (event) => {
  if (!fromApp(event)) return null;
  return {
    platform: process.platform,
    arch: process.arch,
    version: app.getVersion(),
    openAtLogin: getOpenAtLogin(),
    closeToTray: readSettings().closeToTray,
  };
});

ipcMain.handle('pv:notify', (event, opts) => {
  if (!fromApp(event) || !Notification.isSupported() || !opts) return false;
  const id = String(opts.id || crypto.randomUUID());
  const n = new Notification({
    title: String(opts.title || 'Penguin View').slice(0, 120),
    body: String(opts.body || '').slice(0, 300),
    icon: iconPath('icon-256.png'),
    silent: true, // the web app already plays its own chime
  });
  n.on('click', () => {
    showWindow();
    const target = typeof opts.url === 'string' ? opts.url : '';
    if (target && isAppUrl(new URL(target, APP_URL).href) && target !== '/') {
      const u = new URL(target, APP_URL);
      loadApp(u.pathname + u.search);
    }
    mainWindow?.webContents.send('pv:notification-click', id);
    notificationClicks.delete(id);
  });
  notificationClicks.set(id, n); // keep a reference or Windows drops the click handler
  n.show();
  if (!mainWindow?.isFocused()) flashAttention();
  return true;
});

ipcMain.handle('pv:sign-in-with-browser', async (event) => {
  if (!fromApp(event)) throw new Error('forbidden');
  return startBrowserSignIn();
});

ipcMain.handle('pv:set-open-at-login', (event, enabled) => {
  if (!fromApp(event)) return false;
  setOpenAtLogin(!!enabled);
  refreshTrayMenu();
  return getOpenAtLogin();
});

ipcMain.handle('pv:set-close-to-tray', (event, enabled) => {
  if (!fromApp(event)) return false;
  writeSettings({ closeToTray: !!enabled });
  refreshTrayMenu();
  return true;
});

ipcMain.on('pv:retry', (event) => {
  if (!fromApp(event)) return;
  loadApp('/');
});

ipcMain.on('pv:set-badge', (event, count) => {
  if (!fromApp(event)) return;
  const n = Math.max(0, Math.min(99, parseInt(count, 10) || 0));
  if (isMac || isLinux) app.setBadgeCount(n);
});

ipcMain.on('pv:open-downloads', (event) => {
  if (!fromApp(event)) return;
  shell.openExternal(DOWNLOAD_PAGE);
});

function flashAttention() {
  if (!mainWindow) return;
  if (isWin || isLinux) mainWindow.flashFrame(true);
  if (isMac) app.dock?.bounce('informational');
}

// ---------------------------------------------------------------------------
// Boot
// ---------------------------------------------------------------------------
app.whenReady().then(() => {
  if (isWin) app.setAppUserModelId(APP_ID); // required for Windows toast notifications

  // Only grant what a watch-party app needs.
  const allowed = new Set(['notifications', 'fullscreen', 'clipboard-sanitized-write', 'media', 'pointerLock']);
  session.defaultSession.setPermissionRequestHandler((wc, permission, callback, details) => {
    callback(allowed.has(permission) && isAppUrl(details.requestingUrl || wc.getURL()));
  });
  session.defaultSession.setPermissionCheckHandler((wc, permission, origin) =>
    allowed.has(permission) && (origin ? new URL(origin).origin === APP_ORIGIN : true));

  buildMenu();
  createWindow();
  createTray();

  // First launch on a fresh install: turn on launch-at-login so invites aren't missed.
  const s = readSettings();
  if (!s.loginDefaultApplied) {
    try { setOpenAtLogin(true); } catch { /* some sandboxes forbid it */ }
    writeSettings({ loginDefaultApplied: true });
    refreshTrayMenu();
  }

  setTimeout(() => checkForUpdates(false), 15_000);
  setInterval(() => checkForUpdates(false), 6 * 60 * 60 * 1000);

  app.on('activate', () => showWindow());
});

app.on('before-quit', () => { isQuitting = true; });

app.on('window-all-closed', () => {
  // With close-to-tray off, closing the last window quits (except macOS convention).
  if (!isMac && !readSettings().closeToTray) app.quit();
});

// Never let a crash in a listener take the tray down silently.
process.on('uncaughtException', (err) => console.error('[penguin-view]', err));
