import { colourOf } from "./theme.ts";

/** Gives an element its robot's colour, which the styles know as `--robot`. */
export const robotColour = (robot: number) => ({ "--robot": colourOf(robot) }) as React.CSSProperties;
