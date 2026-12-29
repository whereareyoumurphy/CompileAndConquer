// PROTOTYPE. Serves the built pages over https and writes down what the phone sends back.
//   node phoneServer.mjs <folder with cert.pem and key.pem> [address to listen on] [address the phone uses]
import fs from "node:fs"; import https from "node:https"; import path from "node:path"; import { fileURLToPath } from "node:url";
const [, , dir, listen = "127.0.0.1", shown = "localhost"] = process.argv, dist = path.join(path.dirname(fileURLToPath(import.meta.url)), "dist"), port = 4443, log = path.join(dir, "results.jsonl");
const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".wasm": "application/wasm", ".json": "application/json", ".ttf": "font/ttf", ".svg": "image/svg+xml" };
https.createServer({ cert: fs.readFileSync(path.join(dir, "cert.pem")), key: fs.readFileSync(path.join(dir, "key.pem")) }, (req, res) => {
  const url = new URL(req.url, "https://x");
  if (req.method === "POST" && url.pathname === "/result") { let b = ""; req.on("data", (d) => { b += d; if (b.length > 1e5) req.destroy(); }); req.on("end", () => { try { fs.appendFileSync(log, JSON.stringify({ at: new Date().toISOString(), from: req.socket.remoteAddress, ...JSON.parse(b) }) + "\n"); res.writeHead(204).end(); } catch { res.writeHead(400).end(); } }); return; }
  if (url.pathname === "/address") return void res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ origin: `https://${shown}:${port}` }));
  const file = path.join(dist, path.normalize(decodeURIComponent(url.pathname === "/" ? "/index.html" : url.pathname)));
  if (req.method !== "GET" || !file.startsWith(dist + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return void res.writeHead(404).end();
  res.writeHead(200, { "content-type": types[path.extname(file)] ?? "application/octet-stream", "cache-control": "no-store" }); fs.createReadStream(file).pipe(res);
}).listen(port, listen, () => console.log(`https://${listen}:${port}`));
