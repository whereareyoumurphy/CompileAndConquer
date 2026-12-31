import { findSyntaxError, NESTED_TOO_DEEPLY, type ConvertedProgram, type Sandbox } from "@compile-and-conquer/engine";
import { transform } from "sucrase/dist/index.js";
import { parse } from "sucrase/dist/parser/index.js";
import { IdentifierRole } from "sucrase/dist/parser/tokenizer/index.js";
import { ContextualKeyword } from "sucrase/dist/parser/tokenizer/keywords.js";
import { TokenType } from "sucrase/dist/parser/tokenizer/types.js";
import { allowRereads } from "sucrase/dist/parser/traverser/base.js";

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

/** A program's tokens as Sucrase reads them: as TypeScript, and neither JSX nor Flow. */
const tokensOf = (program: string): readonly Token[] => parse(program, false, true, false).tokens;

const lineAt = (program: string, offset: number) => program.slice(0, offset).split("\n").length;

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
 * The first barred syntax in a program. It is looked for in the program's tokens, so the same words in text, in a comment or as a name are not mistaken for it.
 */
function findBarred(program: string, tokens: readonly Token[]): Refusal | null {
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

/**
 * How many brackets of any kind a program can have inside each other. The sandbox's stack runs out
 * at 113 conditions with blocks, or when about 180 functions call each other. At 255 lists it can no
 * longer tell how they are meant. This is below all of them, and far above what anyone writes.
 */
const MOST_NESTED = 100;

const OPENS: ReadonlySet<TokenType> = new Set([
  TokenType.parenL,
  TokenType.bracketL,
  TokenType.braceL,
  TokenType.dollarBraceL,
]);
const CLOSES: ReadonlySet<TokenType> = new Set([TokenType.parenR, TokenType.bracketR, TokenType.braceR]);

/** Refuses a program with too many brackets inside each other. Those in types do not count: they are taken out. */
function findTooDeep(program: string, tokens: readonly Token[]): Refusal | null {
  let depth = 0;
  for (const { type, isType, start } of tokens) {
    if (isType) continue;
    if (OPENS.has(type)) depth++;
    if (CLOSES.has(type)) depth--;
    if (depth > MOST_NESTED) return { message: NESTED_TOO_DEEPLY, line: lineAt(program, start) };
  }
  return null;
}

/** Whether an error is JavaScript's own stack running out, as Sucrase's does in a very deeply nested program. */
const isOverflow = (error: unknown) =>
  // Firefox has an error of its own for it.
  error instanceof RangeError || (error instanceof Error && error.name === "InternalError");

/**
 * How many characters Sucrase may read again in one check, however often the check has it read the
 * program. Only the search for where a program overflows Sucrase has it anew for each part it reads.
 */
const MOST_REREAD = {
  /**
   * Because of nesting. Default values inside each other take it twice as long for each level. This is
   * enough for 15 of them, and takes a desktop computer a fraction of a second.
   */
  nested: 3_000_000,
  /**
   * In all. It goes back at nearly every `<`, `<<` and arrow function, so a long list has it go back
   * often, if not far. This is enough for about 20,000 entries such as `i < n + 1`.
   */
  inAll: 10_000_000,
};

/** How many characters may be read to find the line of a mistake. After that, the line is that of a function around it. */
const MOST_READ_FOR_LINE = 5_000_000;

/** What a program is told when that is reached without much nesting. */
const TOO_LONG_TO_CHECK =
  "This program takes too long to check. Too much of it can be read in two ways, such as a long list with `<` or `<<` in it. Make it shorter.";

/** Whether an error is Sucrase giving up on a program because of either limit, as our patch has it do. */
const isReread = (error: unknown): error is Error & { line: number; nested: boolean } =>
  error instanceof Error && error.name === "RereadError";

/** Refuses a program that overflowed Sucrase, with the first line that is too deep for it. */
function refuseOverflow(program: string): Refusal {
  const lines = program.split("\n");
  let readable = 0;
  let tooDeep = lines.length;
  while (tooDeep - readable > 1) {
    const middle = Math.floor((readable + tooDeep) / 2);
    // Without this, one part too many read again would pass for one that can be read.
    allowRereads(MOST_REREAD);
    if (isOverflow(parseError(lines.slice(0, middle).join("\n")))) tooDeep = middle;
    else readable = middle;
  }
  return { message: NESTED_TOO_DEEPLY, line: tooDeep };
}

/** What Sucrase throws at a program it cannot read, with where that is, or null if it can read it. */
function parseError(program: string): (Error & { pos?: number }) | null {
  try {
    tokensOf(program);
    return null;
  } catch (error) {
    return error as Error & { pos?: number };
  }
}

/** What Sucrase can blame in an arrow function's list of types of its own, once it has read the first name there. */
const IN_OWN_TYPES = /[,>=]|extends\b/y;

/**
 * What comes before a function's result, up to its colon. There can be spaces and comments in between.
 * Each comment can be matched in only one way, and there are limits on them, or some would take forever.
 */
const BEFORE_RESULT = /\)\s*(?:(?:\/\*(?:[^*]|\*(?!\/)){0,1000}\*\/|\/\/.{0,1000}$)\s*){0,10}:/gm;

/** How many functions before a blamed place are tried, to find one whose result's type the place is in. */
const MOST_RESULTS_TRIED = 10;

/**
 * Why Sucrase could not convert a program. When a mistake is inside an arrow function with
 * its parameters in brackets, Sucrase gives up on the function as a whole and blames its
 * arrow, or its types, which could be far above. So what follows the arrow is
 * read by itself, for as long as that shows a mistake further in.
 */
function whyUnreadable(program: string, thrown: Error & { pos?: number }): Refusal {
  let mayRead = MOST_READ_FOR_LINE;
  /** Where the types of the functions' results begin, each just after its colon. */
  const results = [...program.matchAll(BEFORE_RESULT)].map((before) => before.index + before[0].length);
  /**
   * The arrow that ends a function's types, which are read from this place on, or null if none does.
   * With the prefix, Sucrase can read them over any number of lines, and stops at the arrow. What is
   * read counts towards the limit.
   */
  const arrowAfter = (prefix: string, typesStart: number): number | null => {
    const stop = parseError(prefix + program.slice(typesStart))?.pos;
    if (stop === undefined) return null;
    const arrow = typesStart + stop - prefix.length;
    mayRead -= arrow - typesStart;
    return program.startsWith("=>", arrow) ? arrow : null;
  };
  /** The arrow of the function that Sucrase gave up on, or null if it blames something else at this place. */
  const arrowOf = (blamed: number): number | null => {
    // The place can be the colon before the function's result, or anywhere in the result's type.
    // That type can have methods, with results of their own that end before the place or cannot be read.
    const before = results.filter((typesStart) => typesStart <= blamed + 1).slice(-MOST_RESULTS_TRIED);
    for (const typesStart of before.reverse()) {
      // In a list of types nothing else is read, should this be no function but a conditional.
      const arrow = arrowAfter("let f: A<() =>", typesStart);
      if (arrow !== null && arrow > blamed) return arrow;
    }
    if (program.startsWith("=>", blamed)) return blamed;
    IN_OWN_TYPES.lastIndex = blamed;
    return IN_OWN_TYPES.test(program) ? arrowAfter("function f<T", blamed) : null;
  };
  /** The mistake inside the function that is blamed, if there is one. */
  const furtherIn = (from: number) => {
    const arrow = arrowOf(from);
    if (arrow === null) return null;
    const body = arrow + 2;
    // There can be many functions inside each other, each with the rest of the program to read.
    mayRead -= program.length - body;
    if (mayRead < 0) return null;
    // Everything before the body becomes spaces, so that places in it stay what they were.
    const readTo = (end?: number) => parseError(" ".repeat(body) + program.slice(body, end));
    const inner = readTo();
    // If all that comes before the mistake can be read, the body ended there and is sound.
    return inner?.pos !== undefined && readTo(inner.pos) ? inner : null;
  };
  let error = thrown;
  for (let inner: typeof error | null = error; inner?.pos !== undefined; inner = furtherIn(inner.pos)) error = inner;
  // Sucrase puts the place at the end of the message as well.
  const message = `SyntaxError: ${error.message.replace(/ \(\d+:\d+\)$/, "")}`;
  return { message, line: error.pos === undefined ? null : lineAt(program, error.pos) };
}

/** What cannot stand at the end of a line with its value on the next: JavaScript would take it to have none. */
const NEEDS_VALUE_BESIDE: ReadonlySet<TokenType> = new Set([TokenType._return, TokenType._throw, TokenType._yield]);
/** What carries on the line before it, if that line could go on. After an assertion, TypeScript starts afresh here. */
const CARRIES_ON: ReadonlySet<TokenType> = new Set([
  TokenType.parenL,
  TokenType.bracketL,
  TokenType.backQuote,
  TokenType.regexp,
]);
/** What a line can end with that could go on. After anything else, such as `=` or a comma, more has to follow. */
const COULD_GO_ON: ReadonlySet<TokenType> = new Set([
  TokenType.name,
  TokenType.num,
  TokenType.bigint,
  TokenType.decimal,
  TokenType.string,
  TokenType.regexp,
  TokenType.backQuote,
  TokenType.parenR,
  TokenType.bracketR,
  TokenType.braceR,
  TokenType.preIncDec,
  TokenType.postIncDec,
  TokenType.nonNullAssertion,
  TokenType._this,
  TokenType._super,
  TokenType._null,
  TokenType._true,
  TokenType._false,
]);

/** Whether these types belong to what goes on after them, as in `f<number>(1)` and `<any>(1)`. */
function belongToNext(types: readonly Token[]): boolean {
  let depth = 0;
  // Nothing but pairs of angle brackets and what is in them.
  return types.every(({ type }) => {
    if (type === TokenType.lessThan) depth++;
    if (type === TokenType.greaterThan) depth--;
    return depth > 0 || type === TokenType.greaterThan;
  });
}

/** Whether a statement that Sucrase may drop without counting it as a type begins here: an import, or an export of types. */
function beginsDroppable(tokens: readonly Token[], at: number): boolean {
  const next = tokens[at + 1];
  if (tokens[at]!.type === TokenType._import) return next?.type !== TokenType.parenL && next?.type !== TokenType.dot;
  return tokens[at]!.type === TokenType._export && next?.contextualKeyword === ContextualKeyword._type;
}

/** Whether a whole statement is among these types, such as an interface. */
function haveStatement(types: readonly Token[]): boolean {
  let depth = 0;
  return types.some(({ type, contextualKeyword }, i) => {
    if (type === TokenType.braceL) depth++;
    if (type === TokenType.braceR) depth--;
    if (depth > 0) return false;
    const named =
      contextualKeyword === ContextualKeyword._interface || contextualKeyword === ContextualKeyword._type
        ? types[i + 1]?.type === TokenType.name
        : false;
    return named || type === TokenType._declare;
  });
}

/** The line breaks inside these tokens, which Sucrase drops with them. It keeps only those between tokens. */
const lineBreaksIn = (program: string, tokens: readonly Token[]) =>
  tokens.map(({ start, end }) => program.slice(start, end).replaceAll(/[^\n]/g, "")).join("");

/**
 * Prepares a program for its types to be taken out. Where a line ends without a semicolon, a
 * type can be all that keeps two statements apart, or a `return` and its value together. So a
 * semicolon is put where the types end, or the `return` where its value is. The line breaks
 * inside a type's text are put beside the types, where Sucrase keeps them. No line is moved.
 */
function keepStatements(program: string, tokens: readonly Token[]): string {
  let kept = "";
  let copied = 0;
  for (let first = 0; first < tokens.length; first++) {
    const before = tokens[first - 1];
    if (!tokens[first]!.isType) {
      if (before && beginsDroppable(tokens, first)) {
        // A statement begins here in any case, so the one before it may as well be ended.
        kept += `${program.slice(copied, tokens[first]!.start)};`;
        copied = tokens[first]!.start;
      }
      continue;
    }
    if (before?.isType) continue;
    let after = first;
    while (tokens[after]?.isType) after++;
    const next = tokens[after];
    // Only a line break that the types stood beside can come to mean something else.
    if (!next || !program.slice(before?.end ?? 0, next.start).includes("\n")) continue;
    const types = tokens.slice(first, after);

    /** Whether a token has the next one beside it, on its own line. */
    const besideNext = (at: number) => !program.slice(tokens[at]!.end, tokens[at + 1]!.start).includes("\n");
    let cut = first;
    // Only a cast, or the types of a function, can begin a value.
    if (types[0]!.type === TokenType.lessThan)
      while (cut > 0 && NEEDS_VALUE_BESIDE.has(tokens[cut - 1]!.type) && besideNext(cut - 1)) cut--;
    if (cut < first) {
      const from = tokens[cut]!.start;
      // The types are to go anyway: only their lines are kept.
      kept += program.slice(copied, from) + program.slice(from, next.start).replaceAll(/[^\n]/g, " ");
      kept += tokens
        .slice(cut, first)
        .map(({ start, end }) => `${program.slice(start, end)} `)
        .join("");
      copied = next.start;
      continue;
    }
    const isSign = next.type === TokenType.plus || next.type === TokenType.minus;
    const startsAfresh =
      before !== undefined &&
      COULD_GO_ON.has(before.type) &&
      !belongToNext(types) &&
      (CARRIES_ON.has(next.type) || (isSign && haveStatement(types)));
    const lineBreaks = lineBreaksIn(program, types);
    if (next.type === TokenType.arrow) {
      // No line can begin with the arrow, so they go after the colon that begins its function's result.
      kept += program.slice(copied, types[0]!.end) + lineBreaks;
      copied = types[0]!.end;
      continue;
    }
    // Two, since Sucrase takes the first to be the end of a type that is declared, and drops it too.
    kept += program.slice(copied, next.start) + lineBreaks + (startsAfresh ? ";;" : "");
    copied = next.start;
  }
  return kept + program.slice(copied);
}

/** Takes the types out of a program, unless it has barred syntax, is nested too deeply or cannot be converted. Throws if Sucrase overflows or gives up. */
function convertProgram(program: string): Verdict {
  try {
    const tokens = tokensOf(program);
    const barred = findBarred(program, tokens);
    if (barred) return { converted: null, refusal: barred };
    const tooDeep = findTooDeep(program, tokens);
    if (tooDeep) return { converted: null, refusal: tooDeep };
    const { code } = transform(keepStatements(program, tokens), {
      transforms: ["typescript"],
      // The sandbox runs modern JavaScript as it stands.
      disableESTransforms: true,
    });
    // Every line is where it was, but for the rare names that ADR 0003 tells of.
    return { converted: { javascript: code, lines: code.split("\n").map((_, i) => i + 1) }, refusal: null };
  } catch (error) {
    if (isOverflow(error) || isReread(error)) throw error;
    return { converted: null, refusal: whyUnreadable(program, error as Error) };
  }
}

/** What a program is told when it would have to wait. The engine never carries on what waits. */
const waitingMessage = (word: "async" | "await") =>
  `A program cannot use \`${word}\`. Nothing in the robot API needs waiting for: every function answers at once.`;

/** What comes before a word that is only a name: `a.await`, `a?.await`, `#await`. */
const BEFORE_NAME: ReadonlySet<TokenType> = new Set([TokenType.dot, TokenType.questionDot, TokenType.hash]);

/** The roles of a word that gives something its name, after which the word stands for that. */
const DECLARES: ReadonlySet<IdentifierRole> = new Set([
  IdentifierRole.TopLevelDeclaration,
  IdentifierRole.FunctionScopedDeclaration,
  IdentifierRole.BlockScopedDeclaration,
  IdentifierRole.ObjectShorthandTopLevelDeclaration,
  IdentifierRole.ObjectShorthandFunctionScopedDeclaration,
  IdentifierRole.ObjectShorthandBlockScopedDeclaration,
]);

/** Whether the word at this place is only the name of a field, or one to export under, as in `export { a as await }`. */
function isMereName(tokens: readonly Token[], at: number): boolean {
  const before = tokens[at - 1];
  if (!before) return false;
  const next = tokens[at + 1];
  // A field or a label may be called `as` too, but then neither a comma nor a bracket could follow.
  const isExported =
    before.contextualKeyword === ContextualKeyword._as &&
    before.identifierRole == null &&
    (next?.type === TokenType.comma ||
      next?.type === TokenType.braceR ||
      next?.contextualKeyword === ContextualKeyword._from);
  return BEFORE_NAME.has(before.type) || isExported;
}

/** What follows `async` when it is only a name that Sucrase gives no role: a field, a method or a label. */
const AFTER_NAME: ReadonlySet<TokenType> = new Set([
  TokenType.parenL,
  TokenType.colon,
  TokenType.comma,
  TokenType.semi,
  TokenType.braceR,
  TokenType.eof,
]);

/** The place just after the round bracket that closes the one at this place. */
function afterParens(tokens: readonly Token[], open: number): number {
  let depth = 0;
  let at = open;
  do {
    if (tokens[at]!.type === TokenType.parenL) depth++;
    if (tokens[at]!.type === TokenType.parenR) depth--;
    at++;
  } while (depth > 0 && at < tokens.length);
  return at;
}

/** Whether the word at this place makes a function async, where it may instead be a mere name. */
function makesAsync(javascript: string, tokens: readonly Token[], at: number): boolean {
  const { type, contextualKeyword, identifierRole, end } = tokens[at]!;
  // So Sucrase marks it before a method of a class.
  if (type === TokenType._async) return true;
  if (type !== TokenType.name || contextualKeyword !== ContextualKeyword._async) return false;
  const next = tokens[at + 1];
  // On a line before the function it would be a name.
  if (!next || javascript.slice(end, next.start).includes("\n")) return false;
  // Before parameters in brackets, Sucrase takes it for the name of something that is called.
  if (identifierRole === IdentifierRole.Access)
    return next.type === TokenType.parenL && tokens[afterParens(tokens, at + 1)]?.type === TokenType.arrow;
  return identifierRole == null && !isMereName(tokens, at) && !AFTER_NAME.has(next.type);
}

/** The place of the first `await` that is not a mere name, or -1 for none. */
function findAwait({ tokens, scopes }: ReturnType<typeof parse>): number {
  // The last scope is the program as a whole.
  const functions = scopes.slice(0, -1).filter(({ isFunctionScope }) => isFunctionScope);
  const inFunction = (at: number) =>
    functions.some(({ startTokenIndex, endTokenIndex }) => startTokenIndex <= at && at < endTokenIndex);
  const isAwait = ({ type, contextualKeyword }: Token) =>
    type === TokenType.name && contextualKeyword === ContextualKeyword._await;

  // A program may have something of its own called `await`. The sandbox then takes the word for its name.
  const declared = [...tokens.entries()].filter(
    ([, token]) => isAwait(token) && token.identifierRole != null && DECLARES.has(token.identifierRole),
  );
  const declaredOutside = declared.some(([at]) => !inFunction(at));
  if (declaredOutside) return -1;
  return tokens.findIndex(
    (token, at) =>
      isAwait(token) &&
      // Sucrase gives a role to most names, and none to an `await` that waits.
      token.identifierRole == null &&
      !isMereName(tokens, at) &&
      // What a function calls `await` has that name only in functions.
      !(declared.length > 0 && inFunction(at)),
  );
}

/**
 * Refuses a program that would wait: one with an async function, or an `await` anywhere. They
 * are looked for in the converted program, where no types are left to have the words in them.
 */
function findWaiting(javascript: string): Refusal | null {
  if (!/async|await/.test(javascript)) return null;
  let read: ReturnType<typeof parse>;
  try {
    read = parse(javascript, false, false, false);
  } catch (error) {
    if (isOverflow(error) || isReread(error)) throw error;
    // Sucrase cannot read every use of `await` as a name, even in what it wrote itself. The sandbox can.
    return null;
  }
  const { tokens } = read;
  const asyncAt = tokens.findIndex((_, at) => makesAsync(javascript, tokens, at));
  const awaitAt = findAwait(read);
  if (asyncAt < 0 && awaitAt < 0) return null;
  const word = asyncAt < 0 || (awaitAt >= 0 && awaitAt < asyncAt) ? "await" : "async";
  const { start } = tokens[word === "await" ? awaitAt : asyncAt]!;
  return { message: waitingMessage(word), line: lineAt(javascript, start) };
}

/** The line of the first import, or null for none. There is nothing a program could import. */
function firstImport(javascript: string): number | null {
  const tokens = tokensOf(javascript);
  const from = tokens.find(
    ({ type }, at) =>
      type === TokenType.string &&
      (tokens[at - 1]?.type === TokenType._import || tokens[at - 1]?.contextualKeyword === ContextualKeyword._from),
  );
  return from ? lineAt(javascript, from.start) : null;
}

/** Checks a program as `checkProgram` does, but throws if Sucrase overflows or gives up. */
function judge(sandbox: Sandbox, program: string): Verdict {
  const verdict = convertProgram(program);
  if (!verdict.converted) return verdict;
  // The sandbox would let some of these through, and say of the others only that it expected something else.
  const waiting = findWaiting(verdict.converted.javascript);
  if (waiting) return { converted: null, refusal: waiting };
  const unreadable = findSyntaxError(sandbox, verdict.converted.javascript);
  if (!unreadable) return verdict;
  // The sandbox gives no line for something that could not be imported.
  const line = unreadable.line ?? firstImport(verdict.converted.javascript);
  return { converted: null, refusal: { message: unreadable.message, line } };
}

/**
 * Checks whether a program can fight, and converts it if so. None of it is run. The sandbox
 * has the last word, since Sucrase lets through mistakes that the sandbox cannot read.
 */
export function checkProgram(sandbox: Sandbox, program: string): Verdict {
  allowRereads(MOST_REREAD);
  try {
    return judge(sandbox, program);
  } catch (error) {
    // No line is moved in converting a program, so this is its line in either.
    if (isReread(error)) {
      const message = error.nested ? NESTED_TOO_DEEPLY : TOO_LONG_TO_CHECK;
      return { converted: null, refusal: { message, line: error.line } };
    }
    if (!isOverflow(error)) throw error;
    return { converted: null, refusal: refuseOverflow(program) };
  }
}
