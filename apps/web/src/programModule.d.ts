/** A program that ships with the game, converted when the app is built: see programPlugin.ts. */
declare module "*?program" {
  const program: { program: string; converted: import("@compile-and-conquer/engine").ConvertedProgram };
  export default program;
}
