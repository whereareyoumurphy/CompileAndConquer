/** When something was last edited, as the player reads it, from the time as it is kept. */
export const whenEdited = (edited: string) =>
  new Date(edited).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
