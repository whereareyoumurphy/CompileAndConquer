# Where to host a game with a server and a database

Research for [issue #205](https://github.com/whereareyoumurphy/CompileAndConquer/issues/205), part of the map in [issue #203](https://github.com/whereareyoumurphy/CompileAndConquer/issues/203).

Researched on 2027-01-02. This document reports facts and trade-offs. It does not make the choice; a later ticket does. It builds on [`static-hosting.md`](https://github.com/whereareyoumurphy/CompileAndConquer/blob/research/static-hosting/docs/research/static-hosting.md), which covers serving the game's files, security headers and who can be let in. Those findings are not repeated here.

## Summary

**Nothing a month while unpublished is easy, because the server and a database both run on the owner's computer with no host involved. Once published, a Node server with a database fits inside £10 a month on several hosts. They differ most on whether the server stays awake, whether the data can sit in the UK, how much of the upkeep is the owner's, and how much the code is written for one host.**

£10 was about $12.70 or €12.00 on 31 December 2026 ([European Central Bank](https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html): €1 = $1.0585 = £0.8330).

| | A rented server (Hetzner) | Fly.io | Render | Railway | Cloudflare Workers and D1 | Google Cloud Run | Vercel Functions |
|---|---|---|---|---|---|---|---|
| Kind | A whole small Linux machine, always on | Runs a container | Runs a container | Runs a container | Serverless, not Node | Runs a container on demand | Serverless Node |
| Published, cheapest that stays awake | €5.99 a month before VAT (2 processors, 4 GB) | About $4 to $11 a month | $13 a month | About $5 to $10 a month | $5 a month | Billed by use; free allowance first | $0, but non-commercial only; otherwise $20 |
| Free plan | None | $5 of use a month, card needed | Server sleeps after 15 minutes; free database deleted after 30 days | $5 of use a month; sleeps after 5 to 10 minutes; no own domain | Cannot compute a battle (10 ms limit) | 180,000 processor-seconds a month | Paused for 30 days if over its allowance |
| Limit on one request | None from the host | None from the host | None from the host | None from the host | 30 seconds of processor by default, 5 minutes at most; **128 MB of memory** | 60 minutes | 300 seconds; replies over 4.5 MB must be streamed |
| Database it offers | None; run your own on the machine | Postgres from $4 a month, or a file on a volume | Postgres from $6 a month | Postgres in a container | D1 (SQLite), 5 GB free | None free; bring one | None of its own; bring one |
| Data in the UK | No; Germany or Finland | **Yes, London** | No; Frankfurt | No; Amsterdam | No; EU can be required | London available | London available |
| Publish on a merge to `main` | Build it yourself | One command, or a GitHub workflow | Built in, can wait for the checks | Built in, can wait for the checks | Built in, or one command | Not checked | Built in |
| Same thing on the owner's computer | Yes | Yes | Yes | Yes | Yes, in Cloudflare's local emulator | Yes | Not verified |
| Tie to the host | Very low | Low | Low | Low | **High**: the server is written for Workers | Low | Medium |

Seven findings matter beyond the host itself:

1. **Nothing in version three needs a host account.** Node 24 on the owner's computer already runs the engine and has SQLite built in. Docker Desktop is installed too, so Postgres can run there. Both were checked today.
2. **Computing a battle needs about 200 MB of memory in Node, and can take far longer than 4.2 seconds.** Measured today: an ordinary eight-robot battle took about one second. Eight robots whose programs use the whole tick budget took 6 to 13 milliseconds a tick, which would be one to three minutes for a ten-minute battle.
3. **Cloudflare Workers is the one option where a battle may not fit.** The free plan allows 10 milliseconds of processor a request. The paid plan allows enough time, but its 128 MB of memory includes WebAssembly, and eight robots at their 16 MB cap fill that alone.
4. **Node does one thing at a time.** While the server computes a battle in the ordinary way, it answers nobody else. This is true on every host that runs Node.
5. **Recordings, not accounts, fill the database.** At 0.4 MB each, a free 500 MB database holds about 1,250 recordings. The longest measured, 7 MB, is over D1's 2 MB limit for one row and over Vercel's 4.5 MB limit for one reply.
6. **The region is fixed when the database is made.** Neon, Supabase, Render and D1 all say it cannot be changed afterwards. UK law treats the EU as an acceptable place for personal data, and the US only in part.
7. **A Node server in a container with Postgres or SQLite moves between most of these hosts with little change.** Only Cloudflare Workers with D1 asks for code written to its own shape.

## How to read this

- **Prices, limits and terms** come from each host's own pages, all read on 2027-01-02. Each claim links to its page. Prices are in US dollars before tax unless marked, and Hetzner's are in euros before VAT.
- **Measured** means it was tried for this ticket on `main`, with Node 24.22.1 on the owner's Windows computer. Nothing was signed up for or deployed.
- **Estimate** means arithmetic from listed prices and stated assumptions. It is not a quote.
- "Not stated" means the pages read did not say.
- A **container** is a packaged copy of the server and everything it needs, which a host runs as it stands. **Serverless** means the host runs a piece of code only while a request is being answered, and bills for that time.

## What the game needs from a host

From the ticket and the map:

- The game's files, built by Vite, served as they are today.
- A server in TypeScript on Node that keeps accounts, robots and battles, and computes battles with the engine package the browser uses.
- A database.
- Nothing a month while unpublished, and about £10 a month once published.

### What computing a battle costs

An eight-robot battle of ten minutes took 4.2 seconds on a desktop, with sample robots given enough health to last the whole time ([issue #55](https://github.com/whereareyoumurphy/CompileAndConquer/issues/55)). A battle has 24 ticks a second, so ten minutes is 14,400 ticks.

Measured today, with a throwaway script that called the engine's `runBattle` in Node. The script was not kept. Each figure is from one or two runs, so treat them as rough. The battles used the eight stand-in robots from `apps/web/src/walkers.ts` in the Open field arena, or eight copies of a test program.

| Battle | Ticks before it ended | Time | Each tick | Memory of the Node process at its peak |
|---|---|---|---|---|
| Eight stand-in robots | 2,979 | 0.8 to 1.1 s | 0.4 ms | 183 to 200 MB |
| Eight robots each holding about 8 MB | 1,548 | 1.0 s | 0.6 ms | 206 MB |
| Eight robots using the whole tick budget, none overrunning | 1,548 | 9.3 s | 6.0 ms | 139 MB |
| Eight robots overrunning the budget every tick | 1,548 | 17 to 20 s | 11 to 13 ms | 94 MB |

- **Node itself took 67 MB before any battle.** After the first battle, its JavaScript objects, mostly the recording, stood at about 48 MB and WebAssembly at about 25 MB.
- **WebAssembly memory grows with what programs hold.** Eight robots holding about 8 MB each took it from 25 MB to 92 MB. The cap is 16 MB a robot ([ADR 0001](../adr/0001-programs-run-in-quickjs-webassembly.md)), so eight robots at the cap would take about 128 MB, before the recording and Node itself.
- **A program can make a battle many times slower and stay inside the rules.** The test battles ended early through the drain, because the robots did not fight. If robots that work that hard also fought for the whole time, the arithmetic gives 26 to 56 seconds for a three-minute battle and 87 to 186 seconds for a ten-minute one. That is scaled up, not measured.
- **The recording of the first battle was 8.6 MB as JSON and 0.45 MB compressed,** in line with [issue #80](https://github.com/whereareyoumurphy/CompileAndConquer/issues/80).
- **These are desktop figures.** The cheapest instances on most hosts give a share of one processor. How much slower they are was not measured.

### Node does one thing at a time

Node runs a server's JavaScript on one thread. Node's own guide says: "While a thread is blocked working on behalf of one client, it cannot handle requests from any other clients" ([Node.js](https://nodejs.org/en/learn/asynchronous-work/dont-block-the-event-loop)). A battle that takes four seconds, computed in the ordinary way, holds up every other player for four seconds. The guide's answer for heavy work is to hand it to a pool of workers apart from the thread that answers requests. How battles are run on the server is a later ticket; the point here is that it does not depend on the host, except that a second processor only helps if the work is handed off.

### What a load might look like

Two made-up loads, to put prices side by side. Both assume ten battles a player a day. The low figure assumes one second of processor a battle, as measured for an ordinary battle. The high figure assumes 4.2 seconds, as for a forced ten-minute one.

| | Battles a month | Processor time a month | Recordings, if all were kept |
|---|---|---|---|
| 30 players | 9,000 | 9,000 to 38,000 seconds (3 to 11 hours) | 3.6 GB |
| 3,000 players | 900,000 | 0.9 to 3.8 million seconds (250 to 1,050 hours) | 360 GB |

One processor running all month is about 2.6 million seconds. So at a few thousand players, by these assumptions, battles alone could keep one processor busy most of the time. Fewer battles a player, or shorter ones, bring that down in proportion.

## Kinds of host

### A small server that is always on

A rented Linux machine. The owner installs and looks after everything on it: Node, the database, updates to the operating system, the firewall, `https` and backups. The price is fixed whatever the load.

**Hetzner Cloud**

- **Price.** The cheapest "cost-optimised" plan, CX23, has 2 shared processors, 4 GB of memory and a 40 GB disk for €5.99 a month before VAT. CAX11 is the same size on Arm processors for €6.49 ([cost-optimised plans](https://www.hetzner.com/cloud/cost-optimized)). The cheapest "regular" plan, CPX02, has 1 processor and 1 GB for €5.49 in Helsinki ([regular plans](https://www.hetzner.com/cloud/regular-performance)). €5.99 is about £4.99, or £5.99 with VAT at 20%.
- **Availability.** Every plan on both pages was marked "This product is currently unavailable. Please check back later" when read. The cost-optimised page also says "the number of available servers is limited". Whether that was a passing shortage is not known.
- **Free plan.** None found.
- **Where.** Germany and Finland in Europe, plus the USA and Singapore ([Hetzner Cloud](https://www.hetzner.com/cloud/)). No UK location.
- **Database.** None offered on the pages read. Postgres or SQLite runs on the same machine.
- **Backups.** Daily copies of the whole disk, seven kept, priced separately ([backups](https://docs.hetzner.com/cloud/servers/backups-snapshots/overview/)). The price was not on the page read.
- **Email.** Outgoing ports 25 and 465 are blocked on all cloud servers. Port 587 is open ([FAQ](https://docs.hetzner.com/cloud/servers/faq/)).
- **`https`.** The owner's job. A web server such as Caddy fetches and renews certificates by itself once the domain points at the machine ([Caddy](https://caddyserver.com/docs/automatic-https)).
- **Publishing.** Nothing is built in. A GitHub workflow that copies the new version to the machine and restarts it would have to be written and kept working.

**Others, checked briefly**

| Host | Price | Where | Note |
|---|---|---|---|
| DigitalOcean Droplets | $4 a month for 512 MB, $6 for 1 GB ([pricing](https://www.digitalocean.com/pricing/droplets)) | London is offered | Backups add 20% weekly or 30% daily. A managed Postgres starts at $15.15 a month ([databases](https://www.digitalocean.com/pricing/managed-databases)), which is over the budget by itself |
| Oracle Cloud, Always Free | $0: two small AMD machines, and Arm machines worth 2 processors and 12 GB, with 200 GB of disk ([Always Free](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm)) | London and Newport are regions ([regions](https://docs.oracle.com/en-us/iaas/Content/General/Concepts/regions.htm)); free machines must be in the account's home region | Oracle may take back a free machine it judges idle: over seven days, processor use under 20% for 95% of the time, and network use under 20%. Its free databases are Oracle's own, not Postgres or SQLite |

### Platforms that run a container

The owner hands over a container, or the source to build one, and the platform runs it, restarts it, gives it an address and `https`, and replaces it on each release. None of these limits how long one request may use the processor; the limit is the size of the instance paid for.

**Fly.io**

- **Free plan.** "You get $1 of credit with no credit card, and $5 of usage every month once you add a card." It covers a personal organisation, up to 3 machines and 5 GB of volumes. "If you use more than the month's $5, it moves to Developer automatically", which costs $0 a month and has no included use ([pricing](https://docs.fly.io/about/pricing)). No spending cap was mentioned.
- **Price.** A machine with one shared processor costs $2.19 a month with 256 MB, $3.69 with 512 MB and $6.70 with 1 GB, running all month in the cheapest regions. Frankfurt is dearer: $7.73 for 1 GB. The London price was not shown in what could be read. A volume, which is a disk that outlives releases, is $0.15 per GB a month (same page).
- **Estimate.** A 512 MB machine with a 1 GB volume for a SQLite file is $3.84 a month, inside the free $5. A 1 GB machine with the $4 Postgres is $10.70, about £8.40.
- **Sleeping.** Optional. A stopped machine is billed only for its disk. It starts on the next request in "about 2 seconds or more", or "a few hundred milliseconds" if suspended instead of stopped ([autostop](https://docs.fly.io/launch/autostop-autostart/)).
- **Where.** London and Frankfurt. Amsterdam, Stockholm and Paris are due to close in 2027 ([regions](https://docs.fly.io/reference/regions/)).
- **Database.** Managed Postgres starts at $4 a month for 256 MB of memory and up to 5 GB, with 20 connections, no pooling and no support. The next plan is $38 ([Managed Postgres](https://docs.fly.io/mpg/)). It lists automatic backups; how far back was not stated. The regions page says it is offered in London.
- **A file on a volume.** A volume sits on one physical server and is not copied elsewhere. Fly's own page warns that one machine with one volume "leaves you at risk for downtime and data loss". Daily snapshots are kept for five days by default, and up to 60 ([volumes](https://docs.fly.io/volumes/overview/)).
- **Publishing.** `fly deploy` from a computer, or the same command in a GitHub workflow with a token kept as a secret ([GitHub Actions](https://docs.fly.io/launch/continuous-deployment-with-github-actions/)). A release command can change the database's structure first, and a failure stops the release. It runs with no volumes attached, so it suits Postgres and not a SQLite file on a volume ([configuration](https://docs.fly.io/reference/configuration/)).
- **Domains.** The first ten certificates are free. A shared address is free and a dedicated one is $2 a month ([pricing](https://docs.fly.io/about/pricing)).

**Render**

- **Free plan.** A free web service has 512 MB, and Render says "Do not use them for production applications". It stops after 15 minutes without traffic and takes "about one minute" to start again. Its files are lost each time. It cannot send on ports 25, 465 or 587. A free Postgres holds 1 GB, has no backups, and expires "30 days after creation", with 14 more days to upgrade before it is deleted ([free plan](https://render.com/docs/free)).
- **Price.** The cheapest paid web service is $7 a month for 512 MB and part of a processor. The cheapest paid Postgres is $6 a month with 256 MB, plus $0.30 per GB of storage. Together, $13 a month, about £10.20. The Hobby workspace itself is $0 and includes 5 GB of traffic and two own domains ([pricing](https://render.com/pricing)).
- **Where.** Frankfurt is the only European region. A service's region cannot be changed ([regions](https://render.com/docs/regions)).
- **Backups.** Paid Postgres can be restored to any moment in the past 3 days on Hobby ([backups](https://render.com/docs/postgresql-backups)).
- **Publishing.** On a push to the chosen branch, with an option to wait until "all of your repo's CI checks pass". A pre-deploy command, for changing the database's structure, is on paid services only. Releases replace the old version without a gap, unless the service has a disk ([deploys](https://render.com/docs/deploys)).

**Railway**

- **Free plan.** $0 with $5 of use a month and no card. One project of three services, each up to 0.5 GB. Services "sleep after 5 to 10 minutes without outbound traffic and wake on the next request". No own domain ([pricing](https://railway.com/pricing)).
- **Price.** Hobby is $5 a month and includes $5 of use. Memory is about $10 per GB a month and a processor about $20 a month, both billed for what is used, and a volume $0.15 per GB. Hobby services stay on and may have two own domains (same page).
- **Estimate.** A server and a Postgres using 0.5 GB between them come to about $5 a month in memory, which the fee covers. More memory or steady processor use adds to the bill.
- **Where.** Amsterdam is the only European region ([regions](https://docs.railway.com/reference/regions)).
- **Database.** Postgres runs as a container with a volume, from Railway's template, as "a single node that Railway maintains". The page adds that "performing regular backups and monitoring the health of your database is essential" ([PostgreSQL](https://docs.railway.com/guides/postgresql)). Volume backups can be scheduled: daily kept 6 days, weekly kept 27, monthly kept 89. They are switched on from the start only in Pro workspaces ([backups](https://docs.railway.com/reference/backups)).
- **Publishing.** On a push, with a "Wait for CI" setting that holds a release until the GitHub checks finish and skips it if one fails ([autodeploys](https://docs.railway.com/guides/github-autodeploys)). A pre-deploy command runs before the new version starts, and a failure stops the release ([pre-deploy](https://docs.railway.com/guides/pre-deploy-command)).

**Others, checked briefly**

| Host | Free | Paid | Note |
|---|---|---|---|
| Google Cloud Run | 180,000 processor-seconds, 360,000 GiB-seconds of memory and 2 million requests a month ([pricing](https://cloud.google.com/run/pricing)) | $0.000024 a processor-second and $0.0000025 a GiB-second in the cheaper regions; London is in the dearer tier | A request may run 60 minutes, with up to 32 GiB ([limits](https://docs.cloud.google.com/run/quotas)). It runs only while there are requests. Google's free allowance has no SQL database ([free tier](https://docs.cloud.google.com/free/docs/free-cloud-features)), so one comes from elsewhere |
| DigitalOcean App Platform | Static sites only | $5 a month for 512 MB, plus $7 for a small Postgres ([pricing](https://www.digitalocean.com/pricing/app-platform)) | $12 a month together |
| Azure Container Apps | 180,000 processor-seconds, 360,000 GiB-seconds and 2 million requests a month ([pricing](https://azure.microsoft.com/en-us/pricing/details/container-apps/)) | Rates did not load | Azure's free SQL database gives 100,000 processor-seconds and 32 GB a month for the life of the subscription. It pauses after 15 minutes idle, and stops until next month if the allowance runs out ([free tier](https://learn.microsoft.com/en-us/azure/azure-sql/database/free-offer?view=azuresql)). It speaks SQL Server's dialect, not Postgres or SQLite |
| Cloudflare Containers | Not on the free plan | Needs Workers Paid, $5 a month, which includes 375 processor-minutes and 25 GiB-hours of memory ([pricing](https://developers.cloudflare.com/containers/pricing/)) | Reached through a Worker. Sizes run from 1/16 of a processor with 256 MiB upward. Sleeps when idle |
| AWS | New accounts get up to $200 of credit for 6 months; the account then closes unless moved to a paid plan ([free plan](https://aws.amazon.com/free/)) | Lambda's own page lists 1 million requests and 400,000 GB-seconds free a month ([Lambda](https://aws.amazon.com/lambda/pricing/)) | Not looked at further |

### Serverless platforms

**Cloudflare Workers with D1**

Workers is not Node. It is Cloudflare's own runtime, which offers "a subset of Node.js APIs" ([Node.js compatibility](https://developers.cloudflare.com/workers/runtime-apis/nodejs/)). The server would be written as a Worker.

- **Free plan.** 100,000 requests a day, and **10 milliseconds of processor a request** ([limits](https://developers.cloudflare.com/workers/platform/limits/)). An ordinary battle measured at about a second, so the free plan cannot compute one.
- **Paid plan.** $5 a month, including 10 million requests and 30 million processor-milliseconds, which is 8.3 hours. More is $0.02 per million milliseconds. A request may use 30 seconds of processor by default and 5 minutes at most ([pricing](https://developers.cloudflare.com/workers/platform/pricing/)).
- **Memory.** 128 MB on both plans, and "WebAssembly allocations count toward the 128 MB" ([limits](https://developers.cloudflare.com/workers/platform/limits/)). In Node today, JavaScript objects and WebAssembly together took about 73 MB after an ordinary battle, and about 136 MB when eight robots held 8 MB each. Node is not Workers, but both use the V8 engine, so this is a fair warning and not a test.
- **QuickJS.** Workers supports WebAssembly ([WebAssembly](https://developers.cloudflare.com/workers/runtime-apis/webassembly/)). The QuickJS package says it is tested there, and needs a variant that imports the `.wasm` file directly, because fetching it from an address is "forbidden in Cloudflare workers" ([quickjs-emscripten](https://github.com/justjake/quickjs-emscripten)). The engine's `loadSandbox` can be handed the WebAssembly as bytes today; on Workers it would have to be handed the imported module instead, which is a change to the engine.
- **Database.** D1 is SQLite run by Cloudflare. Free: 5 GB in all, 500 MB a database. Paid: 10 GB a database. A row may hold 2 MB at most ([D1 limits](https://developers.cloudflare.com/d1/platform/limits/)). Every database can be wound back to any minute of the last 7 days on Free, or 30 on Paid, at no charge ([Time Travel](https://developers.cloudflare.com/d1/reference/time-travel/)).
- **Where.** A database can be required to stay in the EU, but only when it is made. The UK is not an option ([data location](https://developers.cloudflare.com/d1/configuration/data-location/)).
- **On the owner's computer.** `wrangler dev` runs the Worker and a local D1 on the computer by default, and keeps the data between runs ([local development](https://developers.cloudflare.com/d1/best-practices/local-development/)). The docs imply no sign-in is needed, but do not say so outright ([development](https://developers.cloudflare.com/workers/development-testing/)).
- **Publishing.** On a push, through Workers Builds ([builds](https://developers.cloudflare.com/workers/ci-cd/builds/)), or by one command. Changes to the database's structure are numbered `.sql` files, applied by one command to the local or the real database, and recorded in a table ([migrations](https://developers.cloudflare.com/d1/reference/migrations/)).
- **Headers.** The `_headers` file covers the game's files only. Replies made by the Worker set their own headers in code ([headers](https://developers.cloudflare.com/workers/static-assets/headers/)).

**Vercel Functions**

- **Free plan.** Hobby gives 4 hours of processor, 360 GB-hours of memory and 1 million calls a month ([Hobby](https://vercel.com/docs/plans/hobby)). Four hours is 14,400 seconds: about 14,000 ordinary battles, or 3,400 ten-minute ones. Over the allowance, the site is paused, and "it won't resume automatically" ([pricing](https://vercel.com/docs/functions/usage-and-pricing)). Hobby is for non-commercial use only, as the earlier research found.
- **Limits.** 300 seconds a request and 2 GB of memory on Hobby. A request or a reply may be 4.5 MB at most, unless the reply is streamed ([limits](https://vercel.com/docs/functions/limitations)). The longest recording measured is 7 MB.
- **Paid plan.** Pro is $20 a month, as the earlier research found, with use billed on top: $0.177 a processor-hour in London ([pricing](https://vercel.com/docs/functions/usage-and-pricing)).
- **Database.** None of its own was found on the pages read. One comes from elsewhere.

**Netlify Functions**

1 GB of memory by default ([usage](https://docs.netlify.com/build/functions/usage-and-billing/)). Background functions "run for up to 15 minutes" ([background functions](https://docs.netlify.com/build/functions/background-functions/)). The limit for an ordinary function was not on the pages read. Netlify's credits and its badge are in the earlier research.

## Databases

A host's own database is one option. A database from a separate company is another, and works with any host that can reach it over the internet.

| | Free plan | Stops or sleeps | Paid | Where | Backups |
|---|---|---|---|---|---|
| **A SQLite file on the server's disk** | Part of Node 24 | Never | The disk: $0.15 per GB on Fly or Railway, or included with a rented server | Wherever the server is | The owner's job |
| **Postgres on the same rented server** | Free software | Never | Nothing extra | Wherever the server is | The owner's job |
| **[Neon](https://neon.com/pricing)** (Postgres) | 1 GB a project, 100 compute-hours a month | Sleeps after 5 minutes idle, and wakes "within a few hundred milliseconds". Over the monthly hours, it stops until next month. Over 1 GB, writes are refused. Nothing is deleted | By use: $0.106 a compute-hour, $0.35 per GB | [London or Frankfurt](https://neon.com/docs/introduction/regions) | Free: the last 6 hours. Paid: up to 7 days |
| **[Supabase](https://supabase.com/pricing)** (Postgres, with sign-in and file storage) | 500 MB, two projects | [Paused](https://supabase.com/docs/guides/platform/free-project-pausing) after "low activity over a 7-day period"; can be resumed by hand for up to a year | Pro, from $25 a month | [London](https://supabase.com/docs/guides/platform/regions), Ireland, Frankfurt and others | Free: none. Pro: daily, kept 7 days |
| **[Turso](https://turso.tech/pricing)** (SQLite-compatible) | 5 GB, 500 million rows read and 10 million written a month | Not stated | $4.99 a month | Ireland ([locations](https://docs.turso.tech/api-reference/locations/list)); no UK | Free: the last day. Paid: 10 days |
| **Cloudflare D1** (SQLite) | 5 GB, 500 MB a database | Never; daily limits instead | With Workers Paid, $5 a month | EU can be required | 7 days free, 30 paid |
| **Fly Managed Postgres** | Counts against the free $5 | Never | $4 a month, then $38 | London | Automatic; how far back not stated |
| **Render Postgres** | 1 GB | **Deleted** 30 days after it is made, plus 14 days' grace | $6 a month | Frankfurt | Free: none. Paid: the last 3 days |
| **Railway Postgres** | Inside the free $5 | Not stated for a database | By use | Amsterdam | Off unless scheduled |

- **Neon on its free plan cannot stay awake.** Sleeping "cannot be turned off" there ([scale to zero](https://neon.com/docs/introduction/scale-to-zero)). On the paid plan, a database that never sleeps is billed for every hour.
- **Postgres is the same database everywhere.** Neon, Supabase, Fly, Render and Railway all run ordinary Postgres, so a server written for one reaches any of them by changing an address.
- **SQLite in Node.** Node 24's `node:sqlite` module needs no install and no flag, but Node marks it "Stability: 1.2 - Release candidate" ([Node.js](https://nodejs.org/docs/latest-v24.x/api/sqlite.html)). Measured: it opened a database on the owner's computer, with SQLite 3.53.4.
- **A SQLite file needs a disk that lasts.** A rented server, a Fly volume, a Railway volume or a paid Render disk ($0.25 per GB) has one. Render's free plan, Cloud Run, Vercel and Workers do not.
- **A SQLite file lives on one machine.** Backups are the owner's to arrange. Litestream is a separate program that can "continuously stream SQLite changes to your preferred cloud storage" ([Litestream](https://litestream.io/)).
- **Recordings may belong outside the database.** Object storage is built for files of this size. Cloudflare R2 keeps 10 GB free, then $0.0185 per GB a month from January 2027, with no charge for downloads ([pricing](https://developers.cloudflare.com/workers/platform/pricing/)). Supabase's free plan includes 1 GB of file storage. Other stores were not compared.
- **Some databases come with sign-in.** Supabase's free plan covers 50,000 players a month signing in. Neon includes a sign-in service for up to 60,000 on its free plan. Using either ties accounts to that company. How a player signs in is a separate ticket.

### Where the data is kept

An account holds personal data, such as an email address. UK law restricts sending personal data abroad unless the country is covered or safeguards are in place ([ICO guide](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/international-transfers/international-transfers-a-guide/)). The regulator says "All the countries in the European Economic Area (EEA) have full adequacy", and that the United States has partial cover only, for data sent under the UK Extension to the EU-US Data Privacy Framework ([ICO on adequacy](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/international-transfers/adequacy-regulations/is-the-restricted-transfer-covered-by-adequacy-regulations/)).

- **UK:** Fly.io (London), Neon (London), Supabase (London), Cloud Run (London), Vercel (London), DigitalOcean (London), Oracle (London or Newport).
- **EU only:** Hetzner (Germany, Finland), Render (Frankfurt), Railway (Amsterdam), Turso (Ireland), D1 (EU as a whole).
- **Fixed at the start:** Neon, Supabase and Render each say a region cannot be changed later; the data must be moved to a new project. D1's EU setting "cannot be added or updated after the database exists".
- **The server's place matters too.** A server far from its database waits on every query, so the two belong in the same place.
- Where a company is based and where its machines are raise different legal questions. Where each company is based was not checked. This is not legal advice, and none was taken.

## Running it on the owner's computer

The map has version three built and played on the owner's computer, on a phone over home Wi-Fi, with no host.

- **The server.** A Node server runs on Windows as it stands. The engine already runs in Node 24 there, which is how the figures above were measured.
- **SQLite.** Already there, inside Node. Nothing to install.
- **Postgres.** Docker Desktop is installed on the owner's computer, so the standard Postgres container runs there. There is also an installer for Windows, "certified by EDB for all supported Postgres versions", though the versions it lists as tested are all Windows Server ([PostgreSQL](https://www.postgresql.org/download/windows/)). The `psql` command is not installed today.
- **Hosted Postgres.** Neon, Supabase, Fly, Render and Railway all give ordinary Postgres, so a local Postgres stands in for any of them. Supabase's extras, such as sign-in, need its own tool and Docker ([local development](https://supabase.com/docs/guides/local-development)).
- **Cloudflare.** The local emulator runs the same runtime as the real service, with a local D1. It is the only option here where the local setup is the host's own tool and not plain Node.
- **A container.** Fly, Render, Railway and Cloud Run run a container. The same container runs under Docker on the owner's computer, which is the closest rehearsal of the real thing.

## Publishing on a merge, and changing the database's structure

- **The checks exist now.** `.github/workflows/checks.yml` runs on every pull request and on every push to `main`. The earlier research found none.
- **Render and Railway watch the repository themselves.** Each can hold a release until the GitHub checks pass. That needs their GitHub app to be given access to the repository.
- **Fly.io and Cloudflare publish by one command.** That command can run from a computer or as a last step of a GitHub workflow, with a token stored as a secret. Cloudflare can also watch the repository.
- **A rented server has nothing built in.** The workflow, the restart and the way back from a bad release all have to be written.
- **Changing the structure.** Fly, Render (paid) and Railway each run a chosen command after the build and before the new version takes over, and stop the release if it fails. Cloudflare applies numbered files with one command. On a rented server it is a step in the owner's own script.
- **One catch with SQLite on Fly.** The release command cannot see volumes, so a SQLite file there has to be changed by the server as it starts.
- **Tools for writing the changes** (such as Drizzle or Prisma) were not compared.
- **A release restarts the server.** A battle being computed at that moment is lost unless the server is built to finish or redo it. Render replaces the old version without a gap, but not when a disk is attached.

## Headers, domains and `https`

- **Where the game's own server answers, it sets its own headers.** That covers every option that runs Node. No page read today said a host removes or overrides them. It was not tested.
- **The game's files can come from the same server or from a static host.** From the same server, everything shares one address, and the tested policy's `connect-src 'self'` still holds. From a separate static host at a different address, the policy must name the server's address, and the browser treats requests between the two as cross-site, which matters for how a player stays signed in.
- **Cloudflare** serves files and a Worker at one address. The `_headers` file covers the files, and the Worker sets its own.
- **Own domains.** Fly.io: included. Render: two on the free workspace. Railway: none on Free, two on Hobby. Cloudflare: the domain's DNS must be run by Cloudflare, as the earlier research found. A rented server: any domain, with the certificate fetched by the web server.
- **`https`** is automatic on every platform read about. On a rented server it is automatic only once a web server such as Caddy is set up for it.

## What ties the game to a host

- **A Node server in a container, with Postgres.** Runs on a rented server, Fly.io, Render, Railway, Cloud Run and DigitalOcean. Leaving means copying the database out and in with Postgres's own tools, and pointing the domain elsewhere.
- **A Node server with a SQLite file.** As portable, on any host with a lasting disk. Leaving means copying one file. It rules out hosts without a disk, and running more than one copy of the server.
- **Cloudflare Workers with D1.** The server is written for Workers: how it receives requests, how it reaches the database and how it loads QuickJS are all Cloudflare's shape. Leaving means rewriting those edges and exporting the data.
- **Vercel or Netlify functions.** The server is split into functions in the platform's shape. Less than Cloudflare, more than a container.
- **A host's sign-in service.** Players' accounts then live in that company's system.
- **The region,** where it cannot be changed.
- **The address.** As the earlier research found, the address is harder to change than the host. Robots will be kept in accounts, so a move would no longer leave them behind, but sign-in and links would still be tied to the address.

## Trade-offs

- **If the owner should have nothing to look after,** a platform that runs a container does the restarts, certificates and releases. A rented server gives the most machine for the money, and all of the upkeep.
- **If the data should be in the UK,** Fly.io with its own Postgres or a volume, or any London server with Neon or Supabase. Hetzner, Render and Railway keep it in the EU.
- **If the published game must never sleep,** Render's and Railway's free plans and Neon's free plan are out. Fly.io's free $5, a paid plan elsewhere, or a rented server stays awake.
- **If the bill must not move with the load,** a rented server, or fixed-size instances on Fly.io and Render. Workers, Cloud Run, Vercel and Railway bill by use. By the made-up load above, battles for a few thousand players cost roughly $20 to $90 a month on Workers or Cloud Run, and nothing extra on a fixed server until it runs out of processor.
- **If a free plan should carry the first players,** Fly.io's $5 covers a small server and a SQLite file, at its cheapest regions' prices. Cloud Run's allowance covers the battles of a few dozen players. Workers' free plan cannot compute a battle at all.
- **If the least should be written for one host,** a Node server in a container. Workers with D1 is the cheapest fixed price that includes a database with backups, and the hardest to leave.
- **If the database should need no upkeep,** a managed Postgres or D1. A SQLite file or Postgres on the owner's own server costs nothing and leaves backups to the owner.
- **Whatever the host,** the memory a battle needs, the time a hard-working program can take, and the size of recordings shape the server more than the host does.

## Not verified

- **Nothing was deployed and no account was opened.** Host behaviour is from documentation read on 2027-01-02.
- **How fast any host's processors are.** Every timing is from the owner's desktop. A share of one processor on a cheap instance will be slower, by an unknown amount.
- **Whether a battle fits in a Worker's 128 MB.** The memory figures are from Node on Windows. Nothing was run on Workers or in Cloudflare's emulator.
- **Memory in Node on Linux,** which is what every host runs. It may differ from Windows.
- **The slowest battle a program can cause.** The test programs did simple arithmetic. Other work may cost more for each unit of budget. The ten-minute figures are scaled from shorter battles.
- **Hetzner's "currently unavailable" notices,** its backup price, and whether the €5.99 plan's price includes an IPv4 address as the regular plans' do.
- **Fly.io's prices in London,** how far back its Postgres backups go, and what happens to the free $5 in a month that goes over it.
- **Whether Neon's smallest size is a quarter of a compute unit.** If so, the free 100 compute-hours is 400 hours awake a month, and a paid database that never sleeps is about $19 a month.
- **Supabase's pause.** The page read says a paused project can be resumed for up to a year; what happens after was not stated.
- **Turso's other regions.** A search result mentioned Frankfurt and Stockholm; the page read listed Ireland only in Europe.
- **Whether `wrangler dev` needs a sign-in,** whether Cloudflare Containers keep their disk when asleep, and where they run.
- **Cloud Run's price in London,** its own domains, and how it publishes from GitHub. Azure's UK regions and rates. AWS beyond its free plan.
- **Vercel's and Netlify's local tools,** the time limit of an ordinary Netlify function, and whether either now offers a database of its own.
- **Whether any host's network in front of the server cuts off a slow reply.** Not found on the pages read, and not tested.
- **Whether the Windows installer for Postgres works on Windows 11.** Its tested list names Windows Server only.
- **Whether each host's builder handles this repo's setup** (pnpm 12 with several packages), as in the earlier research. Building the container in a GitHub workflow avoids the question.
- **Data protection.** The two ICO pages were read for the rule on transfers only. What a small game owes its players under UK law was not researched.
- **Email.** Several hosts block the ports used to send it directly. Services that send email were not looked at.
- **Prices change.** Cloudflare's pricing page, for one, notes a storage price that changed on 1 January 2027. Recheck before committing.
