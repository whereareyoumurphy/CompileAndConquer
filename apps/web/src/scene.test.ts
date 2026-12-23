import type { Recording } from "@battle-arena/engine";
import { defaultRuleset, openField } from "@battle-arena/engine";
import { describe, expect, it } from "vitest";
import { sceneAt } from "./scene.ts";

/** A hand-written recording of two robots over three ticks. */
const recording: Recording = {
  header: {
    formatVersion: 1,
    ruleset: defaultRuleset,
    quickjsVersion: "none: written by hand",
    arena: openField,
    seed: 1,
    timeLimit: 3,
    robots: [
      { name: "Alpha", x: 100, y: 100, heading: 90 },
      { name: "Beta", x: 500, y: 500, heading: 350 },
    ],
  },
  frames: [
    { tick: 0, robots: [{ x: 100, y: 100, heading: 90, speed: 0 }, { x: 500, y: 500, heading: 350, speed: 0 }] },
    { tick: 1, robots: [{ x: 104, y: 100, heading: 90, speed: 4 }, { x: 500, y: 500, heading: 356, speed: 0 }] },
    { tick: 2, robots: [{ x: 110, y: 102, heading: 96, speed: 6 }, { x: 500, y: 500, heading: 2, speed: 0 }] },
    { tick: 3, robots: [{ x: 116, y: 104, heading: 102, speed: 6 }, { x: 500, y: 500, heading: 8, speed: 0 }] },
  ],
};

describe("the scene at a moment of a recording", () => {
  it("is the recorded frame on a whole tick", () => {
    expect(sceneAt(recording, 2)).toEqual({
      arena: { width: 1000, height: 1000 },
      robotRadius: 20,
      robots: [
        { name: "Alpha", x: 110, y: 102, heading: 96 },
        { name: "Beta", x: 500, y: 500, heading: 2 },
      ],
    });
  });

  it("places robots part-way between two ticks", () => {
    const alpha = sceneAt(recording, 1.25).robots[0]!;
    expect(alpha).toEqual({ name: "Alpha", x: 105.5, y: 100.5, heading: 91.5 });
  });

  it("turns a robot through north the short way, not back round the compass", () => {
    // Beta goes from 356° to 2°: half-way is 359°, not 179°.
    expect(sceneAt(recording, 1.5).robots[1]!.heading).toBe(359);
    expect(sceneAt(recording, 1.75).robots[1]!.heading).toBe(0.5);
  });

  it("holds the first frame before the start and the last frame after the end", () => {
    expect(sceneAt(recording, -5)).toEqual(sceneAt(recording, 0));
    expect(sceneAt(recording, 99)).toEqual(sceneAt(recording, 3));
  });
});
