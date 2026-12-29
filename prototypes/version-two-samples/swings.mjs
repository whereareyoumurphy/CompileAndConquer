// PROTOTYPE. How far each radar swings between consecutive scans, in eight-robot battles, by radar speed.
import fs from "node:fs"; import { stripTypeScriptTypes } from "node:module";
globalThis.VARIANT = "slide";
const { loadSandbox, runBattle, systemArenas } = await import("../../packages/engine/src/index.ts");
const { defaultRuleset } = await import("../../packages/engine/src/ruleset.ts");
const names = ["sittingDuck","spinner","wallHugger","dodger","bull","guard","scavenger","hunter"];
const robots = names.map((n) => { const f = fs.existsSync(n + ".ts") ? n + ".ts" : "../../apps/web/src/samples/" + n + ".ts"; const program = fs.readFileSync(f, "utf8"), javascript = stripTypeScriptTypes(program); return { name: n, program, converted: { javascript, lines: javascript.split("\n").map((_, i) => i + 1) } }; });
const sb = await loadSandbox();
for (const rate of [180, 45, 30, 24]) { defaultRuleset.radarTurnRate = rate; const s = names.map(() => []);
  for (let seed = 1; seed <= 6; seed++) { const last = {}; for (const f of runBattle({ arena: systemArenas[0], robots, seed, timeLimit: 4320 }, sb).frames) for (const h of f.happened) if (h.type === "scan") { const l = last[h.robot]; if (l && f.tick === l.t + 1) { const d = Math.abs(((h.heading - l.h + 540) % 360) - 180); s[h.robot].push(d); } last[h.robot] = { t: f.tick, h: h.heading }; } }
  console.log(rate, names.map((n, i) => s[i].length ? `${n} >12:${Math.round(100 * s[i].filter((d) => d > 12).length / s[i].length)}% >30.1:${Math.round(100 * s[i].filter((d) => d > 30.1).length / s[i].length)}%` : "").join(" | ")); }
