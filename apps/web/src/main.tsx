import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { createArmoury } from "./armoury.ts";
import { openBrowserStorage } from "./browserStorage.ts";
import "./global.css";
import { Playground } from "./Playground.tsx";

// The player's robots, and the battle setup last used, live in this browser's own storage, behind the one small interface.
const storage = openBrowserStorage();
const armoury = createArmoury(storage);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Playground armoury={armoury} remembered={storage} />
  </StrictMode>,
);
