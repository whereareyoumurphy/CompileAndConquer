import { transformWithOxc, type Plugin } from "vite";
import { sourceLines } from "./src/sourceLines.ts";

const QUERY = "?program";

/**
 * Converts programs that ship with the game to JavaScript when the app is built, since the
 * editor, which converts a player's, is loaded only when it is opened. A file imported with
 * `?program` arrives as the program as written and what the engine is to run: the types
 * taken out and nothing else changed, with the line of the program each line came from.
 */
export function programs(): Plugin {
  return {
    name: "compile-and-conquer:programs",
    // Before Vite's own handling of TypeScript, so that what arrives here is the program as written.
    enforce: "pre",
    async transform(source, id) {
      if (!id.endsWith(QUERY)) return null;
      // Line endings as the editor keeps them, whatever the checkout made of them.
      const program = source.replaceAll("\r\n", "\n");
      const { code, map } = await transformWithOxc(program, id.slice(0, -QUERY.length), {
        lang: "ts",
        target: "esnext",
        sourcemap: true,
      });
      const converted = { javascript: code, lines: sourceLines(JSON.stringify(map)) };
      return { code: `export default ${JSON.stringify({ program, converted })};`, map: null };
    },
  };
}
