import { useState } from "react";
import type { Armoury } from "./armoury.ts";
import { PhonePlayground } from "./PhonePlayground.tsx";
import { Playground } from "./Playground.tsx";
import type { Robot, RobotStorage } from "./robotStorage.ts";
import { useBattle } from "./useBattle.ts";
import { useMedia } from "./useMedia.ts";

interface Props {
  armoury: Armoury;
  /** Where the battle setups and the choice of radar are remembered from one visit to the next. */
  remembered: RobotStorage;
}

/**
 * A window narrower than 900 pixels or shorter than 500. Width alone would miss a phone held sideways. A window
 * can be a part of a pixel wide, so this is all that is not at least the one and the other.
 */
const PHONE = "not all and (min-width: 900px) and (min-height: 500px)";

/**
 * The game, laid out for a computer or for a phone. The battle on show outlasts a change from one to the other.
 * On a phone the Playground for a computer is never opened, and so neither is the editor. Once it has been, in a
 * window that is then made smaller, it waits out of sight: the editor may hold the only copy of a program.
 */
export function Game({ armoury, remembered }: Props) {
  const phone = useMedia(PHONE);
  const battle = useBattle();
  const [opened, setOpened] = useState(!phone);
  if (!phone && !opened) setOpened(true);
  /** The player's robots as the Playground for a computer last had them: out of sight, it may still finish an import. */
  const [robots, setRobots] = useState<Robot[] | null>(null);
  return (
    <>
      {opened && (
        <Playground battle={battle} armoury={armoury} remembered={remembered} inSight={!phone} onRobots={setRobots} />
      )}
      {phone && <PhonePlayground battle={battle} armoury={armoury} remembered={remembered} latest={robots} />}
    </>
  );
}
