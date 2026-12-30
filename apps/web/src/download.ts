/** Hands the player a file to save, through the browser's own download. */
export function download(fileName: string, contents: string | Blob, type: string): void {
  const url = URL.createObjectURL(new Blob([contents], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  // The browser has taken the file by the time this task ends.
  setTimeout(() => URL.revokeObjectURL(url), 0);
}
