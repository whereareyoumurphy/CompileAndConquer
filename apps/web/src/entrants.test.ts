import { describe, expect, it } from "vitest";
import { entrants } from "./entrants.ts";

const standIns = ["Bouncer", "Circler", "Brawler", "Drifter"].map((name) => ({ name, program: `// ${name}` }));
const names = (robots: { name: string }[]) => robots.map((robot) => robot.name);

describe("the robots that enter a battle", () => {
  it("are the stand-in robots alone until the player has run a robot", () => {
    expect(names(entrants(null, standIns, 8))).toEqual(["Bouncer", "Circler", "Brawler", "Drifter"]);
    expect(names(entrants(null, standIns, 3))).toEqual(["Bouncer", "Circler", "Brawler"]);
  });

  it("are the player's robot first, then stand-ins up to the most a battle holds", () => {
    const hunter = { name: "Hunter", program: "// mine" };
    expect(entrants(hunter, standIns, 4)).toEqual([hunter, standIns[0], standIns[1], standIns[2]]);
  });

  it("never include a stand-in that shares the player's robot's name, so every name in a battle is one robot's", () => {
    const mine = { name: "circler", program: "// mine" };
    expect(entrants(mine, standIns, 4)).toEqual([mine, standIns[0], standIns[2], standIns[3]]);
  });
});
