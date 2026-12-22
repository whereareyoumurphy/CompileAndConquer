// PROTOTYPE - the benchmark inside a Web Worker. Bundled by esbuild into dist/worker.js.
import { newQuickJSWASMModuleFromVariant, newVariant } from 'quickjs-emscripten-core';
import RELEASE_SYNC from '@jitl/quickjs-wasmfile-release-sync';
import { runBench } from './bench-core.js';
self.onmessage = async e => {
  try {
    const wasmBinary = await (await fetch('quickjs.wasm')).arrayBuffer();
    const variant = newVariant(RELEASE_SYNC, { wasmBinary });
    self.postMessage(await runBench(() => newQuickJSWASMModuleFromVariant(variant), () => performance.now(), e.data));
  } catch (err) { self.postMessage({ error: String(err && err.stack || err) }); }
};
