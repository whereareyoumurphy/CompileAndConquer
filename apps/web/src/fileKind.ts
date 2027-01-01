/** The two kinds of file the game writes. */
export type FileKind = "recording" | "robots";

/** What a file of each kind begins with, however it is spaced. The game writes nothing before it. */
const BEGINS: Record<FileKind, RegExp> = {
  recording: /^\s*\{\s*"header"\s*:\s*\{\s*"formatVersion"\s*:/,
  robots: /^\s*\{\s*"robotsFormatVersion"\s*:/,
};

/** Which kind of file a text is, or begins, whatever its version; null if it is neither. */
export function kindOfText(text: string): FileKind | null {
  if (BEGINS.recording.test(text)) return "recording";
  return BEGINS.robots.test(text) ? "robots" : null;
}

/** More than enough of a file to tell its kind by, in bytes. */
const START = 4096;

/** Whether these are the two bytes every gzip file starts with, which no JSON does. */
export const isGzip = (bytes: Uint8Array) => bytes[0] === 0x1f && bytes[1] === 0x8b;

/**
 * Which kind of file this is, gzipped or not, from its first few bytes: a file of any size
 * can be asked about. Throws only if the file itself cannot be read.
 */
export async function kindOfFile(file: Blob): Promise<FileKind | null> {
  const start = new Uint8Array(await file.slice(0, START).arrayBuffer());
  if (!isGzip(start)) return kindOfText(new TextDecoder().decode(start));
  const reader = new Blob([start]).stream().pipeThrough(new DecompressionStream("gzip")).getReader();
  try {
    // What the first bytes unpack to comes before any complaint that the rest is missing.
    return kindOfText(new TextDecoder().decode((await reader.read()).value));
  } catch {
    return null;
  } finally {
    void reader.cancel().catch(() => {});
  }
}

/** Why a file of the other kind is refused by each button that opens files, and which button it is for. The one for recordings has a name of its own on a phone. */
export const WRONG_BUTTON = {
  import: (recordingButton = "Load recording") =>
    `This is a recording, not a robot file. Open it with ${recordingButton}.`,
  loadRecording: "This is a robot file, not a recording. Bring it in with Import.",
};
