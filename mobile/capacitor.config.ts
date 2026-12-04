import type { CapacitorConfig } from "@capacitor/cli";

/**
 * The Vansakhi Android app opens the live website, so every update pushed to the site reaches the app with no
 * reinstall. The app adds what a website can't do on Android: on-device speech-to-text.
 */
const config: CapacitorConfig = {
  appId: "app.vansakhi.journal",
  appName: "Vansakhi",
  webDir: "www", // only shown if the site can't be reached
  server: {
    url: "https://vansakhi.vercel.app",
    cleartext: false,
  },
  android: {
    allowMixedContent: false,
  },
};

export default config;
