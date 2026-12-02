import type { CapacitorConfig } from "@capacitor/cli";

// The iOS app: the site's own build (apps/web/dist, made by scripts/build-web.ts) in a native
// shell, reading the same API as the website. The same app as the Android one (apps/android).
const config: CapacitorConfig = {
  appId: "io.github.allexceed360.ffviitimeline",
  appName: "FFVII Timeline Analyzer",
  webDir: "../web/dist",
  ios: {
    // Night-dark behind the page, so a bounce past the top or bottom never shows white.
    backgroundColor: "#05070a",
    // Holding a command or game lifts it out (Peek.tsx): no link preview popping up over it.
    allowsLinkPreview: false,
  },
  plugins: {
    // The status bar's clock and icons are light, for a dark app. The page draws under it and the
    // home indicator and keeps clear of them with env(safe-area-inset-*) (main.tsx, styles.css).
    SystemBars: { style: "DARK" },
    // The keyboard shrinks the page to the space above it, as on Android, instead of sliding the
    // page up under the status bar: search keeps its name entry in sight and its list above the
    // keys. The plugin also leaves out iOS's ‹ › Done bar over the keys.
    Keyboard: { resize: "native" },
  },
};

export default config;
