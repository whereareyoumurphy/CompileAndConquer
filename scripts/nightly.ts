/** A job of a run, as GitHub's API gives it. */
export interface Job {
  id: number;
  name: string;
  /** How it ended, or null while it runs. */
  conclusion: string | null;
  html_url: string;
}

/** A check that failed, with the end of its log, or null if that could not be read. */
export interface FailedCheck {
  name: string;
  url: string;
  excerpt: string | null;
}

/** What to tell about a failed check: in a new issue, or in a comment on the one already open for it. */
export interface Report {
  addTo: number | null;
  title: string;
  body: string;
}

/** What an issue quotes of a log, at most. GitHub takes 65,536 characters in all. */
const MOST_LINES = 80;
const MOST_CHARACTERS = 50_000;

/** How the name of a job ends that only reports, and never opens an issue, whatever becomes of it. */
const ONLY_REPORTS = "(only reports)";

/** The checks that ended in anything but a pass, whether they failed, ran out of time or were stopped. */
export const failedJobs = (jobs: readonly Job[]): Job[] =>
  jobs.filter(
    ({ name, conclusion }) =>
      !name.endsWith(ONLY_REPORTS) && conclusion !== null && !["success", "skipped", "neutral"].includes(conclusion),
  );

/** The end of what a job's log says up to where it failed, without the time and colours on each line. */
export function excerptOf(log: string): string {
  const lines = log.split(/\r?\n/).map((line) =>
    line
      .replace(/^\uFEFF?\d{4}-\d\d-\d\dT[\d:.]+Z ?/, "")
      // oxlint-disable-next-line no-control-regex
      .replace(/\u001b\[[\d;]*m/g, ""),
  );
  // After the check come the steps that keep its report and clear up, which may have errors of their own.
  const exit = lines.findIndex((line) => line.startsWith("##[error]Process completed with exit code"));
  const lastError = exit === -1 ? lines.findLastIndex((line) => line.startsWith("##[error]")) : exit;
  const told = lastError === -1 ? lines : lines.slice(0, lastError + 1);
  return told.slice(-MOST_LINES).join("\n").slice(-MOST_CHARACTERS);
}

/** The title that an issue about a check has, and is found by. */
export const issueTitle = (check: string): string => `Nightly check failed: ${check}`;

/** Works out how to report a failed check, given the issues that earlier nights opened and that are still open. */
export function reportOn(
  { name, url, excerpt }: FailedCheck,
  open: readonly { number: number; title: string }[],
): Report {
  const title = issueTitle(name);
  const quote =
    excerpt === null ? "The job's log could not be read." : `The end of the job's log:\n\n${quoted(excerpt)}`;
  const body = `**${name}** failed in [a nightly run](${url}).

${quote}

What each nightly check does, and how to run it by hand, is in the README under "Checks every night". Another failure of this check is added here for as long as this issue is open and keeps its title.
`;
  return { addTo: open.find((issue) => issue.title === title)?.number ?? null, title, body };
}

/** A block of code in Markdown, fenced with more backticks than the text has in a row. */
function quoted(text: string): string {
  const longest = Math.max(2, ...(text.match(/`+/g) ?? []).map((ticks) => ticks.length));
  const fence = "`".repeat(longest + 1);
  return `${fence}\n${text}\n${fence}`;
}
