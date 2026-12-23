import RELEASE_SYNC from "@jitl/quickjs-wasmfile-release-sync";
import {
  newQuickJSWASMModuleFromVariant,
  newVariant,
  type QuickJSContext,
  type QuickJSHandle,
  type QuickJSRuntime,
  type QuickJSWASMModule,
} from "quickjs-emscripten-core";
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
  reason: "" | "bad-value" | "in-setup";
  /** True if a number beyond a limit was cut down to the limit. */
  clamped: boolean;
}

/** The readings a program is given, fixed for the length of a tick. */
export interface Readings {
  tick: number;
  x: number;
  y: number;
  heading: number;
  speed: number;
}

export type ActionName = "setSpeed" | "turnTo" | "turnBy";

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
}

/** One robot's running program. */
export interface ProgramInstance {
  /**
   * Runs the program's turn for one tick. Never throws, whatever the program does.
   * Returns false once the program has been shut down and its robot sits idle.
   */
  runTick(readings: Readings): boolean;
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

const ACTIONS: ActionName[] = ["setSpeed", "turnTo", "turnBy"];

// Reply codes passed from the host into the sandbox, where the reply record is built.
const OK = 0;
const OK_CLAMPED = 1;
const BAD_VALUE = 2;
const IN_SETUP = 3;

/**
 * Runs inside the sandbox before the program. It turns the few host functions into the
 * robot API, then drops every other way of reaching them: the program sees only the API.
 */
const PRELUDE = `(function (act, hostRandom, hostBudgetLeft, name, arenaWidth, arenaHeight, rulesJson) {
  "use strict";
  const REASONS = ["", "", "bad-value", "in-setup"];
  const reply = (code) => ({ ok: code < 2, reason: REASONS[code], clamped: code === 1 });
  const define = (key, value) =>
    Object.defineProperty(globalThis, key, { value, writable: false, enumerable: true, configurable: true });
  const freeze = Object.freeze;
  let tickHandler = null;

  ${ACTIONS.map((action, code) => `define("${action}", (value) => reply(act(${code}, value)));`).join("\n  ")}
  define("random", () => hostRandom());
  define("budgetLeft", () => hostBudgetLeft());
  define("onTick", (handler) => {
    if (typeof handler !== "function") throw new TypeError("onTick needs a function");
    tickHandler = handler;
  });
  define("rules", freeze(JSON.parse(rulesJson)));

  // Programs have no dates and no built-in random function.
  delete globalThis.Date;
  delete Math.random;

  return {
    read(tick, x, y, heading, speed) {
      define("robot", freeze({ name, x, y, heading, speed }));
      define("battle", freeze({ tick, arenaWidth, arenaHeight }));
    },
    tick() {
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
    const args = [r.tick, r.x, r.y, r.heading, r.speed].map((n) => ctx.newNumber(n));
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

    const hostAct = ctx.newFunction("act", (code, value) => {
      if (phase === "setup") return ctx.newNumber(IN_SETUP);
      const action = ACTIONS[ctx.getNumber(code)]!;
      const result = host.act(action, ctx.typeof(value) === "number" ? ctx.getNumber(value) : undefined);
      return ctx.newNumber(!result.ok ? BAD_VALUE : result.clamped ? OK_CLAMPED : OK);
    });
    const hostRandom = ctx.newFunction("random", () => ctx.newNumber(host.random()));
    const hostBudgetLeft = ctx.newFunction("budgetLeft", () => ctx.newNumber(Math.max(0, allowance - used)));
    const args = [
      hostAct,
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
    runTick(readings) {
      if (phase !== "tick") return false;
      used = 0;
      allowance = rules.tickBudget;
      const outcome = attempt((ctx) => {
        giveReadings(ctx, readings);
        const turn = ctx.callFunction(tick!, ctx.undefined);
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
