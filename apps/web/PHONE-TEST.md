# PROTOTYPE: trying the game on a real phone

Throwaway, never merged. `phone.html` times battles, playback, the converter, screen locks and files, and sends each answer back to the desktop. `links.html`, opened on the desktop, shows links and QR codes for the phone to open. The real game has a frame rate in its corner.

The phone and the desktop must be on the same Wi-Fi. Anyone on it can open the pages while the server runs.

1. In a folder outside the repo, make a certificate, with the desktop's Wi-Fi address in place of `ADDRESS`:

       openssl req -x509 -newkey rsa:2048 -nodes -days 30 -keyout key.pem -out cert.pem -subj "/CN=Phone test" -addext "subjectAltName=IP:ADDRESS" -addext "extendedKeyUsage=serverAuth"

2. From `apps/web`, after `pnpm install`:

       pnpm exec vite build
       node phoneServer.mjs FOLDER ADDRESS ADDRESS

3. Open `https://ADDRESS:4443/links.html` on the desktop, go past the warning, and scan the first code with the phone.

Answers are added to `results.jsonl` in that folder. Stop the server and delete the certificate afterwards.

**Known fault:** in steps 2 and 3 of `phone.html`, tapping Start more than once leaves the earlier runs going, which spoils the speed figures. Tap it once.
