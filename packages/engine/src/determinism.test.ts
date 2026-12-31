import { describe, expect, it } from "vitest";
import { battle } from "./testing.ts";

/**
 * Wanders: keeps its own state, draws on random, mixes turn-to, turn-by and reversing, aims at
 * whatever its sweeping radar finds and shoots at it, and reacts to being hit and to collisions.
 */
const wanderer = (quirk: number) => `
  let stops = 0;
  const history = [];
  let hurt = 0;
  onHit((hit) => { hurt += hit.damage; turnTo(hit.bearing + 90); log("hit", hit, hurt); });
  onCollide((bump) => { if (bump.with === "robot") fire("missile"); });
  onTick(() => {
    history.push(robot.x + robot.y);
    if (history.length > 20) history.shift();
    if (robot.speed === 0 && battle.tick % 7 === ${quirk % 7}) { stops++; turnBy(100 + ${quirk} * 17 + stops); }
    if (battle.tick % 150 === ${quirk * 10}) turnTo(history.reduce((a, b) => a + Math.sin(b), 0) * 360);
    if (random() < 0.01) turnBy(random() * 90 - 45);
    setSpeed(battle.tick % 400 < 330 ? 6 : -3);
    const seen = scan(battle.tick * (20 + ${quirk}), 45);
    if (seen.robots.length > 0) {
      aimTo(seen.robots[0].bearing + seen.robots[0].distance / 100);
      fire(seen.robots[0].distance < 150 + hurt ? "missile" : "gun");
    }
    else if (seen.wallSeen) aimBy(seen.wallDistance / 50);
  });`;

const wanderers = Array.from({ length: 8 }, (_, i) => wanderer(i));

describe("determinism", () => {
  it("gives identical recordings for the same battle run twice from the same seed", () => {
    const first = battle(wanderers, 4320, 20261223);
    const second = battle(wanderers, 4320, 20261223);
    expect(JSON.stringify(second)).toBe(JSON.stringify(first));
    const last = first.result.ticks;
    expect(first.frames).toHaveLength(last + 1);
    expect(last).toBeGreaterThan(600);

    // The battle is not a still life: robots travelled, and some met the boundary.
    const start = first.frames[0]!.robots;
    const end = first.frames[last]!.robots;
    expect(end.every((r, i) => r.x !== start[i]!.x && r.y !== start[i]!.y)).toBe(true);
    const touched = first.frames.some((f) =>
      f.robots.some((r) => r.x === 20 || r.x === 980 || r.y === 20 || r.y === 980),
    );
    expect(touched).toBe(true);
    // Radars found robots and turrets followed, so radar error is part of what was compared.
    expect(first.frames[1]!.happened.filter((h) => h.type === "scan")).toHaveLength(8);
    expect(end.filter((r) => r.turretHeading !== r.heading).length).toBeGreaterThan(4);
    // It was a fight: shots of both kinds were fired and landed, and robots were destroyed.
    const { statistics } = first.result;
    expect(statistics.reduce((n, s) => n + s.gun.hit, 0)).toBeGreaterThan(10);
    expect(statistics.reduce((n, s) => n + s.missile.fired, 0)).toBeGreaterThan(3);
    expect(statistics.reduce((n, s) => n + s.damageTaken, 0)).toBeGreaterThan(100);
    expect(first.frames.some((f) => f.happened.some((h) => h.type === "destroyed"))).toBe(true);
    // Logs and budget figures are part of the recording, so they were compared too.
    expect(first.private.reduce((n, p) => n + p!.log.length, 0)).toBeGreaterThan(20);
    expect(first.private.every((p) => p!.budgetUsed.length === last + 1)).toBe(true);
  }, 30_000);

  it("gives a different battle for a different seed", () => {
    expect(JSON.stringify(battle(wanderers, 100, 1).frames)).not.toBe(JSON.stringify(battle(wanderers, 100, 2).frames));
  });

  it("makes a recording that survives a trip through JSON unchanged", () => {
    const recording = battle(wanderers, 50, 9);
    expect(JSON.parse(JSON.stringify(recording))).toEqual(recording);
  });
});
