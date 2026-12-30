import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { report } from "./report.ts";

// Reports the size of the built game: `pnpm report:size`, which builds it first. It judges nothing.

const LARGEST = 5;
const built = fileURLToPath(new URL("../apps/web/dist", import.meta.url));
const kilobytes = (bytes: number) => `${(bytes / 1000).toFixed(1)} kB`;

const files = readdirSync(built, { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile())
  .map((entry) => {
    const content = readFileSync(join(entry.parentPath, entry.name));
    return { name: entry.name, size: content.length, compressed: gzipSync(content).length };
  })
  .toSorted((a, b) => b.compressed - a.compressed);
const total = (of: "size" | "compressed") => files.reduce((sum, file) => sum + file[of], 0);

report(
  "Size of the built game",
  ["Part", "Size", "Compressed"],
  [
    [`All ${files.length} files`, kilobytes(total("size")), kilobytes(total("compressed"))],
    ...files.slice(0, LARGEST).map(({ name, size, compressed }) => [name, kilobytes(size), kilobytes(compressed)]),
  ],
  `The whole game, then its ${LARGEST} largest files. Most files are loaded only when they are needed. This report never fails.`,
);
