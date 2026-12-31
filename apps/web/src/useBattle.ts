import { systemArenas, type Recording, type RecordingRead, type RobotEntry } from "@compile-and-conquer/engine";
import { useEffect, useRef, useState } from "react";
import type { Entrant } from "./battleSetup.ts";
import { computeBattle, type BattleComputation } from "./computeBattle.ts";
import { download } from "./download.ts";
import { createPlayback, TICKS_PER_SECOND, type Playback } from "./playback.ts";
import { openRecording, packRecording, recordingFileName } from "./recordingFile.ts";

export type Phase =
  | { is: "idle"; note?: string }
  | { is: "computing"; tick: number; timeLimit: number }
  /** `sources` says which robot and version of the player's each robot in the battle is, where it is one. */
  | {
      is: "watching";
      recording: Recording;
      playback: Playback;
      sources: Entrant["source"][];
      /** Which layout's setup it was run from; null for a recording from a file. */
      setUpOn: Layout | null;
      fromFile?: string;
    };

/** What the game is laid out for. Each has a setup of its own. */
export type Layout = "computer" | "phone";

/** Everything a battle is computed from but its seed. */
export interface Prepared {
  /** The arena, by name. */
  arena: string;
  minutes: number;
  entrants: readonly Entrant[];
  /** What the engine is given of each entrant. */
  entries: RobotEntry[];
}

/** A seed no battle has had: starting positions are new every battle unless the same start is asked for. */
export const newSeed = () => Math.floor(Math.random() * 0x1_0000_0000);

/**
 * The battle being computed or watched, which of the game's two screens is open, and what the player has been told.
 * It is held above the layouts for a computer and a phone, so that nothing of it is lost when the window's size
 * changes one for the other. Battles are not saved: the latest stays in memory until the next is run or loaded.
 */
export function useBattle() {
  const [phase, setPhase] = useState<Phase>({ is: "idle" });
  /** The battle's screen, or the one where battles are set up: on a computer, that is the code's too. */
  const [screen, setScreen] = useState<"setup" | "battle">("setup");
  const computation = useRef<BattleComputation | null>(null);
  /** True from Run being pressed until the battle is handed to the worker, so that it is not pressed twice. */
  const starting = useRef(false);
  /** The recording file being opened, until something asked for after it takes its place. */
  const opening = useRef<File | null>(null);
  /** What the player has been told and has not dismissed: battles not started, files refused, changes not saved. */
  const [messages, setMessages] = useState<string[]>([]);
  /** Tells the player something. Told again while it still shows, it is not shown twice. */
  const tell = (message: string) => setMessages((had) => (had.includes(message) ? had : [...had, message]));

  useEffect(() => () => computation.current?.cancel(), []);

  /** Puts a recording on the battle screen in place of whatever was there. */
  const watch = (recording: Recording, sources: Entrant["source"][], setUpOn: Layout | null, fromFile?: string) =>
    setPhase({
      is: "watching",
      recording,
      playback: createPlayback(recording.frames.length - 1),
      sources,
      setUpOn,
      ...(fromFile !== undefined && { fromFile }),
    });

  /** Leaves the battle being computed. There is no battle to go back to then, so the other screen opens. */
  const abandon = (note?: string) => {
    computation.current?.cancel();
    computation.current = null;
    setPhase({ is: "idle", ...(note !== undefined && { note }) });
    setScreen("setup");
  };

  /** Computes a battle and plays it. `prepare` says what it is computed from, or why there can be none, in words for the player. */
  const run = async (seed: number, setUpOn: Layout, prepare: () => Promise<Prepared | { refused: string }>) => {
    if (starting.current) return;
    starting.current = true;
    try {
      const prepared = await prepare();
      if ("refused" in prepared) return tell(prepared.refused);
      const arena = systemArenas.find((candidate) => candidate.name === prepared.arena)!;
      const timeLimit = prepared.minutes * 60 * TICKS_PER_SECOND;
      computation.current?.cancel();
      opening.current = null;
      const battle = computeBattle({ arena, robots: prepared.entries, seed, timeLimit }, (tick) => {
        if (computation.current === battle) setPhase({ is: "computing", tick, timeLimit });
      });
      computation.current = battle;
      setScreen("battle");
      setPhase({ is: "computing", tick: 0, timeLimit });
      const sources = prepared.entrants.map((entrant) => entrant.source);
      battle.recording.then(
        // Straight into playback.
        (recording) => computation.current === battle && watch(recording, sources, setUpOn),
        (error: Error) => {
          if (computation.current !== battle) return;
          tell(`The battle could not be computed: ${error.message}`);
          abandon();
        },
      );
    } catch (error) {
      tell(
        error instanceof Error
          ? `The battle could not be started: ${error.message}`
          : "The battle could not be started.",
      );
    } finally {
      starting.current = false;
    }
  };

  /** Watches a recording file in place of the battle on screen. Reading it runs no program. */
  const load = async (file: File) => {
    opening.current = file;
    let read: RecordingRead;
    try {
      read = await openRecording(file);
    } catch {
      read = { ok: false, problem: "The file could not be read." };
    }
    // A large file takes a while to unpack: a battle run or a file chosen since is what the player wants now.
    if (opening.current !== file) return;
    opening.current = null;
    // A refused file changes nothing: the battle on screen stays.
    if (!read.ok) return tell(`${file.name}: ${read.problem}`);
    computation.current?.cancel();
    computation.current = null;
    watch(read.recording, [], null, file.name);
    setScreen("battle");
  };

  /** Hands the player the recording as a file. */
  const save = async (recording: Recording) => {
    try {
      download(recordingFileName(recording), await packRecording(recording), "application/gzip");
    } catch {
      tell("The recording could not be saved.");
    }
  };

  /** Goes from the battle to the other screen. The battle is paused, and keeps its place. */
  const leave = () => {
    if (phase.is === "watching") phase.playback.pause();
    setScreen("setup");
  };

  return {
    phase,
    screen,
    messages,
    tell,
    dismiss: (message: string) => setMessages((had) => had.filter((kept) => kept !== message)),
    run,
    abandon: () => abandon("Battle abandoned. Nothing was recorded."),
    load,
    save,
    leave,
    /** Goes back to the battle, where it was left. */
    goBack: () => setScreen("battle"),
  };
}

export type Battle = ReturnType<typeof useBattle>;
