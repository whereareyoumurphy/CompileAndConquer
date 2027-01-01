import { useRef } from "react";

interface Props {
  className: string | undefined;
  disabled?: boolean;
  /** What the file is, for whoever cannot see the button. */
  label: string;
  onFile: (file: File) => void;
  children: React.ReactNode;
}

/** A button that asks the player for a file. */
export function FileButton({ className, disabled, label, onFile, children }: Props) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <button type="button" className={className} disabled={disabled} onClick={() => input.current!.click()}>
        {children}
      </button>
      <input
        ref={input}
        // Every type of file is offered: a file is judged by what is in it, not by its name.
        type="file"
        hidden
        aria-label={label}
        onChange={(event) => {
          const file = event.target.files?.[0];
          // Cleared so that choosing the same file again is still a choice.
          event.target.value = "";
          if (file) onFile(file);
        }}
      />
    </>
  );
}
