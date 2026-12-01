import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { RouterProvider, createBrowserRouter } from "react-router";
import { retryWhileWaking, wakeRetryDelay } from "./api/waking";
import { routes } from "./app/routes";
import "./styles.css";

const queryClient = new QueryClient({
  defaultOptions: {
    // The data only changes on deploy, so there's no need to refetch while the page is open; a
    // failed request is tried again while the API may still be waking (api/waking.ts).
    queries: {
      staleTime: 5 * 60 * 1000,
      refetchOnWindowFocus: false,
      retry: retryWhileWaking,
      retryDelay: wakeRetryDelay,
    },
  },
});

const router = createBrowserRouter(routes);

// Inside the Android or iOS app, whose bridge is in place before the page loads, its own wiring.
// The page is marked first, so it keeps clear of the system bars from its first frame (styles.css);
// on iOS it's drawn under them only once the viewport asks to cover the whole screen.
const capacitor = (
  window as { Capacitor?: { isNativePlatform?: () => boolean; getPlatform?: () => string } }
).Capacitor;
if (capacitor?.isNativePlatform?.()) {
  const platform = capacitor.getPlatform?.() ?? "android";
  document.documentElement.dataset.native = platform;
  if (platform === "ios") {
    document
      .querySelector('meta[name="viewport"]')
      ?.setAttribute("content", "width=device-width, initial-scale=1.0, viewport-fit=cover");
  }
  void import("./native/app").then(({ startApp }) => {
    startApp(router, platform);
  });
}

const root = document.getElementById("root");
if (!root) throw new Error("#root is missing from index.html");

createRoot(root).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
);
