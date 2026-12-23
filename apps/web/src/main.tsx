import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { createArmoury } from "./armoury.ts";
import { BattleScreen } from "./BattleScreen.tsx";
import { openBrowserStorage } from "./browserStorage.ts";
import "./global.css";

// The player's robots live in this browser's own storage, behind the one small interface.
const armoury = createArmoury(openBrowserStorage());

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BattleScreen armoury={armoury} />
  </StrictMode>,
);
