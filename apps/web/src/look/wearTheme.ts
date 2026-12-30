import { CODE_FONT, FONT, INTERFACE } from "./theme.ts";

/** Gives the styles the theme's colours and lettering, as variables on the page's root element. */
export function wearTheme(root: HTMLElement): void {
  for (const [name, colour] of Object.entries(INTERFACE))
    root.style.setProperty(`--${name.replace(/[A-Z]/g, (capital) => `-${capital.toLowerCase()}`)}`, colour);
  root.style.setProperty("--font", FONT);
  root.style.setProperty("--code-font", CODE_FONT);
}
