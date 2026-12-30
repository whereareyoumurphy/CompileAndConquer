import { useId, useRef } from "react";
import styles from "./Playground.module.css";

interface Props<Name extends string> {
  /** What the set of tabs is for, for a screen reader. */
  label: string;
  /** Each tab's name, what is written on it, and what it holds. */
  tabs: readonly { name: Name; title: string; content: React.ReactNode }[];
  open: Name;
  onOpen: (name: Name) => void;
}

/** Things that share one place on the screen, of which one is open. The arrow keys go from tab to tab. */
export function Tabs<Name extends string>({ label, tabs, open, onOpen }: Props<Name>) {
  const id = useId();
  const list = useRef<HTMLDivElement>(null);
  const at = tabs.findIndex(({ name }) => name === open);

  const goTo = (index: number) => {
    onOpen(tabs[index]!.name);
    (list.current!.children[index] as HTMLElement).focus();
  };

  return (
    <>
      <div ref={list} className={styles.tabs} role="tablist" aria-label={label}>
        {tabs.map(({ name, title }) => (
          <button
            key={name}
            type="button"
            role="tab"
            id={`${id}-${name}`}
            aria-selected={name === open}
            aria-controls={`${id}-content`}
            tabIndex={name === open ? 0 : -1}
            className={styles.tab}
            onClick={() => onOpen(name)}
            onKeyDown={(event) => {
              if (event.key === "ArrowRight") goTo((at + 1) % tabs.length);
              if (event.key === "ArrowLeft") goTo((at + tabs.length - 1) % tabs.length);
            }}
          >
            {title}
          </button>
        ))}
      </div>
      <div className={styles.tabContent} role="tabpanel" id={`${id}-content`} aria-labelledby={`${id}-${open}`}>
        {tabs[at]!.content}
      </div>
    </>
  );
}
