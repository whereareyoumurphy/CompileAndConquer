import { openField, readRecording, writeRecording, type BattleSetup, type Recording } from "@battle-arena/engine";
import { createBattleView } from "./battleView.ts";
import { download } from "./download.ts";
import { sampleRobots } from "./sampleRobots.ts";
// PROTOTYPE. One page of buttons that measures how the game behaves on a phone and sends each answer to the desktop.
const bar = document.getElementById("bar")!, H = 100_000;
const visit = Math.random().toString(36).slice(2, 7);
const send = async (step: string, data: Record<string, unknown> = {}) => { try { await fetch("/result", { method: "POST", body: JSON.stringify({ visit, step, ...data }) }); } catch { /* shown on the page anyway */ } };
const say = (text: string) => { bar.textContent = text; };
const section = (title: string, text: string) => { const s = document.createElement("section"), out = Object.assign(document.createElement("div"), { className: "out" }); s.append(Object.assign(document.createElement("h2"), { textContent: title }), Object.assign(document.createElement("p"), { textContent: text })); document.body.append(s); return { s, print: (t: string) => { out.textContent += t + "\n"; s.append(out); } }; };
const button = (s: HTMLElement, text: string, act: () => Promise<void>) => { const b = Object.assign(document.createElement("button"), { textContent: text }); b.onclick = async () => { b.disabled = true; try { await act(); } catch (e) { say("Failed: " + e); await send("failed: " + text, { error: String(e) }); } b.disabled = false; }; s.append(b); return b; };
/** What was under way is remembered, so that a page the phone threw away can say so when it comes back. */
const doing = (step: string | null) => { if (step) localStorage.setItem("doing", step); else localStorage.removeItem("doing"); };
const robots = (names: string[]) => names.map((n) => sampleRobots.find((r) => r.name === n)!);
const duel = robots(["Hunter", "Dodger"]), eight = robots(["Hunter", "Hunter", "Dodger", "Dodger", "Wall-hugger", "Wall-hugger", "Spinner", "Sitting Duck"]).map((r, i) => ({ ...r, name: `${r.name} ${i}` }));
const setup = (who: BattleSetup["robots"], minutes: number, seed = 1): BattleSetup => ({ arena: openField, robots: who, seed, timeLimit: minutes * 1800 });
const worker = () => new Worker(new URL("./phoneWorker.ts", import.meta.url), { type: "module" });
const compute = (s: BattleSetup, health?: number) => new Promise<{ recording: Recording; ms: number; loaded: number; total: number }>((done, bad) => { const w = worker(), t = performance.now(); w.onmessage = ({ data }) => { w.terminate(); if (data.error) bad(new Error(data.error)); else done({ ...data, total: performance.now() - t }); }; w.onerror = (e) => bad(new Error(e.message || "worker failed")); w.postMessage({ setup: s, health }); });
const secs = (ms: number) => (ms / 1000).toFixed(2) + "s";

const died = localStorage.getItem("doing");
await send("opened", { ua: navigator.userAgent, screen: `${screen.width}x${screen.height}`, view: `${innerWidth}x${innerHeight}`, pixelRatio: devicePixelRatio, cores: navigator.hardwareConcurrency, memoryGB: (navigator as { deviceMemory?: number }).deviceMemory, secure: isSecureContext, subtle: !!globalThis.crypto?.subtle, webgl2: !!document.createElement("canvas").getContext("webgl2"), wakeLock: "wakeLock" in navigator, standalone: matchMedia("(display-mode: standalone)").matches, restartedDuring: died });
doing(null);
say(died ? `The page was restarted during: ${died}. That is noted. Carry on with the next step.` : "Ready. Work down the page.");

{
  const { s, print } = section("1. Timings", "Tap, then leave the phone alone for a few minutes with this page open.");
  const canvas = document.createElement("canvas"); s.append(canvas);
  button(s, "Start the timings", async () => {
    let lock: { release(): Promise<void> } | undefined;
    try { lock = await (navigator as unknown as { wakeLock: { request(k: string): Promise<{ release(): Promise<void> }> } }).wakeLock.request("screen"); await send("wake lock", { ok: true }); } catch (e) { await send("wake lock", { ok: false, error: String(e) }); }
    let watch: Recording | undefined;
    for (const [name, who, minutes, health, runs] of [["one-on-one 3 min", duel, 3, H, 3], ["eight robots, normal health", eight, 3, undefined, 3], ["eight robots 3 min", eight, 3, H, 3], ["eight robots 10 min", eight, 10, H, 1]] as const) {
      for (let seed = 1; seed <= runs; seed++) {
        say(`Computing ${name} (${seed} of ${runs})…`); doing(`computing ${name}`); await send(`start ${name}`, { seed });
        const r = await compute(setup(who, minutes, seed), health), ticks = r.recording.result.ticks;
        if (health === undefined) watch ??= r.recording;
        print(`${name} #${seed}: ${secs(r.ms)}, ${ticks} ticks`); await send(name, { seed, computeMs: Math.round(r.ms), loadMs: Math.round(r.loaded), totalMs: Math.round(r.total), ticks });
      }
    }
    canvas.style.display = "block"; const view = createBattleView(canvas), last = watch!.frames.length - 1;
    for (const [speed, options] of [[1, {}], [8, { allScans: true, trails: true, grid: true }]] as const) {
      doing(`playback ${speed}x`); say(`Playing at ${speed}x for 10 seconds…`);
      const gaps: number[] = [], busy: number[] = []; let t0 = 0, prev = 0;
      await new Promise<void>((done) => { const frame = (now: number) => { t0 ||= now; if (prev) gaps.push(now - prev); prev = now; const b = performance.now(); view.draw(watch!, (((now - t0) / 1000) * 30 * speed) % last, options); busy.push(performance.now() - b); if (now - t0 < 10_000) requestAnimationFrame(frame); else done(); }; requestAnimationFrame(frame); });
      gaps.sort((a, b) => a - b); busy.sort((a, b) => a - b); const fps = 1000 / (gaps.reduce((a, b) => a + b, 0) / gaps.length), at = (a: number[], q: number) => +a[Math.floor((a.length - 1) * q)]!.toFixed(1);
      print(`playback ${speed}x: ${fps.toFixed(0)} frames a second`); await send(`playback ${speed}x`, { fps: +fps.toFixed(1), slowest5pcGapMs: at(gaps, 0.95), worstGapMs: at(gaps, 1), drawMedianMs: at(busy, 0.5), draw95Ms: at(busy, 0.95) });
    }
    canvas.style.display = "none";
    say("Trying the editor's converter…"); doing("converting a program"); await send("start converting");
    const t = performance.now(); let outcome: Record<string, unknown>;
    try { outcome = await Promise.race([(async () => { const { openProgram, examineProgram } = await import("./programLanguage.ts"); const loadMs = Math.round(performance.now() - t), model = openProgram(robots(["Hunter"])[0]!.program), x = await examineProgram(model); return { ok: x.converted !== null, problems: x.problems.length, loadMs, totalMs: Math.round(performance.now() - t) }; })(), new Promise<never>((_, no) => setTimeout(() => no(new Error("no answer in 90 seconds")), 90_000))]); } catch (e) { outcome = { ok: false, error: String(e) }; }
    print(`converter: ${JSON.stringify(outcome)}`); await send("converter", outcome);
    doing(null); await lock?.release(); say("Timings done. Go on to step 2.");
  });
}

for (const [n, title, text] of [[2, "Lock the screen", "Tap Start, lock the phone for about 30 seconds, unlock it, come back here and tap I'm back."], [3, "Change app", "Tap Start, open another app for about 2 minutes, come back here and tap I'm back."]] as const) {
  const { s, print } = section(`${n}. ${title}`, text); let stop: (() => Promise<void>) | undefined;
  button(s, "Start", async () => {
    const w = worker(), awake: number[] = [], heard: number[] = [], seen: [string, number][] = [], began = Date.now(); let battles = 0, error = "";
    w.onmessage = ({ data }) => { if (data.awake) { awake.push(data.awake); heard.push(Date.now()); } if (data.battle) battles++; if (data.error) error = data.error; }; w.onerror = (e) => { error = e.message || "worker failed"; };
    const see = () => seen.push([document.visibilityState, Date.now()]); document.addEventListener("visibilitychange", see);
    doing(title); await send(`start ${title}`); w.postMessage({ setup: setup(eight, 3), health: H, forever: true }); say(`Computing battles without stopping. ${text.split(", ").slice(1).join(", ")}`);
    stop = async () => {
      const back = awake.length; await new Promise((r) => setTimeout(r, 2000)); w.terminate(); document.removeEventListener("visibilitychange", see); doing(null);
      const gaps = awake.slice(1).map((t, i) => ({ s: +((t - awake[i]!) / 1000).toFixed(1), afterHidden: seen.length ? +((awake[i]! - seen[0]![1]) / 1000).toFixed(1) : null })).filter((g) => g.s > 1.5);
      const hidden = seen.reduce((sum, [state, t], i) => sum + (state === "hidden" ? (seen[i + 1]?.[1] ?? Date.now()) - t : 0), 0);
      const r = { hiddenSeconds: Math.round(hidden / 1000), stoppedGaps: gaps, stillRunning: awake.length > back, battles, error, totalSeconds: Math.round((Date.now() - began) / 1000) };
      print(JSON.stringify(r)); await send(title, r); say(`Step ${n} done.`);
    };
  });
  button(s, "I'm back", async () => { if (stop) { await stop(); stop = undefined; } else say("Tap Start first."); });
}

{
  const { s, print } = section("4. Files", "Save each file, then choose it again from wherever the phone put it.");
  const nonce = visit; let large = "";
  button(s, "Save the small .json file", async () => { download("battle-arena-small.json", JSON.stringify({ phoneTest: nonce }), "application/json"); await send("small file offered"); say("Did the phone save it? Now choose it below."); });
  button(s, "Save the large recording (about 33 MB)", async () => { say("Making it…"); doing("making the large recording"); const r = await compute(setup(eight, 10), H); large = writeRecording(r.recording); download("battle-arena-large.json", large, "application/json"); doing(null); await send("large file offered", { mb: +(large.length / 1e6).toFixed(1) }); say("Now choose it below."); });
  const pick = Object.assign(document.createElement("label"), { className: "pick", textContent: "Choose a file" }), input = Object.assign(document.createElement("input"), { type: "file", accept: ".json,application/json", hidden: true });
  input.onchange = async () => { const f = input.files?.[0]; if (!f) return; doing("reading a chosen file"); say("Reading…"); const t = performance.now(), text = await f.text(); let ok = false, detail = ""; if (text.length < 1000) ok = text.includes("phoneTest"); else { const r = readRecording(text) as { ok?: boolean; problem?: string }; ok = r.ok !== false; detail = r.problem ?? ""; } const o = { name: f.name, type: f.type, mb: +(f.size / 1e6).toFixed(2), ok, detail, ms: Math.round(performance.now() - t) }; doing(null); print(JSON.stringify(o)); await send("file chosen", o); say(ok ? "Read it." : "Could not read it."); input.value = ""; };
  pick.append(input); s.append(pick);
}
{
  const { s } = section("5. The real game", "Open it, set up two each of Hunter, Dodger and Wall-hugger plus a Spinner and a Sitting Duck, and run it. The frame rate shows in the corner. Notice what is hard to read, reach or tap.");
  s.append(Object.assign(document.createElement("a"), { href: "/index.html", textContent: "Open the game" }));
}
