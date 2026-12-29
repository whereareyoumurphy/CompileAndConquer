// How long the starter looks before its first shot and first hit, and how a first battle ends.
import { stripTypeScriptTypes } from "node:module"; import fs from "node:fs";
globalThis.VARIANT = "slide";
const { loadSandbox, runBattle, systemArenas } = await import("../../packages/engine/src/index.ts");
const list = (await import("./trial.mjs")).default; const sb = await loadSandbox();
const S = "../../apps/web/src/samples/";
const mk = (name, p) => { const j = stripTypeScriptTypes(p); return { name, program: p, converted: { javascript: j, lines: j.split("\n").map((_, n) => n + 1) } }; };
const med = (a) => a.sort((x, y) => x - y)[a.length >> 1];
for (const k of process.env.K) {
  const me = mk("Me", list.find((l) => l[0] === k)[2]("")), first = [], place = [0, 0, 0, 0], dealt = [], len = []; let drained = 0, never = 0;
  for (let seed = 1; seed <= +(process.env.N ?? 60); seed++) {
    const r = runBattle({ arena: systemArenas[0], robots: [me, mk("Duck", fs.readFileSync(S + "sittingDuck.ts", "utf8")), mk("Spinner", (process.env.SPIN ? fs.readFileSync(S + "spinner.ts", "utf8").replace("(look + SLICE) % 360", "seen.heading + SLICE") : fs.readFileSync(S + "spinner.ts", "utf8")))], seed: seed + +(process.env.SEED0 ?? 12000), timeLimit: 4320 }, sb);
    const i = r.frames.findIndex((f) => f.happened.some((h) => h.type === "hit" && h.by === 0 && h.robot !== 0)); if (i < 0) never++; else first.push(i / 24);
    place[r.result.ranking.find((x) => x.robot === 0).place]++; len.push(r.result.ticks / 24); if (globalThis.TALLY.drainEnded) drained++;
  }
  console.log(k, "first hit median", med(first).toFixed(1) + "s, slowest tenth", first[Math.floor(first.length * 0.9)].toFixed(1) + "s, never", never, "| places 1/2/3", place.slice(1).join("/"), "| length", med(len).toFixed(0) + "s | drain", drained);
}
