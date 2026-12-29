// PROTOTYPE. Everything to draw at a moment, worked out from the recording and the time alone, so jumping about gives the same picture as playing.
export const COLOURS = ["#5ad7ff", "#ff4fa0", "#fff06a", "#168a45", "#b388ff", "#ff9f1c", "#3d5afe", "#ffffff"];
export const AFTER = 130; // ticks of "and the winner is..." after the last one
export const rad = Math.PI / 180, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, p) => a + (b - a) * p, ease = (p) => { p = clamp(p); return p * p * (3 - 2 * p); };
export const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const turn = (a, b) => ((b - a + 540) % 360) - 180, hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const HOT = [1, 0.95, 0.8], ORANGE = [1, 0.55, 0.15], EMBER = [1, 0.3, 0.08];

export function prepare(rec) {
  rec.last = rec.robots.length - 1; rec.at = Array.from({ length: rec.last + 1 }, () => []); rec.deadAt = rec.names.map(() => Infinity);
  for (const e of rec.ev) { rec.at[e.t].push(e); if (e.k === "dead") rec.deadAt[e.r] = e.t; }
  // Where the action is, for the following camera: a point near the latest fight, smoothed over about three seconds either way.
  let f = [rec.arena.width / 2, rec.arena.height / 2, 300]; const raw = rec.robots.map((rs, t) => { const h = rec.at[t].find((e) => (e.k === "hit" || e.k === "stop") && e.by !== e.r); if (h) rec.pair = [h.r, h.by]; if (rec.pair) { const [a, b] = rec.pair.map((i) => rs[i]); f = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.hypot(a[0] - b[0], a[1] - b[1])]; } return f; });
  const smooth = (list, n) => { const sum = [[0, 0, 0]]; for (const p of list) sum.push(sum.at(-1).map((v, i) => v + p[i])); return list.map((_, t) => { const a = Math.max(0, t - n), b = Math.min(list.length, t + n + 1); return sum[b].map((v, i) => (v - sum[a][i]) / (b - a)); }); };
  rec.action = smooth(smooth(raw, 36), 24); rec.paths = rec.names.map((_, i) => smooth(rec.robots.map((r) => [r[i][0], r[i][1], 260]), 10));
  return rec;
}

export function winners(rec, ending) { const top = rec.ranking.filter((r) => r.place === 1).map((r) => r.robot); return ending === "shared" && top.length === 1 ? rec.ranking.slice(0, 2).map((r) => r.robot) : top; }

export function stateAt(rec, time, opt) {
  const t = clamp(time, 0, rec.last), k = Math.floor(t), p = t - k, A = rec.robots[k], B = rec.robots[Math.min(rec.last, k + 1)], after = Math.max(0, time - rec.last), won = winners(rec, opt.ending);
  const robots = A.map((a, i) => {
    const b = B[i]; let flash = 0, stopped = 0, stopB = 0; for (let q = k; q > k - 8 && q >= 0; q--) for (const e of rec.at[q]) if (e.r === i) { if (e.k === "hit") flash = Math.max(flash, 1 - (time - q) / 6); if (e.k === "stop") { stopped = Math.max(stopped, 1 - (time - q) / 8); stopB = e.b; } }
    // Shields are often up for only three ticks, too short to notice, so one that has dropped fades over eight more.
    let up = a[6] < 0 ? null : a[6] + (b[6] < 0 ? 0 : turn(a[6], b[6]) * p), glowing = 1; if (up === null && opt.linger) for (let q = k - 1; q >= 0 && q > k - 9; q--) if (rec.robots[q][i][6] >= 0) { up = rec.robots[q][i][6]; glowing = clamp(1 - (time - q - 1) / 8) * 0.8; break; }
    const dead = time >= rec.deadAt[i] && !(after && won.includes(i)); const hp = after && won.includes(i) ? Math.max(1, a[4]) : a[4];
    return { i, x: mix(a[0], b[0], p), y: mix(a[1], b[1], p), h: a[2] + turn(a[2], b[2]) * p, th: a[3] + turn(a[3], b[3]) * p, hp, en: mix(a[5], b[5], p), shield: up, glowing, charge: a[7] > 0, speed: Math.hypot(b[0] - a[0], b[1] - a[1]), ammo: a.slice(8), flash: clamp(flash), stopped: clamp(stopped), stopB, dead, wear: hp > 60 ? 0 : hp > 30 ? 1 : 2, won: won.includes(i) };
  });
  return { time, t, k, after, robots, won, mines: rec.mines.filter((m) => m.t0 <= t && t < m.t1), store: rec.stores.find((s) => s.t0 <= t && t < s.t1), drain: rec.drains && t >= rec.drains[0] && t <= rec.drains[1], missiles: rec.shots.filter((s) => s.w === 1 && s.t0 + 1 < time && time < s.t1).map((s) => along(s, time)) };
}
const along = (s, t) => ({ s, x: s.x0 + Math.sin(s.h * rad) * s.v * (t - s.t0), y: s.y0 + Math.cos(s.h * rad) * s.v * (t - s.t0), h: s.h });

/** Every glow, puff, ring and streak at a moment. x and y are arena units, z is height, a is strength. */
export function effectsAt(rec, S, opt) {
  const out = [], { time, k } = S, big = opt.size, glow = (x, y, z, s, c, a) => a > 0.01 && out.push({ k: 0, x, y, z, s, c, a }), puff = (x, y, z, s, g, a) => a > 0.01 && out.push({ k: 1, x, y, z, s, c: [g, g * 1.02, g * 1.1], a }), ring = (x, y, s, c, a) => a > 0.01 && out.push({ k: 2, x, y, z: 1.5, s, c, a }), streak = (x, y, z, h, len, w, c, a) => a > 0.01 && out.push({ k: 3, x, y, z, h, len, w, c, a });
  for (const s of rec.shots) {
    if (s.t0 > time || time > s.t1 + 44) continue; const age = time - s.t0, sx = Math.sin(s.h * rad), sy = Math.cos(s.h * rad), z = 24 * big;
    if (age < 3 && time < s.t1 + 3) { glow(s.x0 + sx * 34 * big, s.y0 + sy * 34 * big, z, (s.w ? 40 : 24) * big, HOT, 1 - age / 3); }
    if (s.w === 0) { if (time < s.t1 && age > 0.9) { const p = along(s, time); streak(p.x - sx * 14, p.y - sy * 14, z, s.h, 38, 7, ORANGE, 1); streak(p.x - sx * 10, p.y - sy * 10, z, s.h, 26, 3.4, HOT, 1); } if (!s.end && time >= s.t1 && time < s.t1 + 5) glow(s.x0 + sx * s.v * (s.t1 - s.t0), s.y0 + sy * s.v * (s.t1 - s.t0), 14, 16, ORANGE, 1 - (time - s.t1) / 5); continue; }
    if (time < s.t1) { const p = along(s, time); glow(p.x - sx * 11, p.y - sy * 11, z, 26, ORANGE, 0.95); glow(p.x - sx * 9, p.y - sy * 9, z, 12, HOT, 1); }
    for (let e = Math.ceil(Math.max(s.t0 + 3, time - 42)); e < Math.min(time, s.t1); e++) { const o = time - e, p = along(s, e), n = s.x0 + e * 7; puff(p.x - sx * 12 + (hash(n) - 0.5) * (4 + o * 0.25), p.y - sy * 12 + (hash(n + 1) - 0.5) * (4 + o * 0.25), z + o * 0.25, 6 + Math.min(12, o * 0.55), 0.62 + 0.25 * hash(n + 2), 0.62 * (1 - o / 42)); }
  }
  const spray = (x, y, z, n, life, age, reach, c, seed, toward) => { for (let j = 0; j < n; j++) { const h = toward === undefined ? hash(seed + j) * 360 : toward + (hash(seed + j) - 0.5) * 130, p = age / life, d = reach * (0.35 + 0.65 * hash(seed + j * 3.7)) * (1 - (1 - p) ** 2); streak(x + Math.sin(h * rad) * d, y + Math.cos(h * rad) * d, z + 10 * p - 14 * p * p, h, 13 * (1 - p) + 3, 2.6, c, 1 - p); } };
  const boom = (x, y, r, age, seed) => { if (age < 5) glow(x, y, 14, r * 3, HOT, 1 - age / 5); if (age < 15) { glow(x, y, 14, r * 2.3, ORANGE, 1 - age / 15); ring(x, y, r * ease(age / 7 + 0.15), ORANGE, 1 - age / 15); } if (age < 15) spray(x, y, 14, 12, 15, age, r * 1.3, HOT, seed); if (age < 42) for (let j = 0; j < 9; j++) { const h = hash(seed + j * 9) * 360 * rad, d = r * 0.6 * hash(seed + j * 5) * ease(age / 12 + 0.3), hot = clamp(1 - age / 10); puff(x + Math.sin(h) * d, y + Math.cos(h) * d, 10 + age * 0.7, r * (0.3 + 0.3 * ease(age / 20)), 0.34, 0.75 * (1 - age / 42)); if (hot) glow(x + Math.sin(h) * d, y + Math.cos(h) * d, 14, r * 0.9, EMBER, hot * 0.7); } };
  for (let q = Math.max(0, k - 44); q <= k; q++) for (const e of rec.at[q]) {
    const age = time - q, seed = q * 3.1 + (e.x ?? e.r * 77);
    if (e.k === "blast") boom(e.x, e.y, e.mine ? rec.rules.mineBlast : rec.rules.blast, age, seed);
    else if (e.k === "dead") { const [x, y] = rec.robots[q][e.r]; boom(x, y, 75, age * 0.8, seed); }
    else if (e.k === "hit" && age < 9) { const [x, y] = rec.robots[q][e.r], bx = x + Math.sin(e.b * rad) * 18 * big, by = y + Math.cos(e.b * rad) * 18 * big, ram = e.w === "ramming"; spray(bx, by, 22 * big, ram ? 16 : e.w === "gun" ? 6 : 4, 9, age, ram ? 60 : 30, HOT, seed, e.b); glow(bx, by, 22 * big, ram ? 90 : 34, ORANGE, 1 - age / 9); }
    else if (e.k === "stop" && age < 9) { const r = S.robots[e.r], d = 31 * big, c = rgb(COLOURS[e.r]); glow(r.x + Math.sin(e.b * rad) * d, r.y + Math.cos(e.b * rad) * d, 20 * big, 56, c, 1 - age / 9); glow(r.x + Math.sin(e.b * rad) * d, r.y + Math.cos(e.b * rad) * d, 20 * big, 22, HOT, 1 - age / 9); }
  }
  for (const s of rec.stores) if (time >= s.t1 && time < s.t1 + 20 && s.t1 <= rec.last) { const age = time - s.t1; ring(s.x, s.y, 20 + age * 2.5, [0.7, 1, 0.9], 1 - age / 20); spray(s.x, s.y, 16, 10, 20, age, 46, [0.7, 1, 0.9], s.t1); }
  for (const r of S.robots) {
    if (r.dead) { const o = time - rec.deadAt[r.i]; for (let e = Math.ceil(time / 6 - 7); e * 6 < time; e++) { const a = time - e * 6; if (e * 6 > rec.deadAt[r.i] && o < 260) puff(r.x + (hash(e) - 0.5) * 12, r.y + (hash(e + 9) - 0.5) * 12 + a * 0.2, 8 + a * 1.1, 7 + a * 0.3, 0.26, 0.5 * (1 - a / 42) * clamp((260 - o) / 80)); } continue; }
    const c = rgb(COLOURS[r.i]), bx = Math.sin(r.h * rad), by = Math.cos(r.h * rad), flick = 0.8 + 0.2 * Math.sin(time * 2.3 + r.i);
    for (const side of [-1, 1]) glow(r.x + (-bx * 17 + by * 7 * side) * big, r.y + (-by * 17 - bx * 7 * side) * big, 13 * big, (12 + r.speed * 1.6) * big * flick, [0.45, 0.8, 1], 0.85);
    if (r.charge) { for (const side of [-1, 1]) { streak(r.x + (-bx * 34 + by * 7 * side) * big, r.y + (-by * 34 - bx * 7 * side) * big, 13 * big, r.h, 46 * big * flick, 14 * big, ORANGE, 1); streak(r.x + (-bx * 27 + by * 7 * side) * big, r.y + (-by * 27 - bx * 7 * side) * big, 13 * big, r.h, 28 * big, 7 * big, HOT, 1); } for (let j = 0; j < 7; j++) { const off = (j - 3) * 9 * big, back = 20 + ((hash(j + 3) * 60 + time * 9) % 70); streak(r.x - bx * back + by * off, r.y - by * back - bx * off, 6 + j * 3, r.h, 40, 1.8, [1, 1, 1], 0.55); } }
    if (r.wear) for (let e = Math.ceil((time - 30) / (r.wear === 2 ? 1.6 : 4)); e * (r.wear === 2 ? 1.6 : 4) < time; e++) { const at = e * (r.wear === 2 ? 1.6 : 4); if (at < 0) continue; const q = rec.robots[Math.min(rec.last, Math.floor(at))][r.i], a = time - at; if (q[4] > (r.wear === 2 ? 30 : 60) || at > rec.last + 40) continue; puff(q[0] + (hash(e) - 0.5) * 12, q[1] + (hash(e + 5) - 0.5) * 12, (28 + a * 1.1) * big, (5 + a * 0.35) * big, r.wear === 2 ? 0.17 : 0.5, (r.wear === 2 ? 0.6 : 0.4) * (1 - a / 30)); }
    if (r.wear === 2) { glow(r.x, r.y, 26 * big, 30 * big * (0.7 + 0.3 * Math.sin(time * 1.7 + r.i * 2)), EMBER, 0.75); const b = Math.floor(time / 9), a = time - b * 9; if (hash(b + r.i * 13) > 0.45 && a < 6) spray(r.x, r.y, 26 * big, 5, 6, a, 24, HOT, b + r.i); }
  }
  for (const m of S.mines) if (time >= m.live && Math.sin(time * 0.5) > 0) glow(m.x, m.y, 6, 26, [1, 0.25, 0.2], 0.8);
  return out;
}
