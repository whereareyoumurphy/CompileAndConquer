import { defaultRuleset, openField, pillars, type Recording } from "@compile-and-conquer/engine";
import { Mesh, MeshToonMaterial, Raycaster, ShaderMaterial, Vector3, type BufferAttribute } from "three";
import { describe, expect, it } from "vitest";
import { battleCamera } from "./battleCamera.ts";
import { createBattleStage, type BattleStage } from "./battleStage.ts";
import { PHONE_ROBOT_SCALE, ROBOT_HEIGHT, ROBOT_SCALE, WALL_HEIGHT } from "./look/theme.ts";
import { sceneAt, type Scene, type SceneRobot } from "./scene.ts";

const robot = (rest: Partial<SceneRobot> = {}): SceneRobot => ({
  name: "Alpha",
  x: 500,
  y: 200,
  heading: 0,
  turretHeading: 0,
  health: 100,
  energy: 100,
  shield: null,
  charging: false,
  destroyed: false,
  flash: 0,
  wear: "none",
  selected: false,
  ...rest,
});
const sceneOf = (rest: Partial<Scene> = {}): Scene => ({
  arena: pillars,
  robotRadius: 20,
  robotScale: ROBOT_SCALE,
  robots: [robot()],
  scans: [],
  projectiles: [],
  mines: [],
  replenishment: null,
  blasts: [],
  impacts: [],
  smoke: [],
  sparks: [],
  damages: [],
  trails: [],
  ...rest,
});

/** Everything a stage is showing: where it is, its shape and its colours. */
function shownOn({ world }: BattleStage) {
  world.updateMatrixWorld();
  const shown: unknown[] = [];
  world.traverseVisible((thing) => {
    if (!(thing instanceof Mesh)) return;
    const { start, count } = thing.geometry.drawRange;
    const attributes = Object.entries(thing.geometry.attributes as Record<string, BufferAttribute>);
    shown.push(
      thing.matrixWorld.toArray(),
      attributes.map(([name, { array, itemSize }]) => [
        name,
        array.slice(start * itemSize, Math.min(array.length, (start + count) * itemSize)),
      ]),
      thing.material instanceof MeshToonMaterial && [thing.material.color.getHex(), thing.material.emissive.getHex()],
      thing.material instanceof ShaderMaterial && Object.values(thing.material.uniforms).map(({ value }) => value),
    );
  });
  return shown;
}

/** Sets out a scene and feels down onto it from above: what is met over a place on the floor, solid or painted. */
function setOut(scene: Scene, grid = false) {
  const stage = createBattleStage(scene.arena, scene.robots.length);
  stage.set(scene, 0, grid, battleCamera(scene.arena, { width: 1000, height: 800 }).camera);
  stage.world.updateMatrixWorld();
  const shown: Mesh[] = [];
  stage.world.traverseVisible((thing) => {
    if (thing instanceof Mesh) shown.push(thing);
  });
  const down = new Vector3(0, -1, 0);
  const met = (x: number, y: number, solid: boolean) =>
    new Raycaster(new Vector3(x, 500, -y), down).intersectObjects(
      shown.filter((mesh) => mesh.material instanceof MeshToonMaterial === solid),
      false,
    );
  return {
    /** How high the solids reach there, or 0 where there is none. */
    height: (x: number, y: number) => Math.max(0, ...met(x, y, true).map((hit) => hit.point.y)),
    /** How many layers of paint are there. */
    paint: (x: number, y: number) => met(x, y, false).length,
    /** The colour of the paint put down last there, over all the rest, and how strong it is. */
    topPaint: (x: number, y: number) => {
      const last = met(x, y, false)
        .filter(({ object }) => object.renderOrder > 0)
        .sort((a, b) => a.object.renderOrder - b.object.renderOrder || a.faceIndex! - b.faceIndex!)
        .at(-1)!;
      const colours = (last.object as Mesh).geometry.getAttribute("colour");
      return [0, 1, 2, 3].map((part) => colours.getComponent(last.face!.a, part));
    },
  };
}

/** Two robots over 60 ticks: the first fires a missile and is worn down, and the second is destroyed in tick 40. */
const fight = (): Recording => ({
  header: {
    formatVersion: 2,
    ruleset: defaultRuleset,
    quickjsVersion: "none: written by hand",
    arena: openField,
    seed: 1,
    timeLimit: 60,
    robots: [
      { name: "Alpha", x: 300, y: 300, heading: 90 },
      { name: "Beta", x: 500, y: 300, heading: 0 },
    ],
  },
  frames: Array.from({ length: 61 }, (_, tick) => {
    const state = {
      y: 300,
      turretHeading: 90,
      radarHeading: 90,
      speed: 0,
      gunAmmo: 100,
      missileAmmo: 8,
      gunReload: 0,
      missileReload: 0,
      mineAmmo: 3,
      mineReload: 0,
      energy: 100,
      shieldHeading: null,
      shieldWait: 0,
      chargeTicks: 0,
    };
    return {
      tick,
      robots: [
        {
          ...state,
          shieldHeading: tick >= 8 && tick < 40 ? 90 + tick : null,
          x: 300 + tick,
          heading: 90,
          health: tick < 10 ? 100 : tick < 30 ? 50 : 20,
        },
        { ...state, x: 500, heading: tick, health: tick < 40 ? 25 : 0 },
      ],
      projectiles:
        tick >= 20 && tick < 40
          ? [{ id: 1, weapon: "missile" as const, owner: 0, x: 320 + 8 * (tick - 20), y: 300, heading: 90 }]
          : [],
      mines: tick >= 5 && tick < 50 ? [{ id: 1, owner: 0, x: 700, y: 700, liveAt: 29 }] : [],
      replenishment: tick >= 15 && tick < 45 ? { kind: "repair" as const, x: 750, y: 250 } : null,
      draining: false,
      happened:
        tick === 40
          ? [
              { type: "blast" as const, robot: 0, projectile: 1, x: 480, y: 300 },
              { type: "destroyed" as const, robot: 1, by: [{ robot: 0, weapon: "missile" as const }] },
            ]
          : [],
    };
  }),
  result: { ended: "time-limit", ticks: 60, ranking: [], statistics: [] },
  private: [],
});

/** A place some way from (500, 200) along a compass heading. */
const from = (heading: number, reach: number): [number, number] => [
  500 + Math.sin((heading * Math.PI) / 180) * reach,
  200 + Math.cos((heading * Math.PI) / 180) * reach,
];

describe("a battle set out to be drawn", () => {
  it("has the arena's walls where they stand, and open floor between them", () => {
    const { height } = setOut(sceneOf());
    for (const [x, y] of [
      [255, 255],
      [345, 345],
      [655, 345],
      [255, 745],
      [745, 745],
    ] as const)
      expect(height(x, y)).toBeCloseTo(WALL_HEIGHT, 6);
    for (const [x, y] of [
      [240, 300],
      [360, 300],
      [500, 500],
      [300, 360],
    ] as const)
      expect(height(x, y)).toBe(0);
  });

  it("stands each robot where it is", () => {
    const { height } = setOut(sceneOf({ robots: [robot(), robot({ x: 100, y: 900 })] }));
    expect(height(500, 200)).toBeGreaterThan(ROBOT_HEIGHT * 0.75);
    expect(height(100, 900)).toBeGreaterThan(ROBOT_HEIGHT * 0.75);
    expect(height(900, 100)).toBe(0);
  });

  it("draws robots as large as the scene says", () => {
    const { height } = setOut(sceneOf({ robots: [robot()], robotScale: PHONE_ROBOT_SCALE }));
    const usual = setOut(sceneOf({ robots: [robot()] })).height(500, 200);
    expect(height(500, 200) / usual).toBeCloseTo(1.5 / 1.25, 1);
  });

  it("points a robot's guns along its turret's heading, whatever its own", () => {
    for (const turretHeading of [0, 60, 90, 200, 315]) {
      const { height } = setOut(sceneOf({ robots: [robot({ heading: 130, turretHeading })] }));
      const reaches = (heading: number) => [-6, 6].some((aside) => height(...from(heading + aside, 40)) > 0);
      expect(reaches(turretHeading), `ahead at ${turretHeading}`).toBe(true);
      expect(reaches(turretHeading + 180), `behind at ${turretHeading}`).toBe(false);
    }
  });

  it("marks a robot's heading with an arrow on the floor, and leaves a destroyed robot unmarked", () => {
    const elsewhere = setOut(sceneOf({ robots: [robot({ x: 100, y: 900 })] }));
    for (const heading of [80, 180, 250]) {
      const tip = from(heading, 46);
      const marked = (rest: Partial<SceneRobot>) =>
        setOut(sceneOf({ robots: [robot({ turretHeading: 0, ...rest })] })).paint(...tip) - elsewhere.paint(...tip);
      expect(marked({ heading }), `heading ${heading}`).toBeGreaterThan(0);
      expect(marked({ heading: heading + 90 }), `heading a quarter turn from ${heading}`).toBe(0);
      expect(marked({ heading, destroyed: true }), `destroyed, heading ${heading}`).toBe(0);
    }
  });

  it("has a grid only when it is asked for", () => {
    // A line runs along x 500; nothing is painted at (550, 450) but the floor itself.
    const [on, off] = [setOut(sceneOf(), true), setOut(sceneOf())];
    expect(on.paint(500.5, 450)).toBeGreaterThan(off.paint(500.5, 450));
    expect(on.paint(550, 450)).toBe(off.paint(550, 450));
  });

  it("paints a radar arc over its outline and no further", () => {
    const outline = [
      { x: 500, y: 500 },
      { x: 600, y: 600 },
      { x: 600, y: 400 },
    ];
    const { paint, topPaint } = setOut(
      sceneOf({ scans: [{ robot: 0, x: 500, y: 500, heading: 90, width: 90, strength: 1, outline }] }),
    );
    const bare = setOut(sceneOf());
    expect(paint(570, 510)).toBeGreaterThan(bare.paint(570, 510));
    expect(paint(620, 510)).toBe(bare.paint(620, 510));
    expect(paint(480, 510)).toBe(bare.paint(480, 510));
    // One that is fading is still painted, and more faintly.
    const fading = setOut(
      sceneOf({ scans: [{ robot: 0, x: 500, y: 500, heading: 90, width: 90, strength: 0.4, outline }] }),
    );
    expect(fading.paint(570, 510)).toBe(paint(570, 510));
    expect(fading.topPaint(570, 510)[3]! / topPaint(570, 510)[3]!).toBeCloseTo(0.4, 5);
  });

  it("flies a missile where it is, along its heading", () => {
    const { height } = setOut(sceneOf({ projectiles: [{ weapon: "missile", x: 500, y: 600, heading: 90 }] }));
    expect(height(500, 600)).toBeGreaterThan(0);
    expect(height(511, 600)).toBeGreaterThan(0);
    expect(height(500, 611)).toBe(0);
  });

  it("lays each mine where it is, low on the floor, and tells one that is live from one that is not", () => {
    const at = { x: 500, y: 600 };
    const [live, waiting] = [true, false].map((isLive) =>
      setOut(sceneOf({ mines: [{ owner: 0, ...at, live: isLive }] })),
    );
    for (const { height } of [live!, waiting!]) {
      expect(height(500, 600)).toBeGreaterThan(0);
      expect(height(500, 600)).toBeLessThan(WALL_HEIGHT / 2);
      expect(height(500, 620)).toBe(0);
    }
    expect(live!.paint(500, 600)).toBeGreaterThan(waiting!.paint(500, 600));
  });

  it("lays a replenishment where it is, low on the floor, and makes the two kinds look different", () => {
    const at = { x: 500, y: 500 };
    const [repair, ammunition] = (["repair", "ammunition"] as const).map((kind) =>
      setOut(sceneOf({ replenishment: { kind, ...at } })),
    );
    for (const { height } of [repair!, ammunition!]) {
      expect(height(500, 500)).toBeGreaterThan(0);
      expect(height(500, 500)).toBeLessThan(WALL_HEIGHT);
      expect(height(500, 530)).toBe(0);
    }
    // Unlike in shape, not only in colour: how high each is, over the floor round its middle.
    const shape = ({ height }: ReturnType<typeof setOut>) =>
      [-10, 0, 10].flatMap((x) => [-10, 0, 10].map((y) => height(500 + x, 500 + y)));
    expect(shape(repair!)).not.toEqual(shape(ammunition!));
    expect(setOut(sceneOf()).height(500, 500)).toBe(0);
  });

  it("marks each empty replenishment spot on the floor", () => {
    const none = setOut(sceneOf({ arena: { ...pillars, replenishmentSpots: [] } }));
    const empty = setOut(sceneOf());
    /** Whether anything is painted out to the north-east of a spot that would not be if it were no spot. */
    const marked = (x: number, y: number) =>
      Array.from({ length: 30 }, (_, out) => out).some(
        (out) => empty.paint(x + out, y + out) > none.paint(x + out, y + out),
      );
    for (const { x, y } of pillars.replenishmentSpots) expect(marked(x, y), `${x}, ${y}`).toBe(true);
    expect(marked(150, 150)).toBe(false);
  });

  it("takes armour off a robot that is torn, and has it back when an earlier moment is shown", () => {
    const stage = createBattleStage(pillars, 1);
    const { camera } = battleCamera(pillars, { width: 1000, height: 800 });
    const show = (rest: Partial<SceneRobot>) => {
      stage.set(sceneOf({ robots: [robot(rest)] }), 0, false, camera);
      return shownOn(stage);
    };
    const [whole, scorched, torn] = [show({}), show({ wear: "scorched" }), show({ wear: "torn" })];
    expect(scorched).not.toEqual(whole);
    expect(torn).not.toEqual(scorched);
    expect(show({})).toEqual(whole);
  });

  it("lays a wreck lower than a robot, for others to pass over", () => {
    const wreck = setOut(sceneOf({ robots: [robot({ destroyed: true, health: 0, wear: "torn" })] }));
    expect(wreck.height(500, 200)).toBeGreaterThan(0);
    expect(wreck.height(500, 200)).toBeLessThan(setOut(sceneOf()).height(500, 200) * 0.75);
  });

  it("edges the top of each wall with light, and not its middle", () => {
    const { paint } = setOut(sceneOf());
    // The wall from (250, 250) to (350, 350).
    for (const [x, y] of [
      [251, 280],
      [349, 280],
      [280, 251],
      [280, 349],
    ] as const)
      expect(paint(x, y), `at ${x}, ${y}`).toBeGreaterThan(paint(280, 280));
  });

  it("raises a dome over the half of a robot its shield covers, whatever its own headings", () => {
    const bare = setOut(sceneOf({ robots: [robot({ heading: 40, turretHeading: 220 })] }));
    for (const heading of [0, 75, 180, 290]) {
      const shielded = robot({ heading: 40, turretHeading: 220, shield: { heading, strength: 1 } });
      const { paint } = setOut(sceneOf({ robots: [shielded] }));
      const covered = (way: number) => paint(...from(way, 30)) > bare.paint(...from(way, 30));
      for (const aside of [-80, 0, 80]) expect(covered(heading + aside), `${aside} from ${heading}`).toBe(true);
      for (const aside of [100, 180, 260]) expect(covered(heading + aside), `${aside} from ${heading}`).toBe(false);
    }
  });

  it("throws a burst of flame out behind a robot that charges, along its heading and not its turret's", () => {
    for (const heading of [0, 75, 180, 290]) {
      const painted = (charging: boolean) =>
        setOut(sceneOf({ robots: [robot({ heading, turretHeading: heading + 90, charging })] })).paint;
      const added = (way: number, far: number) =>
        painted(true)(...from(heading + way, far)) - painted(false)(...from(heading + way, far));
      expect(added(180, 55), `behind, heading ${heading}`).toBeGreaterThan(0);
      for (const way of [0, 90, 270]) expect(added(way, 55), `${way} from ${heading}`).toBe(0);
    }
  });

  it("dims a shield's dome as it fades", () => {
    const stage = createBattleStage(pillars, 1);
    const { camera } = battleCamera(pillars, { width: 1000, height: 800 });
    const show = (strength: number) => {
      stage.set(sceneOf({ robots: [robot({ shield: { heading: 0, strength } })] }), 0, false, camera);
      const strengths: unknown[] = [];
      stage.world.traverseVisible((thing) => {
        if (thing instanceof Mesh && thing.material instanceof ShaderMaterial && thing.material.uniforms.strength)
          strengths.push(thing.material.uniforms.strength.value);
      });
      return strengths;
    };
    expect(show(1)).toEqual([1]);
    expect(show(0.25)).toEqual([0.25]);
  });

  it("paints smoke, sparks and impacts where they are", () => {
    const bare = setOut(sceneOf());
    const at = { x: 500, y: 600 };
    for (const rest of [
      { smoke: [{ source: "missile", ...at, age: 0.3 }] },
      { sparks: [{ ...at, heading: 45, age: 0.3 }] },
      { impacts: [{ ...at, radius: 20, strength: 1 }] },
    ] satisfies Partial<Scene>[]) {
      const { paint } = setOut(sceneOf(rest));
      const near = [-15, 0, 15].flatMap((x) => [-15, 0, 15].map((y) => [500 + x, 600 + y] as const));
      expect(near.some(([x, y]) => paint(x, y) > bare.paint(x, y))).toBe(true);
      expect(paint(500, 750)).toBe(bare.paint(500, 750));
    }
  });

  it("keeps the radar arcs and the marks round a robot over any smoke", () => {
    const outline = [
      { x: 480, y: 480 },
      { x: 600, y: 600 },
      { x: 600, y: 400 },
    ];
    const scans = [{ robot: 0, x: 480, y: 480, heading: 90, width: 90, strength: 1, outline }];
    const clear = setOut(sceneOf({ scans }));
    const smoke = [
      { source: "burning" as const, x: 560, y: 500, age: 0 },
      { source: "burning" as const, x: from(0, 46)[0], y: from(0, 46)[1], age: 0 },
    ];
    const smoky = setOut(sceneOf({ scans, smoke }));
    // In the arc, and on the arrow for the robot's heading.
    for (const [x, y] of [[560, 500] as const, from(0, 46)]) {
      expect(smoky.paint(x, y)).toBeGreaterThan(clear.paint(x, y));
      expect(smoky.topPaint(x, y)).toEqual(clear.topPaint(x, y));
    }
  });

  it("shows the same picture whether a moment is played to or jumped to", () => {
    const damaged = fight();
    const { camera } = battleCamera(openField, { width: 1000, height: 800 });
    const [played, jumped] = [createBattleStage(openField, 2), createBattleStage(openField, 2)];
    for (let time = 0; time < 60; time += 0.7) played.set(sceneAt(damaged, time), time, false, camera);
    for (const time of [44.3, 12.5, 58]) {
      played.set(sceneAt(damaged, time), time, false, camera);
      jumped.set(sceneAt(damaged, 0), 0, false, camera);
      jumped.set(sceneAt(damaged, time), time, false, camera);
      expect(shownOn(played)).toEqual(shownOn(jumped));
    }
  });
});
