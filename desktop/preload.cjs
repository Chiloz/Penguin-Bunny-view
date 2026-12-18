// Bridge between the Penguin View web app and the desktop shell.
// Exposed as window.penguinNative; the web app checks for it to switch on native features.
'use strict';

const { contextBridge, ipcRenderer } = require('electron');

const clickHandlers = new Map();
ipcRenderer.on('pv:notification-click', (_e, id) => {
  const fn = clickHandlers.get(id);
  clickHandlers.delete(id);
  if (typeof fn === 'function') {
    try { fn(); } catch { /* the page's own handler failed: nothing to do here */ }
  }
});

let seq = 0;

contextBridge.exposeInMainWorld('penguinNative', {
  kind: 'desktop',
  platform: process.platform,

  info: () => ipcRenderer.invoke('pv:info'),

  /** Native OS notification. onClick runs in the page after the window is brought forward. */
  notify: (opts, onClick) => {
    const id = `n${Date.now()}-${++seq}`;
    if (typeof onClick === 'function') {
      clickHandlers.set(id, onClick);
      if (clickHandlers.size > 50) clickHandlers.delete(clickHandlers.keys().next().value);
    }
    return ipcRenderer.invoke('pv:notify', {
      id,
      title: opts && opts.title,
      body: opts && opts.body,
      url: opts && opts.url,
    });
  },

  /** Opens Google sign-in in the system browser; resolves with { idToken, accessToken }. */
  signInWithBrowser: () => ipcRenderer.invoke('pv:sign-in-with-browser'),

  setOpenAtLogin: (enabled) => ipcRenderer.invoke('pv:set-open-at-login', !!enabled),
  setCloseToTray: (enabled) => ipcRenderer.invoke('pv:set-close-to-tray', !!enabled),
  setBadge: (count) => ipcRenderer.send('pv:set-badge', count),
  retry: () => ipcRenderer.send('pv:retry'),
  openDownloads: () => ipcRenderer.send('pv:open-downloads'),
});
