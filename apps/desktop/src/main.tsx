/**
 * App entry point.
 *
 * Both Tauri windows (main + popup) load this same `index.html` and this same
 * `main.tsx`. We branch on the current window's label and mount the matching
 * root component so each window gets its own self-contained UI tree.
 */
import React from "react";
import ReactDOM from "react-dom/client";
import { getCurrentWindow } from "@tauri-apps/api/window";

import "@/styles/globals.css";
import { PopupWindow } from "@/windows/popup/PopupWindow";
import { MainWindow } from "@/windows/main/MainWindow";

async function bootstrap() {
  const rootEl = document.getElementById("root");
  if (!rootEl) throw new Error("#root not found");

  // The window label comes from tauri.conf.json.
  const label = getCurrentWindow().label;

  // Render the right root for the right window.
  const App =
    label === "popup" ? <PopupWindow /> : <MainWindow />;

  ReactDOM.createRoot(rootEl).render(
    <React.StrictMode>{App}</React.StrictMode>,
  );
}

bootstrap();
