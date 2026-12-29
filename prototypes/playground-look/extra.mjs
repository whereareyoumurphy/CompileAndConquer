// PROTOTYPE. Fights the look prototype's battles again, with Nightjar (Hunter that logs more) in Hunter's place, to get logs and budgets.   node --no-warnings extra.mjs
import { stripTypeScriptTypes } from "node:module"; import fs from "node:fs"; import { fileURLToPath } from "node:url";
globalThis.VARIANT = "slide"; const at = (f) => fileURLToPath(new URL(f, import.meta.url)), { loadSandbox, runBattle, systemArenas } = await import("../../packages/engine/src/index.ts"), sb = await loadSandbox();
const old = "../../apps/web/src/samples/", v2 = "../version-two-samples/", F = { "Sitting Duck": old + "sittingDuck", Spinner: old + "spinner", "Wall-hugger": old + "wallHugger", Dodger: v2 + "dodger", Bull: v2 + "bull", Guard: v2 + "guard", Scavenger: v2 + "scavenger", Hunter: v2 + "hunter", Nightjar: "nightjar" };
const src = Object.fromEntries(Object.entries(F).map(([n, f]) => [n, fs.readFileSync(at(f + ".ts"), "utf8").replaceAll("\r\n", "\n")])), out = { src };
for (const kind of ["eight", "duel"]) {
  const old = JSON.parse(fs.readFileSync(at(`../battle-look/recordings/${kind}.json`)));
  const robots = old.names.map((n) => { const p = src[n === "Hunter" ? "Nightjar" : n], j = stripTypeScriptTypes(p); return { name: n, program: p, converted: { javascript: j, lines: j.split("\n").map((_, i) => i + 1) } }; });
  const rec = runBattle({ arena: systemArenas.find((a) => a.name === old.arena.name), robots, seed: old.seed, timeLimit: 4320 }, sb);
  const same = rec.frames.length === old.robots.length && rec.frames.every((f, t) => f.robots.every((r, i) => Math.round(r.health) === old.robots[t][i][4] && Math.abs(r.x - old.robots[t][i][0]) < 0.06));
  out[kind] = { log: rec.private.map((p) => p.log), budget: rec.private.map((p) => p.budgetUsed.slice(1).join("")), stats: rec.result.statistics };
  console.log(kind, "same battle:", same, "log entries:", out[kind].log.map((l) => l.length).join(), JSON.stringify(rec.result.statistics[0]));
}
fs.writeFileSync(at("data.json"), JSON.stringify(out)); process.exit(0);
