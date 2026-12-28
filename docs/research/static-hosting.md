# Where to host a static game

Research for [issue #59](https://github.com/whereareyoumurphy/BattleBots/issues/59), part of the map in [issue #53](https://github.com/whereareyoumurphy/BattleBots/issues/53).

Researched on 2026-12-28. This document reports facts and trade-offs. It does not make the choice; a later ticket does.

## Summary

**Any of the main hosts can serve the game for nothing or a few dollars a month. They differ most on two things: who can be let in, and whether security headers can be set.**

| | GitHub Pages | Cloudflare (Workers or Pages) | Netlify | Vercel |
|---|---|---|---|---|
| Cost with this private repo | $4 a month (GitHub Pro) | $0 | $0 | $0 |
| Free traffic | 100 GB a month, soft limit | No charge or stated cap for static files | About 13.5 GB a month after two releases (see below) | 100 GB a month |
| Over the limit | GitHub may stop serving it, or send an email | Not applicable | All sites paused until next month | Site can be paused; must be restored by hand |
| Invited people only | No (needs an Enterprise organisation) | **Yes, free, up to 50 people** | Pro, $20 a month | One outside person on the free plan |
| Own response headers | **No** | Yes | Yes | Yes |
| Preview for each pull request | No | Yes | Yes | Yes |
| Own domain | Yes | Yes | Yes | Yes |
| Catch to know about | Security policy cannot cover the battle worker | Cloudflare now steers new sites to Workers, not Pages | A Netlify badge on free public sites | Free plan is non-commercial, and content may be used to train AI unless you opt out |

Four findings matter beyond the host itself:

1. **The game works under a strict security policy.** The current build was tested with one: the editor opened and a battle ran and played. The policy must allow WebAssembly.
2. **On GitHub Pages that policy cannot reach the Web Worker that runs programs.** A policy written into the page covers the page only. This was tested too.
3. **Moving to another address later leaves players' saved robots behind.** The browser stores them per address. The address is therefore worth settling before players arrive, whichever host is used.
4. **There is no build or test automation in the repo today.** Any host that builds from GitHub would be the first.

## How to read this

- **Prices, limits and terms** come from each host's own pages, all read on 2026-12-28. Each claim links to its page. Prices are in US dollars, before tax.
- **Measured** means it was tried for this ticket on the current `main`, in Microsoft Edge 159 on Windows, served from a local machine. Nothing was signed up for or deployed.
- "Not stated" means the pages read did not say.

## What the game needs from a host

Measured from `vite build` on `main`:

| Fact | Value |
|---|---|
| Files | 105 |
| Total size | 15.5 MB |
| Largest file | 7.0 MB (Monaco's TypeScript worker) |
| First visit: open the Playground and run one battle | 19 requests, about 3.4 MB compressed (gzip) |

- Every host below accepts this size easily.
- About 2.7 MB of that first visit is the Monaco editor. The QuickJS WebAssembly file is 0.5 MB. If phones never load the editor, their first visit could be well under 1 MB.
- The game does not use shared memory between threads, so it does not need the special "cross-origin isolation" headers. It also ran with them switched on.
- The build expects to sit at the root of its address. Served from a subfolder, it did not load. Vite's `base` setting fixes this ([Vite](https://vite.dev/guide/static-deploy)).

### Saved robots belong to an address

The game keeps robots in the browser's IndexedDB (`apps/web/src/browserStorage.ts`). Browsers keep that storage separate for each origin, meaning each combination of protocol, host name and port ([MDN](https://developer.mozilla.org/en-US/docs/Web/Security/Same-origin_policy)). So:

- Changing host, or adding a custom domain later, gives each player an empty robot list at the new address. The old robots stay at the old one. Players can carry them across with the existing backup file, if the old address is still up.
- A preview build has its own address, so it cannot touch or test against a player's real saved robots.
- On GitHub Pages without a custom domain, every project site under one account shares one origin (`<owner>.github.io`), so they also share storage.

A custom domain from day one avoids being tied to a host's address.

## Security headers

### What is worth setting

The sandbox is what isolates programs ([ADR 0001](../adr/0001-programs-run-in-quickjs-webassembly.md)). Headers are a second barrier: if a program ever escaped QuickJS, they limit what it could do next.

The main one is the Content Security Policy (CSP), which lists where code, styles and network requests may come from. This policy was tested on the current build:

```text
default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline';
img-src 'self' data:; font-src 'self' data:; connect-src 'self'; worker-src 'self';
object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'
```

It is a tested starting point, not a finished policy. The test opened the editor and played one battle. It did not cover file import, downloads, every editor feature, or other browsers.

| Test (measured) | Result |
|---|---|
| Full policy sent as a header | Editor opened, battle played. A test worker could not run `eval`-style code or reach another site |
| Without `'wasm-unsafe-eval'` | Battles failed: QuickJS was refused |
| Without `'unsafe-inline'` for styles | Battle played, but the browser blocked inline styles and reported errors |
| Same policy in a `<meta>` tag instead of a header | Page worked, but the test worker **could** run `eval`-style code and reach another site. `frame-ancestors` was ignored |

`'wasm-unsafe-eval'` allows WebAssembly only, not JavaScript `eval` ([CSP specification](https://www.w3.org/TR/CSP3/)).

OWASP's [headers guide](https://cheatsheetseries.owasp.org/cheatsheets/HTTP_Headers_Cheat_Sheet.html) also recommends `X-Content-Type-Options: nosniff`, a `Referrer-Policy`, a `Permissions-Policy` that turns off the camera, microphone and location, and `Cross-Origin-Opener-Policy: same-origin`. These were not each tested, apart from the last.

### Why GitHub Pages falls short here

- GitHub's Pages documentation offers no way to set response headers. That is an absence, not a stated rule. Two live Pages sites checked on 2026-12-28 sent no security headers.
- A `<meta>` tag can carry a CSP, but the specification does not support `frame-ancestors` there ([CSP specification](https://www.w3.org/TR/CSP3/)). So the page cannot stop other sites from framing it this way.
- A worker loaded from a file takes its policy from that file's own response, not from the page ([HTML specification](https://html.spec.whatwg.org/multipage/browsers.html)). With no header, the battle worker has no policy. That is the thread where programs run.

This does not weaken the QuickJS sandbox. It removes the second barrier behind it. Putting another service in front of Pages could add headers, but then two services are involved.

## The hosts

### GitHub Pages

- **Price.** From a private repo, Pages needs a paid plan: it is listed for public repos on Free, and for private ones from Pro ([plans](https://docs.github.com/en/get-started/learning-about-github/githubs-plans)). Pro is $4 a month ([pricing](https://github.com/pricing)). Making the repo public would also make it free.
- **Limits.** 1 GB site, a soft 100 GB of traffic a month, 10-minute deployments ([limits](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits)).
- **Terms.** Not for running an online business, a shop or commercial software as a service (same page). A hobby game does not appear to conflict.
- **Privacy.** The site is public even when the repo is private ([publishing source](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)). A private site needs an organisation on GitHub Enterprise Cloud ([visibility](https://docs.github.com/en/enterprise-cloud@latest/pages/getting-started-with-github-pages/changing-the-visibility-of-your-github-pages-site)).
- **Publishing.** On a push to a chosen branch, or through a GitHub Actions workflow. This game needs a build step, so it would use a workflow. Standard runners are free for Pages ([Actions billing](https://docs.github.com/en/billing/concepts/product-billing/github-actions)).
- **Previews.** GitHub's own deploy action has a preview option marked "only in alpha currently and is not available to the public" ([actions/deploy-pages](https://github.com/actions/deploy-pages/blob/main/action.yml)).
- **Domain.** Custom domains are supported ([custom domains](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/about-custom-domains-and-github-pages)). Without one, the site sits in a subfolder, so Vite's `base` must be set.
- **Main appeal.** No new account or company involved.

### Cloudflare: Workers static assets, or Pages

Cloudflare has two products for this. Its Pages documentation now says to start new static sites on Workers ([Pages](https://developers.cloudflare.com/pages/)). Pages still works and no end date was found.

- **Price and traffic.** Requests for static files are "free and unlimited" with no storage charge ([Workers billing](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/)). The [pricing page](https://developers.cloudflare.com/workers/platform/pricing/) rules out data transfer charges, though it says so while describing the paid plan. The migration guide says Pages static requests are free too ([guide](https://developers.cloudflare.com/workers/static-assets/migration-guides/migrate-from-pages/)).
- **Limits.** 20,000 files and 25 MiB a file on both ([Workers](https://developers.cloudflare.com/workers/platform/limits/), [Pages](https://developers.cloudflare.com/pages/platform/limits/)). Free builds: 3,000 minutes a month on Workers ([builds](https://developers.cloudflare.com/workers/ci-cd/builds/limits-and-pricing/)), 500 builds a month on Pages.
- **Terms.** No non-commercial rule was found. Free services can be ended at Cloudflare's discretion ([terms](https://www.cloudflare.com/terms/)). Its [service terms](https://www.cloudflare.com/service-specific-terms-application-services/) let it limit sites that use its delivery network mainly for video or other large files without a suitable paid service. This game is mostly scripts of a few megabytes, so it does not look like the target. The free `workers.dev` address is meant for "personal or hobby projects that aren't business-critical" ([workers.dev](https://developers.cloudflare.com/workers/configuration/routing/workers-dev/)).
- **Invited people.** Cloudflare Access puts a sign-in page in front of the site, the previews, or both ([Access for Workers](https://developers.cloudflare.com/workers/configuration/cloudflare-access/)).
  - The free plan covers 50 users ([plans](https://www.cloudflare.com/plans/zero-trust-services/)).
  - People can sign in with a code sent to an email address you have listed, so they need no Cloudflare account ([one-time PIN](https://developers.cloudflare.com/cloudflare-one/integrations/identity-providers/one-time-pin/)).
  - A person holds their place until removed, and once places run out, new people are blocked ([seats](https://developers.cloudflare.com/cloudflare-one/team-and-resources/users/seat-management/)).
  - On Pages, protecting the main address as well as previews takes several extra manual steps ([known issues](https://developers.cloudflare.com/pages/platform/known-issues/)). On Workers it is one setting.
- **Headers.** A `_headers` file in the build output, up to 100 rules of 2,000 characters a line ([Workers](https://developers.cloudflare.com/workers/static-assets/headers/), [Pages](https://developers.cloudflare.com/pages/configuration/headers/)).
- **Publishing.** On a push, through the GitHub connection, or from the command line. Pages states that private repos are supported ([Git setup](https://developers.cloudflare.com/pages/get-started/git-integration/)). A Pages project started with the Git connection cannot become an upload-only project later, or the reverse, though automatic builds can be paused ([Git integration](https://developers.cloudflare.com/pages/configuration/git-integration/)).
- **Previews.** One address per branch, with a comment on the pull request ([Workers](https://developers.cloudflare.com/workers/ci-cd/builds/git-integration/github-integration/), [Pages](https://developers.cloudflare.com/pages/configuration/preview-deployments/)). They are public unless Access is switched on.
- **Domain.** On Workers, a custom domain must have its DNS managed as a zone on Cloudflare ([Workers domains](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/)). Pages accepts a subdomain whose DNS is elsewhere, but a bare domain needs Cloudflare DNS ([Pages domains](https://developers.cloudflare.com/pages/configuration/custom-domains/)).

### Netlify

- **Price and traffic.** New accounts use credits. Free gives 300 a month, a hard limit. A release costs 15 credits, traffic 20 per GB, and requests 2 per 10,000. Previews cost nothing ([credits](https://docs.netlify.com/manage/billing/billing-for-credit-based-plans/how-credits-work/)).
  - Two releases a month leave 270 credits: at most 13.5 GB, or roughly 3,800 first visits at the size measured above. Twenty releases use the whole allowance and leave nothing for visitors.
  - When credits run out, every site on the account shows "Site not available" until the next month or an upgrade (same page).
  - Personal is $9 a month for 1,000 credits; Pro is $20 for 3,000 ([pricing](https://www.netlify.com/pricing/)).
- **Terms.** No non-commercial rule was found. Netlify may remove a free site at any time, with or without notice, and will not train AI on customer content without opt-in ([agreement](https://www.netlify.com/pdf/self-serve-subscription-agreement.pdf), sections 5.1 and 6.2).
- **Invited people.** On Free and Personal, a private site is visible only to the account owner. Inviting others, or a shared password, needs Pro ([visibility](https://docs.netlify.com/manage/security/secure-access-to-sites/project-visibility/), [passwords](https://docs.netlify.com/manage/security/secure-access-to-sites/password-protection/)). Netlify's billing FAQ says any plan can add unlimited free Reviewers, which conflicts with this ([FAQ](https://docs.netlify.com/manage/accounts-and-billing/billing/billing-for-credit-based-plans/billing-faq-for-credit-based-plans/)). Not resolved here.
- **Badge.** A free account created now shows a "Powered by Netlify" badge on public sites and cannot turn it off without paying ([badge](https://docs.netlify.com/manage/projects/powered-by-netlify-badge/)). How the badge behaves under a strict CSP is not stated there.
- **Headers.** A `_headers` file or `netlify.toml` ([headers](https://docs.netlify.com/manage/routing/headers/)).
- **Publishing.** On a push or from the command line. Private repos owned by a personal account work on Free; those owned by a GitHub organisation need Pro ([pricing](https://www.netlify.com/pricing/)). Builds from private repos run only for authors Netlify recognises ([deploy permissions](https://docs.netlify.com/deploy/deploy-overview/)).
- **Previews.** Built for each pull request ([Deploy Previews](https://docs.netlify.com/deploy/deploy-types/deploy-previews/)). New teams start with sites and previews private.
- **Domain.** Custom domains are included on Free ([pricing](https://www.netlify.com/pricing/)).

### Vercel

- **Price and traffic.** The Hobby plan is free with 100 GB of traffic and 1,000,000 requests a month ([Hobby](https://vercel.com/docs/plans/hobby)). Over the limit, Vercel can pause the account. It does not resume by itself ([fair use](https://vercel.com/docs/limits/fair-use-guidelines)). Pro is $20 a month.
- **Terms.** Hobby is for "personal or non-commercial use" only, and Vercel may remove a Hobby site without notice. On Hobby, Vercel may also use your content to train AI models and share it with others for that purpose, unless you opt out in the account settings ([terms](https://vercel.com/legal/terms)). That is relevant because the repo is private.
- **Invited people.** Sign-in protection for the whole site is on every plan ([protection](https://vercel.com/docs/deployment-protection)). On Hobby it allows one outside person, who needs a Vercel account ([Vercel Authentication](https://vercel.com/docs/deployment-protection/methods-to-protect-deployments/vercel-authentication)), plus one shareable link per account ([links](https://vercel.com/docs/deployment-protection/methods-to-bypass-deployment-protection/sharable-links)). A shared password costs $20 a month per site on top of Pro.
- **Headers.** Set in `vercel.json` ([configuration](https://vercel.com/docs/project-configuration/vercel-json)).
- **Publishing.** On a push to the production branch. On Hobby, a private repo must belong to a personal account, not an organisation, and the commit author must be the Vercel account owner ([Git](https://vercel.com/docs/git)). This repo is owned by a personal account.
- **Previews.** Built for each pull request (same page). New projects require sign-in to view them by default.
- **Domain.** Up to 50 per project on Hobby.

### Others, checked briefly

| Host | Free allowance | Invited people | Headers and previews | Note |
|---|---|---|---|---|
| Azure Static Web Apps | 100 GB a month, 250 MB site, 2 domains ([quotas](https://learn.microsoft.com/en-us/azure/static-web-apps/quotas)) | Up to 25 by invitation ([roles](https://learn.microsoft.com/en-us/azure/static-web-apps/authentication-custom)) | Both ([headers](https://learn.microsoft.com/en-us/azure/static-web-apps/configuration), [previews](https://learn.microsoft.com/en-us/azure/static-web-apps/review-publish-pull-requests)); 3 previews at once | Needs an Azure subscription. The free plan is "for personal projects" ([plans](https://learn.microsoft.com/en-us/azure/static-web-apps/plans)) |
| Firebase Hosting | 10 GB of traffic a month, then the site is disabled until next month ([quotas](https://firebase.google.com/docs/hosting/usage-quotas-pricing)) | Not checked | Both ([headers](https://firebase.google.com/docs/hosting/full-config), [previews](https://firebase.google.com/docs/hosting/github-integration)) | About 3,000 first visits |
| itch.io | 1,000 files, 500 MB, 200 MB a file ([HTML5 games](https://itch.io/docs/creators/html5)) | Restricted pages with approved people or a password ([access](https://itch.io/docs/creators/access-control)) | Neither is mentioned | A games site: the game runs in a frame on an itch.io page, so `frame-ancestors 'none'` would not suit. Whether access limits cover games played in the browser is not stated |

## Trade-offs

- **If only invited people should see it,** Cloudflare (50 people) and Azure (25) are the free options found. Netlify costs $20 a month. GitHub Pages cannot do it on a personal account.
- **If it will be public,** all four main hosts work. The choice then turns on headers, traffic limits and terms.
- **If the CSP should cover the battle worker,** GitHub Pages is out unless something sits in front of it.
- **If a traffic spike must not take the game down,** Cloudflare has no stated cap for static files. Netlify's free plan has the tightest limit of the four main hosts.
- **If the fewest companies matters most,** GitHub Pages adds none, at $4 a month and without headers, previews or privacy.
- **Lock-in is small.** The output is plain files. A `_headers` file works on both Cloudflare and Netlify. The address, not the host, is the hard thing to change.

## Not verified

- **Nothing was deployed.** Host behaviour is from documentation, apart from the response headers of two live GitHub Pages sites.
- **Which GitHub plan the owner's account is on.** The available access did not show it. If it is already Pro, GitHub Pages costs nothing extra.
- **Whether each host's builder handles this repo's setup** (pnpm 12 with several packages). Building in GitHub Actions and uploading the result avoids the question, but uses Actions allowance on a private repo.
- **How sign-in pages behave mid-session.** If a session expires while the game is open, a file loaded later, such as the editor, may be refused.
- **The security policy in Firefox, Safari and phone browsers,** and in parts of the game the test did not touch.
- **Netlify's free Reviewers** (see above), and whether its badge works under a strict policy.
- **Custom domain prices,** which depend on the name and the seller.
- **Prices change.** Netlify changed its badge rules as recently as October 2026. Recheck before committing.
