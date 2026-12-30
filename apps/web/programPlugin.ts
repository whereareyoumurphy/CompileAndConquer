import { loadSandbox, type Sandbox } from "@compile-and-conquer/engine";
import type { Plugin } from "vite";
import { checkProgram } from "./src/programCheck.ts";

const QUERY = "?program";

/**
 * Converts programs that ship with the game when the app is built, just as a player's are at
 * Run. A file imported with `?program` arrives as the program as written and what the engine
 * is to run.
 */
export function programs(): Plugin {
  let sandbox: Promise<Sandbox> | undefined;
  return {
    name: "compile-and-conquer:programs",
    // Before Vite's own handling of TypeScript, so that what arrives here is the program as written.
    enforce: "pre",
    async transform(source, id) {
      if (!id.endsWith(QUERY)) return null;
      // Line endings as the editor keeps them, whatever the checkout made of them.
      const program = source.replaceAll("\r\n", "\n");
      const { converted, refusal } = checkProgram(await (sandbox ??= loadSandbox()), program);
      if (refusal) this.error(`${id}: line ${refusal.line}: ${refusal.message}`);
      return { code: `export default ${JSON.stringify({ program, converted })};`, map: null };
    },
  };
}
