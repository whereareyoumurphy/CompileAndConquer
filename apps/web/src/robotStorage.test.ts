import { describeRobotStorage } from "./robotStorage.contract.ts";
import { createMemoryStorage, type MemoryStore } from "./robotStorage.ts";

describeRobotStorage("in memory", () => {
  const kept: MemoryStore = { robots: new Map(), setup: null, radar: null };
  return () => createMemoryStorage(kept);
});
