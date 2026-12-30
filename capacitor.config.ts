import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'app.more.platte',
  appName: 'Море',
  webDir: 'dist',
  backgroundColor: '#0d1620',
  android: { allowMixedContent: false },
  plugins: {
    CapacitorUpdater: { autoUpdate: false, statsUrl: '', channelUrl: '', updateUrl: '', resetWhenUpdate: true, appReadyTimeout: 15000 },
    LocalNotifications: { smallIcon: 'ic_stat_more', iconColor: '#F2B84B' },
    SplashScreen: { launchAutoHide: true, launchShowDuration: 300, backgroundColor: '#0d1620' },
  },
};
export default config;
