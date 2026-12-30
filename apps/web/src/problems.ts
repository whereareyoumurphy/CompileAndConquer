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
  /** A syntax error keeps a program out of a battle. A type problem is only a warning. */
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
  /**
   * What the sandbox says if it cannot read the JavaScript the program converts to, with the
   * line of the program as written. TypeScript counts some such mistakes as mere type problems.
   */
  unreadable?: { message: string; line: number | null } | null;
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
 * reports of it: its syntactic diagnostics are syntax errors, its semantic ones type problems.
 */
export function programProblems(
  source: string,
  syntactic: readonly Diagnostic[],
  semantic: readonly Diagnostic[],
  { unreadable, unavailable = [] }: OtherFindings = {},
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
  const found = [...syntactic.map((d) => problem("syntax", d)), ...semantic.map((d) => problem("type", d))];
  for (const use of unavailable) {
    const name = source.slice(use.start, use.start + use.length);
    found.push(problem("type", { ...use, messageText: UNAVAILABLE[name] ?? `A program has no ${name}.` }));
  }
  if (unreadable) {
    // The sandbox names only a line: the problem is marked from the line's first character to its last.
    const line = Math.min(Math.max(unreadable.line ?? 1, 1), lineStarts.length);
    const text = source
      .slice(lineStarts[line - 1]!)
      .split("\n", 1)[0]!
      .replace(/\r$/, "");
    const start = lineStarts[line - 1]! + (text.length - text.trimStart().length);
    found.push(problem("syntax", { start, length: text.trim().length, messageText: unreadable.message }));
  }
  return found.sort((a, b) => a.start - b.start).map(({ problem }) => problem);
}

/**
 * Why a program with these problems may not be run, in words for the player, or null if it
 * may: a syntax error keeps it out of a battle, and the first of them is the line to fix.
 */
export function runRefusal(problems: readonly Problem[]): string | null {
  const first = problems.find((problem) => problem.kind === "syntax");
  return first ? `Fix the syntax error on line ${first.line} before running.` : null;
}
