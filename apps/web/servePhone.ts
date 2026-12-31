import { createSocket } from "node:dgram";
import { isIPv4 } from "node:net";
import { serveToPhone } from "./phoneServer.ts";

// Serves the built game over https on the home network, for a phone to open: `pnpm serve:phone`, from the
// repo root, which builds it first. It takes this computer's address on that network, where the one it finds
// is not the right one, and a port.

// Always the same port, unless another is asked for: a browser keeps robots by address, and the port is part of it.
const [address = await networkAddress(), port = "4443"] = process.argv.slice(2);
if (!isIPv4(address)) stop(`"${address}" is not an address such as 192.168.1.20.`);
if (!/^\d+$/.test(port) || Number(port) < 1 || Number(port) > 65535) stop(`"${port}" is not a port.`);

try {
  await serveToPhone(address, Number(port));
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

function stop(message: string): never {
  console.error(message);
  process.exit(1);
}
