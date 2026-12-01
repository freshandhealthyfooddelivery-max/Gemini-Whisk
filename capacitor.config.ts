import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.geminiwhisk.studio',
  appName: 'Whisk by NAHIM',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
  plugins: {
    FirebaseAuthentication: {
      skipNativeAuth: false,
      providers: ['google.com'],
    },
    SplashScreen: {
      launchShowDuration: 1500,
      backgroundColor: '#131314',
      showSpinner: false,
    },
    StatusBar: {
      style: 'DARK',
      backgroundColor: '#131314',
    },
  },
};

export default config;
