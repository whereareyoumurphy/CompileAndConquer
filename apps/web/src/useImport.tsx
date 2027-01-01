import { useState } from "react";
import type { Armoury, ImportAnswer, ImportChoice, ImportMatch } from "./armoury.ts";
import { importMessages } from "./importMessages.ts";
import { ImportQuestion } from "./ImportQuestion.tsx";
import { openRobotFile } from "./robotFile.ts";
import type { Robot } from "./robotStorage.ts";
import type { Act } from "./useActs.ts";
import type { Refusals, VersionChecks } from "./versionChecks.ts";

/** A file whose robots the player has to be asked about. */
interface Asking {
  fileName: string;
  text: string;
  matches: ImportMatch[];
}

interface Options {
  armoury: Armoury;
  /** The way to check which versions of the robots brought in cannot fight. */
  checkVersions: VersionChecks;
  act: Act;
  /** Told what the player should know of an import, in words for them. */
  tell: (message: string) => void;
  /** What the button that opens recordings is called where the files are chosen. */
  recordingButton: string;
  /** Told of the robots an import brought in, as they now are here, and which of their versions cannot fight. */
  onBrought: (robots: readonly Robot[], found: Refusals) => void | Promise<void>;
}

/** Brings in the robots of a file the player chose, once they have been asked what there is to ask. */
export function useImport({ armoury, checkVersions, act, tell, recordingButton, onBrought }: Options) {
  /** The file whose robots the player is being asked about, while they are. */
  const [asking, setAsking] = useState<Asking | null>(null);
  /** True while an import is being done. */
  const [importing, setImporting] = useState(false);

  /** Brings in the robots of a file and tells the player what they should know, or gives what they have to be asked first. */
  const importText = async (fileName: string, text: string, answer?: ImportAnswer): Promise<Asking | null> => {
    const outcome = await armoury.importRobots(text, answer);
    if (outcome.is === "refused") {
      tell(`${fileName}: ${outcome.problem}`);
      return null;
    }
    if (outcome.is === "asking") return { fileName, text, matches: outcome.matches };
    let found: Refusals = new Map();
    try {
      found = await checkVersions(outcome.robots);
    } catch {
      tell(`${fileName}: The robots are here, but whether they can fight could not be checked. Run will check.`);
    }
    for (const message of importMessages(outcome, found)) tell(message);
    if (outcome.robots.length > 0) await onBrought(outcome.robots, found);
    return null;
  };

  /** Does an import, and then asks what it has to ask: by then all is ready to act on the answer. */
  const actOnImport = async (work: () => Promise<Asking | null>) => {
    let next: Asking | null = null;
    setImporting(true);
    await act(async () => {
      next = await work();
    });
    setImporting(false);
    setAsking(next);
  };

  const importFile = (file: File) =>
    actOnImport(async () => {
      let opened: Awaited<ReturnType<typeof openRobotFile>>;
      try {
        opened = await openRobotFile(file, recordingButton);
      } catch {
        opened = { ok: false, problem: "The file could not be read." };
      }
      if (opened.ok) return importText(file.name, opened.text);
      tell(`${file.name}: ${opened.problem}`);
      return null;
    });

  const answerImport = (choice: ImportChoice | null) => {
    setAsking(null);
    if (!asking || !choice) return;
    const { fileName, text, matches } = asking;
    void actOnImport(() => importText(fileName, text, { choice, matches }));
  };

  return {
    importing,
    importFile,
    /** What the player is being asked, to be put on the page. */
    question: asking && <ImportQuestion fileName={asking.fileName} matches={asking.matches} onAnswer={answerImport} />,
  };
}
