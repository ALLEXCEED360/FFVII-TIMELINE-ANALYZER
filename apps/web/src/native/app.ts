import { App } from "@capacitor/app";
import type { createBrowserRouter } from "react-router";
import { useMusic } from "../features/music/store";
import { useUi } from "../stores/ui";
import { onEdgeSwipe } from "./edgeSwipe";

// The Android and iOS apps' own wiring, loaded only inside them (main.tsx): going back (Android's
// back button, a swipe in from the left edge on iOS), and the music resting while the app is out of
// sight.

type Router = ReturnType<typeof createBrowserRouter>;

/**
 * One step back: closes what's open (a held command lifted out, a moment's sheet, search, the
 * menu), then steps back through the pages, then goes home. False when there's nothing left: home,
 * with nothing open.
 */
export function goBack(router: Router, canGoBack: boolean): boolean {
  const ui = useUi.getState();
  if (document.querySelector("[data-peek], [data-sheet]")) {
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
  } else if (ui.paletteOpen) {
    ui.setPaletteOpen(false);
  } else if (document.querySelector(".mbar-menu[aria-expanded='true']")) {
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
  } else if (canGoBack) {
    window.history.back();
  } else if (router.state.location.pathname !== "/") {
    void router.navigate("/");
  } else {
    return false;
  }
  return true;
}

/** Whether this page was reached from another in the app: React Router numbers its entries. */
function hasPageBehind(): boolean {
  const state = window.history.state as { idx?: number } | null;
  return (state?.idx ?? 0) > 0;
}

export function startApp(router: Router, platform: string): void {
  if (platform === "ios") {
    // iOS has no back button: a swipe in from the left edge goes back, as in its own apps.
    onEdgeSwipe(() => {
      goBack(router, hasPageBehind());
    });
  } else {
    // Android's back button does the same, and leaves the app (to the home screen) from home.
    void App.addListener("backButton", ({ canGoBack }) => {
      if (!goBack(router, canGoBack)) void App.minimizeApp();
    });
  }

  // Switching away pauses the music; coming back picks it up again, if it was playing.
  let resting = false;
  void App.addListener("appStateChange", ({ isActive }) => {
    const music = useMusic.getState();
    if (!isActive && music.current !== null && !music.paused) {
      music.togglePause();
      resting = true;
    } else if (isActive && resting) {
      resting = false;
      if (music.paused) music.togglePause();
    }
  });
}
