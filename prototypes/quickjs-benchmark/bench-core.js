// PROTOTYPE - throwaway benchmark. Answers: is QuickJS in WebAssembly fast enough for
// eight robots over a 5400-tick battle, and what does one unit of its interrupt meter buy?
// The same file runs in Node and, bundled, in a browser Web Worker.

const ROBOTS = 8, TICKS = 5400;

// A representative program: scan, keep a short history, some trigonometry, a few actions, occasional log.
const PROGRAM = `
let target = null, lostFor = 0, look = 0, history = [];
function tick(t) {
  const seen = target ? scan(target.bearing, 10) : scan(look, 45);
  if (seen.robots.length > 0) { target = seen.robots[0]; lostFor = 0; }
  else if (target) { if (++lostFor > 5) target = null; }
  else look = (look + 45) % 360;

  history.push({ t: t, x: readX(), y: readY() });
  if (history.length > 20) history.shift();
  let sx = 0, sy = 0;
  for (const h of history) { sx += Math.sin(h.x * 0.01); sy += Math.cos(h.y * 0.01); }

  if (!target) { setSpeed(2); return; }
  const lead = target.bearing + Math.atan2(sx, sy) * 0.01;
  turnTo(lead); aimTo(lead);
  setSpeed(target.distance > 200 ? 6 : 0);
  if (Math.abs(angleBetween(turretHeading(), target.bearing)) < 2) {
    const reply = fire(target.distance > 100 ? "missile" : "gun");
    if (!reply.ok && reply.reason === "no-ammo") setSpeed(-3);
  }
  if (t % 30 === 0) log("chasing", target.name, target.distance);
}`;

// Variant B puts a thin layer inside the sandbox: the host returns text or a number,
// and this prelude turns it into the records the program sees.
const PRELUDE = `
const __R = ["", "reloading", "no-ammo", "already-scanned", "bad-value"];
const __reply = c => ({ ok: c === 0, reason: __R[c] || "", clamped: false });
function scan(h, w) { return JSON.parse(__scan(h, w)); }
function setSpeed(v) { return __reply(__act(0, v)); }
function turnTo(v) { return __reply(__act(1, v)); }
function aimTo(v) { return __reply(__act(2, v)); }
function fire(w) { return __reply(__act(3, w === "gun" ? 0 : 1)); }
`;

const fnv = (h, n) => Math.imul(h ^ (n | 0), 16777619) >>> 0;
const round = (n, d = 2) => Math.round(n * 10 ** d) / 10 ** d;

// Fake world: what a scan returns depends only on robot index and tick, so every run is identical.
function scanData(robot, tickNo) {
  const n = (tickNo + robot * 7) % 9 < 6 ? 1 + ((tickNo + robot) % 2) : 0, robots = [];
  for (let i = 0; i < n; i++) robots.push({ bearing: (tickNo * 3 + robot * 40 + i * 25) % 360, distance: 80 + ((tickNo * 5 + robot * 31 + i * 90) % 500), name: 'Robot ' + ((robot + i + 1) % ROBOTS) });
  return { ok: true, reason: '', clamped: false, wallSeen: tickNo % 4 === 0, wallDistance: 300, robots, missiles: [] };
}

function makeRobot(QuickJS, index, variant, state) {
  const runtime = QuickJS.newRuntime();
  runtime.setMemoryLimit(16 * 1024 * 1024);
  runtime.setMaxStackSize(512 * 1024);
  const ctx = runtime.newContext();
  const me = { runtime, ctx, index, interrupts: 0, hostCalls: 0, acts: 2166136261 >>> 0, fired: [], logs: 0 };
  runtime.setInterruptHandler(() => { me.interrupts++; me.fired.push(state.tick); return false; });
  const def = (name, fn) => ctx.newFunction(name, fn).consume(h => ctx.setProp(ctx.global, name, h));
  const num = (obj, key, v) => ctx.newNumber(v).consume(h => ctx.setProp(obj, key, h));
  const str = (obj, key, v) => ctx.newString(v).consume(h => ctx.setProp(obj, key, h));
  const reply = code => { const o = ctx.newObject(); ctx.setProp(o, 'ok', code === 0 ? ctx.true : ctx.false); str(o, 'reason', ''); ctx.setProp(o, 'clamped', ctx.false); return o; };

  def('readX', () => { me.hostCalls++; return ctx.newNumber(100 + (state.tick * 3 + index * 97) % 800); });
  def('readY', () => { me.hostCalls++; return ctx.newNumber(100 + (state.tick * 5 + index * 53) % 800); });
  def('turretHeading', () => { me.hostCalls++; return ctx.newNumber((state.tick * 12 + index * 45) % 360); });
  def('angleBetween', (a, b) => { me.hostCalls++; const d = (((ctx.getNumber(b) - ctx.getNumber(a)) % 360) + 360) % 360; return ctx.newNumber(d > 180 ? d - 360 : d); });
  def('log', (...args) => { me.hostCalls++; me.logs++; for (const a of args) ctx.dump(a); return ctx.undefined; });

  if (variant === 'handles') {
    // Variant A: the host builds every record field by field through handles.
    def('scan', (h, w) => { me.hostCalls++; ctx.getNumber(h); ctx.getNumber(w); const d = scanData(index, state.tick), o = ctx.newObject();
      ctx.setProp(o, 'ok', ctx.true); str(o, 'reason', ''); ctx.setProp(o, 'clamped', ctx.false); ctx.setProp(o, 'wallSeen', d.wallSeen ? ctx.true : ctx.false); num(o, 'wallDistance', d.wallDistance);
      const arr = ctx.newArray(); d.robots.forEach((r, i) => { const c = ctx.newObject(); num(c, 'bearing', r.bearing); num(c, 'distance', r.distance); str(c, 'name', r.name); ctx.setProp(arr, i, c); c.dispose(); });
      ctx.setProp(o, 'robots', arr); arr.dispose(); ctx.newArray().consume(m => ctx.setProp(o, 'missiles', m)); return o; });
    const act = k => v => { me.hostCalls++; me.acts = fnv(fnv(me.acts, k), Math.round(ctx.getNumber(v) * 1000)); return reply(0); };
    def('setSpeed', act(0)); def('turnTo', act(1)); def('aimTo', act(2));
    def('fire', w => { me.hostCalls++; me.acts = fnv(fnv(me.acts, 3), ctx.getString(w) === 'gun' ? 0 : 1000); return reply(state.tick % 10 === 0 ? 0 : 1); });
  } else {
    def('__scan', (h, w) => { me.hostCalls++; ctx.getNumber(h); ctx.getNumber(w); return ctx.newString(JSON.stringify(scanData(index, state.tick))); });
    def('__act', (k, v) => { me.hostCalls++; const kind = ctx.getNumber(k); me.acts = fnv(fnv(me.acts, kind), Math.round(ctx.getNumber(v) * 1000)); return ctx.newNumber(kind === 3 && state.tick % 10 !== 0 ? 1 : 0); });
    ctx.unwrapResult(ctx.evalCode(PRELUDE)).dispose();
  }
  ctx.unwrapResult(ctx.evalCode(PROGRAM)).dispose();
  me.tickFn = ctx.getProp(ctx.global, 'tick');
  return me;
}

function battle(QuickJS, now, variant) {
  const state = { tick: 0 }, t0 = now();
  const robots = []; for (let i = 0; i < ROBOTS; i++) robots.push(makeRobot(QuickJS, i, variant, state));
  const setupMs = now() - t0, t1 = now(); let errors = 0;
  for (let t = 1; t <= TICKS; t++) { state.tick = t;
    for (const r of robots) { const arg = r.ctx.newNumber(t), res = r.ctx.callFunction(r.tickFn, r.ctx.undefined, arg); arg.dispose(); if (res.error) { errors++; res.error.dispose(); } else res.value.dispose(); } }
  const runMs = now() - t1, runs = ROBOTS * TICKS;
  let fp = 2166136261 >>> 0; for (const r of robots) { fp = fnv(fp, r.acts); fp = fnv(fp, r.interrupts); for (const t of r.fired) fp = fnv(fp, t); }
  const mem = robots.map(r => r.runtime.computeMemoryUsage().consume(h => r.ctx.dump(h)).memory_used_size);
  const out = { variant, setupMs: round(setupMs), battleMs: round(runMs), microsecondsPerRun: round(runMs / runs * 1000, 1), runs, errors,
    hostCalls: robots.reduce((a, r) => a + r.hostCalls, 0), logEntries: robots.reduce((a, r) => a + r.logs, 0),
    interruptsPerRobot: robots.map(r => r.interrupts), runsPerInterrupt: round(runs / robots.reduce((a, r) => a + r.interrupts, 0), 1),
    firstInterruptTicksRobot0: robots[0].fired.slice(0, 6), fingerprint: fp.toString(16), memoryBytesPerRobot: [Math.min(...mem), Math.max(...mem)] };
  for (const r of robots) { r.tickFn.dispose(); r.ctx.dispose(); r.runtime.dispose(); }
  return out;
}

// How much work is one interrupt callback (10,000 checkpoints in the stock build)?
function calibrate(QuickJS, now) {
  const cases = { emptyLoop: 'for (let i = 0; i < N; i++) {}', mathLoop: 'let s = 0; for (let i = 0; i < N; i++) { s += Math.sin(i) * Math.cos(i); }',
    callLoop: 'function f(a) { return a + 1; } let s = 0; for (let i = 0; i < N; i++) { s = f(s); }', arrayLoop: 'const a = []; for (let i = 0; i < N; i++) { a.push(i); if (a.length > 50) a.shift(); }' };
  const out = {};
  for (const [name, body] of Object.entries(cases)) { const rt = QuickJS.newRuntime(), ctx = rt.newContext(); let n = 0; rt.setInterruptHandler(() => { n++; return false; });
    const N = 2000000, t0 = now(); ctx.unwrapResult(ctx.evalCode(`(function(){ const N = ${N}; ${body} })()`)).dispose(); const ms = now() - t0;
    out[name] = { iterations: N, interrupts: n, iterationsPerInterrupt: Math.round(N / n), msPerInterrupt: round(ms / n, 4) }; ctx.dispose(); rt.dispose(); }
  return out;
}

// Does a budget actually stop a runaway program, how long does it take, and does the robot survive it?
function overrun(QuickJS, now) {
  const out = {};
  for (const units of [1, 5, 20, 100]) { const rt = QuickJS.newRuntime(), ctx = rt.newContext(); let n = 0, limit = Infinity; rt.setInterruptHandler(() => ++n > limit);
    ctx.unwrapResult(ctx.evalCode('let kept = 0, caught = false; function tick() { kept++; try { while (true) {} } catch (e) { caught = true; } } function ok() { return kept * 10 + (caught ? 1 : 0); }')).dispose();
    const f = ctx.getProp(ctx.global, 'tick'), ok = ctx.getProp(ctx.global, 'ok'); const times = [];
    for (let i = 0; i < 5; i++) { n = 0; limit = units; const t0 = now(), r = ctx.callFunction(f, ctx.undefined); times.push(now() - t0); if (r.error) r.error.dispose(); else r.value.dispose(); }
    limit = Infinity; const after = ctx.unwrapResult(ctx.callFunction(ok, ctx.undefined)).consume(h => ctx.getNumber(h));
    out['budget' + units] = { msToStopMedian: round(times.sort((a, b) => a - b)[2], 3), contextUsableAfter: after === 50, programCouldCatchIt: after % 10 === 1 };
    f.dispose(); ok.dispose(); ctx.dispose(); rt.dispose(); }
  // memory cap
  { const rt = QuickJS.newRuntime(); rt.setMemoryLimit(4 * 1024 * 1024); const ctx = rt.newContext(); const r = ctx.evalCode('const a = []; while (true) a.push(new Array(1000).fill(1));');
    out.memoryCap = r.error ? { stopped: true, error: String(JSON.stringify(ctx.dump(r.error))).slice(0, 120) } : { stopped: false }; if (r.error) r.error.dispose(); else r.value.dispose(); ctx.dispose(); rt.dispose(); }
  return out;
}

export async function runBench(loadQuickJS, now, where) {
  const t0 = now(), QuickJS = await loadQuickJS(), loadMs = round(now() - t0);
  battle(QuickJS, now, 'prelude'); // warm-up, discarded
  const handles = [battle(QuickJS, now, 'handles'), battle(QuickJS, now, 'handles'), battle(QuickJS, now, 'handles')];
  const prelude = [battle(QuickJS, now, 'prelude'), battle(QuickJS, now, 'prelude'), battle(QuickJS, now, 'prelude')];
  const best = a => a.reduce((x, y) => (y.battleMs < x.battleMs ? y : x));
  return { where, robots: ROBOTS, ticks: TICKS, moduleLoadMs: loadMs,
    handles: { ...best(handles), battleMsAll: handles.map(b => b.battleMs), sameFingerprintEveryRun: handles.every(b => b.fingerprint === handles[0].fingerprint) },
    prelude: { ...best(prelude), battleMsAll: prelude.map(b => b.battleMs), sameFingerprintEveryRun: prelude.every(b => b.fingerprint === prelude[0].fingerprint) },
    calibrate: calibrate(QuickJS, now), overrun: overrun(QuickJS, now) };
}
