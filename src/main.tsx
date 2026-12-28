import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import "./styles.css";

if ("serviceWorker" in navigator) {
  // Do not interrupt an active chart or an unfinished form. When a new
  // worker takes control, apply it the next time the app returns to foreground.
  let registration: ServiceWorkerRegistration | null = null;
  let updateReadyForResume = false;
  const hadControllerAtStartup = Boolean(navigator.serviceWorker.controller);

  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (hadControllerAtStartup) updateReadyForResume = true;
  });

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible") return;

    if (updateReadyForResume) {
      window.location.reload();
      return;
    }

    registration?.update().catch((error) => {
      console.debug("YEMZY EDGE background update check skipped:", error);
    });
  });

  window.addEventListener("load", async () => {
    try {
      registration = await navigator.serviceWorker.register(
        `${import.meta.env.BASE_URL}sw.js`,
        { scope: import.meta.env.BASE_URL }
      );
      // Check immediately on launch instead of waiting for the browser's
      // periodic service-worker update check.
      await registration.update();
    } catch (error) {
      console.error("YEMZY EDGE service worker registration failed:", error);
    }
  });
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
