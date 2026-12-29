// PROTOTYPE. Fights battles with the rough version two engine and saves them small, for the look prototype.
//   node gen.mjs            Tries seeds on four threads and keeps the liveliest battle of each kind.
import { Worker, isMainThread, parentPort } from "node:worker_threads"; import { stripTypeScriptTypes } from "node:module"; import fs from "node:fs"; import { fileURLToPath } from "node:url";
const at = (f) => fileURLToPath(new URL(f, import.meta.url)), old = "../../apps/web/src/samples/", v2 = "../version-two-samples/";
const F = { K: ["Sitting Duck", old + "sittingDuck"], P: ["Spinner", old + "spinner"], W: ["Wall-hugger", old + "wallHugger"], D: ["Dodger", v2 + "dodger"], B: ["Bull", v2 + "bull"], G: ["Guard", v2 + "guard"], S: ["Scavenger", v2 + "scavenger"], H: ["Hunter", v2 + "hunter"] };
const FIVE = { Pillars: [[500, 500], [500, 200], [500, 800], [200, 500], [800, 500]], "Open field": [[500, 500], [250, 250], [750, 250], [250, 750], [750, 750]], Divide: [[600, 400], [200, 200], [200, 600], [1000, 200], [1000, 600]] };
const KINDS = { eight: ["Eight robots, Pillars", "HGBSDWPK", 1], duel: ["One-on-one, Open field", "GH", 0], four: ["Four robots, Divide", "BSGH", 2] };
if (!isMainThread) {
  globalThis.VARIANT = "slide";
  const { loadSandbox, runBattle, systemArenas, distanceToObstacle } = await import("../../packages/engine/src/index.ts"); const sb = await loadSandbox();
  const load = (k) => { const p = fs.readFileSync(at(F[k][1] + ".ts"), "utf8"), j = stripTypeScriptTypes(p); return { name: F[k][0], program: p, converted: { javascript: j, lines: j.split("\n").map((_, n) => n + 1) } }; };
  const r1 = (n) => Math.round(n * 10) / 10, rad = Math.PI / 180;
  parentPort.on("message", ({ kind, seed }) => {
    const [title, set, a] = KINDS[kind], arena = systemArenas[a], rec = runBattle({ arena, robots: [...set].map(load), seed, timeLimit: 4320 }, sb), rules = rec.header.ruleset, fr = rec.frames, last = fr.length - 1;
    // Shots as lifetimes: from where and when to where and when, so a position or a smoke trail is plain arithmetic.
    const shots = [], live = new Map(), mines = [], laid = new Map(), stores = [], ev = [], scans = []; let store = null, drains = [];
    fr.forEach((f, k) => {
      const now = new Set();
      for (const p of f.projectiles) { now.add(p.id); if (!live.has(p.id)) { const v = p.weapon === "gun" ? rules.gunSpeed : rules.missileSpeed; live.set(p.id, { w: p.weapon === "gun" ? 0 : 1, by: p.owner, h: r1(p.heading), t0: k - 1, x0: p.x - Math.sin(p.heading * rad) * v, y0: p.y - Math.cos(p.heading * rad) * v, v }); } }
      for (const [id, s] of live) if (!now.has(id)) {
        const n = k - 1 - s.t0, x = s.x0 + Math.sin(s.h * rad) * s.v * n, y = s.y0 + Math.cos(s.h * rad) * s.v * n, hit = f.happened.find((h) => ["hit", "stopped", "blast"].includes(h.type) && h.projectile === id);
        const d = Math.min(s.v, hit ? Math.hypot(hit.x - x, hit.y - y) : distanceToObstacle(arena, { x, y }, s.h));
        shots.push({ ...s, x0: r1(s.x0), y0: r1(s.y0), t1: Math.round((k - 1 + d / s.v) * 100) / 100, end: hit ? (hit.type === "stopped" ? 2 : 1) : 0 }); live.delete(id);
      }
      const mk = (m) => m.owner + ":" + m.x + ":" + m.y, here = new Set(f.mines.map(mk));
      for (const m of f.mines) if (!laid.has(mk(m))) { const o = { by: m.owner, x: r1(m.x), y: r1(m.y), t0: k, live: m.liveAt, t1: last + 999 }; laid.set(mk(m), o); mines.push(o); }
      for (const [key, o] of laid) if (o.t1 > last && !here.has(key)) o.t1 = k;
      if (f.store && !store) stores.push(store = { x: f.store.x, y: f.store.y, kind: f.store.kind === "repair" ? 0 : 1, t0: k, t1: last + 999 }); if (!f.store && store) { store.t1 = k; store = null; }
      if (f.draining) drains.push(k);
      const sc = Array(set.length).fill(0);
      for (const h of f.happened) {
        if (h.type === "scan") sc[h.robot] = [r1(h.heading), r1(h.width)];
        else if (h.type === "hit" && h.damage) ev.push({ t: k, k: "hit", r: h.robot, by: h.by, w: h.weapon, d: r1(h.damage), b: r1(h.bearing), x: r1(h.x), y: r1(h.y) });
        else if (h.type === "stopped") ev.push({ t: k, k: "stop", r: h.robot, by: h.by, w: h.weapon, d: r1(h.damage), b: r1(h.bearing) });
        else if (h.type === "blast") ev.push({ t: k, k: "blast", x: r1(h.x), y: r1(h.y), mine: h.projectile === 0 });
        else if (h.type === "destroyed") ev.push({ t: k, k: "dead", r: h.robot });
      }
      scans.push(sc);
    });
    for (const s of live.values()) shots.push({ ...s, x0: r1(s.x0), y0: r1(s.y0), t1: last, end: 0 });
    // Per tick and robot: x, y, heading, turret, health, energy, shield heading or -1, charge ticks left, gun, missiles, mines.
    const robots = fr.map((f) => f.robots.map((r) => [r1(r.x), r1(r.y), r1(r.heading), r1(r.turretHeading), Math.round(r.health), Math.round(r.energy), r.shieldUp ? r1(r.shieldHeading) : -1, r.chargeTicks, r.gunAmmo, r.missileAmmo, r.mineAmmo]));
    const n = (k, w) => ev.filter((e) => e.k === k && (!w || e.w === w)).length, took = stores.filter((s) => s.t1 < last).length, charges = robots.reduce((c, f, i) => c + (i ? f.filter((r, j) => r[7] > 0 && robots[i - 1][j][7] === 0).length : 0), 0);
    const standing = rec.result.ended === "last-robot-standing", secs = last / 24;
    // Lively means every mechanic is on show, a robot is left standing, and it is neither over at once nor dragging.
    const score = Math.min(8, n("stop")) + 6 * Math.min(2, n("hit", "ramming")) + 5 * Math.min(3, n("hit", "mine")) + 4 * Math.min(3, took) + 2 * Math.min(4, charges) + (standing ? 15 : 0) - (drains.length ? 5 : 0) - Math.max(0, secs - 90) / 3 - Math.max(0, 25 - secs);
    parentPort.postMessage({ kind, seed, score, note: `${Math.round(secs)}s stop ${n("stop")} ram ${n("hit", "ramming")} mine ${n("hit", "mine")} took ${took} charge ${charges} drain ${drains.length}`, out: { title, seed, arena: { ...arena, spots: FIVE[arena.name] }, names: [...set].map((k) => F[k][0]), rules: { r: rules.robotRadius, blast: rules.blastRadius, mineBlast: rules.mineBlastRadius, radar: rules.radarRange, health: rules.startHealth, energy: rules.startEnergy }, robots, scans, shots, mines, stores, drains: drains.length ? [drains[0], drains.at(-1)] : null, ev, ended: rec.result.ended, ranking: rec.result.ranking, dealt: rec.result.statistics.map((s) => Math.round(s.damageDealt)) } });
  }); parentPort.postMessage(null);
} else {
  const jobs = Object.keys(KINDS).flatMap((kind) => Array.from({ length: kind === "eight" ? 10 : 24 }, (_, i) => ({ kind, seed: i + 1 }))), total = jobs.length, best = {}; let done = 0;
  for (let i = 0; i < 4; i++) { const w = new Worker(at("gen.mjs"), { execArgv: ["--no-warnings"] }); w.on("error", (e) => { throw e; }); w.on("message", (m) => { if (m) { done++; if (!best[m.kind] || m.score > best[m.kind].score) best[m.kind] = m; } if (jobs.length) w.postMessage(jobs.shift()); if (done === total) { for (const b of Object.values(best)) { const text = JSON.stringify(b.out); fs.writeFileSync(at(`recordings/${b.kind}.json`), text); console.log(b.kind, "seed", b.seed, "score", b.score.toFixed(0), b.note, (text.length / 1e6).toFixed(2) + " MB"); } process.exit(0); } }); }
}
