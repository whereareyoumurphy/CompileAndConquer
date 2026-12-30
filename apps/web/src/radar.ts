/** Whose radar arcs a battle shows: the chosen robot's, every robot's, or nobody's. */
export type Radar = "chosen" | "all" | "off";

/** The choices of radar, in the order they are offered. */
export const RADARS: readonly Radar[] = ["chosen", "all", "off"];

/** The choice of radar as it was kept: every robot's, until the player has chosen. */
export const rememberedRadar = (kept: unknown): Radar => RADARS.find((radar) => radar === kept) ?? "all";
