// ALTERNATIVE STYLE, for comparison only: the Spinner again, with everything
// hanging off a "bot" object instead of plain global commands.
export {};

declare const bot: {
  turretHeading: number;
  scan(heading: number, width: number): ScanResult;
  aimTo(heading: number): Reply;
  fire(weapon: Weapon): Reply;
  onTick(handler: () => void): void;
  angleBetween(from: number, to: number): number;
};

const SLICE = 30;
let look = 0;

bot.onTick(() => {
  const seen = bot.scan(look, SLICE);

  if (seen.robots.length === 0) {
    look = (look + SLICE) % 360;
    return;
  }

  const target = seen.robots[0];
  look = target.bearing;
  bot.aimTo(target.bearing);

  const off = Math.abs(bot.angleBetween(bot.turretHeading, target.bearing));
  if (off < 3) bot.fire("gun");
});
