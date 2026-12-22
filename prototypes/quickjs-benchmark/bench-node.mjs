// PROTOTYPE - run with: node bench-node.mjs
import { newQuickJSWASMModule, RELEASE_SYNC } from 'quickjs-emscripten';
import { runBench } from './bench-core.js';
import { writeFileSync } from 'node:fs';
const r = await runBench(() => newQuickJSWASMModule(RELEASE_SYNC), () => performance.now(), `Node ${process.version}`);
writeFileSync('results-node.json', JSON.stringify(r, null, 2));
console.log(JSON.stringify(r, null, 2));
