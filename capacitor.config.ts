import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'app.nutricio.mobile',
  appName: 'Nutricio',
  webDir: 'dist/client',
  server: {
    // Live server mode: every push to GitHub updates the Android app instantly
    // without needing to rebuild or reinstall the APK.
    url: 'https://kryo-app.onrender.com',
    cleartext: false
  },
  android: {
    backgroundColor: '#0B0F19',
    allowMixedContent: false
  },
  plugins: {
    StatusBar: {
      overlaysWebView: false,
      style: 'DARK',
      backgroundColor: '#0B0F19'
    }
  }
};

export default config;
