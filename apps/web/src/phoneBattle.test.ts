import { describe, expect, it } from "vitest";
import { ownRobot, startingCamera } from "./phoneBattle.ts";

const mine = { robot: "a", version: "a-v1" };

describe("the camera a battle starts with on a phone", () => {
  it("follows the player's own robot upright, or the action if they have none in the battle", () => {
    expect(startingCamera(true, 3)).toBe("robot");
    expect(startingCamera(true, 0)).toBe("robot");
    expect(startingCamera(true, null)).toBe("action");
  });

  it("shows the whole arena sideways, whoever is in the battle", () => {
    expect(startingCamera(false, 3)).toBe("arena");
    expect(startingCamera(false, null)).toBe("arena");
  });
});

describe("the player's own robot in a battle", () => {
  it("is the first that is theirs, or none", () => {
    expect(ownRobot([null, null, mine, mine])).toBe(2);
    expect(ownRobot([mine, null])).toBe(0);
    expect(ownRobot([null, null])).toBeNull();
    expect(ownRobot([])).toBeNull();
  });
});
