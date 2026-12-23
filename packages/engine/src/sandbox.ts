import RELEASE_SYNC from "@jitl/quickjs-wasmfile-release-sync";
import {
  newQuickJSWASMModuleFromVariant,
  newVariant,
  type QuickJSContext,
  type QuickJSHandle,
  type QuickJSRuntime,
  type QuickJSWASMModule,
} from "quickjs-emscripten-core";
import type { Findings } from "./radar.ts";
import type { Random } from "./random.ts";
import type { Ruleset } from "./ruleset.ts";

/**
 * The QuickJS build programs run in. It is part of the ruleset: another version may
 * count work differently, so it is pinned in package.json and recorded with every battle.
 */
export const QUICKJS_VERSION = "quickjs-emscripten 0.32.0 release-sync";

/** The loaded QuickJS WebAssembly module, shared by every robot's runtime. */
export interface Sandbox {
  readonly quickjsVersion: string;
  /** @internal */
  readonly module: QuickJSWASMModule;
}

export interface LoadSandboxOptions {
  /**
   * The bytes of the QuickJS WebAssembly file (`@jitl/quickjs-wasmfile-release-sync/wasm`).
   * Node finds the file itself; a browser bundle fetches it and passes it here.
   */
  wasmBinary?: ArrayBuffer;
}

export async function loadSandbox(options: LoadSandboxOptions = {}): Promise<Sandbox> {
  const variant = options.wasmBinary ? newVariant(RELEASE_SYNC, { wasmBinary: options.wasmBinary }) : RELEASE_SYNC;
  return { quickjsVersion: QUICKJS_VERSION, module: await newQuickJSWASMModuleFromVariant(variant) };
}

/** What every action answers. */
export interface Reply {
  ok: boolean;
  /** Why not, when `ok` is false; empty otherwise. */
  reason: "" | "bad-value" | "in-setup" | "reloading" | "no-ammo" | "already-scanned";
  /** True if a number beyond a limit was cut down to the limit. */
  clamped: boolean;
}

/** What a scan answers: a reply plus what it found. */
export interface ScanResult extends Reply, Findings {}

/** The answer to a scan that was not made: it found nothing. */
export function refusedScan(reason: Reply["reason"]): ScanResult {
  return { ok: false, reason, clamped: false, wallSeen: false, wallDistance: 0, robots: [], missiles: [] };
}

/** The readings a program is given, fixed for the length of a tick. */
export interface Readings {
  tick: number;
  x: number;
  y: number;
  heading: number;
  turretHeading: number;
  speed: number;
  health: number;
  gunAmmo: number;
  /** Ticks until the gun can fire again; 0 when it is loaded. */
  gunReload: number;
  missileAmmo: number;
  missileReload: number;
}

/** Something that happened to or because of a robot in the previous tick, as its program is told of it. */
export type ProgramEvent =
  | { type: "hit"; event: { weapon: string; damage: number; bearing: number } }
  | { type: "collide"; event: { with: "wall" | "boundary" | "robot"; bearing: number } }
  | { type: "shotLanded"; event: { weapon: string; target: string; damage: number } }
  | { type: "robotDestroyed"; event: { name: string } };

export type ActionName = "setSpeed" | "turnTo" | "turnBy" | "aimTo" | "aimBy";

/** What the battle provides to one robot's program. */
export interface ProgramHost {
  name: string;
  arenaWidth: number;
  arenaHeight: number;
  rules: Ruleset;
  /** This robot's own seeded source of randomness. */
  random: Random;
  /** The robot as it stands before the first tick. */
  start: Readings;
  /** Carries out an action. `value` is undefined unless the program passed a number. */
  act(action: ActionName, value: number | undefined): Reply;
  /** Asks to fire a weapon. `weapon` is undefined unless the program passed text. */
  fire(weapon: string | undefined): Reply;
  /** Makes a scan. Each argument is undefined unless the program passed a number. */
  scan(heading: number | undefined, width: number | undefined): ScanResult;
}

/** One robot's running program. */
export interface ProgramInstance {
  /**
   * Runs the program's turn for one tick: its handler for each event of the previous tick,
   * in order, then its tick handler, all on the one budget. Never throws, whatever the
   * program does. Returns false once the program has been shut down and its robot sits idle.
   */
  runTick(readings: Readings, events: ProgramEvent[]): boolean;
  dispose(): void;
}

/** Whether an error a program let escape is QuickJS refusing it memory. */
function ranOutOfMemory(ctx: QuickJSContext, error: QuickJSHandle): boolean {
  try {
    const message = ctx.getProp(error, "message").consume((m) => (ctx.typeof(m) === "string" ? ctx.getString(m) : ""));
    return message === "out of memory";
  } catch {
    // With no memory left, even reading the error can fail.
    return true;
  }
}

/** A quiet program's memory is measured every this many ticks: one second of battle time. */
const MEMORY_CHECK_INTERVAL = 30;

const ACTIONS: ActionName[] = ["setSpeed", "turnTo", "turnBy", "aimTo", "aimBy"];

// Reply codes passed from the host into the sandbox, where the reply record is built.
const REASONS: Reply["reason"][] = ["", "", "bad-value", "in-setup", "reloading", "no-ammo"];
const OK_CLAMPED = 1;
const IN_SETUP = 3;
const codeFor = (reply: Reply) => (reply.ok ? (reply.clamped ? OK_CLAMPED : 0) : REASONS.indexOf(reply.reason));

/**
 * Runs inside the sandbox before the program. It turns the few host functions into the
 * robot API, then drops every other way of reaching them: the program sees only the API.
 */
const PRELUDE = `(function (act, hostFire, hostScan, hostRandom, hostBudgetLeft, name, arenaWidth, arenaHeight, rulesJson) {
  "use strict";
  const REASONS = ${JSON.stringify(REASONS)};
  const reply = (code) => ({ ok: code < 2, reason: REASONS[code], clamped: code === 1 });
  const define = (key, value) =>
    Object.defineProperty(globalThis, key, { value, writable: false, enumerable: true, configurable: true });
  const freeze = Object.freeze;
  const { atan2, hypot, abs, PI } = Math;
  const parse = JSON.parse;
  const compass = (degrees) => { const h = degrees % 360; return h < 0 ? h + 360 : h; };
  const angleBetween = (from, to) => { const d = compass(to - from); return d > 180 ? d - 360 : d; };
  let tickHandler = null;
  const eventHandlers = { hit: null, collide: null, shotLanded: null, robotDestroyed: null };
  const handlerSetter = (apiName, set) =>
    define(apiName, (handler) => {
      if (typeof handler !== "function") throw new TypeError(apiName + " needs a function");
      set(handler);
    });
  // The robot as this tick's readings give it, for the helpers that measure from it.
  let self = null;

  ${ACTIONS.map((action, code) => `define("${action}", (value) => reply(act(${code}, value)));`).join("\n  ")}
  // What a scan found crosses from the game as text.
  define("fire", (weapon) => reply(hostFire(weapon)));
  define("scan", (heading, width) => parse(hostScan(heading, width)));
  define("random", () => hostRandom());
  define("budgetLeft", () => hostBudgetLeft());
  define("angleBetween", (from, to) => angleBetween(from, to));
  define("headingTo", (x, y) => compass(atan2(x - self.x, y - self.y) * 180 / PI));
  define("distanceTo", (x, y) => hypot(x - self.x, y - self.y));
  define("aimedAt", (heading, tolerance) => abs(angleBetween(self.turretHeading, heading)) <= tolerance);
  handlerSetter("onTick", (handler) => { tickHandler = handler; });
  handlerSetter("onHit", (handler) => { eventHandlers.hit = handler; });
  handlerSetter("onCollide", (handler) => { eventHandlers.collide = handler; });
  handlerSetter("onShotLanded", (handler) => { eventHandlers.shotLanded = handler; });
  handlerSetter("onRobotDestroyed", (handler) => { eventHandlers.robotDestroyed = handler; });
  define("rules", freeze(parse(rulesJson)));

  // Programs have no dates and no built-in random function.
  delete globalThis.Date;
  delete Math.random;

  return {
    read(tick, x, y, heading, speed, turretHeading, health, gunAmmo, gunReload, missileAmmo, missileReload) {
      const weapon = (ammo, reloadTicks) => freeze({ ammo, reloadTicks, ready: ammo > 0 && reloadTicks === 0 });
      self = freeze({
        name, x, y, heading, speed, turretHeading, health,
        gun: weapon(gunAmmo, gunReload),
        missile: weapon(missileAmmo, missileReload),
      });
      define("robot", self);
      define("battle", freeze({ tick, arenaWidth, arenaHeight }));
    },
    // The previous tick's events arrive as text, in the order they happened; then the tick handler runs.
    tick(events) {
      if (events !== "") {
        for (const { type, event } of parse(events)) {
          const handler = eventHandlers[type];
          if (handler !== null) handler(freeze(event));
        }
      }
      if (tickHandler !== null) tickHandler();
    },
  };
})`;

export function startProgram(sandbox: Sandbox, source: string, host: ProgramHost): ProgramInstance {
  const { rules } = host;
  let phase: "setup" | "tick" | "idle" = "setup";
  // The budget is a count of work, never time: QuickJS calls the interrupt handler once per
  // meter unit, and the turn is cut short when it has used more than its allowance.
  let used = 0;
  let allowance = rules.setupBudget;

  let runtime: QuickJSRuntime | undefined;
  let context: QuickJSContext | undefined;
  let read: QuickJSHandle | undefined;
  let tick: QuickJSHandle | undefined;

  const giveReadings = (ctx: QuickJSContext, r: Readings) => {
    const args = [r.tick, r.x, r.y, r.heading, r.speed, r.turretHeading, r.health, r.gunAmmo, r.gunReload, r.missileAmmo, r.missileReload].map((n) => ctx.newNumber(n));
    try {
      ctx.unwrapResult(ctx.callFunction(read!, ctx.undefined, ...args)).dispose();
    } finally {
      for (const arg of args) arg.dispose();
    }
  };

  /** Shuts the program down for good, giving its memory back at once. */
  const retire = () => {
    phase = "idle";
    try {
      read?.dispose();
      tick?.dispose();
      context?.dispose();
      runtime?.dispose();
    } catch {
      // A runtime that broke mid-battle may not shut down cleanly; there is nothing left to save.
    }
    read = tick = context = runtime = undefined;
  };

  /**
   * Whether the program holds more memory than the cap. QuickJS's own limit cannot be relied
   * on for this: in the stock build it counts allocations, not bytes, so the engine measures.
   */
  const overMemoryCap = (): boolean => {
    try {
      const usage = runtime!.computeMemoryUsage().consume((h) => context!.dump(h)) as { memory_used_size: number };
      return !(usage.memory_used_size <= rules.memoryCapBytes);
    } catch {
      return true;
    }
  };

  /** Runs a program's turn. Returns undefined if the sandbox itself failed and the robot must sit idle. */
  const attempt = <T>(run: (ctx: QuickJSContext) => T): T | undefined => {
    try {
      return run(context!);
    } catch {
      // The host side failed, not the program: the sandbox itself can no longer be trusted.
      return undefined;
    }
  };

  try {
    runtime = sandbox.module.newRuntime();
    runtime.setMemoryLimit(rules.memoryCapBytes);
    runtime.setMaxStackSize(rules.programStackBytes);
    runtime.setInterruptHandler(() => ++used > allowance);
    const ctx = (context = runtime.newContext());

    const numberIn = (value: QuickJSHandle) => (ctx.typeof(value) === "number" ? ctx.getNumber(value) : undefined);
    const hostAct = ctx.newFunction("act", (code, value) => {
      if (phase === "setup") return ctx.newNumber(IN_SETUP);
      const action = ACTIONS[ctx.getNumber(code)]!;
      const result = host.act(action, numberIn(value));
      return ctx.newNumber(codeFor(result));
    });
    const hostFire = ctx.newFunction("fire", (weapon) => {
      if (phase === "setup") return ctx.newNumber(IN_SETUP);
      return ctx.newNumber(codeFor(host.fire(ctx.typeof(weapon) === "string" ? ctx.getString(weapon) : undefined)));
    });
    const hostScan = ctx.newFunction("scan", (heading, width) =>
      ctx.newString(JSON.stringify(phase === "setup" ? refusedScan("in-setup") : host.scan(numberIn(heading), numberIn(width)))),
    );
    const hostRandom = ctx.newFunction("random", () => ctx.newNumber(host.random()));
    const hostBudgetLeft = ctx.newFunction("budgetLeft", () => ctx.newNumber(Math.max(0, allowance - used)));
    const args = [
      hostAct,
      hostFire,
      hostScan,
      hostRandom,
      hostBudgetLeft,
      ctx.newString(host.name),
      ctx.newNumber(host.arenaWidth),
      ctx.newNumber(host.arenaHeight),
      ctx.newString(JSON.stringify(rules)),
    ];
    try {
      const prelude = ctx.unwrapResult(ctx.evalCode(PRELUDE, "prelude.js"));
      const api = ctx.unwrapResult(ctx.callFunction(prelude, ctx.undefined, ...args));
      prelude.dispose();
      read = ctx.getProp(api, "read");
      tick = ctx.getProp(api, "tick");
      api.dispose();
    } finally {
      for (const arg of args) arg.dispose();
    }

    // Setup: the code outside the handlers runs once, before the first tick.
    used = 0;
    giveReadings(ctx, host.start);
    const setup = ctx.evalCode(source, "program.js");
    if (setup.error) {
      setup.error.dispose();
      retire();
    } else {
      setup.value.dispose();
      if (overMemoryCap()) retire();
      else phase = "tick";
    }
  } catch {
    retire();
  }

  return {
    runTick(readings, events) {
      if (phase !== "tick") return false;
      used = 0;
      allowance = rules.tickBudget;
      const outcome = attempt((ctx) => {
        giveReadings(ctx, readings);
        const told = ctx.newString(events.length > 0 ? JSON.stringify(events) : "");
        const turn = ctx.callFunction(tick!, ctx.undefined, told);
        told.dispose();
        if (!turn.error) {
          turn.value.dispose();
          return "finished";
        }
        // An overrun or a thrown error only ends the turn; being refused memory ends the robot's battle.
        const refusedMemory = ranOutOfMemory(ctx, turn.error);
        turn.error.dispose();
        return refusedMemory ? "out-of-memory" : "cut-short";
      });
      // Exceeding the memory cap ends the robot's battle. Measuring is too slow to do every tick,
      // so it is done after any turn that did real work or failed, and otherwise once a second.
      const suspect = outcome === "cut-short" || used > 0 || readings.tick % MEMORY_CHECK_INTERVAL === 0;
      if (outcome === undefined || outcome === "out-of-memory" || (suspect && overMemoryCap())) retire();
      return phase === "tick";
    },
    dispose: retire,
  };
}
