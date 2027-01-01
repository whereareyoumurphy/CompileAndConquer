import { describe, expect, it } from "vitest";
import { excerptOf, failedJobs, issueTitle, reportOn } from "./nightly.ts";

const job = (name: string, conclusion: string | null) => ({ id: 7, name, conclusion, html_url: "https://run/7" });

describe("which checks of a nightly run failed", () => {
  it("counts one that ran out of time or never finished, but not one that passed, was skipped or is still running", () => {
    const jobs = [
      job("Dependencies", "failure"),
      job("Journeys in WebKit", "timed_out"),
      job("Journeys in Firefox", "cancelled"),
      job("Sample robots", "success"),
      job("Deliberate failure", "skipped"),
      job("Report failures", null),
    ];
    expect(failedJobs(jobs).map(({ name }) => name)).toEqual([
      "Dependencies",
      "Journeys in WebKit",
      "Journeys in Firefox",
    ]);
  });

  it("does not count one that only reports, even if it could not be set up", () => {
    const jobs = [job("Ladder in Pillars and Divide (only reports)", "failure"), job("Dependencies", "failure")];
    expect(failedJobs(jobs).map(({ name }) => name)).toEqual(["Dependencies"]);
  });
});

describe("the part of a job's log that an issue quotes", () => {
  // As GitHub gives it: a time on every line, colours, and the clearing up that follows the step that failed.
  const line = (text: string) => `2026-12-30T03:17:00.1234567Z ${text}`;

  it("ends where the check failed, without times or colours", () => {
    const log = [
      "##[group]Run pnpm test",
      "\u001b[31mseeds 2000 to 2049\u001b[39m",
      "##[error]Process completed with exit code 1.",
      "Post job cleanup.",
    ];
    expect(excerptOf(log.map(line).join("\r\n"))).toBe(
      "##[group]Run pnpm test\nseeds 2000 to 2049\n##[error]Process completed with exit code 1.",
    );
  });

  it("ends where the check failed even if keeping its report failed too", () => {
    const log = ["seeds 2000 to 2049", "##[error]Process completed with exit code 1.", "##[error]Upload failed."];
    expect(excerptOf(log.map(line).join("\n"))).toBe(
      "seeds 2000 to 2049\n##[error]Process completed with exit code 1.",
    );
  });

  it("is the last lines of a long log", () => {
    const log = Array.from({ length: 500 }, (_, i) => line(`line ${i + 1}`)).join("\n");
    const excerpt = excerptOf(log);
    expect(excerpt).toMatch(/^line \d+\n/);
    expect(excerpt.endsWith("\nline 500")).toBe(true);
    expect(excerpt.split("\n").length).toBeLessThan(100);
  });

  it("fits in an issue, however long its lines are", () => {
    expect(excerptOf(line(`${"x".repeat(200_000)} the end`)).length).toBeLessThan(60_000);
    expect(excerptOf(line(`${"x".repeat(200_000)} the end`))).toMatch(/the end$/);
  });
});

describe("reporting a failed check", () => {
  const failed = { name: "Sample robots", url: "https://run/7", excerpt: "seeds 2000 to 2049" };

  it("opens an issue that names the check, links to the run and quotes the log", () => {
    const report = reportOn(failed, [{ number: 5, title: issueTitle("Dependencies") }]);
    expect(report.addTo).toBeNull();
    expect(report.title).toContain("Sample robots");
    expect(report.body).toContain("https://run/7");
    expect(report.body).toContain("seeds 2000 to 2049");
  });

  it("adds to the issue already open for that check", () => {
    const open = [
      { number: 5, title: issueTitle("Dependencies") },
      { number: 6, title: issueTitle("Sample robots") },
    ];
    expect(reportOn(failed, open).addTo).toBe(6);
  });

  it("quotes a log that holds a code fence of its own without ending the quote early", () => {
    const { body } = reportOn({ ...failed, excerpt: "```\n@everyone\n```" }, []);
    expect(body).toContain("````\n```\n@everyone\n```\n````");
  });

  it("says so when the log could not be read", () => {
    const { body } = reportOn({ ...failed, excerpt: null }, []);
    expect(body).toContain("https://run/7");
    expect(body).toContain("log could not be read");
  });
});
