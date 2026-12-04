import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.baymiftah.app",
  appName: "BaytMiftah",
  webDir: "dist",
  bundledWebRuntime: false,
  backgroundColor: "#123C32",
  plugins: {
    SplashScreen: {
      launchAutoHide: true,
      launchShowDuration: 1500,
      launchFadeOutDuration: 120,
      backgroundColor: "#123C32",
      showSpinner: false,
      androidScaleType: "CENTER_CROP",
    },
  },
  ios: {
    contentInset: "automatic",
    preferredContentMode: "mobile",
    scheme: "BaytMiftah",
    allowsLinkPreview: false,
  },
  android: {
    allowMixedContent: false,
  },
  server: {
    androidScheme: "https",
    iosScheme: "capacitor",
  },
};

export default config;
