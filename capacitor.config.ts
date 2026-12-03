import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.ccq.xiaozhangben',
  appName: '知余',
  webDir: 'dist',
  // Plugin arguments may contain an entire ledger. Never echo them to logcat.
  loggingBehavior: 'none',
  plugins: {
    // Insets are owned by our native edge-to-edge controller, never applied twice.
    SystemBars: { style: 'LIGHT', hidden: false, insetsHandling: 'disable' },
    LocalNotifications: { smallIcon: 'ic_stat_ledger', iconColor: '#7465D8' },
    CapacitorSQLite: {
      androidIsEncryption: false,
      androidBiometric: {
        biometricAuth: false,
        biometricTitle: '知余'
      }
    }
  }
};

export default config;
