import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { CODE_FONT } from "./look/theme.ts";
import { runRefusal, type Problem } from "./problems.ts";
import styles from "./ProgramEditor.module.css";
import { examineProgram, markProblems, monaco, openProgram, THEME, type Examined } from "./programLanguage.ts";

/** How long after the last keystroke the program is checked again, in milliseconds. */
const CHECK_DELAY = 250;

interface Props {
  /** The program to open with. Later changes come from the editor itself and are reported, not read back. */
  program: string;
  onChange: (program: string) => void;
  /** True for a program that may be read and run but not changed. */
  readOnly?: boolean;
  /** Told why the program may not be run, in words for the player, or null when it may, whenever that changes. */
  onRefusal?: (refusal: string | null) => void;
  /** Held while the editor is open: the way to ask it for the program as it stands. */
  handle?: { current: ProgramHandle | null };
  /** A line of the program to show highlighted. A new object highlights afresh, even for the same line. */
  highlight?: { line: number } | null;
}

/** Tab indents, so the way out of the editor by keyboard is Monaco's own: these keys make Tab move on, until pressed again. */
const LEAVE_KEYS = navigator.userAgent.includes("Macintosh") ? "Ctrl+Shift+M" : "Ctrl+M";

/** What the rest of the screen may ask of an open editor. */
export interface ProgramHandle {
  /**
   * Examines the program as it stands now, and brings the problems listed up to date with it.
   * What is run, what is recorded as written and the problems all come from the one examination.
   */
  examine(): Promise<Examined>;
}

/**
 * The code editor: Monaco, mounted by hand, with the program's problems listed under it.
 * Importing this file loads Monaco, so the app imports it only when the
 * editor is opened.
 */
export default function ProgramEditor({
  program,
  onChange,
  readOnly = false,
  onRefusal,
  handle,
  highlight = null,
}: Props) {
  const host = useRef<HTMLDivElement>(null);
  const opened = useRef<{ model: monaco.editor.ITextModel; editor: monaco.editor.IStandaloneCodeEditor } | null>(null);
  const [problems, setProblems] = useState<Problem[]>([]);
  // False while the list may be behind the program: a check failed, so only Run's own check can say.
  const [listed, setListed] = useState(true);
  // The handlers as of the latest render, for the editor's own events to call.
  const latest = useRef({ onChange, onRefusal });
  useLayoutEffect(() => {
    latest.current = { onChange, onRefusal };
  });
  const highlighted = useRef<monaco.editor.IEditorDecorationsCollection | null>(null);
  const firstProgram = useRef(program);

  useEffect(() => {
    const model = openProgram(firstProgram.current);
    // What pops up over the code goes on the page itself, since the panel round the editor cuts off all that leaves it.
    const popups = document.body.appendChild(document.createElement("div"));
    popups.className = "monaco-editor";
    const editor = monaco.editor.create(host.current!, {
      model,
      theme: THEME,
      fixedOverflowWidgets: true,
      overflowWidgetsDomNode: popups,
      automaticLayout: true,
      minimap: { enabled: false },
      scrollBeyondLastLine: false,
      fontFamily: CODE_FONT,
      // Signs are not joined up: === reads as typed.
      fontLigatures: false,
      fontSize: 13,
      lineHeight: 19,
      tabSize: 2,
    });
    // Monaco measures the lettering once, which may be before it has arrived.
    void document.fonts
      .load(`13px ${CODE_FONT}`)
      .then(() => monaco.editor.remeasureFonts())
      .catch(() => {});
    opened.current = { model, editor };

    /** Lists and underlines the program's problems as they stand once it has stopped changing. */
    const check = async () => {
      try {
        const { problems: found } = await examineProgram(model);
        if (model.isDisposed()) return;
        markProblems(model, found);
        setProblems(found);
        setListed(true);
      } catch {
        // The list could not be brought up to date, so it no longer decides whether Run is
        // offered: Run examines the program itself.
        if (!model.isDisposed()) setListed(false);
      }
    };
    let waiting: ReturnType<typeof setTimeout> | undefined;
    const edits = model.onDidChangeContent(() => {
      latest.current.onChange(model.getValue());
      // Once the program changes, the line a log entry named may no longer be the line that wrote it.
      highlighted.current?.clear();
      clearTimeout(waiting);
      waiting = setTimeout(() => void check(), CHECK_DELAY);
    });
    void check();

    const asked: ProgramHandle = {
      async examine() {
        // Examined afresh, in case the list is a keystroke behind.
        const examined = await examineProgram(model);
        if (!model.isDisposed()) {
          markProblems(model, examined.problems);
          setProblems(examined.problems);
          setListed(true);
        }
        return examined;
      },
    };
    // The holder is there to be filled: it is how the screen reaches the open editor.
    // oxlint-disable-next-line react/immutability
    if (handle) handle.current = asked;

    return () => {
      if (handle?.current === asked) handle.current = null;
      latest.current.onRefusal?.(null);
      clearTimeout(waiting);
      edits.dispose();
      editor.dispose();
      popups.remove();
      model.dispose();
      opened.current = null;
      highlighted.current = null;
    };
    // The handle is one object for as long as the editor is open.
    // oxlint-disable-next-line react/exhaustive-deps
  }, []);

  useEffect(() => {
    const now = opened.current;
    if (!now || !highlight) return;
    const line = Math.min(Math.max(1, highlight.line), now.model.getLineCount());
    const marks = [
      {
        range: new monaco.Range(line, 1, line, 1),
        options: {
          isWholeLine: true,
          className: styles.highlighted,
          linesDecorationsClassName: styles.highlightedEdge,
        },
      },
    ];
    if (highlighted.current) highlighted.current.set(marks);
    else highlighted.current = now.editor.createDecorationsCollection(marks);
    // The code screen may have been opened only now, to show this line: the editor must know the room it has.
    now.editor.layout();
    now.editor.revealLineInCenterIfOutsideViewport(line);
  }, [highlight]);

  useEffect(() => {
    opened.current?.editor.updateOptions({ readOnly });
  }, [readOnly]);

  const goTo = (problem: Problem) => {
    const editor = opened.current?.editor;
    if (!editor) return;
    editor.setPosition({ lineNumber: problem.line, column: problem.column });
    editor.revealLineInCenterIfOutsideViewport(problem.line);
    editor.focus();
  };

  // While the list may be behind the program it decides nothing: running examines the program itself.
  const refusal = listed ? runRefusal(problems) : null;
  useEffect(() => {
    latest.current.onRefusal?.(refusal);
  }, [refusal]);
  return (
    <section className={styles.editor} aria-label="Program">
      <div ref={host} className={styles.code} />
      <div className={styles.problemsHead}>
        <h2>Problems{problems.length > 0 ? ` (${problems.length})` : ""}</h2>
        {!readOnly && <span>{LEAVE_KEYS} lets Tab leave the editor</span>}
      </div>
      {problems.length === 0 ? (
        <p className={styles.noProblems}>No problems.</p>
      ) : (
        <ol className={styles.problems}>
          {problems.map((problem, i) => (
            <li key={i}>
              <button
                type="button"
                className={problem.kind === "syntax" ? styles.syntax : styles.type}
                onClick={() => goTo(problem)}
              >
                <span className={styles.kind}>{problem.kind === "syntax" ? "Error" : "Warning"}</span>
                <span className={styles.message}>{problem.message}</span>
                <span className={styles.line}>line {problem.line}</span>
              </button>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
