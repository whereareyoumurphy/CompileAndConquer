import RELEASE_SYNC from "@jitl/quickjs-wasmfile-release-sync";
import {
  newQuickJSWASMModuleFromVariant,
  newVariant,
  type QuickJSContext,
  type QuickJSHandle,
  type QuickJSRuntime,
  type QuickJSWASMModule,
} from "quickjs-emscripten-core";
import { createLog, type LogEntry } from "./log.ts";
import type { Findings } from "./radar.ts";
import type { Random } from "./random.ts";
import type { ReplenishmentKind } from "./replenishments.ts";
import { defaultRuleset, type Ruleset } from "./ruleset.ts";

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
  reason:
    | ""
    | "bad-value"
    | "in-setup"
    | "reloading"
    | "no-ammo"
    | "already-scanned"
    | "no-energy"
    | "shield-up"
    | "shield-waiting"
    | "charging"
    | "firing";
  /** True if a number beyond a limit was cut down to the limit. */
  clamped: boolean;
}

/** What a scan answers: a reply plus where it looked and what it found. */
export interface ScanResult extends Reply, Findings {
  /** The compass heading the radar turned to and looked along; for a scan that was refused, the one it was left pointing along. */
  heading: number;
}

/** The answer to a scan that was not made: it found nothing, and left the radar pointing along `heading`. */
export function refusedScan(reason: Reply["reason"], heading: number): ScanResult {
  return {
    ok: false,
    reason,
    clamped: false,
    heading,
    wallSeen: false,
    wallDistance: 0,
    robots: [],
    missiles: [],
    mines: [],
    replenishments: [],
  };
}

/** The readings a program is given, fixed for the length of a tick. */
export interface Readings {
  tick: number;
  x: number;
  y: number;
  heading: number;
  turretHeading: number;
  radarHeading: number;
  speed: number;
  health: number;
  gunAmmo: number;
  /** Ticks until the gun can fire again; 0 when it is loaded. */
  gunReload: number;
  missileAmmo: number;
  missileReload: number;
  mineAmmo: number;
  /** Ticks until another mine can be laid. */
  mineReload: number;
  energy: number;
  /** The compass heading the shield points along, or null while it is down. */
  shieldHeading: number | null;
  /** Ticks until the shield can be raised again; 0 when nothing but energy or a charge could keep it down. */
  shieldWait: number;
  /** Ticks left of the charge under way; 0 when there is none. */
  chargeTicks: number;
  /** Whether the drain is on. This is the battle's, not the robot's. */
  draining: boolean;
}

/** Something that happened to or because of a robot in the previous tick, as its program is told of it. */
export type ProgramEvent =
  | { type: "hit"; event: { weapon: string; damage: number; bearing: number } }
  | { type: "shieldHit"; event: { weapon: string; damage: number; bearing: number } }
  | { type: "collide"; event: { with: "wall" | "boundary" | "robot"; bearing: number } }
  | { type: "shotLanded"; event: { weapon: string; target: string; damage: number } }
  | { type: "replenished"; event: { kind: ReplenishmentKind } }
  | { type: "robotDestroyed"; event: { name: string } };

const ACTIONS = [
  "setSpeed",
  "turnTo",
  "turnBy",
  "aimTo",
  "aimBy",
  "raiseShield",
  "lowerShield",
  "charge",
  "layMine",
] as const;
export type ActionName = (typeof ACTIONS)[number];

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
  /** The budget the program's last turn used, or setup if it has had no turn: whole units, at most the allowance. */
  readonly budgetUsed: number;
  /** The robot's log so far: what the program wrote, and what the game noted. */
  readonly log: LogEntry[];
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

/** What a program let escape. */
interface Thrown {
  /** What it was, in words. */
  message: string;
  /** The line of the program named nearest the top of the error's stack, if any. */
  line: number | null;
  /** The column on that line, if any. */
  column: number | null;
}

/** The place in the program named nearest the top of an error's stack, if any. */
const placeIn = (stack: string | undefined): Pick<Thrown, "line" | "column"> => {
  const [, line, column] = /program\.js:(\d+)(?::(\d+))?/.exec(stack ?? "") ?? [];
  return { line: line ? Number(line) : null, column: column ? Number(column) : null };
};

function describeThrown(ctx: QuickJSContext, error: QuickJSHandle): Thrown {
  try {
    const text = (key: string) =>
      ctx.getProp(error, key).consume((h) => (ctx.typeof(h) === "string" ? ctx.getString(h) : undefined));
    if (ctx.typeof(error) === "object") {
      const name = text("name");
      const message = text("message");
      if (name !== undefined && message !== undefined)
        return { message: `${name}: ${message}`, ...placeIn(text("stack")) };
    }
    const thrown: unknown = ctx.dump(error);
    return {
      message: `Thrown: ${typeof thrown === "string" ? thrown : JSON.stringify(thrown)}`,
      line: null,
      column: null,
    };
  } catch {
    return { message: "An error that could not be read", line: null, column: null };
  }
}

type Reading = { as: "global" | "module" } | { problem: Thrown };

/** A module there is none of: a program made to import it is read, and then goes no further. */
const NOWHERE = "//nowhere";

/** Reads a program without running any of it: whether it is run as a script or a module, or why it cannot be read. */
function readProgram(context: QuickJSContext, source: string): Reading {
  const compiled = context.evalCode(source, "program.js", { compileOnly: true, type: "global" });
  if (!compiled.error) {
    compiled.value.dispose();
    return { as: "global" };
  }
  const problem = compiled.error.consume((error) => describeThrown(context, error));
  // A program that exports something is run as a module, and so is read as one.
  if (!MAY_BE_MODULE.test(source)) return { problem };
  // This build of QuickJS cannot be asked only to compile a module: it then answers with whatever was left in
  // its memory, and may break on it. Importing what is not there stops the module just before it would run. It
  // is asked for first, on the same line, to find a mistake where it is; then last, to find an import of the program's own.
  for (const text of [`import "${NOWHERE}"; ${source}`, `${source}\n;import "${NOWHERE}";`]) {
    const read = context.evalCode(text, "program.js", { type: "module" });
    if (!read.error) {
      read.value.dispose();
      continue;
    }
    const stopped = read.error.consume((error) => describeThrown(context, error));
    if (!stopped.message.includes(`'${NOWHERE}'`)) return { problem: stopped };
  }
  return { as: "module" };
}

const MAY_BE_MODULE = /\b(import|export)\b/;

/** What a program is told when things are inside each other too many times over for it to be read. */
export const NESTED_TOO_DEEPLY =
  "The program is nested too deeply. Have fewer brackets, blocks or conditions inside each other.";

/** What stops a program from being read with this much stack, or null if nothing does. */
function findProblem(sandbox: Sandbox, source: string, stackBytes: number): Thrown | null {
  const runtime = sandbox.module.newRuntime();
  try {
    // Without a limit the WebAssembly stack could overflow, which throws here: see ADR 0001.
    runtime.setMaxStackSize(stackBytes);
    const context = runtime.newContext();
    try {
      const reading = readProgram(context, source);
      return "problem" in reading ? reading.problem : null;
    } finally {
      context.dispose();
    }
  } finally {
    runtime.dispose();
  }
}

/**
 * Whether a program can be read at all, found without running any of it: null if it can,
 * otherwise what is wrong with it and the line. This is the last word on a syntax error, since
 * it is asked of the very thing that would run the program, with the stack it would have.
 */
export function findSyntaxError(sandbox: Sandbox, source: string): { message: string; line: number | null } | null {
  const { programStackBytes } = defaultRuleset;
  const problem = findProblem(sandbox, source, programStackBytes);
  if (!problem) return null;
  const { message, line, column } = problem;
  // An overflow while QuickJS looks ahead makes it blame something else. A mistake stays where it is
  // whatever the stack; what is blamed because of an overflow comes sooner with less of it. Only a
  // little less, enough for a few levels: a program that fits in one and not the other has any mistake put down to its nesting.
  const withLess = findProblem(sandbox, source, programStackBytes - 1024);
  const overflowed =
    message.endsWith(": stack overflow") ||
    withLess?.message !== message ||
    withLess.line !== line ||
    withLess.column !== column;
  return { message: overflowed ? NESTED_TOO_DEEPLY : message, line };
}

const IDLE = "The robot sits idle for the rest of the battle.";

/** A quiet program's memory is measured every this many ticks: a little over a second of battle time. */
const MEMORY_CHECK_INTERVAL = 30;

// Reply codes passed from the host into the sandbox, where the reply record is built.
const REASONS: Reply["reason"][] = [
  "",
  "",
  "bad-value",
  "in-setup",
  "reloading",
  "no-ammo",
  "no-energy",
  "shield-up",
  "shield-waiting",
  "charging",
  "firing",
];
const OK_CLAMPED = 1;
const IN_SETUP = 3;
const codeFor = (reply: Reply) => (reply.ok ? (reply.clamped ? OK_CLAMPED : 0) : REASONS.indexOf(reply.reason));

/**
 * Runs inside the sandbox before the program. It turns the few host functions into the
 * robot API, then drops every other way of reaching them: the program sees only the API.
 */
const PRELUDE = `(function (act, hostFire, hostScan, hostLog, hostRandom, hostBudgetLeft, name, arenaWidth, arenaHeight, rulesJson) {
  "use strict";
  const REASONS = ${JSON.stringify(REASONS)};
  const reply = (code) => ({ ok: code < 2, reason: REASONS[code], clamped: code === 1 });
  const define = (key, value) =>
    Object.defineProperty(globalThis, key, { value, writable: false, enumerable: true, configurable: true });
  const freeze = Object.freeze;
  const { atan2, sin, cos, hypot, abs, PI } = Math;
  const parse = JSON.parse;
  const stringify = JSON.stringify;
  const ProgramError = Error;
  const ProgramString = String;
  // The line of the program that called into the API: the nearest line of program.js on the stack.
  const callingLine = () => {
    const found = /program\\.js:(\\d+)/.exec(ProgramString(new ProgramError().stack));
    return found === null ? 0 : Number(found[1]);
  };
  const compass = (degrees) => { const h = degrees % 360; return h < 0 ? h + 360 : h; };
  const angleBetween = (from, to) => { const d = compass(to - from); return d > 180 ? d - 360 : d; };
  let tickHandler = null;
  const eventHandlers = { hit: null, shieldHit: null, collide: null, shotLanded: null, replenished: null, robotDestroyed: null };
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
  // Logged values cross to the game as text, and are kept there as data.
  // What cannot be kept as data is logged as text saying what it was.
  const plain = (key, value) => {
    const type = typeof value;
    if (type === "undefined" || type === "symbol" || (type === "number" && value !== value) || value === Infinity || value === -Infinity) return ProgramString(value);
    if (type === "bigint") return ProgramString(value) + "n";
    if (type === "function") return "[function]";
    return value;
  };
  const written = (value) => {
    try { return stringify(value, plain); } catch { return '"[cannot be logged]"'; }
  };
  define("log", (...values) => { hostLog(callingLine(), "[" + values.map(written).join(",") + "]"); });
  define("random", () => hostRandom());
  define("budgetLeft", () => hostBudgetLeft());
  define("angleBetween", (from, to) => angleBetween(from, to));
  define("headingTo", (x, y) => compass(atan2(x - self.x, y - self.y) * 180 / PI));
  define("distanceTo", (x, y) => hypot(x - self.x, y - self.y));
  define("pointAt", (bearing, distance) => {
    const radians = bearing * PI / 180;
    return { x: self.x + sin(radians) * distance, y: self.y + cos(radians) * distance };
  });
  define("aimedAt", (heading, tolerance) => abs(angleBetween(self.turretHeading, heading)) <= tolerance);
  handlerSetter("onTick", (handler) => { tickHandler = handler; });
  handlerSetter("onHit", (handler) => { eventHandlers.hit = handler; });
  handlerSetter("onShieldHit", (handler) => { eventHandlers.shieldHit = handler; });
  handlerSetter("onCollide", (handler) => { eventHandlers.collide = handler; });
  handlerSetter("onShotLanded", (handler) => { eventHandlers.shotLanded = handler; });
  handlerSetter("onReplenished", (handler) => { eventHandlers.replenished = handler; });
  handlerSetter("onRobotDestroyed", (handler) => { eventHandlers.robotDestroyed = handler; });
  define("rules", freeze(parse(rulesJson)));

  // Programs have no dates and no built-in random function.
  delete globalThis.Date;
  delete Math.random;

  return {
    read(tick, x, y, heading, speed, turretHeading, radarHeading, health, gunAmmo, gunReload, missileAmmo, missileReload, mineAmmo, mineReload, energy, shieldHeading, waitTicks, chargeTicks, draining) {
      const weapon = (ammo, reloadTicks) => freeze({ ammo, reloadTicks, ready: ammo > 0 && reloadTicks === 0 });
      self = freeze({
        name, x, y, heading, speed, turretHeading, radarHeading, health,
        gun: weapon(gunAmmo, gunReload),
        missile: weapon(missileAmmo, missileReload),
        mine: weapon(mineAmmo, mineReload),
        energy,
        // No heading at all crosses from the game as a negative one.
        shield: freeze({ up: shieldHeading >= 0, heading: shieldHeading >= 0 ? shieldHeading : 0, waitTicks }),
        chargeTicks,
      });
      define("robot", self);
      define("battle", freeze({ tick, arenaWidth, arenaHeight, draining: draining === 1 }));
    },
    // The previous tick's events arrive as text, in the order they are to be told; then the tick handler runs.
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

/**
 * Starts one robot's program. `source` is the JavaScript to run; `lines`, for a program that
 * was converted to it, gives the line of the program as written for each line of `source`.
 */
export function startProgram(
  sandbox: Sandbox,
  source: string,
  host: ProgramHost,
  lines?: readonly (number | null)[],
): ProgramInstance {
  const { rules } = host;
  let phase: "setup" | "tick" | "idle" = "setup";
  // The budget is a count of work, never time: QuickJS calls the interrupt handler once per
  // meter unit, and the turn is cut short when it has used more than its allowance.
  let used = 0;
  let allowance = rules.setupBudget;
  /**
   * Whether the program was stopped in the middle of its turn for going over the memory cap. However the turn
   * then ends, that shuts the program down: an async function, for one, takes the stop for an error of its own.
   */
  let hoarded = false;
  const log = createLog(rules, lines);
  /** The tick whose turn is running; 0 during setup. */
  let now = 0;

  let runtime: QuickJSRuntime | undefined;
  let context: QuickJSContext | undefined;
  let read: QuickJSHandle | undefined;
  let tick: QuickJSHandle | undefined;

  const giveReadings = (ctx: QuickJSContext, r: Readings) => {
    const args = [
      r.tick,
      r.x,
      r.y,
      r.heading,
      r.speed,
      r.turretHeading,
      r.radarHeading,
      r.health,
      r.gunAmmo,
      r.gunReload,
      r.missileAmmo,
      r.missileReload,
      r.mineAmmo,
      r.mineReload,
      r.energy,
      r.shieldHeading ?? -1,
      r.shieldWait,
      r.chargeTicks,
      r.draining ? 1 : 0,
    ].map((n) => ctx.newNumber(n));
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
   * on for this: in the stock build it counts allocations, not bytes, so the engine measures. It
   * may be asked in the middle of a turn, so it runs nothing of the program's and uses no budget.
   */
  const overMemoryCap = (): boolean => {
    try {
      const bytes = runtime!
        .computeMemoryUsage()
        .consume((usage) => context!.getProp(usage, "memory_used_size"))
        .consume((size) => context!.getNumber(size));
      return !(bytes <= rules.memoryCapBytes);
    } catch {
      return true;
    }
  };

  const noteMemoryCap = () =>
    log.note(
      now,
      "memory-cap",
      `The program went over the memory cap of ${rules.memoryCapBytes / (1024 * 1024)} MB. ${IDLE}`,
    );

  let leftWaitingNoted = false;
  /**
   * Notes, once a battle, that the program left work queued to run later. QuickJS queues what
   * follows an `await` and what a promise's `then` is given, and the engine never runs the queue.
   */
  const noteLeftWaiting = () => {
    if (leftWaitingNoted || !runtime!.hasPendingJob()) return;
    leftWaitingNoted = true;
    log.note(
      now,
      "error",
      "The program left something to run later, as an `await` or a promise's `then` does. The game never comes back to it, so it will not run.",
    );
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
    const ctx = (context = runtime.newContext());
    // The first measurement sets up what measuring needs, which is better done before a program is under way.
    runtime.computeMemoryUsage().dispose();
    // A program that takes memory without end is stopped at the first unit that finds it over the cap. Left
    // until its turn is over, it could take a gigabyte in setup.
    runtime.setInterruptHandler(() => ++used > allowance || (hoarded ||= overMemoryCap()));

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
      ctx.newString(
        JSON.stringify(
          phase === "setup"
            ? refusedScan("in-setup", host.start.radarHeading)
            : host.scan(numberIn(heading), numberIn(width)),
        ),
      ),
    );
    const hostLog = ctx.newFunction("log", (line, values) => {
      const at = ctx.getNumber(line);
      log.write(now, Number.isInteger(at) && at > 0 ? at : null, ctx.getString(values));
    });
    const hostRandom = ctx.newFunction("random", () => ctx.newNumber(host.random()));
    const hostBudgetLeft = ctx.newFunction("budgetLeft", () => ctx.newNumber(Math.max(0, allowance - used)));
    const args = [
      hostAct,
      hostFire,
      hostScan,
      hostLog,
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
    // Left to itself, QuickJS takes a program for a module only if an import or export comes first in it.
    const reading = MAY_BE_MODULE.test(source) ? readProgram(ctx, source) : null;
    used = 0;
    const type = reading && "as" in reading ? reading.as : "global";
    const setup = ctx.evalCode(source, "program.js", { type });
    const overBudget = `Setup used up its budget of ${rules.setupBudget} units.`;
    if (setup.error) {
      const refusedMemory = ranOutOfMemory(ctx, setup.error);
      const { message, line } = describeThrown(ctx, setup.error);
      setup.error.dispose();
      // Asked last: reading the error can run the program's own code.
      if (refusedMemory || hoarded) noteMemoryCap();
      else if (used > allowance) log.note(0, "setup-failed", `${overBudget} ${IDLE}`, line);
      else log.note(0, "setup-failed", `Setup failed with ${message}. ${IDLE}`, line);
      retire();
    } else {
      // A module that awaits outside any function gives a promise. Nothing carries it on, so it never
      // finishes, and an error or an overrun in it is not reported either. What a script comes to may
      // be a promise of the program's own, which says nothing of its setup.
      const unfinished = type === "module" && ctx.getPromiseState(setup.value).type === "pending";
      setup.value.dispose();
      if (hoarded || overMemoryCap()) {
        noteMemoryCap();
        retire();
      } else if (unfinished) {
        const why =
          used > allowance
            ? overBudget
            : "Setup was left unfinished, as happens when a program uses `await` outside any function.";
        log.note(0, "setup-failed", `${why} ${IDLE}`);
        retire();
      } else {
        noteLeftWaiting();
        phase = "tick";
      }
    }
  } catch {
    log.note(0, "setup-failed", `The game could not start the program. ${IDLE}`);
    retire();
  }

  return {
    runTick(readings, events) {
      if (phase !== "tick") {
        // An idle robot's program does no work.
        used = 0;
        return false;
      }
      now = readings.tick;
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
        const { message, line } = describeThrown(ctx, turn.error);
        turn.error.dispose();
        if (refusedMemory || hoarded) return "out-of-memory";
        if (used > allowance)
          log.note(
            now,
            "overrun",
            `The program used up its budget of ${rules.tickBudget} units and its turn was cut short.`,
            line,
          );
        else log.note(now, "error", message, line);
        return "cut-short";
      });
      // Exceeding the memory cap ends the robot's battle. A turn is measured at each unit it uses. Measuring is
      // too slow to do after every turn as well, so it is done after one that did real work or failed, and
      // otherwise once a second.
      const suspect = outcome === "cut-short" || used > 0 || readings.tick % MEMORY_CHECK_INTERVAL === 0;
      if (hoarded || outcome === "out-of-memory") {
        noteMemoryCap();
        retire();
      } else if (outcome === undefined) {
        log.note(now, "error", `The game could not run the program any further. ${IDLE}`);
        retire();
      } else if (suspect && overMemoryCap()) {
        noteMemoryCap();
        retire();
      } else noteLeftWaiting();
      return phase === "tick";
    },
    get budgetUsed() {
      return Math.min(used, allowance);
    },
    log: log.entries,
    dispose: retire,
  };
}
