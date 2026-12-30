import type { Refusal } from "./programCheck.ts";

/** A message from TypeScript that may carry further messages explaining it. */
interface MessageChain {
  messageText: string;
  next?: MessageChain[];
}

/** The part of one of TypeScript's diagnostics that the problems list is made from. */
export interface Diagnostic {
  /** Where it starts, counted in characters from the start of the program; absent if it is about no place in particular. */
  start?: number;
  length?: number;
  messageText: string | MessageChain;
}

/** One problem with a program, as listed under the editor. Lines and columns count from 1. */
export interface Problem {
  /** A syntax error is listed only for a program that cannot fight. Anything else is a type problem, which is only a warning. */
  kind: "syntax" | "type";
  line: number;
  column: number;
  endLine: number;
  endColumn: number;
  message: string;
}

const messageOf = (text: string | MessageChain): string =>
  typeof text === "string" ? text : [text.messageText, ...(text.next ?? []).map(messageOf)].join(" ");

/** What else is known of a program, beyond TypeScript's syntactic and semantic diagnostics. */
export interface OtherFindings {
  /** Why the program cannot fight, or null if it can. TypeScript has no say in that. */
  refusal?: Refusal | null;
  /** Where the program uses what the language has and the sandbox takes away. */
  unavailable?: readonly { start: number; length: number }[];
}

/** What a program is told when it uses something the sandbox takes away, by the name used. */
const UNAVAILABLE: Record<string, string> = {
  random: "A program has no Math.random. Use random() instead.",
  Date: "A program has no Date. Use battle.tick to tell the time.",
};

/**
 * The problems with a program, in the order they come in it, from what TypeScript's worker
 * reports of it and why it cannot fight, if it cannot. TypeScript's syntactic diagnostics are
 * then syntax errors, but only type problems in a program that can fight in spite of them, or
 * on a line above the one that keeps it out: the program was read past those.
 */
export function programProblems(
  source: string,
  syntactic: readonly Diagnostic[],
  semantic: readonly Diagnostic[],
  { refusal = null, unavailable = [] }: OtherFindings = {},
): Problem[] {
  /** Where each line starts, counted in characters from the start of the program. */
  const lineStarts = [0];
  for (let i = 0; i < source.length; i++) if (source[i] === "\n") lineStarts.push(i + 1);
  const placeOf = (offset: number) => {
    let line = lineStarts.length;
    while (lineStarts[line - 1]! > offset) line--;
    return { line, column: offset - lineStarts[line - 1]! + 1 };
  };

  const problem = (kind: Problem["kind"], diagnostic: Diagnostic) => {
    const start = Math.min(diagnostic.start ?? 0, source.length);
    const end = placeOf(Math.min(start + (diagnostic.length ?? 0), source.length));
    return {
      start,
      problem: {
        kind,
        ...placeOf(start),
        endLine: end.line,
        endColumn: end.column,
        message: messageOf(diagnostic.messageText),
      },
    };
  };
  const found = [
    ...syntactic.map((d) => {
      const listed = problem("syntax", d);
      const bars = refusal && listed.problem.line >= (refusal.line ?? 1);
      return bars ? listed : problem("type", d);
    }),
    ...semantic.map((d) => problem("type", d)),
  ];
  for (const use of unavailable) {
    const name = source.slice(use.start, use.start + use.length);
    found.push(problem("type", { ...use, messageText: UNAVAILABLE[name] ?? `A program has no ${name}.` }));
  }
  // A mistake TypeScript found on the same line is taken to be the same one, and its place is known better.
  if (refusal && !found.some(({ problem: { kind, line } }) => kind === "syntax" && line === refusal.line)) {
    // A refusal names only a line: the problem is marked from the line's first character to its last.
    const line = Math.min(Math.max(refusal.line ?? 1, 1), lineStarts.length);
    const text = source
      .slice(lineStarts[line - 1]!)
      .split("\n", 1)[0]!
      .replace(/\r$/, "");
    const start = lineStarts[line - 1]! + (text.length - text.trimStart().length);
    found.push(problem("syntax", { start, length: text.trim().length, messageText: refusal.message }));
  }
  return found.sort((a, b) => a.start - b.start).map(({ problem }) => problem);
}

/**
 * Why a program with these problems may not be run, in words for the player, or null if it
 * may: a syntax error keeps it out of a battle, and the first of them is the line to fix.
 */
export function runRefusal(problems: readonly Problem[]): string | null {
  const first = problems.find((problem) => problem.kind === "syntax");
  return first ? `Fix the error on line ${first.line} before running.` : null;
}

/** What the player is told of a robot whose program, not the one in the editor, cannot fight. */
export function entryRefusal(name: string, { line, message }: Refusal): string {
  return `${name} cannot enter the battle: its program has an error${line === null ? "" : ` on line ${line}`}. ${message}`;
}
