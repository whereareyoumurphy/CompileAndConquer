import { createSocket } from "node:dgram";
import { isIPv4 } from "node:net";
import { fileURLToPath } from "node:url";
import { generate } from "selfsigned";
import { preview } from "vite";

// Serves the built game over https on the home network, for a phone to open: `pnpm serve:phone`, from the
// repo root, which builds it first. It takes this computer's address on that network, where the one it finds
// is not the right one, and a port.

// Always the same port, unless another is asked for: a browser keeps robots by address, and the port is part of it.
const [address = await networkAddress(), port = "4443"] = process.argv.slice(2);
if (!isIPv4(address)) stop(`"${address}" is not an address such as 192.168.1.20.`);
if (!/^\d+$/.test(port) || Number(port) < 1 || Number(port) > 65535) stop(`"${port}" is not a port.`);

const { cert, private: key } = await certificateFor(address);
try {
  await preview({
    root: fileURLToPath(new URL(".", import.meta.url)),
    configFile: false,
    // An address that leads to no file is answered with "not found", not with the game.
    appType: "mpa",
    // At this one address, so that the computer's other networks do not get the game too.
    preview: { host: address, port: Number(port), strictPort: true, https: { cert, key } },
  });
} catch (error) {
  stop(
    `The game could not be served at ${address}, port ${port}: ${error instanceof Error ? error.message : String(error)}`,
  );
}
console.log(`
On a phone on the same Wi-Fi, open:

  https://${address}:${port}/

The browser will warn about the certificate: see "Play on a phone" in README.md.
Press Ctrl+C to stop.
`);

/** This computer's address on the network that it reaches others through, and not on one inside it, such as a virtual machine's. */
async function networkAddress(): Promise<string> {
  const socket = createSocket("udp4");
  try {
    return await new Promise<string>((resolve, reject) => {
      socket.once("error", reject);
      // Only asks the system which way it would go. Nothing is sent, and the address, kept for examples, is nobody's.
      // Without a callback, since one would be given the error in place of the listener above.
      socket.once("connect", () => resolve(socket.address().address));
      socket.connect(9, "192.0.2.1");
    });
  } catch {
    return stop("This computer does not seem to be on a network. Connect it to the Wi-Fi that the phone is on.");
  } finally {
    socket.close();
  }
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

function stop(message: string): never {
  console.error(message);
  process.exit(1);
}
