import type { ConvertedProgram } from "@compile-and-conquer/engine";
import * as monaco from "monaco-editor";
import EditorWorker from "monaco-editor/editor/editor.worker.js?worker";
import TypeScriptWorker from "monaco-editor/language/typescript/ts.worker.js?worker";
import { theSandbox } from "./fetchSandbox.ts";
import { editorTheme } from "./look/editorTheme.ts";
import { programProblems, type Problem } from "./problems.ts";
import { checkProgram } from "./programCheck.ts";
import robotApi from "./robotApi.d.ts?raw";

// The language programs are written in, as Monaco knows it: TypeScript with lenient settings
// and the robot API built in. Monaco only edits programs and lists their problems: whether one
// can fight, and what it converts to, is for programCheck.ts to say. Importing this file loads
// Monaco, which is large, so the app imports it only when the editor is opened.

self.MonacoEnvironment = {
  getWorker: (_id, label) =>
    label === "typescript" || label === "javascript" ? new TypeScriptWorker() : new EditorWorker(),
};

const { typescriptDefaults, ScriptTarget, getTypeScriptWorker } = monaco.typescript;

typescriptDefaults.setCompilerOptions({
  // Lenient: plain JavaScript is accepted, and annotations are optional.
  strict: false,
  noImplicitAny: false,
  alwaysStrict: false,
  allowNonTsExtensions: true,
  // A program has the language itself and the robot API: no page, no timers, no network.
  lib: ["es2022"],
  // The sandbox runs modern JavaScript as it stands.
  target: ScriptTarget.ESNext,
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

/** A program opened for editing. Only one should be open at a time: open programs share their names. */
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

/** What the editor makes of a program in one state of its text. */
export interface Examined {
  /** The program as written, in the state everything else here is about. */
  program: string;
  problems: Problem[];
  /** What the engine is to run, or null if the program cannot fight. */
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
    const [syntactic, semantic, suggestions, sandbox, dates] = await Promise.all([
      worker.getSyntacticDiagnostics(file),
      worker.getSemanticDiagnostics(file),
      worker.getSuggestionDiagnostics(file),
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
    const { converted, refusal } = checkProgram(sandbox, program);
    return { program, problems: programProblems(program, syntactic, semantic, { refusal, unavailable }), converted };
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
