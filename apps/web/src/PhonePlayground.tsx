import { systemArenas } from "@compile-and-conquer/engine";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Armoury } from "./armoury.ts";
import { battleEntries, checkVersions } from "./battleEntries.ts";
import { ComputingPanel } from "./ComputingPanel.tsx";
import { Messages } from "./Messages.tsx";
import { PhoneBattle, type PhoneViewChoices } from "./PhoneBattle.tsx";
import styles from "./PhonePlayground.module.css";
import { phoneLineUp, phoneRefusal, tidyPhoneSetup, withoutRobot, type PhoneSetup } from "./phoneSetup.ts";
import { PhoneSetupScreen } from "./PhoneSetupScreen.tsx";
import type { Robot, RobotStorage } from "./robotStorage.ts";
import { sampleRobots } from "./sampleRobots.ts";
import { newSeed, type Battle } from "./useBattle.ts";
import type { Refusals } from "./versionChecks.ts";

interface Props {
  battle: Battle;
  armoury: Armoury;
  /** Where the setup is remembered from one visit to the next. */
  remembered: Pick<RobotStorage, "readPhoneSetup" | "writePhoneSetup">;
  /** The robots as another part of the page last had them. A new list is the sign to read them again: another tab may have changed them since. */
  latest: Robot[] | null;
  /** True while something is being done to the robots. */
  busy: boolean;
  /** Brings in the robots of a file. */
  onImport: (file: File) => void;
  /** Deletes a robot, and gives whether it was done. */
  onDelete: (robot: string) => Promise<boolean>;
}

const known = (robots: readonly Robot[]) => ({
  arenas: systemArenas.map((arena) => arena.name),
  samples: sampleRobots.map((sample) => sample.name),
  robots,
});

/**
 * The Playground on a phone: a screen to set up a battle on, and the battle, which fills the other. There is no
 * editor: robots are brought in as files, and can be deleted, but not made or changed.
 */
export function PhonePlayground({ battle, armoury, remembered, latest, busy, onImport, onDelete }: Props) {
  const { phase, screen } = battle;
  /** The setup as the player last left it; null until what was remembered has been read. */
  const [setup, setSetup] = useState<PhoneSetup | null>(null);
  const [robots, setRobots] = useState<Robot[]>([]);
  /** Which versions of the robots cannot fight. */
  const [refusals, setRefusals] = useState<Refusals>(new Map());
  /** What the player chose to see of a battle, kept from one battle to the next. */
  const [view, setView] = useState<PhoneViewChoices>({ radar: "chosen", nameTags: true });

  useEffect(() => {
    let current = true;
    void (async () => {
      const kept = await remembered.readPhoneSetup().catch(() => null);
      const read = await armoury.robots().catch(() => []);
      if (!current) return;
      setRobots(read);
      // What has been chosen here since stands.
      setSetup((had) => tidyPhoneSetup(had ?? kept, known(read)));
      // If they cannot be checked now, Run says what is wrong.
      const found = await checkVersions(read).catch(() => null);
      if (current && found) setRefusals(found);
    })();
    return () => {
      current = false;
    };
  }, [armoury, remembered, latest]);

  const latestSetup = useRef(setup);
  useLayoutEffect(() => {
    latestSetup.current = setup;
  });

  const change = (next: PhoneSetup) => {
    setSetup(next);
    void remembered.writePhoneSetup(next).catch(() => {});
  };

  /** Computes a battle from the setup and plays it. */
  const run = (seed: number) =>
    battle.run(seed, "phone", async () => {
      const all = await armoury.robots();
      const chosen = tidyPhoneSetup(setup, known(all));
      const refused = phoneRefusal(chosen);
      if (refused) return { refused };
      const entrants = phoneLineUp(chosen, all, sampleRobots);
      const made = await battleEntries(entrants);
      if ("refused" in made) return made;
      return { arena: chosen.arena, minutes: chosen.minutes, entrants, entries: made.entries };
    });

  return (
    <main className={styles.screen}>
      <Messages messages={battle.messages} onDismiss={battle.dismiss} />
      {screen === "setup" &&
        (setup ? (
          <PhoneSetupScreen
            setup={setup}
            onChange={change}
            arenas={systemArenas}
            samples={sampleRobots}
            robots={robots}
            refusals={refusals}
            busy={busy}
            onImport={onImport}
            onOpenRecording={(file) => void battle.load(file)}
            onDelete={async (robot) => {
              // Written, so that its places stay empty even if it is brought in again. What was changed meanwhile stands.
              if (await onDelete(robot)) change(withoutRobot(latestSetup.current ?? setup, robot));
            }}
            onRun={() => void run(newSeed())}
          />
        ) : (
          <p className={styles.reading}>Reading your setup…</p>
        ))}
      {screen === "battle" && phase.is === "computing" && (
        <ComputingPanel tick={phase.tick} timeLimit={phase.timeLimit} onCancel={battle.abandon} />
      )}
      {screen === "battle" && phase.is === "watching" && (
        <PhoneBattle
          recording={phase.recording}
          playback={phase.playback}
          sources={phase.sources}
          view={view}
          onView={(changed) => setView({ ...view, ...changed })}
          onLeave={battle.leave}
          onRunAgain={() => void run(newSeed())}
          // The same start is the battle on screen's seed with the setup as it stands: a recording from a file, or a battle set up on the computer's layout, was no battle of this setup's.
          onSameStart={phase.setUpOn === "phone" ? () => void run(phase.recording.header.seed) : undefined}
          onSave={() => void battle.save(phase.recording)}
        />
      )}
    </main>
  );
}
