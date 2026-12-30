import { describe, expect, it } from "vitest";
import { divide, openField, type Arena } from "./arena.ts";
import { defaultRuleset } from "./ruleset.ts";
import { flyProjectiles, type Projectile } from "./weapons.ts";

let nextId = 1;
const shot = (weapon: "gun" | "missile", x: number, y: number, heading: number, owner = 0): Projectile => ({
  id: nextId++,
  weapon,
  owner,
  x,
  y,
  heading,
});
const robot = (x: number, y: number, health = 100) => ({ x, y, health });
/** One tick of flight. Robot 0, the owner of every shot unless a test says otherwise, stands well out of the way. */
const fly = (projectiles: Projectile[], robots = [robot(100, 900)], arena: Arena = openField) =>
  flyProjectiles(projectiles, robots, arena, defaultRuleset);

describe("a projectile in flight", () => {
  it("flies straight along its heading: a gun shot 20 units a tick, a missile 8", () => {
    const { flying, hits, blasts } = fly([
      shot("gun", 500, 500, 90),
      shot("missile", 500, 500, 0),
      shot("gun", 500, 500, 180),
    ]);
    expect(flying.map((p) => [p.weapon, Math.round(p.x * 1e6) / 1e6, Math.round(p.y * 1e6) / 1e6, p.heading])).toEqual([
      ["gun", 520, 500, 90],
      ["missile", 500, 508, 0],
      ["gun", 500, 480, 180],
    ]);
    expect(hits).toEqual([]);
    expect(blasts).toEqual([]);
  });

  it("is stopped by the boundary and by walls", () => {
    // A gun shot 15 short of the right boundary, and one 10 short of Divide's lower wall (its face is at x 590).
    expect(fly([shot("gun", 985, 500, 90)]).flying).toEqual([]);
    expect(fly([shot("gun", 580, 200, 90)], undefined, divide).flying).toEqual([]);
    expect(fly([shot("gun", 15, 500, 270), shot("gun", 500, 990, 0), shot("gun", 500, 5, 180)]).flying).toEqual([]);
    // Short of them it flies on, as it does through Divide's gap.
    expect(fly([shot("gun", 975, 500, 90)]).flying).toHaveLength(1);
    expect(fly([shot("gun", 565, 200, 90), shot("gun", 580, 400, 90)], undefined, divide).flying).toHaveLength(2);
    // A gun shot stopped this way does nothing more.
    expect(fly([shot("gun", 985, 500, 90)])).toEqual({ flying: [], hits: [], blasts: [] });
  });
});

describe("a gun shot", () => {
  it("hits a robot whose body lies on its path this tick, does 5 damage and is spent", () => {
    // Robot 1 at (530, 500): its edge is 10 ahead of the shot.
    const result = fly([shot("gun", 500, 500, 90)], [robot(100, 900), robot(530, 500)]);
    expect(result.flying).toEqual([]);
    expect(result.blasts).toEqual([]);
    expect(result.hits).toEqual([
      { projectile: expect.any(Number), weapon: "gun", owner: 0, robot: 1, damage: 5, bearing: 270, x: 510, y: 500 },
    ]);
  });

  it("says which way it came from: the compass heading back along its flight", () => {
    const from = (heading: number, x: number, y: number) =>
      fly([shot("gun", 500, 500, heading)], [robot(100, 900), robot(x, y)]).hits[0]!.bearing;
    expect(from(0, 500, 530)).toBe(180);
    expect(from(180, 500, 470)).toBe(0);
    expect(from(45, 520, 520)).toBe(225);
  });

  it("misses a robot it does not reach this tick, or passes beside", () => {
    // Edge 21 ahead: out of reach until next tick. Edge-on by a unit: 21 to the side of the path.
    expect(fly([shot("gun", 500, 500, 90)], [robot(100, 900), robot(541, 500)]).hits).toEqual([]);
    expect(fly([shot("gun", 500, 500, 90)], [robot(100, 900), robot(510, 521)])).toMatchObject({
      hits: [],
      flying: [{ x: 520 }],
    });
    // 19 to the side, it clips the body.
    expect(fly([shot("gun", 500, 500, 90)], [robot(100, 900), robot(510, 519)]).hits).toHaveLength(1);
    // A robot behind it is safe.
    expect(fly([shot("gun", 500, 500, 90)], [robot(100, 900), robot(470, 500)]).hits).toEqual([]);
  });

  it("hits the nearest robot on its path and no other", () => {
    const { hits } = fly([shot("gun", 500, 500, 0)], [robot(100, 900), robot(500, 538), robot(500, 525)]);
    expect(hits.map((h) => h.robot)).toEqual([2]);
  });

  it("is stopped by a wall before a robot behind it, and hits a robot standing before the wall", () => {
    // Divide's lower wall, x 590 to 610. One robot beyond it, one against its near face.
    expect(fly([shot("gun", 585, 200, 90)], [robot(100, 700), robot(632, 200)], divide)).toEqual({
      flying: [],
      hits: [],
      blasts: [],
    });
    expect(
      fly([shot("gun", 545, 200, 90)], [robot(100, 700), robot(570, 200)], divide).hits.map((h) => h.robot),
    ).toEqual([1]);
  });

  it("never hits the robot that fired it: it leaves from that robot's centre", () => {
    expect(fly([shot("gun", 500, 500, 90, 1)], [robot(100, 900), robot(500, 500)])).toMatchObject({
      hits: [],
      flying: [{ x: 520, y: 500 }],
    });
  });

  it("flies through where a destroyed robot was", () => {
    expect(fly([shot("gun", 500, 500, 90)], [robot(100, 900), robot(530, 500, 0)])).toMatchObject({
      hits: [],
      flying: [{ x: 520 }],
    });
  });

  it("passes through other projectiles", () => {
    const { flying } = fly([shot("gun", 500, 500, 90), shot("gun", 520, 500, 270), shot("missile", 510, 500, 0)]);
    expect(flying.map((p) => [Math.round(p.x), Math.round(p.y)])).toEqual([
      [520, 500],
      [500, 500],
      [510, 508],
    ]);
  });
});

describe("a missile", () => {
  /** The damage each robot takes, by its place in the list. */
  const damage = (hits: { robot: number; damage: number }[]) =>
    Object.fromEntries(hits.map((h) => [h.robot, h.damage]));

  it("explodes on a robot it hits, where it touched it, and does 25", () => {
    // Robot 1's edge is 5 ahead: the missile touches it at (505, 500).
    const result = fly([shot("missile", 500, 500, 90)], [robot(100, 900), robot(525, 500)]);
    expect(result.flying).toEqual([]);
    expect(result.blasts).toEqual([{ projectile: expect.any(Number), owner: 0, x: 505, y: 500 }]);
    expect(result.hits).toEqual([
      {
        projectile: expect.any(Number),
        weapon: "missile",
        owner: 0,
        robot: 1,
        damage: 25,
        bearing: 270,
        x: 505,
        y: 500,
      },
    ]);
  });

  it("explodes on a wall or the boundary, where it met it", () => {
    expect(fly([shot("missile", 995, 300, 90)]).blasts).toMatchObject([{ x: 1000, y: 300 }]);
    expect(fly([shot("missile", 300, 4, 180)]).blasts).toMatchObject([{ x: 300, y: 0 }]);
    expect(fly([shot("missile", 585, 200, 90)], undefined, divide).blasts).toMatchObject([{ x: 590, y: 200 }]);
    expect(fly([shot("missile", 585, 200, 90)], undefined, divide).flying).toEqual([]);
    // In open air it does not explode.
    expect(fly([shot("missile", 500, 500, 90)]).blasts).toEqual([]);
  });

  /** A robot whose edge is `gap` from a blast at (1000, 500), standing off to one side of the missile's path. */
  const edgeAt = (gap: number, side: 1 | -1 = 1) =>
    robot(1000 - (20 + gap) * Math.SQRT1_2, 500 + side * (20 + gap) * Math.SQRT1_2);

  it("does less damage the further a robot's edge is from the blast, down to nothing at 40 units", () => {
    const { hits, blasts } = fly(
      [shot("missile", 996, 500, 90)],
      [robot(100, 900), edgeAt(8), edgeAt(24, -1), edgeAt(32)],
    );
    expect(blasts).toMatchObject([{ x: 1000, y: 500 }]);
    // 25 at the edge, falling in a straight line: 25 x (1 - gap / 40) is 20, 10 and 5.
    expect(damage(hits)).toEqual({ 1: 20, 2: 10, 3: 5 });
    expect(damage(fly([shot("missile", 996, 500, 90)], [robot(100, 900), edgeAt(41)]).hits)).toEqual({});
  });

  it("deals damage in whole numbers", () => {
    // An edge 30 away is worth 6.25, which is 6; one 39 away is worth 0.625, which is 1; 39.5 away, 0.3, nothing.
    const worth = (gap: number) => damage(fly([shot("missile", 996, 500, 90)], [robot(100, 900), edgeAt(gap)]).hits)[1];
    expect(worth(30)).toBe(6);
    expect(worth(39)).toBe(1);
    expect(worth(39.5)).toBeUndefined();
  });

  it("catches every robot in reach, the one that fired it included", () => {
    // Fired point-blank at the boundary by robot 0, which stands 30 from it: its own edge is 10 from the blast.
    const { hits } = fly([shot("missile", 996, 500, 90)], [robot(970, 500), robot(960, 540), robot(500, 500)]);
    expect(hits.map((h) => [h.robot, h.owner, h.weapon])).toEqual([
      [0, 0, "missile"],
      [1, 0, "missile"],
    ]);
    expect(damage(hits)[0]).toBe(19);
  });

  it("is not blocked by walls: a robot on the far side of one is caught", () => {
    // The blast is on the west face of Divide's lower wall; robot 1 stands against its east face, 20 away through the wall.
    const { hits } = fly([shot("missile", 585, 200, 90)], [robot(100, 700), robot(630, 200)], divide);
    expect(damage(hits)).toEqual({ 1: 13 });
  });

  it("tells each robot caught the bearing of the blast from where it stands", () => {
    const { hits } = fly(
      [shot("missile", 500, 5, 180)],
      [robot(100, 900), robot(500, 40), robot(470, 20), robot(540, 20)],
    );
    expect(hits.map((h) => Math.round(h.bearing))).toEqual([
      180,
      Math.round((Math.atan2(30, -20) * 180) / Math.PI),
      Math.round((Math.atan2(-40, -20) * 180) / Math.PI) + 360,
    ]);
  });

  it("does not catch a destroyed robot", () => {
    expect(fly([shot("missile", 995, 500, 90)], [robot(100, 900), robot(970, 500, 0)]).hits).toEqual([]);
  });
});
