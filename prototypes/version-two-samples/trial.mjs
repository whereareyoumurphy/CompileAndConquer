// Single-tactic robots, all built on Hunter, the strongest sample.
const must = (t, a, b) => { if (!t.includes(a)) throw Error("not found: " + a); return t.replace(a, b); };
const END = 'fire(useMissile ? "missile" : "gun");\n});';
const SEARCH = "  if (!target) {\n    // Search on the move";
const end = (t, code) => must(t, END, END.replace("\n});", "\n" + code + "\n});"));
const CORNER = `const cs=[[60,60],[battle.arenaWidth-60,60],[60,battle.arenaHeight-60],[battle.arenaWidth-60,battle.arenaHeight-60]];`;
// Before any movement: what to do instead of hunting. Still tracks, shields and shoots if it has a target.
const instead = (t, cond, move) => {
  t = must(t, SEARCH, `  const instead = ${cond};\n  if (instead && !target) { ${move}\n return; }\n` + SEARCH);
  return end(t, `  if (instead) { ${move} }`);
};
const count = (t) => must(must(t, "onHit((hit) => {", "let dealt = 0, taken = 0;\nonShotLanded((s) => { dealt += s.damage; });\nonHit((hit) => {\n  taken += hit.damage;"), "let wasHit", "let wasHit");
const goCorner = `${CORNER} const far=cs.map(c=>({c,d:Math.hypot(c[0]-patrol.x,c[1]-patrol.y)})).sort((a,b)=>b.d-a.d)[0].c; if(distanceTo(far[0],far[1])<30){setSpeed(0);}else{turnTo(headingTo(far[0],far[1]));setSpeed(rules.topSpeedForward);}`;
const nearCorner = `${CORNER} const far=cs.map(c=>({c,d:distanceTo(c[0],c[1])})).sort((a,b)=>a.d-b.d)[0].c; if(distanceTo(far[0],far[1])<30){setSpeed(0);}else{turnTo(headingTo(far[0],far[1]));setSpeed(rules.topSpeedForward);}`;
const list = [
  ["1", "H", (t) => instead(count(t), "dealt > taken", goCorner)],                 // hit, then run and hide while ahead
  ["2", "H", (t) => instead(t, "true", nearCorner)],                                // camps in the nearest corner
  ["3", "H", (t) => must(t, "else if (robot.shield.up) lowerShield();", "else if (target.distance < 400 && robot.energy > 10) raiseShield(target.bearing); else if (robot.shield.up) lowerShield();")], // shield whenever it can
  ["4", "H", (t) => end(t, `  if (robot.energy >= rules.chargeCost && lostFor === 0 && target.distance > 70 && target.distance < 200) { const c = aimAhead(x, y, 8); turnTo(c); if (target.distance < 130 && Math.abs(angleBetween(robot.heading, c)) < 6) charge(); }`)], // Hunter that also charges
  ["5", "H", (t) => end(t, `  if (target.distance < 200) layMine();`)],                // Hunter that also lays mines
  ["6", "H", (t) => must(t, "const useMissile = robot.missile.ready && ", "const useMissile = false && ")], // gun only
  ["7", "H", (t) => must(t, END, 'if (useMissile) fire("missile");\n});')],         // missiles only
  ["8", "H", (t) => t.replaceAll("raiseShield(", "without(")],                      // no shield
  ["9", "H", (t) => instead(t, "true", goCorner).replaceAll('fire(useMissile ? "missile" : "gun")', "0")],   // never shoots: runs to the corner furthest from whoever it saw
  ["0", "H", (t) => instead(t, "battle.tick < 720", goCorner)],                        // hides for 30 seconds, then hunts
].map(([k, b, f]) => [k, b, (t) => f(t.replaceAll("\r\n", "\n"))]);
// PROTOTYPE for "Teaching the new rules": starter program candidates. 
const starter = (miss, extra = "", setup = "") => () => `
let look: number = 0;
${setup}
onTick(() => {
${extra}
  const seen = scan(look, 30);
  if (seen.robots.length === 0) {
    look = ${miss};
    return;
  }
  const target = seen.robots[0];
  look = target.bearing;
  aimTo(look);
  if (aimedAt(look, 4) && robot.gun.ready) {
    fire("gun");
    log("fired at", target.name, "from", Math.round(target.distance));
  }
});
`;
const DRIVE = `  setSpeed(5);
  if (bumped) { turnBy(120); bumped = false; }`, BUMP = `let bumped = false;
onCollide(() => { bumped = true; });`;
list.push(["A", "P", starter("(look + 30) % 360")], ["C", "P", starter("seen.heading + 30")], ["M", "P", starter("seen.heading + 30", DRIVE, BUMP)]);
const closer = (stop, miss = "seen.heading + 30") => () => `
let look: number = 0;
let bumped = false;
onCollide(() => { bumped = true; });
onTick(() => {
  if (bumped) { turnBy(120); bumped = false; }
  const seen = scan(look, 30);
  if (seen.robots.length === 0) {
    look = ${miss};
    setSpeed(5);
    return;
  }
  const target = seen.robots[0];
  look = target.bearing;
  turnTo(look);
  setSpeed(target.distance > ${stop} ? 5 : 0);
  aimTo(look);
  if (aimedAt(look, 4) && robot.gun.ready) { fire("gun"); log("fired at", target.name, "from", Math.round(target.distance)); }
});
`;
list.push(["N", "P", closer(200)], ["Q", "P", closer(200, "(look + 30) % 360")]);
import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url";
const T = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "starter.ts"), "utf8");
list.push(["T", "P", () => T], ["U", "P", (p) => { const q = p.replace("(look + SLICE) % 360", "seen.heading + SLICE"); if (q === p) throw Error("no change"); return q; }]);
export default list;
