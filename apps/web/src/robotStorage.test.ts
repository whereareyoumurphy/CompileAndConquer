import type { Robot } from "./robotStorage.ts";
import { describeRobotStorage } from "./robotStorage.contract.ts";
import { createMemoryStorage } from "./robotStorage.ts";

describeRobotStorage("in memory", () => {
  const kept = new Map<string, Robot>();
  return () => createMemoryStorage(kept);
});
