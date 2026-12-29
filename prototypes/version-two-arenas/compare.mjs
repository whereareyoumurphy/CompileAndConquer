// PROTOTYPE. Fights the ladder in candidate arenas.  node compare.mjs "field,pillars sides" 30 [DW,BD]    SEED0=1000 for other seeds
import { Worker, isMainThread, parentPort } from "node:worker_threads"; import { stripTypeScriptTypes } from "node:module"; import fs from "node:fs"; import { fileURLToPath } from "node:url";
import arenas from "./arenas.mjs";
const at = (f) => fileURLToPath(new URL(f, import.meta.url)), old = "../../apps/web/src/samples/", mine = "../version-two-samples/";
const F = { K: old + "sittingDuck", P: old + "spinner", W: old + "wallHugger", D: mine + "dodger", B: mine + "bull", G: mine + "guard", S: mine + "scavenger", H: mine + "hunter" };
if (!isMainThread) {
  globalThis.VARIANT = "slide";
  const { loadSandbox, runBattle, distanceToObstacle } = { ...(await import("../../packages/engine/src/index.ts")), ...(await import("../../packages/engine/src/radar.ts")) }; const sb = await loadSandbox();
  const load = (k, i) => { const p = fs.readFileSync(fs.existsSync(at("." + F[k].slice(F[k].lastIndexOf("/")) + ".ts")) && !process.env.OLD ? at("." + F[k].slice(F[k].lastIndexOf("/")) + ".ts") : at(F[k] + ".ts"), "utf8"), j = stripTypeScriptTypes(p); return { name: k + i, program: p, converted: { javascript: j, lines: j.split("\n").map((_, n) => n + 1) } }; };
  const sees = (a, b, arena) => { const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy); return d <= 600 && distanceToObstacle(arena, a, (Math.atan2(dx, dy) * 180 / Math.PI + 360) % 360) >= d; };
  parentPort.on("message", ({ set, seed, name }) => {
    const order = [...set].map((_, i) => (i + seed) % set.length), arena = arenas[name];
    const r = runBattle({ arena, robots: order.map((i) => load(set[i], i)), seed, timeLimit: 4320 }, sb), t = globalThis.TALLY, top = r.result.ranking.filter((x) => x.place === 1), won = order.map(() => 0);
    for (const x of top) won[order[x.robot]] = 1 / top.length;
    let unseen = 0; if (set.length === 2) for (const f of r.frames) if (!sees(f.robots[0], f.robots[1], arena)) unseen++;
    parentPort.postMessage({ set, name, won, ticks: r.result.ticks, drain: t.drainEnded, unseen: unseen / r.frames.length, mineHits: t.mineHits, lain: t.lain.map((l) => ({ ...l, near: l.gaps[l.by] === Math.min(...l.gaps), wonBy: l.by === undefined ? 0 : won[order[l.by]] })) });
  });
  parentPort.postMessage("ready");
} else {
  const [want, n = "30", s = "DW,BD,GB,SG,HS"] = process.argv.slice(2), names = Object.keys(arenas).filter((k) => want.split(",").some((q) => q === "all" || k === q || k.startsWith(q + " "))), sets = s.split(",");
  const jobs = names.flatMap((name) => sets.flatMap((set) => Array.from({ length: +n }, (_, i) => ({ set, name, seed: i + 1 + +(process.env.SEED0 ?? 0) })))), out = []; let next = 0;
  await new Promise((done, bad) => { for (let k = 0; k < +(process.env.THREADS ?? 10); k++) { const wk = new Worker(at("compare.mjs"), { execArgv: ["--no-warnings"] }); wk.on("error", bad); wk.on("message", (m) => { if (m !== "ready" && out.push(m) === jobs.length) done(); if (next < jobs.length) wk.postMessage(jobs[next++]); }); } });
  const mean = (a) => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0, pc = (x) => Math.round(100 * x) + "%", med = (a) => a.length ? a.sort((x, y) => x - y)[a.length >> 1] : 0;
  for (const name of names) { const b = out.filter((o) => o.name === name), d = b.filter((o) => o.drain), L = b.flatMap((o) => o.lain), T = L.filter((l) => l.taken);
    console.log(`${name.padEnd(21)} drain ${pc(d.length / b.length).padStart(4)} len ${Math.round(med(b.map((o) => o.ticks)) / 24)}s | out of sight ${pc(mean(b.map((o) => o.unseen)))} (drained battles ${pc(mean(d.map((o) => o.unseen)))}) | taken ${mean(b.map((o) => o.lain.filter((l) => l.taken).length)).toFixed(1)}/battle, ${pc(T.length / (L.length || 1))} of those lain, after ${(med(T.map((l) => l.taken - l.at)) / 24).toFixed(0)}s, by nearer ${pc(mean(T.map((l) => +l.near)))}, taker won ${pc(mean(T.map((l) => l.wonBy)))}, in the centre ${pc(mean(T.map((l) => +(l.x === arenas[name].width / 2 && l.y === arenas[name].height / 2))))} (taker won ${pc(mean(T.filter((l) => l.x === arenas[name].width / 2 && l.y === arenas[name].height / 2).map((l) => l.wonBy)))}), mined ${pc(mean(T.map((l) => +l.mined)))} | ${sets.map((s) => { const q = b.filter((o) => o.set === s); return s.length > 2 ? s + " " + [...s].map((_, i) => q.reduce((a, o) => a + o.won[i], 0).toFixed(0)).join("-") : `${s} ${pc(mean(q.map((o) => o.won[0])))} d${pc(mean(q.map((o) => +o.drain)))}`; }).join("  ")}`); }
  process.exit(0);
}
