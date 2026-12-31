import { fileURLToPath } from "node:url";
import { generate } from "selfsigned";
import { preview } from "vite";

/** Serves the built game, and nothing else, over https at one of this computer's addresses. Gives the certificate it made. */
export async function serveToPhone(address: string, port: number) {
  const { cert, private: key } = await certificateFor(address);
  const server = await preview({
    root: fileURLToPath(new URL(".", import.meta.url)),
    configFile: false,
    // An address that leads to no file is answered with "not found", not with the game.
    appType: "mpa",
    // At this one address, so that the computer's other networks do not get the game too.
    preview: { host: address, port, strictPort: true, https: { cert, key } },
  });
  return { cert, close: () => server.close() };
}

/** A certificate for the address, and its key. They are made afresh at every start and never written to a file. */
function certificateFor(ip: string) {
  const day = 24 * 60 * 60 * 1000;
  return generate([{ name: "commonName", value: "Compile & Conquer" }], {
    algorithm: "sha256",
    // From yesterday, for a phone whose clock is behind.
    notBeforeDate: new Date(Date.now() - day),
    notAfterDate: new Date(Date.now() + 90 * day),
    extensions: [
      { name: "basicConstraints", cA: false },
      { name: "keyUsage", digitalSignature: true, keyEncipherment: true },
      { name: "extKeyUsage", serverAuth: true },
      { name: "subjectAltName", altNames: [{ type: 7, ip }] },
    ],
  });
}
