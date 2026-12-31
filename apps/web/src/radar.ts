/** Whose radar arcs a battle shows: the chosen robot's, every robot's, or nobody's. */
export type RadarChoice = "chosen" | "all" | "off";

/** The choices of radar, in the order they are offered. */
export const RADAR_CHOICES: readonly RadarChoice[] = ["chosen", "all", "off"];

/** What each choice is called on its button. */
export const RADAR_NAMES: Record<RadarChoice, string> = { chosen: "Chosen", all: "All", off: "Off" };

/** The choice of radar as it was kept: every robot's, until the player has chosen. */
export const rememberedRadar = (kept: unknown): RadarChoice => RADAR_CHOICES.find((radar) => radar === kept) ?? "all";
