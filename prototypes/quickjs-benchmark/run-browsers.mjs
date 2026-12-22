// PROTOTYPE - run with: node run-browsers.mjs  (after: npx esbuild browser-worker.js --bundle --format=esm --outfile=dist/worker.js)
import http from 'node:http';
import { readFileSync, writeFileSync, existsSync, copyFileSync, mkdirSync } from 'node:fs';
import puppeteer from 'puppeteer-core';
mkdirSync('dist', { recursive: true });
copyFileSync('node_modules/@jitl/quickjs-wasmfile-release-sync/dist/emscripten-module.wasm', 'dist/quickjs.wasm');
writeFileSync('dist/index.html', `<!doctype html><title>PROTOTYPE quickjs benchmark</title><script type="module">
  const w = new Worker('worker.js', { type: 'module' }); w.onmessage = e => { window.__result = e.data; }; w.onerror = e => { window.__result = { error: e.message }; }; w.postMessage(navigator.userAgent);
</script>`);
const types = { html: 'text/html', js: 'text/javascript', wasm: 'application/wasm' };
const server = http.createServer((req, res) => { const f = 'dist' + (req.url === '/' ? '/index.html' : req.url.split('?')[0]);
  if (!existsSync(f)) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'content-type': types[f.split('.').pop()] }); res.end(readFileSync(f)); }).listen(0);
const port = server.address().port;
const only = process.env.ONLY;
const browsers = [
  ['chrome', { executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe' }],
  ['edge', { executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe' }],
  ...(process.env.FIREFOX ? [['firefox', { browser: 'firefox', executablePath: process.env.FIREFOX }]] : []),
].filter(b => !only || b[0] === only);
for (const [name, opts] of browsers) {
  try { const b = await puppeteer.launch({ headless: true, ...opts }); const page = await b.newPage(); await page.goto(`http://localhost:${port}/`);
    await page.waitForFunction('window.__result', { timeout: 240000 }); const r = await page.evaluate('window.__result'); await b.close();
    writeFileSync(`results-${name}.json`, JSON.stringify(r, null, 2));
    if (r.error) { console.log(name, 'ERROR', r.error); continue; }
    console.log(name, r.where.replace(/.*(Chrome|Firefox)\/([\d.]+).*?(Edg\/[\d.]+)?$/, '$1 $2 $3'), '| load', r.moduleLoadMs, 'ms | handles', r.handles.battleMsAll.join('/'), 'fp', r.handles.fingerprint, '| prelude', r.prelude.battleMsAll.join('/'), 'fp', r.prelude.fingerprint,
      '| interrupts', r.handles.interruptsPerRobot[0], r.prelude.interruptsPerRobot[0], '| calib', Object.values(r.calibrate).map(c => c.interrupts + '@' + c.msPerInterrupt).join(' '), '| overrun', Object.values(r.overrun).map(o => o.msToStopMedian ?? o.stopped).join(' '));
  } catch (e) { console.log(name, 'FAILED', String(e).slice(0, 300)); }
}
server.close();
