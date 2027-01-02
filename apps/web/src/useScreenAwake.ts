import { useEffect } from "react";

/** A browser that lets go of the screen sooner than this, in milliseconds, would only do so again: it has refused. */
const SHORTEST_HOLD = 1000;

/**
 * Keeps the screen from going dark while `awake` is true, where the browser can and will. If the browser lets it go
 * with the page still in sight, it is asked again. Once the page is out of sight, or the browser has refused, it is not
 * asked until `awake` has been false: a battle pauses when it goes out of sight anyway.
 */
export function useScreenAwake(awake: boolean): void {
  useEffect(() => {
    // Only on a page served securely, and not in every browser.
    if (!awake || !("wakeLock" in navigator)) return;
    let wanted = true;
    let held: WakeLockSentinel | undefined;
    const ask = async () => {
      try {
        const lock = await navigator.wakeLock.request("screen");
        if (!wanted) return await lock.release();
        held = lock;
        const since = performance.now();
        lock.addEventListener("release", () => {
          const refused = performance.now() - since < SHORTEST_HOLD;
          if (wanted && !refused && document.visibilityState === "visible") void ask();
        });
      } catch {
        // It is refused, for one, when the battery is low. The screen then goes dark as it otherwise would.
      }
    };
    void ask();
    return () => {
      wanted = false;
      held?.release().catch(() => {});
    };
  }, [awake]);
}
