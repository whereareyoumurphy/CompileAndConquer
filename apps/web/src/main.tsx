import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BattleScreen } from "./BattleScreen.tsx";
import "./global.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BattleScreen />
  </StrictMode>,
);
