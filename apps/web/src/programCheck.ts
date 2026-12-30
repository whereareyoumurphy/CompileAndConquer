import { findSyntaxError, type ConvertedProgram, type Sandbox } from "@compile-and-conquer/engine";
import { transform } from "sucrase/dist/index.js";
import { parse } from "sucrase/dist/parser/index.js";
import { ContextualKeyword } from "sucrase/dist/parser/tokenizer/keywords.js";
import { TokenType } from "sucrase/dist/parser/tokenizer/types.js";

// Decides which programs can fight, for every device and for the sample robots alike: see
// ADR 0003. Nothing here needs the editor.

/** Why a program cannot fight. */
export interface Refusal {
  message: string;
  /** The line of the program as written, counted from 1; null if that could not be told. */
  line: number | null;
}

/** Either what the engine is to run, or why the program cannot fight. */
export type Verdict = { converted: ConvertedProgram; refusal: null } | { converted: null; refusal: Refusal };

type Token = ReturnType<typeof parse>["tokens"][number];

/** What a program is told when it uses syntax that Sucrase drops without a word or gets wrong. */
const BARRED = {
  namespace: "A program cannot use `namespace`. Take what is in it out of it.",
  import: "A program cannot use `import x = ...`. Use `const x = ...` for a shorter name; there are no other files.",
  export: "A program cannot use `export = ...`. Nothing else reads what a program exports.",
};

/** Whether a namespace is declared by the word at this place, which may instead be a mere name. */
function declaresNamespace(tokens: readonly Token[], at: number): boolean {
  const { contextualKeyword, isType } = tokens[at]!;
  // `module` is the older word for it. Sucrase counts the whole declaration as a type, to be dropped.
  if (contextualKeyword !== ContextualKeyword._namespace && contextualKeyword !== ContextualKeyword._module)
    return false;
  if (!isType || tokens[at + 1]?.type !== TokenType.name) return false;
  // What a function's result says of a parameter, as in `(module: Part): module is { size: number }`.
  const before = tokens[at - 1];
  const saysOfParameter =
    before?.isType &&
    (before.type === TokenType.colon ||
      before.type === TokenType.arrow ||
      before.contextualKeyword === ContextualKeyword._asserts);
  if (saysOfParameter && tokens[at + 1]!.contextualKeyword === ContextualKeyword._is) return false;
  let next = at + 2;
  while (tokens[next]?.type === TokenType.dot) next += 2;
  return tokens[next]?.type === TokenType.braceL;
}

/**
 * The first barred syntax in a program. It is looked for in the program's tokens as Sucrase
 * reads them, so the same words in text, in a comment or as a name are not mistaken for it.
 */
function findBarred(program: string): Refusal | null {
  const { tokens } = parse(program, false, true, false);
  for (const [at, { type, start }] of tokens.entries()) {
    let message: string | undefined;
    if (type === TokenType._import) {
      // `import type x = ...` too, but not `import type = ...`, where the name is `type`.
      const named =
        tokens[at + 1]?.type === TokenType.name && tokens[at + 2]?.type === TokenType.name ? at + 2 : at + 1;
      if (tokens[named]?.type === TokenType.name && tokens[named + 1]?.type === TokenType.eq) message = BARRED.import;
    } else if (type === TokenType._export) {
      if (tokens[at + 1]?.type === TokenType.eq) message = BARRED.export;
    } else if (declaresNamespace(tokens, at)) message = BARRED.namespace;
    if (message) return { message, line: lineAt(program, start) };
  }
  return null;
}

const lineAt = (program: string, offset: number) => program.slice(0, offset).split("\n").length;

/** What Sucrase throws at a program it cannot read, with where that is, or null if it can read it. */
function parseError(program: string): (Error & { pos?: number }) | null {
  try {
    parse(program, false, true, false);
    return null;
  } catch (error) {
    return error as Error & { pos?: number };
  }
}

/**
 * Why Sucrase could not convert a program. When a mistake is inside an arrow function with
 * its parameters in brackets, Sucrase gives up on the function as a whole and blames its
 * arrow, or the type of its result, which could be far above. So what follows the arrow is
 * read by itself, for as long as that shows a mistake further in.
 */
function whyUnreadable(program: string, thrown: Error & { pos?: number }): Refusal {
  let error = thrown;
  while (error.pos !== undefined) {
    const blamed = /^(?::[^;=\n]*)?=>/.exec(program.slice(error.pos));
    if (!blamed) break;
    const body = error.pos + blamed[0].length;
    // Everything before the body becomes spaces, so that places in it stay what they were.
    const readTo = (end?: number) => parseError(" ".repeat(body) + program.slice(body, end));
    const inner = readTo();
    // If all that comes before the mistake can be read, the body ended there and is sound.
    if (inner?.pos === undefined || !readTo(inner.pos)) break;
    error = inner;
  }
  // Sucrase puts the place at the end of the message as well.
  const message = `SyntaxError: ${error.message.replace(/ \(\d+:\d+\)$/, "")}`;
  return { message, line: error.pos === undefined ? null : lineAt(program, error.pos) };
}

/** Takes the types out of a program, unless it has barred syntax or cannot be converted. */
export function convertProgram(program: string): Verdict {
  try {
    const barred = findBarred(program);
    if (barred) return { converted: null, refusal: barred };
    const { code } = transform(program, {
      transforms: ["typescript"],
      // The sandbox runs modern JavaScript as it stands.
      disableESTransforms: true,
    });
    // Sucrase keeps every line where it was.
    return { converted: { javascript: code, lines: code.split("\n").map((_, i) => i + 1) }, refusal: null };
  } catch (error) {
    return { converted: null, refusal: whyUnreadable(program, error as Error) };
  }
}

/** The line of the first import, or null for none. There is nothing a program could import. */
function firstImport(javascript: string): number | null {
  const { tokens } = parse(javascript, false, true, false);
  const from = tokens.find(
    ({ type }, at) =>
      type === TokenType.string &&
      (tokens[at - 1]?.type === TokenType._import || tokens[at - 1]?.contextualKeyword === ContextualKeyword._from),
  );
  return from ? lineAt(javascript, from.start) : null;
}

/**
 * Checks whether a program can fight, and converts it if so. None of it is run. The sandbox
 * has the last word, since Sucrase lets through mistakes that the sandbox cannot read.
 */
export function checkProgram(sandbox: Sandbox, program: string): Verdict {
  const verdict = convertProgram(program);
  const unreadable = verdict.converted && findSyntaxError(sandbox, verdict.converted.javascript);
  if (!unreadable) return verdict;
  // The sandbox gives no line for something that could not be imported.
  const line = unreadable.line ?? firstImport(verdict.converted.javascript);
  return { converted: null, refusal: { message: unreadable.message, line } };
}
