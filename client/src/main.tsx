import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { useStore, wireSocket } from "./lib/store";
import { trackViewport } from "./lib/viewport";
import { installGlow } from "./pixel/glow";
import "./index.css";

wireSocket();
trackViewport();
installGlow();

// Dev only: lets scripts/visual.mjs drive the app.
if (import.meta.env.DEV) (window as unknown as { __pebble: unknown }).__pebble = useStore;

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
