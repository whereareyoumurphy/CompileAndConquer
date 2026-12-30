import { appendFileSync } from "node:fs";

/** A report as Markdown: a table under a title, and a note on how to read it. */
export function markdownTable(title: string, columns: string[], rows: string[][], note: string): string {
  const lines = [columns, columns.map(() => "---"), ...rows].map((cells) => `| ${cells.join(" | ")} |`);
  return `## ${title}\n\n${lines.join("\n")}\n\n${note}\n`;
}

/** Prints a report and, in a check on GitHub, adds it to the summary page of the run. */
export function report(title: string, columns: string[], rows: string[][], note: string): void {
  const text = markdownTable(title, columns, rows, note);
  console.log(text);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${text}\n`);
}
