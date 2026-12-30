import { expect, test } from "@playwright/test";
import { openGame, runToResult } from "./playground.ts";

test("follow a battle to its result in a browser that cannot draw in 3D", async ({ page }) => {
  await page.addInitScript(() => {
    // Called on its canvas again below.
    // oxlint-disable-next-line typescript/unbound-method
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...rest: unknown[]) {
      return kind.startsWith("webgl") ? null : Reflect.apply(getContext, this, [kind, ...rest]);
    } as typeof getContext;
  });
  await openGame(page);
  const result = await runToResult(page);
  await expect(result.getByRole("cell", { name: "Spinner", exact: true })).toBeVisible();
  await expect(page.getByText("This browser cannot draw in 3D")).toBeAttached();
  await expect(page.getByRole("group", { name: "Robots" }).getByRole("button")).toHaveCount(3);
});
