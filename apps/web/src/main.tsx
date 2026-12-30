import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { createArmoury } from "./armoury.ts";
import { openBrowserStorage } from "./browserStorage.ts";
import "./global.css";
import { wearTheme } from "./look/wearTheme.ts";
import { Playground } from "./Playground.tsx";
import { sampleRobots } from "./sampleRobots.ts";

// The player's robots, and the battle setup last used, live in this browser's own storage, behind the one small interface.
const storage = openBrowserStorage();
// The sample robots' names are theirs alone: no robot of the player's may be given one, and one that has one is renamed.
const armoury = createArmoury(storage, { reserved: sampleRobots.map((sample) => sample.name) });

wearTheme(document.documentElement);
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Playground armoury={armoury} remembered={storage} />
  </StrictMode>,
);
