import { colourOf, letteringOn } from "./theme.ts";

/** Gives an element its robot's colour, which the styles know as `--robot`, and `--on-robot` for lettering on it. */
export const robotColour = (robot: number) =>
  ({ "--robot": colourOf(robot), "--on-robot": letteringOn(robot) }) as React.CSSProperties;
