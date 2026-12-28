# What phone browsers allow a battle to do

Research for [issue #58](https://github.com/whereareyoumurphy/BattleBots/issues/58), part of the map in [issue #53](https://github.com/whereareyoumurphy/BattleBots/issues/53).

Researched on 2026-12-28. This document reports facts and trade-offs. It does not make the choice; a later ticket does.

## How to read this

- **Browser support** comes from MDN's [browser compatibility data](https://github.com/mdn/browser-compat-data), package version 8.1.14 (2026-12-17), marked "MDN data" below. It lists Safari 27.3 (2026-12-14) and Chrome for Android 159 (2026-12-08) as current.
- **Browser behaviour** comes from WebKit, Chromium, Apple, Google and Android documentation, bug trackers and source code. Source code was read on the main branches on 2026-12-28. It may be ahead of what is in the shops.
- **Measured** means run for this ticket on a Windows desktop in Node 24, using this repo's engine. Sizes carry over to a phone roughly; times do not.
- **Inference** marks reasoning that no source states.
- **No real phone was used.** What that leaves open is listed at the end.

## Summary

| Question | iPhone (Safari) | Android (Chrome) |
|---|---|---|
| Can it compute a battle? | Yes: WebAssembly and module workers are supported | Yes, the same |
| Memory limit | No published figure; the system may end the page | No published figure; the system may end the page |
| Screen locks or player changes app | The whole page is suspended "shortly after" | Page and its workers are frozen after about a minute; the system may stop Chrome sooner |
| Keep the screen on while watching | Yes, 16.4 (in home-screen apps, 18.4) | Yes |
| Robots kept in IndexedDB | Documented: deleted after 7 days of Safari use without a visit. Installing to the home screen exempts them | Kept until storage runs short |
| Does installing share the browser's robots? | **No**, storage is separate | Yes, the same profile |
| Share a `.json` file from the page | The code has no file-type list | **No**, `.json` is refused; `.txt` is allowed |
| Open a shared file straight into the site | Not possible | Only if installed, through a share target |
| Pass a robot by link | Yes; the size limit is not documented | Yes, up to 2 MB |
| Pass a robot by QR code | Small robots only, on either | Small robots only, on either |

Three findings matter most:

1. **Nothing here stops battles on phones.** The likely trouble is interruption (screen lock, changing app) and memory in long battles, not missing features.
2. **An iPhone has two separate stores of robots**, one in Safari and one in the home-screen app, and only the second is documented as safe from the 7-day rule.
3. **An imported robot needs the code editor today.** The game converts a player's program from TypeScript using Monaco, which does not support mobile browsers. This is a fact about our code, not the browsers, but it stands in the way of running imported robots on a phone.

## 1. Computing a battle

### Support

| Feature | Safari on iOS | Chrome on Android |
|---|---|---|
| WebAssembly | 11 | 57 |
| Web Workers | 5 | 18 |
| Module workers (used by `computeBattle.ts`) | 15 | 80 |

Source: MDN data.

### Memory limits

**iPhone.** Apple publishes no figure. WebKit engineers say there is not a fixed one: "on iOS the OS is free to kill any process it wants for using too much memory (too much memory is decided based on system pressure not a fixed limit)" ([WebKit bug 221530](https://bugs.webkit.org/show_bug.cgi?id=221530), 2021). Reports from bug trackers, all from particular devices and versions:

- A tester could allocate about 1 GB on a first visit but only 300 to 500 MB after a reload, and once only 28 MB, on an iPhone XS ([bug 269777](https://bugs.webkit.org/show_bug.cgi?id=269777), 2024).
- Growing WebAssembly memory after repeated reloads failed on iOS 13 to 17. WebKit believes this was fixed in iOS 18 ([bug 222097](https://bugs.webkit.org/show_bug.cgi?id=222097)).
- One WebAssembly page was ended by the system with a "per_process_limit" reason at over 1.4 GB ([bug 256703](https://bugs.webkit.org/show_bug.cgi?id=256703), 2023).
- A page ended for memory is reloaded by Safari. If it keeps happening the player sees "A problem repeatedly occurred" ([bug 300782](https://bugs.webkit.org/show_bug.cgi?id=300782), still open).

**Android.** No figure was found for Chrome. Chromium says the sandbox sets a per-process limit for page processes "on most platforms", and that a page can also fail because the whole system is out of memory ([Investigating out of memory crashes](https://chromium.googlesource.com/chromium/src/+/main/docs/memory/oom.md)). Android keeps the app on screen until last, and ends apps in the background first ([Processes and app lifecycle](https://developer.android.com/guide/components/activities/process-lifecycle)).

### What a battle uses

Measured:

| Battle | WebAssembly memory | Recording in memory | Recording as a file | Gzipped |
|---|---|---|---|---|
| 8 idle robots, 3 minutes | 16 MB | 6.5 MB | 7.0 MB | under 0.1 MB |
| 8 idle robots, 10 minutes (the longest) | 16 MB | 30 MB | 23.5 MB | 0.2 MB |
| 8 robots scanning and logging every tick, 10 minutes | not measured | 105 MB | 41 MB | 0.9 MB |
| 8 robots each holding 13 MB | 120 MB | not measured | not measured | not measured |
| 8 robots leaking memory until shut down | 207 MB | not measured | not measured | not measured |

What this suggests:

- Ordinary battles sit well below the reported trouble levels. The heavy cases (long battles with much logging, or several memory-hungry programs) come near the lowest figures reported for iPhones, so they are the ones to test.
- WebAssembly memory did not shrink when programs were shut down. It is given back when the worker ends, which the game does after every battle.
- The recording is copied from the worker to the page, so for a moment both copies exist (inference from how `postMessage` works).
- [ADR 0001](../adr/0001-programs-run-in-quickjs-webassembly.md) notes that a program can overshoot its 16 MB cap within one turn, up to about 2 GB. On a phone that would probably end the page (inference).
- Eight idle robots over 10 minutes took about 1.1 seconds on the desktop, and the scanning and logging battle 4.5 seconds. Phone times are unknown.

### Imported robots need the editor

Sample robots are converted to JavaScript when the app is built. A player's program is converted in the browser by Monaco's TypeScript worker (`programLanguage.ts`), which "loads Monaco, which is large". Monaco's own documentation asks "Is the editor supported in mobile browsers or mobile web app frameworks?" and answers "No" ([Monaco README](https://github.com/microsoft/monaco-editor/blob/main/README.md)).

It may still work for conversion alone; that is untested. The alternatives each move the work: a small type-stripper on the phone, converting on the desktop and carrying the JavaScript inside the robot file or link, or having the engine accept only JavaScript. [The earlier framework research](https://github.com/whereareyoumurphy/BattleBots/blob/research/framework-and-renderer/docs/research/framework-and-renderer.md) measured a type-stripper (Sucrase) at 47 kB gzip.

## 2. Screen lock and changing app

### iPhone

- "When you lock the screen or home out of Safari, our processes get suspended shortly after" (a WebKit engineer, [bug 207256](https://bugs.webkit.org/show_bug.cgi?id=207256), 2020). The page and its workers share that process, so a running battle stops with it (inference).
- The same comment says the `visibilitychange` event may not arrive before suspension, and is then delivered on return. Code cannot rely on being told first.
- In WebKit's source, a process about to be suspended has up to 20 seconds to get ready (`processSuspensionTimeout` in [ProcessThrottler.cpp](https://github.com/WebKit/WebKit/blob/main/Source/WebKit/UIProcess/ProcessThrottler.cpp)). It can be suspended sooner.
- A suspended page resumes where it left off, unless the system ended it for memory. Then the page loads afresh and the battle and recording are lost (inference).

### Android

- Chrome freezes a background page "(and associated workers)". This was cut from 5 minutes to 1 minute from Chrome 139 ([Chromium announcement](https://groups.google.com/a/chromium.org/g/blink-dev/c/NXZ_aTNzR2w), 2025). Chromium's source now has 1 minute as its default.
- Freezing stops new tasks but lets a running one finish ([Page Lifecycle API](https://developer.chrome.com/docs/web-platform/page-lifecycle-api)). The game computes a battle as one long task, so it would probably finish and hand over its recording when the player returns (inference).
- Android itself may act sooner. From Android 14, an app in the cached state is taken off the processor after 10 seconds ([Cached apps freezer](https://source.android.com/docs/core/perf/cached-apps-freezer)). How soon Chrome enters that state is not documented.
- Android may end a cached app at any time to free memory. The page then has to load afresh (inference).

### What this means

- A battle takes seconds, so most interruptions fall while watching rather than computing.
- **Nothing is lost by an interruption alone**: the same programs, arena and seed give the same battle, so one that was lost can be computed again, if the setup and seed were saved. Today the setup is remembered but the recording is only in memory.
- The recording could instead be written to IndexedDB. That costs storage and a write of up to tens of megabytes.
- Playback should pause when the page is hidden, and take its time from its own clock, so that it does not jump on return.

### Keeping the screen on

The Screen Wake Lock API stops the screen locking while a battle plays.

- Safari 16.4 and later; in home-screen apps only from 18.4 ([bug 254545](https://bugs.webkit.org/show_bug.cgi?id=254545)). Chrome for Android 84 and later (MDN data).
- The browser releases the lock when the page is hidden, so it must be asked for again. It may be refused, for example on low battery ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/Screen_Wake_Lock_API)).
- It does not stop the player locking the phone or changing app.

## 3. How long robots are kept

### iPhone

**The 7-day rule.** Safari's tracking prevention deletes "all other script-writeable storage after 7 days of no user interaction with the website" ([Tracking Prevention in WebKit](https://webkit.org/tracking-prevention/)). This covers IndexedDB. The days counted are days Safari is used, not calendar days: "after seven days of Safari use without user interaction on the site" ([WebKit, 2020](https://webkit.org/blog/10218/full-third-party-cookie-blocking-and-more/)).

**The rule may be softer than documented, and is changing.** A WebKit change of [10 December 2026](https://github.com/WebKit/WebKit/commit/e5f335313225d01d505a223272d2cd326833b0ff) says the general limit has been 30 days of use since 2022, with shorter limits kept for sites reached through tracking links. The change, marked experimental, stops the general deletion altogether when link filtering is on. No Safari release notes were found announcing either. The published 7 days is the safe figure to plan for.

**Installing to the home screen changes it.**

- "The first-party domain of home screen web applications is exempt from ITP's 7-day cap" ([WebKit](https://webkit.org/tracking-prevention/)).
- `navigator.storage.persist()` asks for storage that is not cleared when space runs short. WebKit grants it "based on heuristics like whether the website is opened as a Home Screen Web App" ([Updates to Storage Policy](https://webkit.org/blog/14403/updates-to-storage-policy/)). In an ordinary Safari tab, expect it to be refused.
- Since iOS 26, "every website added to the Home Screen opens as a web app" by default, with no manifest needed ([WebKit, 2025](https://webkit.org/blog/16993/news-from-wwdc25-web-technology-coming-this-fall-in-safari-26-beta/)).

**The installed app does not see Safari's robots.** A WebKit engineer wrote in 2022 that this isolation is intentional ([bug 181849](https://bugs.webkit.org/show_bug.cgi?id=181849), open). A player who imports robots in Safari and then installs the game starts with an empty armoury, and has to import them again.

**Space is not a concern.** A site may use up to 60% of the disk in Safari, and as much in a home-screen app ([Updates to Storage Policy](https://webkit.org/blog/14403/updates-to-storage-policy/)).

### Android

- There is no time limit. Chrome deletes the least recently used sites only when its overall storage limit is reached, and skips sites with persistent storage ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria)).
- Chrome decides on persistent storage without asking the player, from how much the site is used, whether it is installed or bookmarked, and whether it may send notifications ([web.dev](https://web.dev/articles/persistent-storage)).
- An installed site uses the same Chrome profile, so its robots are shared with the browser. Clearing Chrome's site data clears both ([web.dev](https://web.dev/articles/webapks)).

On both, the player can clear site data by hand, and private browsing keeps nothing after it is closed. Sample robots are unaffected, since they ship with the game.

## 4. Files

| Action | Safari on iOS | Chrome on Android |
|---|---|---|
| Choose a file with `<input type="file">` | Yes | Yes |
| Save with `<a download>` (used by `download.ts`) | 13 | 18 |
| Open the share sheet (`navigator.share`) | 12.2 | 61 |
| Share a file through it | 14 | 76 |
| Receive a shared file (`share_target`) | No | 76, installed only |
| Be the app that opens a file type (`file_handlers`) | No | No |
| Save and open pickers (`showSaveFilePicker`) | No | 132 |

Source: MDN data.

### Opening a file

A file input is the only way that works everywhere: the player saves the file to the phone, opens the game, presses Import and finds it. Neither phone offers "open this `.json` file in the game" as a website.

On Android, an installed site can appear in the share sheet and receive a file. This needs a manifest and a service worker, because a shared file arrives as a POST request ([Chrome documentation](https://developer.chrome.com/docs/capabilities/web-apis/web-share-target)). A static website can have both. iPhones have no equivalent.

### Saving a file

- On an iPhone, Safari's downloads go to the Downloads folder in the Files app ([Apple](https://support.apple.com/102440)). On Android they go to the phone's download location ([Google](https://support.google.com/chrome/answer/95759?co=GENIE.Platform%3DAndroid)).
- Downloading inside a home-screen app on an iPhone once failed silently. It was reported fixed by iOS 14.3 ([bug 209407](https://bugs.webkit.org/show_bug.cgi?id=209407)).
- `download.ts` discards its temporary address as soon as the click is over. That broke downloads on iPhones in 2020, and WebKit has since fixed it ([bug 211234](https://bugs.webkit.org/show_bug.cgi?id=211234)). Worth one test.

### Sharing a file

- `navigator.share` needs HTTPS and must follow directly from a tap ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/Navigator/share)).
- **Chrome refuses `.json`.** It allows a fixed list of file types, checked by both name and type. It includes `.txt` with `text/plain`, but not `.json` or `application/json` ([Chromium source](https://chromium.googlesource.com/chromium/src/+/main/chrome/browser/webshare/share_service_impl.cc)). On Android the limits are 10 files and 50 MB ([Android source](https://chromium.googlesource.com/chromium/src/+/main/components/browser_ui/webshare/android/java/src/org/chromium/components/browser_ui/webshare/ShareServiceImpl.java)).
- WebKit's check for whether something can be shared has no list of file types ([Navigator.cpp](https://github.com/WebKit/WebKit/blob/main/Source/WebCore/page/Navigator.cpp)).
- To share robots or recordings from both, a file would have to be named `.txt`, or fall back to a download. The import buttons accept only `.json,application/json` today, so they would need to accept text files too.

## 5. Passing a robot from desktop to phone

Measured, for the sample robots written as robot files of one version. "In a link" is the file compressed (deflate) and written in base64url. The QR column is for the whole link with a 41-character site address, at the lowest error correction (L).

| Robot | Program | Robot file | In a link | QR code size |
|---|---|---|---|---|
| Sitting Duck | 94 bytes | 544 | 308 characters | version 12 (65 squares a side) |
| Spinner | 536 | 1,003 | 630 | version 18 (89) |
| Wall-hugger | 1,552 | 2,049 | 1,220 | version 25 (117) |
| Dodger | 2,648 | 3,156 | 1,627 | version 30 (137) |
| Hunter | 5,278 | 5,857 | 2,962 | does not fit |

A robot file holds every version of the robot, so a robot that has evolved is several times larger. Sending only the latest version keeps it small.

| Way | Size limit | Needs | Trade-offs |
|---|---|---|---|
| **Link**, with the robot after the `#` | Chrome: 2 MB ([Chromium](https://chromium.googlesource.com/chromium/src/+/HEAD/docs/security/url_display_guidelines/url_display_guidelines.md)). Safari: not documented | Some way to send the link: a message, an email, a note to self | One tap to open. The part after `#` "is not sent to the server" ([MDN](https://developer.mozilla.org/en-US/docs/Web/URI/Reference/Fragment)). Messaging apps may cut long links; not verified. A link opens in the browser, which on an iPhone is not the installed app's store (see below) |
| **QR code** holding a link | 2,953 bytes at most (version 40, 177 squares a side), and about 1,270 in a version 25 code | Phone camera only | Quickest across a room; no accounts or messages. The iPhone camera shows the link to tap ([Apple](https://support.apple.com/guide/iphone/scan-a-qr-code-iphe8bda8762/ios)). Dense codes are harder to scan, and larger robots do not fit |
| **File**, by AirDrop, Quick Share, email or cloud storage | None that matters | AirDrop: a Mac ([Apple](https://support.apple.com/guide/mac-help/share-files-devices-airdrop-mh35868/mac)). Quick Share: Windows to Android ([Google](https://support.google.com/android/answer/13801258)) | Already works today with export and import. Most steps: send, save, open the game, import. Windows to iPhone has no built-in route, so email or cloud storage is needed |
| **Copy and paste** of the same text | None that matters | A shared clipboard, or a message | Works inside an installed app. Needs a paste box |

Notes:

- **Any QR code big enough for real programs is a dense one.** A robot can be split over several codes, but the phone's camera app would not join them. The game would have to scan them itself. Chrome for Android has a built-in reader (`BarcodeDetector`); in Safari it is off by default (MDN data), so a library would be needed there, plus camera permission.
- **Compression** is built into both browsers (`CompressionStream`: Safari 16.4, Chrome 80; MDN data), so links need no library.
- **Links and installed apps.** On Android a link to an installed site opens the installed app ([web.dev](https://web.dev/articles/webapks)), and storage is shared anyway. On an iPhone no source was found saying links open the home-screen app. If they open in Safari, the robot is saved in Safari's store, under the 7-day rule, and the installed app does not see it. Pasting, or scanning inside the app, avoids this.
- **A link carries a program from someone else.** It should be treated like an imported file: checked, and shown before it is saved. The sandbox already contains what it can do.
- **Recordings do not fit in links or QR codes**: even gzipped, a long one is hundreds of kilobytes. A battle's programs, arena and seed would be far smaller, but only replay the same under the same ruleset and QuickJS version.

## What could not be verified without a real phone

1. How long a battle takes to compute on a mid-range phone, and whether the heaviest ones fit in memory.
2. How soon a running battle stops after locking the screen or changing app, and whether it carries on or is lost on return.
3. Whether Safari 27 deletes robots after 7 days, 30 days, or not at all.
4. Whether Monaco can convert a program on a phone.
5. Whether `.json` files can be chosen in both file pickers, and whether the current download code works in Safari and in a home-screen app.
6. Whether a link opens the home-screen app or Safari on an iPhone.
7. The longest link Safari and common messaging apps carry whole.
8. The densest QR code that phone cameras read reliably from a computer screen.

Items 1 to 5 affect whether battles work at all on a phone. Items 6 to 8 affect only how robots get there.
