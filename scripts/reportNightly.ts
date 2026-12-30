import { spawnSync } from "node:child_process";
import { excerptOf, failedJobs, reportOn, type Job } from "./nightly.ts";

// Opens an issue for each check that failed in a nightly run, or adds to the one already open for it.
// The last job of the run: see .github/workflows/nightly.yml. It uses nothing that has to be installed.

const { GITHUB_REPOSITORY: repo, GITHUB_RUN_ID: run } = process.env;
if (!repo || !run) throw new Error("This is for GitHub to run: GITHUB_REPOSITORY and GITHUB_RUN_ID are not set.");

/** Runs GitHub's command line, which reads GH_TOKEN, and gives what it printed. */
function gh(args: string[], input?: string): string {
  const { status, stdout, stderr, error } = spawnSync("gh", args, {
    input,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
  if (error) throw error;
  if (status !== 0) throw new Error(`gh ${args.slice(0, 2).join(" ")} failed: ${stderr}`);
  return stdout;
}

/** The end of a job's log, or null: a failure is reported even when its log cannot be had. */
function readExcerpt(job: Job): string | null {
  try {
    return excerptOf(gh(["api", `repos/${repo}/actions/jobs/${job.id}/logs`]));
  } catch (error) {
    console.error(error);
    return null;
  }
}

const { jobs } = JSON.parse(gh(["api", `repos/${repo}/actions/runs/${run}/jobs?per_page=100`])) as { jobs: Job[] };
const failed = failedJobs(jobs);
// Only what these runs opened: the repo is public, and anyone could open an issue under such a title.
// By --author, since gh finds nothing by --app unless it is searching.
const opened = ["issue", "list", "--repo", repo, "--author", "github-actions[bot]", "--state", "open"];
const open = JSON.parse(gh([...opened, "--limit", "1000", "--json", "number,title"])) as {
  number: number;
  title: string;
}[];

for (const job of failed) {
  const { addTo, title, body } = reportOn({ name: job.name, url: job.html_url, excerpt: readExcerpt(job) }, open);
  // Printed by gh: the address of the issue or of the comment.
  const at =
    addTo === null
      ? gh(["issue", "create", "--repo", repo, "--title", title, "--label", "needs-triage", "--body-file", "-"], body)
      : gh(["issue", "comment", String(addTo), "--repo", repo, "--body-file", "-"], body);
  console.log(`${job.name} failed: ${at.trim()}`);
}
if (failed.length === 0) console.log("Every check passed.");
