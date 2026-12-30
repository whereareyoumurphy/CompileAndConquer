/** What the check has to say: any failure fails it, and a note does not. */
export interface Verdict {
  failures: string[];
  notes: string[];
}

/** One vulnerability, as `pnpm audit --json` reports it. */
interface Advisory {
  github_advisory_id: string;
  module_name: string;
  severity: string;
  title: string;
  url: string;
  findings: { paths: string[] }[];
}

/** A vulnerability let through for a while. */
interface Exception {
  /** GitHub's name for it: GHSA-xxxx-xxxx-xxxx. */
  advisory: string;
  /** Why it does no harm here. */
  reason: string;
  /** The last day the exception holds, as 2027-03-31. */
  expires: string;
}

/** The severities that do not block. Any other does, so that one nobody has heard of is not let through. */
const HARMLESS = ["info", "low", "moderate"];

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** Whether this is a day of the calendar, written as 2027-03-31. */
function isDay(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const day = new Date(`${value}T00:00:00Z`);
  // A day past the end of its month is either refused or carried over into the next.
  return !Number.isNaN(day.getTime()) && day.toISOString().startsWith(value);
}

const isException = (value: unknown): value is Exception =>
  isRecord(value) &&
  typeof value.advisory === "string" &&
  value.advisory.startsWith("GHSA-") &&
  typeof value.reason === "string" &&
  value.reason.trim() !== "" &&
  isDay(value.expires);

const described = ({ severity, module_name, title, url, findings }: Advisory) =>
  `${severity}: ${module_name}. ${title}\n  comes in by ${findings.flatMap(({ paths }) => paths).join(", ")}\n  ${url}`;

/**
 * Judges what `pnpm audit --json` reported. A vulnerability that is high, critical
 * or of unknown severity is a failure unless it is excepted. So is an exception that is out of date or lacks something, and an
 * audit that could not be made: none of them may pass for a clean one. `today` is written as 2026-12-30.
 */
export function judgeAudit(report: unknown, exceptions: readonly unknown[], today: string): Verdict {
  const failures: string[] = [];
  const notes: string[] = [];

  const excepted = new Map<string, Exception>();
  for (const exception of exceptions) {
    if (!isException(exception)) {
      failures.push(
        `An exception needs an advisory, a reason and a day it expires, as 2027-03-31: ${JSON.stringify(exception)}`,
      );
      continue;
    }
    // One that is out of date fails the check itself: its vulnerability need not fail it again.
    excepted.set(exception.advisory, exception);
    if (exception.expires < today) {
      failures.push(
        `The exception for ${exception.advisory} expired on ${exception.expires}. Update the package, or look again at whether the reason still holds: ${exception.reason}`,
      );
    }
  }

  if (!isRecord(report) || !isRecord(report.advisories)) {
    const why = isRecord(report) && isRecord(report.error) ? String(report.error.message) : JSON.stringify(report);
    failures.push(`The audit could not be made: ${why}`);
    return { failures, notes };
  }

  const advisories = Object.values(report.advisories as Record<string, Advisory>);
  for (const advisory of advisories) {
    const exception = excepted.get(advisory.github_advisory_id);
    if (exception) {
      notes.push(`Excepted until ${exception.expires}: ${described(advisory)}\n  ${exception.reason}`);
    } else if (HARMLESS.includes(advisory.severity)) notes.push(described(advisory));
    else failures.push(described(advisory));
  }
  const reported = new Set(advisories.map((advisory) => advisory.github_advisory_id));
  for (const advisory of excepted.keys()) {
    if (!reported.has(advisory)) notes.push(`The exception for ${advisory} can go: the audit no longer reports it.`);
  }
  return { failures, notes };
}

/**
 * The vulnerabilities that pnpm's settings, the text of pnpm-workspace.yaml, tell it to leave
 * out of its report. `pnpm audit --ignore` and `--ignore-unfixable` write them there.
 */
export const ignoredByPnpm = (settings: string): string[] => settings.match(/GHSA(?:-\w{4}){3}/gi) ?? [];
