import { loadSandbox, type Sandbox } from "@compile-and-conquer/engine";
import wasmUrl from "@jitl/quickjs-wasmfile-release-sync/wasm?url";

/** Loads the program sandbox in a browser, which has to fetch QuickJS's WebAssembly file itself. */
export async function fetchSandbox(): Promise<Sandbox> {
  const response = await fetch(wasmUrl);
  if (!response.ok) throw new Error(`Could not load the program sandbox (${response.status}).`);
  return loadSandbox({ wasmBinary: await response.arrayBuffer() });
}

let kept: Promise<Sandbox> | undefined;
/** The sandbox that programs are checked in, loaded the first time it is asked for. */
export const theSandbox = (): Promise<Sandbox> =>
  (kept ??= fetchSandbox().catch((error: unknown) => {
    // A failed load is tried again the next time, not remembered.
    kept = undefined;
    throw error;
  }));
