/** The input the last file was asked for with. */
let asking: HTMLInputElement | null = null;

/**
 * Asks the player for a file. What is pressed to ask may leave the page before they have chosen, as when the window
 * changes size or a battle opens, so the input is no part of it and the choice still arrives.
 */
export function chooseFile(onFile: (file: File) => void): void {
  asking?.remove();
  const input = document.createElement("input");
  asking = input;
  // Every type of file is offered: a file is judged by what is in it, not by its name.
  input.type = "file";
  input.hidden = true;
  input.addEventListener("change", () => {
    const file = input.files?.[0];
    input.remove();
    if (file) onFile(file);
  });
  // On the page, since not every browser tells of a choice made with an input that is not.
  document.body.append(input);
  input.click();
}
