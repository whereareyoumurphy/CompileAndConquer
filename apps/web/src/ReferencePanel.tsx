import { defaultRuleset, type Ruleset } from "@compile-and-conquer/engine";
import { useMemo, useState } from "react";
import { apiReference, type ApiEntry, type ApiSection } from "./apiReference.ts";
import { findInGuide, guide, OpenSample } from "./referenceGuide.tsx";
import styles from "./ReferencePanel.module.css";
import robotApi from "./robotApi.d.ts?raw";

/** The sections of the declarations in the order a player meets them, under titles in the player's words. */
const SECTIONS: [declared: string, title: string, about: string][] = [
  [
    "Handlers",
    "Handlers",
    "What your program asks the game to run. Call these once, in setup, with the function to run.",
  ],
  [
    "Actions",
    "Actions",
    "What your program asks of its robot. Each answers a reply; a scan answers a reply plus where it looked and what it found.",
  ],
  [
    "Readings (fixed for the whole tick)",
    "Readings",
    "What your program can read. They are fixed for the whole tick: they tell how things stood at the end of the tick before.",
  ],
  ["Helpers", "Helpers", "Small things that save working them out yourself."],
  ["Plain values", "What actions and scans answer", "The kinds of value the functions above hand back."],
];

/** The API as the declarations give it: what the editor checks every program against. */
const DECLARED = apiReference(robotApi);
const API: ApiSection[] = SECTIONS.flatMap(([declared, title]) => {
  const section = DECLARED.find((candidate) => candidate.title === declared);
  return section ? [{ title, entries: section.entries }] : [];
});
const ABOUT = new Map(SECTIONS.map(([, title, about]) => [title, about]));

/** Text from the declarations, with what they put between backticks shown as code. */
function Said({ text }: { text: string }) {
  return <>{text.split("`").map((piece, i) => (i % 2 === 1 ? <code key={i}>{piece}</code> : piece))}</>;
}

/** Whether an entry has all the words being looked for, in its name, how it is called, what is said of it or its parts. */
function has(entry: ApiEntry, words: readonly string[]): boolean {
  const all = [entry.signature, entry.doc, ...entry.members.flatMap((member) => [member.signature, member.doc])]
    .join(" ")
    .toLowerCase();
  return words.every((word) => all.includes(word));
}

function Entry({ entry, rules }: { entry: ApiEntry; rules: Ruleset }) {
  // The ruleset's numbers are shown with the values battles are fought under.
  const valued = entry.name === "RulesetNumbers";
  return (
    <li className={styles.entry}>
      <code className={styles.signature}>{entry.signature}</code>
      {entry.doc && (
        <p>
          <Said text={entry.doc} />
        </p>
      )}
      {entry.members.length > 0 && (
        <table className={styles.members}>
          <tbody>
            {entry.members.map((member) => (
              <tr key={member.name}>
                <td>
                  <code>{member.signature}</code>
                </td>
                {valued && <td className={styles.value}>{rules[member.name as keyof typeof rules]}</td>}
                <td>
                  <Said text={member.doc} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </li>
  );
}

interface Props {
  /** Opens a sample robot's program, by the robot's name. */
  onSample: (name: string) => void;
  /** The ruleset whose numbers are given: the one battles are fought under, unless a test asks for another. */
  rules?: Ruleset;
}

/**
 * The reference for writing a robot's program: how a program works and what the rules are,
 * in words, then everything a program can use. The second part is read from the
 * declarations the editor checks programs against, and every number is the ruleset's own,
 * so neither can fall out of step with the game.
 */
export function ReferencePanel({ onSample, rules = defaultRuleset }: Props) {
  const [looking, setLooking] = useState("");
  const looked = looking.trim().toLowerCase();
  const { explained, listed } = useMemo(() => {
    const sections = guide(rules);
    if (looked === "") return { explained: sections, listed: API };
    const words = looked.split(/\s+/);
    return {
      explained: findInGuide(sections, words),
      listed: API.map((section) => ({
        ...section,
        entries: section.entries.filter((entry) => has(entry, words)),
      })).filter((section) => section.entries.length > 0),
    };
  }, [looked, rules]);

  const inWords = explained.map(({ title, blocks }) => (
    <section key={title}>
      <h2 id={`reference-${title}`}>{title}</h2>
      {blocks}
    </section>
  ));
  const inTheApi = listed.map((section) => (
    <section key={section.title}>
      <h2 id={`reference-${section.title}`}>{section.title}</h2>
      {looked === "" && <p>{ABOUT.get(section.title)}</p>}
      <ul className={styles.entries}>
        {section.entries.map((entry) => (
          <Entry key={entry.name} entry={entry} rules={rules} />
        ))}
      </ul>
    </section>
  ));

  return (
    <section className={styles.reference} aria-label="Program reference">
      <div className={styles.bar}>
        <input
          className={styles.search}
          type="search"
          aria-label="Find in the reference"
          placeholder="Find in the reference: scan, shield, ammo…"
          value={looking}
          onChange={(event) => setLooking(event.target.value)}
        />
      </div>
      <div className={styles.body}>
        <OpenSample value={onSample}>
          {looked === "" ? (
            <>
              <nav className={styles.contents} aria-label="Contents">
                {[...explained, ...listed].map(({ title }) => (
                  <a
                    key={title}
                    href={`#reference-${title}`}
                    onClick={(event) => {
                      // The page itself never scrolls: only this panel does.
                      event.preventDefault();
                      document.getElementById(`reference-${title}`)?.scrollIntoView({ block: "start" });
                    }}
                  >
                    {title}
                  </a>
                ))}
              </nav>
              {inWords}
              {inTheApi}
            </>
          ) : (
            // Whoever looks something up most likely wants how it is called, so that comes first.
            <>
              {inTheApi}
              {inWords}
            </>
          )}
        </OpenSample>
        {explained.length + listed.length === 0 && <p>Nothing in the reference has "{looking.trim()}".</p>}
      </div>
    </section>
  );
}
