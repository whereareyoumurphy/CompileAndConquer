import { useEffect } from "react";

/** Keeps the screen from going dark for as long as `awake` is true, where the browser can and will. */
export function useScreenAwake(awake: boolean): void {
  useEffect(() => {
    // Only on a page served securely, and not in every browser.
    if (!awake || !("wakeLock" in navigator)) return;
    // It is refused, for one, when the battery is low. The screen then goes dark as it otherwise would.
    const lock = navigator.wakeLock.request("screen").catch(() => null);
    return () => void lock.then((held) => held?.release()).catch(() => {});
  }, [awake]);
}
