import type { ConvertedProgram } from "@battle-arena/engine";
import { useEffect, useRef, useState } from "react";
import { runRefusal, type Problem } from "./problems.ts";
import styles from "./ProgramEditor.module.css";
import { examineProgram, markProblems, monaco, openProgram } from "./programLanguage.ts";

/** How long after the last keystroke the program is checked again, in milliseconds. */
const CHECK_DELAY = 250;

interface Props {
  /** The program to open with. Later changes come from the editor itself and are reported, not read back. */
  program: string;
  onChange(program: string): void;
  /** Asked for with a program that has no syntax error, as written and as converted for the engine. */
  onRun(program: string, converted: ConvertedProgram): void;
  /** True for a program that may be read and run but not changed. */
  readOnly?: boolean;
}

/**
 * The code editor: Monaco, mounted by hand, with the program's problems listed under it and
 * the Run button. Importing this file loads Monaco, so the app imports it only when the
 * editor is opened.
 */
export default function ProgramEditor({ program, onChange, onRun, readOnly = false }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const opened = useRef<{ model: monaco.editor.ITextModel; editor: monaco.editor.IStandaloneCodeEditor } | null>(null);
  const [problems, setProblems] = useState<Problem[]>([]);
  // False while the list may be behind the program: a check failed, so only Run's own check can say.
  const [listed, setListed] = useState(true);
  const [failure, setFailure] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  // The handlers as of the latest render, for the editor's own events to call.
  const latest = useRef({ onChange });
  latest.current = { onChange };
  const firstProgram = useRef(program);

  useEffect(() => {
    const model = openProgram(firstProgram.current);
    const editor = monaco.editor.create(host.current!, {
      model,
      theme: "vs-dark",
      automaticLayout: true,
      minimap: { enabled: false },
      scrollBeyondLastLine: false,
      fontSize: 13,
      tabSize: 2,
    });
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
      setFailure(null);
      clearTimeout(waiting);
      waiting = setTimeout(() => void check(), CHECK_DELAY);
    });
    void check();

    return () => {
      clearTimeout(waiting);
      edits.dispose();
      editor.dispose();
      model.dispose();
      opened.current = null;
    };
  }, []);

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

  const run = async () => {
    const model = opened.current?.model;
    if (!model || running) return;
    setRunning(true);
    setFailure(null);
    try {
      // Examined afresh, in case the list is a keystroke behind. What is run, what is
      // recorded as written and the problems all come from the one examination.
      const { program: written, problems: found, converted } = await examineProgram(model);
      if (model.isDisposed()) return;
      markProblems(model, found);
      setProblems(found);
      setListed(true);
      if (converted) onRun(written, converted);
    } catch (error) {
      if (!model.isDisposed()) setFailure(error instanceof Error ? error.message : "The program could not be examined.");
    } finally {
      setRunning(false);
    }
  };

  const refusal = listed ? runRefusal(problems) : null;
  return (
    <section className={styles.editor} aria-label="Program">
      <div className={styles.bar}>
        <button type="button" className={styles.run} disabled={refusal !== null || running} onClick={() => void run()}>
          ▶ Run
        </button>
        {(refusal ?? failure) && (
          <span role="alert" className={styles.refusal}>
            {refusal ?? failure}
          </span>
        )}
      </div>
      <div ref={host} className={styles.code} />
      <div className={styles.problemsHead}>
        Problems{problems.length > 0 ? ` (${problems.length})` : ""}
      </div>
      {problems.length === 0 ? (
        <p className={styles.noProblems}>No problems.</p>
      ) : (
        <ol className={styles.problems}>
          {problems.map((problem, i) => (
            <li key={i}>
              <button type="button" className={problem.kind === "syntax" ? styles.syntax : styles.type} onClick={() => goTo(problem)}>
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
