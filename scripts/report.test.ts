import { expect, it } from "vitest";
import { markdownTable } from "./report.ts";

it("lays a report out as a table under its title, with its note", () => {
  expect(markdownTable("Size", ["Part", "Size"], [["Everything", "10 kB"]], "Never fails.")).toBe(
    "## Size\n\n| Part | Size |\n| --- | --- |\n| Everything | 10 kB |\n\nNever fails.\n",
  );
});
