import type { CapacitorConfig } from '@capacitor/cli';

// The Android app is a native shell around the live site, so every deploy to main reaches
// phones instantly. Native extras (deep links, notifications, Google sign-in handoff) come
// from the Capacitor plugins that src/native/bridge.ts loads on demand.
const config: CapacitorConfig = {
  appId: 'com.jokachi.penguinview',
  appName: 'Penguin View',
  webDir: 'android-shell',
  server: {
    url: 'https://penguin-view-sync.web.app',
    androidScheme: 'https',
    errorPath: 'offline.html',
    cleartext: false,
  },
  android: {
    backgroundColor: '#08090c',
    allowMixedContent: false,
    appendUserAgent: 'PenguinViewAndroid',
    webContentsDebuggingEnabled: false,
  },
  plugins: {
    LocalNotifications: {
      smallIcon: 'ic_stat_penguin',
      iconColor: '#38bdf8',
    },
  },
};

export default config;
