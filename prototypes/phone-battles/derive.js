// PROTOTYPE. Commentary, logs and statistics, copied from ../playground-look/main.js.
export function derive(r, more) {
  r.log = more.log; r.budget = more.budget; r.lastTick = r.last; const C = (r.comm = []), n = r.names, how = { gun: "its gun", missile: "a missile", mine: "a mine", ramming: "ramming" };
  r.stat = n.map((_, i) => { const s = more.stats[i], hits = r.ev.filter((e) => e.k === "hit"), by = (w) => hits.filter((e) => e.by === i && e.r !== i && e.w === w), sum = (l) => Math.round(l.reduce((a, e) => a + e.d, 0)), stops = r.ev.filter((e) => e.k === "stop" && e.r === i); return { dealt: Math.round(s.damageDealt), taken: Math.round(s.damageTaken), kills: s.kills, survived: s.ticksSurvived, rows: [["Gun", s.gun.fired, by("gun").length, sum(by("gun"))], ["Missiles", s.missile.fired, by("missile").length, sum(by("missile"))], ["Mines", r.mines.filter((m) => m.by === i).length, by("mine").length, sum(by("mine"))], ["Charges", r.robots.filter((f, t) => t && f[i][7] > 0 && r.robots[t - 1][i][7] === 0).length, by("ramming").length, sum(by("ramming"))]], stops: stops.length, stopped: sum(stops), self: sum(hits.filter((e) => e.r === i && e.by === i)), took: 0 }; });
  const lastHit = {}, below = n.map(() => 0);
  for (let t = 0; t <= r.last; t++) {
    for (const e of r.at[t]) {
      if (e.k === "hit") { lastHit[e.r] = e; const d = `(-${Math.round(e.d)})`; if (e.w === "ramming" && e.r !== e.by) C.push([t, e.by, `${n[e.by]} rams ${n[e.r]} ${d}`]); if (e.w === "missile" || e.w === "mine") C.push([t, e.by, e.r === e.by ? `${n[e.r]} is caught by its own ${e.w} ${d}` : `${n[e.by]}'s ${e.w} hits ${n[e.r]} ${d}`]); const hp = r.robots[t][e.r][4], b = hp < 30 ? 2 : hp < 60 ? 1 : 0; if (b > below[e.r] && hp > 0) C.push([t, e.r, `${n[e.r]} is ${b === 2 ? "badly " : ""}damaged`]); below[e.r] = Math.max(b, below[e.r]); }
      if (e.k === "stop" && e.w === "missile") C.push([t, e.r, `${n[e.r]}'s shield stops ${n[e.by]}'s missile`]);
      if (e.k === "dead") { const l = lastHit[e.r]; C.push([t, e.r, l && l.by !== e.r ? `${n[l.by]} destroys ${n[e.r]} with ${how[l.w]}` : `${n[e.r]} destroys itself`]); }
    }
    for (const s of r.stores) if (Math.ceil(s.t1) === t && t < r.last) { let best = null, d = 60; r.robots[t].forEach((q, i) => { const o = Math.hypot(q[0] - s.x, q[1] - s.y); if (o < d && q[4] > 0) { d = o; best = i; } }); if (best !== null) { C.push([t, best, s.kind ? `${n[best]} picks up ammunition` : `${n[best]} repairs its health`]); r.stat[best].took++; } }
  }
  const w = r.ranking.find((x) => x.place === 1).robot; C.push([r.last, w, `${n[w]} is the last robot standing`]); r.wonBy = w;
}
