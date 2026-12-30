import { describe, expect, it } from "vitest";
import { ignoredByPnpm, judgeAudit } from "./audit.ts";

/** What `pnpm audit --json` reports, cut down to one advisory of the given severity. */
const reportOf = (severity: string, advisory = "GHSA-aaaa-bbbb-cccc", paths = ["apps__web>editor>leftpad"]) => ({
  advisories: {
    "1": {
      github_advisory_id: advisory,
      module_name: "leftpad",
      severity,
      title: "Pads on the right",
      url: `https://github.com/advisories/${advisory}`,
      findings: [{ version: "1.0.0", paths }],
    },
  },
});
const NOTHING = { advisories: {} };
const exception = {
  advisory: "GHSA-aaaa-bbbb-cccc",
  comesInBy: ["apps__web>editor>leftpad"],
  reason: "The game never pads anything.",
  expires: "2027-03-31",
};

describe("judging what the audit reports", () => {
  it("passes when nothing is reported", () => {
    expect(judgeAudit(NOTHING, [], "2026-12-30").failures).toEqual([]);
  });

  // pnpm says "unknown" of a severity it could not make out, which may be the worst there is.
  it.each(["high", "critical", "unknown"])(
    "fails on a %s vulnerability, saying what it is and how it comes in",
    (severity) => {
      const { failures } = judgeAudit(reportOf(severity), [], "2026-12-30");
      expect(failures).toHaveLength(1);
      for (const told of [
        severity,
        "leftpad",
        "Pads on the right",
        "GHSA-aaaa-bbbb-cccc",
        "apps__web>editor>leftpad",
      ]) {
        expect(failures[0]).toContain(told);
      }
    },
  );

  it.each(["moderate", "low", "info"])("notes a %s vulnerability without failing", (severity) => {
    const { failures, notes } = judgeAudit(reportOf(severity), [], "2026-12-30");
    expect(failures).toEqual([]);
    expect(notes.join()).toContain("GHSA-aaaa-bbbb-cccc");
  });

  it("fails when the audit could not be made, or answered with something else", () => {
    const refused = { error: { code: "ERR_PNPM_AUDIT_BAD_RESPONSE", message: "The registry did not answer." } };
    expect(judgeAudit(refused, [], "2026-12-30").failures.join()).toContain("The registry did not answer.");
    for (const odd of [null, "", [], {}, { advisories: null }]) {
      expect(judgeAudit(odd, [], "2026-12-30").failures, JSON.stringify(odd)).toHaveLength(1);
    }
  });
});

describe("an exception", () => {
  it("lets its vulnerability through, and says so with the reason and the date", () => {
    const { failures, notes } = judgeAudit(reportOf("high"), [exception], "2026-12-30");
    expect(failures).toEqual([]);
    for (const told of ["GHSA-aaaa-bbbb-cccc", "The game never pads anything.", "2027-03-31"]) {
      expect(notes.join()).toContain(told);
    }
  });

  it("lets no other vulnerability through", () => {
    expect(judgeAudit(reportOf("high", "GHSA-dddd-eeee-ffff"), [exception], "2026-12-30").failures).toHaveLength(1);
  });

  it("lets its vulnerability through only by the ways in that its reason was written about", () => {
    const twoWays = reportOf("high", exception.advisory, ["apps__web>editor>leftpad", "scripts>logger>leftpad"]);
    const { failures } = judgeAudit(twoWays, [exception], "2026-12-30");
    expect(failures).toHaveLength(1);
    expect(failures[0]).toContain("scripts>logger>leftpad");
    expect(failures[0]).not.toContain("apps__web>editor>leftpad");
  });

  it("holds on its last day and fails the check from the next", () => {
    expect(judgeAudit(reportOf("high"), [exception], "2027-03-31").failures).toEqual([]);
    expect(judgeAudit(reportOf("high"), [exception], "2027-04-01").failures.join()).toContain("2027-03-31");
  });

  it("fails the check once out of date, even if its vulnerability would not block or is gone", () => {
    for (const report of [reportOf("moderate"), NOTHING]) {
      expect(judgeAudit(report, [exception], "2027-04-01").failures).toHaveLength(1);
    }
  });

  it("is noted when the audit no longer reports its vulnerability, so that it can be taken out", () => {
    const { failures, notes } = judgeAudit(NOTHING, [exception], "2026-12-30");
    expect(failures).toEqual([]);
    expect(notes.join()).toContain("GHSA-aaaa-bbbb-cccc");
  });

  it.each([
    ["no advisory", { ...exception, advisory: undefined }],
    ["no way in", { ...exception, comesInBy: undefined }],
    ["an empty list of ways in", { ...exception, comesInBy: [] }],
    ["no reason", { ...exception, reason: undefined }],
    ["a blank reason", { ...exception, reason: "  " }],
    ["no expiry date", { ...exception, expires: undefined }],
    ["a date in words", { ...exception, expires: "next spring" }],
    ["a day that does not exist", { ...exception, expires: "2027-02-30" }],
    ["nothing in it", null],
  ])("fails the check and excepts nothing when it has %s", (_, broken) => {
    expect(judgeAudit(reportOf("high"), [broken], "2026-12-30").failures).toHaveLength(2);
  });
});

describe("pnpm's own list of vulnerabilities to ignore", () => {
  it("is found in the workspace's settings, since it holds neither reasons nor dates", () => {
    const settings = "packages:\n  - apps/*\naudit:\n  ignore:\n    - GHSA-aaaa-bbbb-cccc\n    - GHSA-dddd-eeee-ffff\n";
    expect(ignoredByPnpm(settings)).toEqual(["GHSA-aaaa-bbbb-cccc", "GHSA-dddd-eeee-ffff"]);
    // pnpm takes the names in either case.
    expect(ignoredByPnpm("audit:\n  ignore: [ghsa-aaaa-bbbb-cccc]\n")).toEqual(["ghsa-aaaa-bbbb-cccc"]);
    expect(ignoredByPnpm("packages:\n  - apps/*\n")).toEqual([]);
  });
});
