import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'app.panelka.haus',
  appName: 'Panelka',
  webDir: 'dist',
  backgroundColor: '#0d1620',
  android: { allowMixedContent: false },
  plugins: {
    CapacitorUpdater: { autoUpdate: false, statsUrl: '', channelUrl: '', updateUrl: '', resetWhenUpdate: true, appReadyTimeout: 15000 },
    LocalNotifications: { smallIcon: 'ic_stat_haus', iconColor: '#F2B84B' },
    SystemBars: { initialViewportFitValueHint: 'cover' },
    SplashScreen: { launchAutoHide: true, launchShowDuration: 300, backgroundColor: '#0d1620' },
  },
};
export default config;
