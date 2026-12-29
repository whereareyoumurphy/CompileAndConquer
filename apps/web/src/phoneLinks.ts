import QRCode from "qrcode";
// PROTOTYPE. Shown on the desktop: links and QR codes of growing length for the phone to open.
const { origin } = (await (await fetch("/address")).json()) as { origin: string };
const link = (kind: string, total: number) => {
  const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
  const make = (n: number) => { let data = "", s = 0, x = 7; for (let i = 0; i < n; i++) { x = (x * 1103515245 + 12345) & 0x7fffffff; const c = letters[(x >> 16) % 64]!; data += c; s = (s * 31 + c.charCodeAt(0)) >>> 0; } return `${origin}/link.html#${kind}.${n}.${s}.${data}`; };
  let n = total; while (make(n).length > total) n--; return make(n);
};
const code = async (into: string, text: string, label: string, scale: number) => { const f = document.createElement("figure"), c = document.createElement("canvas"); await QRCode.toCanvas(c, text, { errorCorrectionLevel: "L", scale, margin: 4 }); f.append(c, Object.assign(document.createElement("figcaption"), { textContent: label })); document.getElementById(into)!.append(f); };
await code("open", `${origin}/phone.html`, `${origin}/phone.html`, 6);
for (const n of [1000, 2000, 4000, 8000, 16000, 32000]) { const b = document.createElement("button"); b.textContent = `Copy ${n.toLocaleString()} characters`; b.onclick = async () => { await navigator.clipboard.writeText(link("message", n)); b.textContent = "Copied " + n.toLocaleString(); }; document.getElementById("send")!.append(b); }
for (const n of [300, 800, 1500, 2200, 2900]) await code("codes", link("qr", n), `${n} characters`, 4);
