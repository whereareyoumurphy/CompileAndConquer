import { Component, type ReactNode } from "react";
import styles from "./BattleScreen.module.css";

interface Props {
  children: ReactNode;
  /** Asked for when the player wants the editor fetched again. */
  onRetry(): void;
  onClose(): void;
}

/**
 * Keeps a code editor that could not be loaded from taking the rest of the screen with it:
 * the editor is fetched only when opened, and that can fail when the battle on screen is
 * the only copy of its recording.
 */
export class EditorBoundary extends Component<Props, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className={styles.editorLoading} role="alert">
        <p>The editor could not be loaded. Your program and the battle are unharmed.</p>
        <div className={styles.choices}>
          <button type="button" className={styles.button} onClick={this.props.onRetry}>
            Try again
          </button>
          <button type="button" className={styles.button} onClick={this.props.onClose}>
            Close
          </button>
        </div>
      </div>
    );
  }
}
