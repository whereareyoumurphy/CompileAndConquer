import { findSyntaxError, type ConvertedProgram, type Sandbox } from "@compile-and-conquer/engine";
import * as monaco from "monaco-editor";
import EditorWorker from "monaco-editor/editor/editor.worker.js?worker";
import TypeScriptWorker from "monaco-editor/language/typescript/ts.worker.js?worker";
import { fetchSandbox } from "./fetchSandbox.ts";
import { editorTheme } from "./look/editorTheme.ts";
import { programProblems, type Problem } from "./problems.ts";
import robotApi from "./robotApi.d.ts?raw";
import { sourceLines } from "./sourceLines.ts";

// The language programs are written in, as Monaco knows it: TypeScript with lenient settings
// and the robot API built in. Importing this file loads Monaco, which is large, so the app
// imports it only when the editor is opened.

self.MonacoEnvironment = {
  getWorker: (_id, label) =>
    label === "typescript" || label === "javascript" ? new TypeScriptWorker() : new EditorWorker(),
};

const { typescriptDefaults, ScriptTarget, NewLineKind, getTypeScriptWorker } = monaco.typescript;

typescriptDefaults.setCompilerOptions({
  // Lenient: plain JavaScript is accepted, and annotations are optional.
  strict: false,
  noImplicitAny: false,
  alwaysStrict: false,
  allowNonTsExtensions: true,
  // A program has the language itself and the robot API: no page, no timers, no network.
  lib: ["es2022"],
  // Conversion only takes the types out; the sandbox runs modern JavaScript as it stands.
  target: ScriptTarget.ESNext,
  newLine: NewLineKind.LineFeed,
  // Taking the types out moves lines, so the map back to the program as written comes with it.
  sourceMap: true,
});
const ROBOT_API_FILE = "file:///robot-api.d.ts";
typescriptDefaults.addExtraLib(robotApi, ROBOT_API_FILE);
/**
 * Where the robot API's declarations name Date, which the language has and the sandbox takes
 * away. TypeScript is asked for every use of what is named there. (Math.random, taken away
 * too, is declared as deprecated instead, and TypeScript reports its use itself: it finds no
 * uses of one member of Math when asked this way, and will not call Date deprecated.)
 */
const DATE_DECLARED_AT = robotApi.indexOf("Date: DateConstructor");
if (DATE_DECLARED_AT < 0) throw new Error("The robot API's declarations no longer name Date.");
// The problems are fetched and marked here, so that the list under the editor and the
// underlines in it are one and the same, and a type problem can be marked as only a warning.
typescriptDefaults.setDiagnosticsOptions({
  noSemanticValidation: true,
  noSyntaxValidation: true,
  noSuggestionDiagnostics: true,
});

/** The name Monaco knows the game's own colours by. */
export const THEME = "compile-and-conquer";
monaco.editor.defineTheme(THEME, editorTheme);

export { monaco };

let models = 0;

/** A program opened for editing or converting. Only one should be open at a time: open programs share their names. */
export function openProgram(source: string): monaco.editor.ITextModel {
  return monaco.editor.createModel(source, "typescript", monaco.Uri.parse(`file:///program-${++models}.ts`));
}

/**
 * Monaco's TypeScript worker, holding this program as it stands. Monaco sets its TypeScript up
 * a moment after the first program is opened and offers no way to wait for that, so until it
 * is ready the asking is simply repeated.
 */
async function workerFor(model: monaco.editor.ITextModel) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await (
        await getTypeScriptWorker()
      )(model.uri);
    } catch (error) {
      if (error !== "TypeScript not registered!" || attempt === 500) throw error;
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
  }
}

/** The sandbox programs run in, loaded here on first use to ask it whether a program can be read. */
let sandbox: Promise<Sandbox> | undefined;
const theSandbox = () =>
  (sandbox ??= fetchSandbox().catch((error: unknown) => {
    // A failed load is tried again the next time, not remembered.
    sandbox = undefined;
    throw error;
  }));

/** What the editor makes of a program in one state of its text. */
export interface Examined {
  /** The program as written, in the state everything else here is about. */
  program: string;
  problems: Problem[];
  /** What the engine is to run, or null if a syntax error keeps the program out of a battle. */
  converted: ConvertedProgram | null;
}

/** How many times an examination starts over because the program was edited under it. */
const MOST_ATTEMPTS = 20;

/**
 * Examines an open program: its problems, and what it converts to. Everything in the answer
 * is about one state of the program, however it is edited meanwhile: if it changes while it
 * is being examined, the examination starts over.
 */
export async function examineProgram(model: monaco.editor.ITextModel): Promise<Examined> {
  const file = model.uri.toString();
  for (let attempt = 0; attempt < MOST_ATTEMPTS; attempt++) {
    const version = model.getVersionId();
    const program = model.getValue();
    const worker = await workerFor(model);
    const [syntactic, semantic, suggestions, emitted, quickjs, dates] = await Promise.all([
      worker.getSyntacticDiagnostics(file),
      worker.getSemanticDiagnostics(file),
      worker.getSuggestionDiagnostics(file),
      worker.getEmitOutput(file),
      theSandbox(),
      worker.getReferencesAtPosition(ROBOT_API_FILE, DATE_DECLARED_AT),
    ]);
    if (model.isDisposed()) throw new Error("The program was closed while it was being examined.");
    if (model.getVersionId() !== version) continue;

    const unavailable = [
      ...suggestions
        .filter((suggestion) => suggestion.reportsDeprecated)
        .map(({ start = 0, length = 0 }) => ({ start, length })),
      ...((dates ?? []) as { fileName: string; textSpan: { start: number; length: number } }[])
        .filter((use) => use.fileName === file)
        .map((use) => use.textSpan),
    ];
    let converted = syntactic.length === 0 ? conversionIn(emitted.outputFiles) : null;
    // TypeScript counts some mistakes as type problems that the sandbox cannot read at all,
    // so the sandbox is asked: it has the last word on what can enter a battle.
    const refused = converted && findSyntaxError(quickjs, converted.javascript);
    const unreadable =
      refused && converted
        ? { message: refused.message, line: refused.line === null ? null : (converted.lines[refused.line - 1] ?? null) }
        : null;
    if (unreadable) converted = null;
    return { program, problems: programProblems(program, syntactic, semantic, { unreadable, unavailable }), converted };
  }
  throw new Error("The program kept changing while it was being examined.");
}

/** Underlines an open program's problems in the editor: syntax errors as errors, type problems as warnings. */
export function markProblems(model: monaco.editor.ITextModel, problems: readonly Problem[]): void {
  monaco.editor.setModelMarkers(
    model,
    "program",
    problems.map((problem) => ({
      severity: problem.kind === "syntax" ? monaco.MarkerSeverity.Error : monaco.MarkerSeverity.Warning,
      startLineNumber: problem.line,
      startColumn: problem.column,
      endLineNumber: problem.endLine,
      endColumn: problem.endColumn,
      message: problem.message,
    })),
  );
}

/** The JavaScript the engine runs and the line each of its lines came from, out of what TypeScript's worker emitted. */
function conversionIn(outputFiles: readonly { name: string; text: string }[]): ConvertedProgram {
  const javascript = outputFiles.find((file) => file.name.endsWith(".js"))?.text;
  const map = outputFiles.find((file) => file.name.endsWith(".js.map"))?.text;
  if (javascript === undefined || map === undefined)
    throw new Error("The program could not be converted to JavaScript.");
  // The last line only says where the source map is; the map is handed over with the program instead.
  return { javascript: javascript.replace(/\n\/\/# sourceMappingURL=.*\s*$/, "\n"), lines: sourceLines(map) };
}

/**
 * Examines a program that is not open in an editor: whether it can enter a battle, and what
 * it converts to. Its type problems are not to be relied on while another program is open,
 * since open programs share their names.
 */
export async function examineSource(source: string): Promise<Examined> {
  const model = openProgram(source);
  try {
    return await examineProgram(model);
  } finally {
    model.dispose();
  }
}

/** Converts a program that is not open in an editor, whatever its problems. */
export async function convertProgram(source: string): Promise<ConvertedProgram> {
  const model = openProgram(source);
  try {
    const worker = await workerFor(model);
    return conversionIn((await worker.getEmitOutput(model.uri.toString())).outputFiles);
  } finally {
    model.dispose();
  }
}
