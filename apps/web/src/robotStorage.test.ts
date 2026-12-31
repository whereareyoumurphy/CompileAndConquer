import { describeRobotStorage } from "./robotStorage.contract.ts";
import { createMemoryStorage, type MemoryStore } from "./robotStorage.ts";

describeRobotStorage("in memory", () => {
  const kept: MemoryStore = { robots: new Map(), setup: null, phoneSetup: null, radar: null };
  return () => createMemoryStorage(kept);
});
