import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
// Font dei temi, poi l'entry unica Tailwind v4 + SoliDS.
import "./styles/fonts.css";
import "./styles/app.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
