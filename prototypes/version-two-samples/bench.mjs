// PROTOTYPE. Runs one-on-ones (or bigger line-ups) over many seeds, on several threads.
//   node bench.mjs ladder [seeds] | matrix [seeds] | worth [seeds] | XY XY... [seeds]     ARENAS=all for all three, SEED0=1000 for other seeds, RULES='[{},{...}]' to compare numbers
// Letters: K Sitting Duck, P Spinner, W Wall-hugger, D Dodger, B Bull, G Guard, S Scavenger, H Hunter.
// Lower case is the same robot with its mechanic taken away. A share of a win is counted as half.
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { stripTypeScriptTypes } from "node:module"; import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url";
const here = path.dirname(fileURLToPath(import.meta.url)), old = path.join(here, "../../apps/web/src/samples/");
const F = { K: ["Sitting Duck", "sittingDuck"], P: ["Spinner", "spinner"], W: ["Wall-hugger", "wallHugger"], B: ["Bull", "bull"], D: ["Dodger", "dodger"], S: ["Scavenger", "scavenger"], G: ["Guard", "guard"], H: ["Hunter", "hunter"] };
const WITHOUT = { b: (t) => t.replaceAll("robot.energy >= rules.chargeCost", "false"), g: (t) => t.replaceAll("raiseShield(", "without("), s: (t) => t.replaceAll("layMine(", "without(").replaceAll("seen.replenishments", "[]"),
  h: (t) => t.replaceAll("raiseShield(", "without(").replaceAll("seen.replenishments", "[]") };
const extra = path.join(here, "trial.mjs"); if (fs.existsSync(extra)) for (const [k, base, fn] of (await import("./trial.mjs")).default) { F[k] = F[base]; WITHOUT[k] = fn; }
function load(k, i) {
  const [name, file] = (F[k] ?? F[k.toUpperCase()]); const mine = path.join(here, file + ".ts");
  let p = fs.readFileSync(fs.existsSync(mine) ? mine : old + file + ".ts", "utf8");
  if (WITHOUT[k]) { const q = WITHOUT[k](p); if (q === p) throw Error("nothing removed from " + name); p = q; }
  const j = "function without(){return{ok:false,reason:'no-energy',clamped:false}} " + stripTypeScriptTypes(p);
  return { name: name + i, program: p, converted: { javascript: j, lines: j.split("\n").map((_, n) => n + 1) } };
}
if (!isMainThread) {
  globalThis.VARIANT = "slide";
  const { loadSandbox, runBattle, systemArenas } = await import("../../packages/engine/src/index.ts");
  const { defaultRuleset } = await import("../../packages/engine/src/ruleset.ts");
  const base = { ...defaultRuleset };
  const sb = await loadSandbox();
  parentPort.on("message", ({ set, seed, arena, v }) => {
    Object.assign(defaultRuleset, base, workerData.rules[v]);
    // Robots take turns at being entered first.
    const order = [...set].map((_, i) => (i + seed) % set.length), robots = order.map((i) => load(set[i], i));
    const r = runBattle({ arena: systemArenas[arena], robots, seed, timeLimit: 4320 }, sb), t = globalThis.TALLY;
    const top = r.result.ranking.filter((x) => x.place === 1), won = order.map(() => 0); for (const x of top) won[order[x.robot]] = top.length > 1 ? 0.5 : 1;
    const up = order.map(() => 0); order.forEach((s, i) => (up[s] = t.shieldTicks[i] / r.result.ticks));
    const harm = {}; for (const f of r.frames) for (const h of f.happened) if (h.type === "hit" && h.by !== h.robot) harm[h.weapon] = (harm[h.weapon] ?? 0) + h.damage;
    const notes = r.private.flatMap((p) => p.log.filter((l) => "note" in l).map((l) => l.message ?? l.note));
    parentPort.postMessage({ set: set + v, won, shared: top.length > 1, up, harm, notes, ticks: r.result.ticks, drain: t.drainEnded, limit: r.result.ended === "time-limit" && !t.drainEnded, t: { charges: t.charges, rams: t.rams, mines: t.mines, mineHits: t.mineHits, stopped: t.stopped, repairs: t.repairs, restocks: t.restocks } });
  });
  parentPort.postMessage("ready");
} else {
  const args = process.argv.slice(2), n = /^\d+$/.test(args.at(-1)) ? +args.pop() : 50;
  const L = "KPWDBGSH", ladder = [...L].slice(1).map((k, i) => k + L[i]), T = Object.fromEntries([...(process.env.WORTH ?? "bgs")].map((k) => [k, [..."WDBGSH"].filter((o) => o !== k.toUpperCase()).join("")]));
  let sets = args.flatMap((a) => a === "ladder" ? ladder : a === "matrix" ? [...L].flatMap((k, i) => [...L].slice(0, i).map((o) => k + o)) : a === "worth" ? [...Object.keys(T).map((k) => k.toUpperCase() + k), ...Object.entries(T).flatMap(([k, os]) => [...os].flatMap((o) => [k.toUpperCase() + o, k + o]))] : [a]);
  sets = [...new Set(sets)];
  const arenas = process.env.ARENAS === "all" ? [0, 1, 2] : (process.env.ARENAS ?? "0").split(",").map(Number), jobs0 = sets.flatMap((set) => arenas.flatMap((arena) => Array.from({ length: n }, (_, i) => ({ set, seed: i + 1 + +(process.env.SEED0 ?? 0), arena }))));
  const out = {}; let left = 0, next = 0; let rules = JSON.parse(process.env.RULES ?? "[{}]"); if (!Array.isArray(rules)) rules = [rules];
  const jobs = jobs0.flatMap((j) => rules.map((_, v) => ({ ...j, v }))); left = jobs.length;
  await new Promise((done, bad) => { for (let w = 0; w < +(process.env.THREADS ?? 10); w++) { const k = new Worker(fileURLToPath(import.meta.url), { workerData: { rules }, execArgv: ["--no-warnings"] }); k.on("error", bad);
    k.on("message", (m) => { if (m !== "ready") { (out[m.set] ??= []).push(m); if (--left === 0) done(); } if (next < jobs.length) k.postMessage(jobs[next++]); }); } });
  for (let v = 0; v < rules.length; v++) { if (rules.length > 1) console.log(JSON.stringify(rules[v]));
  const rate = {};
  for (const s of sets) { const b = out[s + v], N = b.length, sum = (f) => b.reduce((a, x) => a + f(x), 0), len = b.map((x) => x.ticks).sort((a, c) => a - c), avg = (f) => (sum(f) / N).toFixed(1);
    const wins = [...s].map((_, i) => sum((x) => x.won[i])); rate[s] = wins[0] / N; const notes = b.flatMap((x) => x.notes), harm = {}; for (const x of b) for (const k in x.harm) harm[k] = (harm[k] ?? 0) + x.harm[k] / N;
    console.log(`${s.padEnd(8)} won ${wins.join("-").padEnd(9)} of ${N} shared ${sum((x) => x.shared)} | drain ${String(Math.round(100 * sum((x) => x.drain) / N)).padStart(3)}% limit ${sum((x) => x.limit)} | len ${[0.1, 0.5, 0.9].map((q) => Math.round(len[Math.floor(N * q)] / 24)).join("/")}s | dmg ${Object.entries(harm).map(([k, v]) => k + " " + v.toFixed(0)).join(" ")} | charges ${avg((x) => x.t.charges)} rams ${avg((x) => x.t.rams)} mines ${avg((x) => x.t.mines)} hit ${avg((x) => x.t.mineHits)} stopped ${avg((x) => x.t.stopped)} rep ${avg((x) => x.t.repairs)} amm ${avg((x) => x.t.restocks)} | shield ${[...s].map((_, i) => (100 * sum((x) => x.up[i]) / N).toFixed(1)).join("/")}%${notes.length ? " NOTES " + notes.length + " " + notes[0] : ""}`); }
  if (args.includes("worth")) for (const [k, os] of Object.entries(T)) { const m = (c) => [...os].reduce((a, o) => a + rate[c + o], 0) / os.length; console.log(`WORTH ${k.toUpperCase()}: with ${(100 * m(k.toUpperCase())).toFixed(1)}% without ${(100 * m(k)).toFixed(1)}%, head to head ${(100 * rate[k.toUpperCase() + k]).toFixed(0)}%`); }
  }
  process.exit(0);
}
