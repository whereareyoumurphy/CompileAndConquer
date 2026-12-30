import styles from "./Playground.module.css";

interface Props {
  messages: readonly string[];
  onDismiss: (message: string) => void;
}

/** What the player has been told, under the top bar of whichever screen is open. Each message stays until it is dismissed. */
export function Messages({ messages, onDismiss }: Props) {
  return (
    <div className={styles.messages}>
      {messages.map((message) => (
        <div key={message} role="alert" className={styles.message}>
          <span>{message}</span>
          <button type="button" className={styles.smallButton} onClick={() => onDismiss(message)}>
            Dismiss
          </button>
        </div>
      ))}
    </div>
  );
}
