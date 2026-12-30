import { describe, expect, it } from "vitest";
import { rememberedRadar } from "./radar.ts";

describe("which radar arcs are shown from the start", () => {
  it("is every robot's, for a player who has not chosen", () => {
    expect(rememberedRadar(null)).toBe("all");
  });

  it("is whatever the player last chose", () => {
    for (const chosen of ["chosen", "all", "off"]) expect(rememberedRadar(chosen)).toBe(chosen);
  });

  it("is every robot's when what was kept cannot be read as a choice", () => {
    for (const kept of ["some", 1, {}, undefined]) expect(rememberedRadar(kept)).toBe("all");
  });
});
