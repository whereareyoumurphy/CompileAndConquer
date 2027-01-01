import { useRef, useState } from "react";
import { ArmouryRefusal } from "./armoury.ts";

/**
 * Does things to the player's robots, one at a time. `tell` is told why one was refused, and `reload` reads the
 * robots again after each, done or refused.
 */
export function useActs(tell: (message: string) => void, reload: () => Promise<void>) {
  /** True while something asked of the armoury is still being done, so that it is not asked twice. */
  const [busy, setBusy] = useState(false);
  const acting = useRef(false);

  /** Gives whether it was done. */
  const act = async (work: () => Promise<unknown>): Promise<boolean> => {
    // One thing at a time: a second click while the first is being done is ignored.
    if (acting.current) return false;
    acting.current = true;
    setBusy(true);
    let done = true;
    try {
      await work();
    } catch (error) {
      done = false;
      tell(error instanceof ArmouryRefusal ? error.message : "That could not be saved to this browser's storage.");
    }
    await reload();
    acting.current = false;
    setBusy(false);
    return done;
  };

  return { busy, act };
}

export type Act = ReturnType<typeof useActs>["act"];
