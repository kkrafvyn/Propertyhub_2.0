import { Capacitor } from "@capacitor/core";
import { SplashScreen } from "@capacitor/splash-screen";

export function dismissHtmlSplash() {
  if (typeof document === "undefined") return;
  document.getElementById("pwa-splash")?.remove();
}

export async function hideNativeSplash() {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await SplashScreen.hide({ fadeOutDuration: 120 });
  } catch {
    // Older installed shells may not have this plugin until their next update.
  }
}

export function scheduleNativeSplashFallback() {
  window.setTimeout(() => {
    void hideNativeSplash();
  }, 4000);
}

export function syncNativeTheme(_theme: string) {
  /* optional native theme sync */
}
