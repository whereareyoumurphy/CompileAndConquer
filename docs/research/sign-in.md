# Ways for players to sign in

Research for [issue #204](https://github.com/whereareyoumurphy/CompileAndConquer/issues/204), part of the map in [issue #203](https://github.com/whereareyoumurphy/CompileAndConquer/issues/203).

Researched on 2027-01-02. This document reports facts and trade-offs. It does not make the choice; a later ticket does.

## Summary

**Every way of signing in can be had for nothing a month at a few thousand players. They differ most on three things: whether they can be tried before the game is published, what personal data the game ends up holding, and what ties the game to one company.**

The four ways a player could sign in:

| | Link or code by email | Passkey | Existing account (Google, GitHub, Discord, Apple) | Name and password |
|---|---|---|---|---|
| What the game holds | Email address | A public key. Nothing secret | The other company's number for the player. Email only if asked for | Name and a scrambled password. Email only if recovery is wanted |
| Needs to send email | Yes, at every sign-in | No | No | Only for recovery |
| Works at `localhost` | Yes | Yes | Google and GitHub yes. Apple no. Discord not stated | Yes |
| Works on a phone at the home Wi-Fi address, as served today | Yes | **No** | Google no. Apple no. GitHub and Discord not stated | Yes |
| First time | Type email, open inbox, click or copy | Approve with fingerprint, face or PIN | Click, then agree on the other company's page | Choose a name and a password |
| Every time after | The same again, when the sign-in runs out | One approval | One click, if signed in there | Type both, or let a password manager |
| Lost sign-in | Whoever has the inbox has the account | Apple, Google or Microsoft bring it back. If not, a second way in is needed | The other company's own recovery | By email, if the game holds one. Otherwise none |

Six findings matter most:

1. **Passkeys cannot be tried on a phone over home Wi-Fi as the game is served today.** The phone opens a bare number address (`https://192.168.1.20:4443/`) with a certificate the computer made. The passkey standard refuses number addresses, and Chrome and Firefox refuse passkeys where the certificate is not trusted. Passkeys do work at `localhost` on the computer.
2. **A passkey belongs to the address it was made at.** One made at `localhost` does not work at the published domain. Changing the domain later strands every player's passkey.
3. **Google and Apple sign-in cannot be tried at the Wi-Fi address either.** Google refuses number addresses. Apple refuses number addresses and `localhost`, and costs $99 a year.
4. **Sending email to anyone but the owner needs a domain the owner controls.** Before there is one, sign-in emails can only be caught on the owner's computer, or sent to the owner's own address.
5. **Hosted sign-in services are free at these sizes, but the catches are in the small print.** Clerk's free plan has no passkeys, and its live mode needs an owned domain. WorkOS charges $99 a month for the game's own domain. Supabase's free projects pause after a week without use. Firebase's free plan sends five sign-in links a day.
6. **One library dominates on the game's own server.** Better Auth covers all four ways and is free. Auth.js is now run by the same team, who point new projects to Better Auth. Lucia was retired in March 2025.

## How to read this

- **Prices, limits and rules** come from each company's own pages, all read on 2027-01-02. Each claim links to its page. Prices are in US dollars, before tax.
- **The standard** means the W3C's Web Authentication specification, Level 3, a Recommendation dated 25 August 2026. It is the rulebook for passkeys.
- **Source code** was read on the main branch of each project on 2027-01-02.
- **Inference** marks reasoning that no source states.
- **Nothing was built, signed up for or tried.** No sign-in was run in a browser or on a phone. What that leaves open is listed at the end.
- "Not stated" means the pages read did not say.

## How the game is reached

These three addresses decide much of what follows.

| Where | Address | Certificate |
|---|---|---|
| On the owner's computer | `http://localhost` and a port | None needed |
| On a phone over home Wi-Fi | A bare number address, such as `https://192.168.1.20:4443/` | Made by the computer at every start. The phone warns, and the player goes on anyway |
| Published, later | The owner's own domain | A trusted one |

The second row is from this repo: `apps/web/phoneServer.ts` makes the certificate for the computer's number address, and the README describes the warning. The number can change if the router hands the computer a new one.

## The four ways, on the game's own server

### A link or a code sent by email

The player types an email address. The game sends a message with a link to click or a short code to type.

- **What the game holds:** the email address, and for a few minutes a single-use token. No password exists to leak.
- **Email is needed at every sign-in.** See [Sending email](#sending-email).
- **Links can be used up before the player clicks.** Some mail systems open every link in a message to check it, which spends a single-use link. A typed code avoids this, as does a page with a button to confirm ([Supabase](https://supabase.com/docs/guides/auth/auth-email-templates)).
- **A link carries an address.** A link in an email must point at the place the player is using: `localhost`, the Wi-Fi number or the domain. A code carries none. (Inference.)
- **Recovery is the inbox.** Whoever can read the player's email can sign in. A player who loses the email account loses the game account, unless the game lets them change the address first.
- **Before publishing:** nothing in a browser stands in the way at `localhost` or at the Wi-Fi address. The only question is where the email goes.
- The US standards body NIST ranks email low: "Email SHALL NOT be used for out-of-band authentication", meaning as proof sent by a second route ([NIST SP 800-63B-4](https://pages.nist.gov/800-63-4/sp800-63b.html), section 3.1.3.2). Its guidelines are written for US government services, not games.

### Passkeys

A passkey is a key pair made by the player's device. The device keeps the private half and unlocks it with a fingerprint, a face or a PIN. The game keeps the public half.

- **What the game holds:** for each passkey, an ID, a public key and a counter. A public key is not a secret: a stolen copy lets nobody sign in. No email address is needed for the passkey itself.
- **No email is sent.**
- **It is tied to an address.** The standard says a passkey's scope is the host name it was made for, and that host must be a name, not a number: "Only the domain format of host is allowed here" ([W3C](https://www.w3.org/TR/webauthn-3/)). So:
  - At a bare number address, such as the Wi-Fi one, the browser must refuse.
  - `http://localhost` is allowed by name in the standard.
  - A passkey made at `localhost` is scoped to `localhost`. It does not work at the domain, and the reverse.
- **It needs a trusted certificate.** The standard limits passkeys to connections "established without errors". Chrome has refused them on pages with certificate errors since version 110, except at `localhost` ([Chrome's announcement](https://lists.w3.org/Archives/Public/public-webauthn/2022Nov/0135.html), [Chromium change](https://chromium.googlesource.com/chromium/src/+/719ceecd0a7d7f7930d8361dccda2aee4e805229)). Firefox has refused them since version 140 where the player clicked past a certificate warning ([Mozilla](https://bugzilla.mozilla.org/show_bug.cgi?id=1954033)).
- **To try passkeys on a phone before publishing,** the phone would need to reach the game by a name, with a certificate the phone trusts. That means a different setup from today's. (Inference. No setup was tried.)
- **Where passkeys live:**
  - Apple devices keep them in iCloud Keychain and copy them to the player's other Apple devices. Apple says they can be got back "even if the user loses all their devices" ([Apple](https://support.apple.com/en-us/102195)).
  - Chrome keeps them in Google Password Manager by default on Android, Windows, macOS and Linux. Android 9 and iOS 16 are the oldest systems supported ([Google](https://developers.google.com/identity/passkeys/supported-environments)).
  - Windows keeps them with Windows Hello, or with a password manager ([Microsoft](https://learn.microsoft.com/en-us/windows/security/identity-protection/passkeys/)).
- **One device can sign in another.** A computer shows a QR code and the phone approves. Both need Bluetooth on and an internet connection ([Microsoft](https://learn.microsoft.com/en-us/windows/security/identity-protection/passkeys/)).
- **Recovery is mostly out of the game's hands.** If Apple, Google or Microsoft cannot bring the passkey back, only a second way in helps: another passkey, or an email address. A passkey-only account with one lost passkey is gone. (Inference from the above.)

### Signing in with an existing account

The player clicks a button, agrees on the other company's page, and is sent back. The game learns who they are from that company.

- **What the game holds:** the other company's number for the player, and whatever else the game asks for. The game's own secret for each company must be kept safe.
- **Email is optional.** Each company lets the game ask for less:
  - Google: the player's number (`sub`) comes with every sign-in. Email comes only if the `email` permission is asked for. Google says to key on the number, since an email can change ([Google](https://developers.google.com/identity/openid-connect/openid-connect)).
  - GitHub: asking for no permission gives public profile information only. Email needs `user:email` ([GitHub](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/scopes-for-oauth-apps)).
  - Discord: `identify` gives the ID, username and picture "without email". Email needs the `email` permission ([Discord](https://docs.discord.com/developers/topics/oauth2), [user fields](https://docs.discord.com/developers/resources/user)).
  - Apple: the player may hide their email. Apple then gives a relay address, and the game must register its sending domain with Apple for mail to get through ([Apple](https://developer.apple.com/help/account/capabilities/configure-private-email-relay-service/)).
- **No email is sent by the game.**
- **Each company has rules about the return address**, the place it sends the player back to:

| | `localhost` | Bare number address | Other conditions |
|---|---|---|---|
| Google | Allowed, over plain `http` too | **Refused**: "Hosts cannot be raw IP addresses" | The end of the host name must be a real public one |
| GitHub | Allowed | Not stated | Up to 10 return addresses for each app |
| Discord | Not stated | Not stated | The address must be registered beforehand |
| Apple | **Refused** | **Refused** | $99 a year. Up to 10 web addresses for an individual |

Sources: [Google](https://developers.google.com/identity/protocols/oauth2/web-server), [GitHub redirect rules](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/authorizing-oauth-apps), [GitHub app setup](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/creating-an-oauth-app), [Discord](https://docs.discord.com/developers/topics/oauth2), [Apple web sign-in](https://developer.apple.com/documentation/signinwithapple/configuring-your-webpage-for-sign-in-with-apple), [Apple setup](https://developer.apple.com/help/account/capabilities/configure-sign-in-with-apple-for-the-web/), [Apple Developer Program](https://developer.apple.com/programs/whats-included/).

- **Google has a testing mode.** An app in testing allows up to 100 named test users, and each agreement lapses after seven days. For a live app, Google's verification asks that the owner proves ownership of the domain, and that the home page is more than a sign-in page and links to a privacy policy ([publishing status](https://support.google.com/cloud/answer/15549945), [verification](https://support.google.com/cloud/answer/13464321)). Those steps need the published site, so they could not be done beforehand. (Inference. Whether a sign-in-only app may skip verification was not settled: see the end.)
- **Recovery is the other company's.** A player who loses that account, or is banned from it, loses the way in to the game unless they added a second one.
- **A phone shows the same pages.** Nothing read says phones differ, beyond the address rules above.

### A name and a password

- **What the game holds:** the name and a scrambled form of the password, called a hash. The game must never keep the password itself.
- **The hash is the thing to protect.** If the database leaks, weak passwords can be guessed from hashes, and players reuse passwords elsewhere. Current advice:
  - Scramble with Argon2id, using at least 19 MiB of memory for each attempt. Failing that, scrypt ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)).
  - Where a password is the only thing asked for, require 15 characters or more. Allow at least 64. No rules about mixing letters and symbols. No forced changes. Check against a list of leaked passwords. Limit failed tries ([NIST SP 800-63B-4](https://pages.nist.gov/800-63-4/sp800-63b.html), section 3.1.1.2).
  - A free list of leaked passwords can be checked without sending the password: Have I Been Pwned needs no key and has no rate limit ([HIBP](https://haveibeenpwned.com/API/v3)).
- **Node has both built in.** `crypto.scrypt` has been there since Node 10.5, and `crypto.argon2` since Node 24.7 ([Node 24 API](https://nodejs.org/docs/latest-v24.x/api/crypto.html)). This repo runs on Node 24.
- **Email is needed only for recovery.** With no email address on file, a forgotten password cannot be reset. Then the game holds no email at all, at the price of lost accounts.
- **Before publishing:** works everywhere. Nothing outside the game is involved.
- **Every time:** the player types both, or a password manager does.

## Doing it on the game's own server

A library is code added to the game's server. The players' details sit in the game's own database.

| Library | What it covers | State on 2027-01-02 |
|---|---|---|
| [Better Auth](https://www.better-auth.com/docs/introduction) | All four ways: password, email link, passkeys, other companies' accounts | Active. MIT licence. Version 1.7.32, released 2026-12-23 |
| [Auth.js](https://authjs.dev/) (was NextAuth) | Other companies' accounts, and more | "Now part of Better Auth". That team "strongly recommend new projects to start with Better Auth" ([announcement](https://www.better-auth.com/blog/authjs-joins-better-auth), 2025-09-22) |
| [Lucia](https://lucia-auth.com/) | Sessions | "Deprecated in March 2025" |
| [Passport](https://github.com/jaredhanson/passport) | Many sign-in ways, by plug-in | MIT. Last change to its code in August 2024 |
| [SimpleWebAuthn](https://simplewebauthn.dev/docs/) | Passkeys only | Active. MIT. Version 14.2.1 |
| [Arctic](https://github.com/pilcrowonpaper/arctic) | Other companies' accounts only | Active. MIT |

Licences and dates are from each project's GitHub repository.

Facts about Better Auth that bear on the comparison:

- **It is free.** "The Better Auth framework is free and open source." A separate dashboard service is sold beside it, at $0 or $20 a month ([pricing](https://www.better-auth.com/pricing)).
- **It keeps four tables** in the game's database: user, session, account and verification. It supports PostgreSQL, SQLite and MySQL, directly or through Prisma or Drizzle ([database](https://www.better-auth.com/docs/concepts/database)).
- **Its user table requires an email address and a name** today. A note in the source says a later version will let email be empty ([source](https://github.com/better-auth/better-auth/blob/main/packages/core/src/db/schema/user.ts)).
- **Its session table has places for the player's IP address and browser details** ([source](https://github.com/better-auth/better-auth/blob/main/packages/core/src/db/schema/session.ts)). Both are personal data.
- **Its account table has places for the other company's access tokens** ([source](https://github.com/better-auth/better-auth/blob/main/packages/core/src/db/schema/account.ts)).
- **Passwords are scrambled with scrypt**, eight characters at least by default ([email and password](https://www.better-auth.com/docs/authentication/email-password)).
- **It sends no email itself.** The game supplies the function that sends. Sign-in links last five minutes by default ([magic link](https://www.better-auth.com/docs/plugins/magic-link)).
- **Its passkeys are built on SimpleWebAuthn**, and "'localhost' is okay for local dev". By default a passkey is added to an account that exists already. A setting allows accounts that begin with a passkey ([passkey](https://www.better-auth.com/docs/plugins/passkey)).

Trade-offs of a library against a hosted service:

- **Price:** nothing for the library. The costs are the database the game has anyway, and email if used.
- **Ties:** none to a company. Players' details are rows in the game's database and move with it. Password hashes in a standard form can be read by other software. (Inference.)
- **Work and duty:** the game's own server handles sign-in, so its security is the owner's to keep up: updates, limits on tries, and the safety of the database.
- **Before publishing:** runs wholly on the owner's computer, with no account anywhere.

## Hosted sign-in services

A hosted service keeps the players' details on its own servers and shows or supplies the sign-in screens. The game's database holds only the service's ID for each player, plus whatever the game copies.

| | Clerk | Auth0 | Supabase Auth | Firebase Authentication | WorkOS AuthKit |
|---|---|---|---|---|---|
| Free up to | 50,000 players a month | 25,000 | 50,000 | 50,000, with a billing account | 1 million |
| First paid step | $25 a month | $35 a month | $25 a month | Pay as used | $99 a month for the game's own domain |
| Passkeys | **Not on the free plan** | Free plan | Not listed | Not verified | Included, on WorkOS's own screens only |
| Email link or code | Free plan | Free plan | Yes, but bring an email sender | Five links a day free. 25,000 a day with a billing account | Included |
| Other companies' accounts | Up to 3 on the free plan | Unlimited | Yes | Yes | Included |
| Password | Yes | Yes | Yes | Yes | Included |
| Catch on the free plan | Clerk's name stays on the screens. Sign-in lasts 7 days, fixed | No password export | Project pauses after 1 week without use | 3,000 players a day without a billing account | Address is WorkOS's unless paid |

Sources: [Clerk](https://clerk.com/pricing), [Auth0](https://auth0.com/pricing), [Supabase](https://supabase.com/pricing), [Supabase sign-in methods](https://supabase.com/docs/guides/auth), [Firebase limits](https://firebase.google.com/docs/auth/limits), [Google Identity Platform](https://cloud.google.com/identity-platform/pricing), [WorkOS](https://workos.com/pricing).

Two more were read for price only. Stytch is free to 10,000 players a month, and removing its name from emails costs $99 ([Stytch](https://stytch.com/pricing)). Amazon Cognito is free to 10,000 on its two lower tiers. Passkeys and email codes need the middle tier, at $0.015 a player above the free 10,000 ([Cognito](https://aws.amazon.com/cognito/pricing/)).

**At a few dozen players and at a few thousand, every one of these is inside its free allowance.** What costs money is a feature, not the number of players.

### Each service, before publishing and after

**Clerk**

- Counts a player only if they come back a day or more after signing up ([pricing](https://clerk.com/pricing)).
- Has a development mode for `localhost`, limited to 100 players. It passes the sign-in in the page address, not in a cookie, and "is not suitable for production workloads" ([environments](https://clerk.com/docs/guides/development/managing-environments)).
- Live mode needs "a domain you own", with DNS records added. "Users don't copy over either: a production instance starts with none" ([deployment](https://clerk.com/docs/guides/development/deployment/production)).
- Passkeys: up to 10 each. "Users can only create passkeys after signing up", so another way in is always needed. They "are tied to the domain they are created on" ([sign-in options](https://clerk.com/docs/guides/configure/auth-strategies/sign-up-sign-in-options)).
- Leaving: players can be exported. Exported by the command-line tool, they lose their passwords ([migration](https://clerk.com/docs/guides/development/migrating/overview)).

**Auth0**

- The free plan includes passkeys, email sign-in, and one custom domain once a credit card is checked ([pricing](https://auth0.com/pricing)).
- A passkey is "tied to the specific domain it was created on". Sign-up still asks for an email address, and passwords stay available ([passkeys](https://auth0.com/docs/authenticate/database-connections/passkeys)).
- Leaving: player details come out through its API. Password hashes come only by a support request, and "this operation is not available for our Free subscription tier" ([export](https://auth0.com/docs/troubleshoot/customer-support/manage-subscriptions/export-data)).

**Supabase Auth**

- It is part of Supabase, which is also a hosted PostgreSQL database. Players are kept in the project's own database ([Auth](https://supabase.com/docs/guides/auth)).
- Its built-in email sends only to the project's own team, two messages an hour, and "is not meant for production use". Real use needs an email sender added ([email](https://supabase.com/docs/guides/auth/auth-smtp)).
- "Free projects are paused after 1 week of inactivity" ([pricing](https://supabase.com/pricing)).
- The whole of it runs on the owner's computer for nothing, given Docker ([local development](https://supabase.com/docs/guides/local-development)).
- Its sign-in server is open source under the MIT licence ([repository](https://github.com/supabase/auth)), so it can be run away from Supabase.

**Firebase Authentication**

- Sends its own sign-in emails. Without a billing account: five sign-in links a day and 3,000 active players a day. With one: 25,000 links a day, and 50,000 players a month free ([limits](https://firebase.google.com/docs/auth/limits), [Identity Platform](https://cloud.google.com/identity-platform/pricing)).
- `localhost` is no longer allowed by default in projects made after 28 April 2025. It must be added by hand ([FAQ](https://firebase.google.com/docs/auth/faq-and-troubleshooting)).

**WorkOS AuthKit**

- Everything is included free: password, other companies' accounts, passkeys and email codes ([pricing](https://workos.com/pricing)).
- Passkeys are "currently only available with the hosted UI in AuthKit", which sits at WorkOS's address unless the $99 a month custom domain is bought. "Adding the domain later would prevent the usage of passkeys that were registered on the old domain" ([passkeys](https://workos.com/docs/authkit/passkeys)).
- Its test environment allows `http` and `localhost`. Its live one does not ([redirect rules](https://workos.com/docs/sso/redirect-uris)).

### Trade-offs of a hosted service against a library

- **Less to build and keep safe.** The service handles passwords, limits on tries and its own updates.
- **The players' details sit with another company.** All five are American, as far as is generally known; this was not checked today. What that means under UK law is for the tickets on the law, not this one.
- **It is needed even unpublished.** The game on the owner's computer would call the service over the internet at every sign-in, apart from Supabase run locally. (Inference.)
- **Passkeys tie the game to an address in every case.** With a service, that address may be the service's own.
- **Moving away is hardest for passwords.** Hashes are held back (Auth0) or lost by one route (Clerk).
- **None of the pages read says a service works at a bare number address.** So the phone over home Wi-Fi is unproven for all five.

## Sending email

Needed for: a link or code at every sign-in, and password recovery. Not needed for passkeys or other companies' accounts.

| | Free | First paid step | Before there is a domain |
|---|---|---|---|
| [Resend](https://resend.com/pricing) | 3,000 a month, 100 a day | $20 a month for 50,000 | Sends only to the owner's own address |
| [Postmark](https://postmarkapp.com/pricing) | 100 a month | $15 a month for 10,000 | Not read |
| [Amazon SES](https://aws.amazon.com/ses/pricing/) | No standing free amount | $0.10 for each 1,000 | New accounts send only to checked addresses, 200 a day, until Amazon approves more |

- **A domain is needed to send to players.** Resend: "You must add and verify at least one domain" ([domains](https://resend.com/docs/dashboard/domains/introduction)). Without one, it "can only send emails to the email address associated with your Resend account" ([testing domain](https://resend.com/docs/knowledge-base/403-error-resend-dev-domain)). Amazon has the same kind of limit ([SES](https://docs.aws.amazon.com/ses/latest/dg/request-production-access.html)).
- **So email adds steps to publishing day:** DNS records for the sender on the new domain, and with Amazon a request for approval, which Amazon first answers within 96 hours.
- **Before publishing, email can stay on the computer.** Mailpit is a free tool that catches messages locally for reading ([Mailpit](https://github.com/axllent/mailpit)). Printing the link in the terminal does the same. Either suits a version where every account is the owner's. (Inference.)
- **Rough amounts.** One email for each sign-in. A few dozen players send a few dozen a month: free anywhere. A few thousand players, each signing in once or twice a month, send a few thousand: about the edge of Resend's free plan, or under a dollar at Amazon. The true figure depends on how long a sign-in lasts. (Estimate, not measured.)
- **Clerk, Firebase and WorkOS send sign-in emails themselves.** Supabase does not, beyond its test allowance. Auth0 was not read on this.

## What ties the game down

| Choice | Tied to | Moving later |
|---|---|---|
| Any way, with a library | Nothing outside the game | Players are rows in the game's database |
| Passkeys, any route | The address they were made at | A new domain strands them all. Players need another way in, then make new ones |
| Other companies' accounts | Each company's rules, and Apple's yearly fee | A player's link is only as lasting as that company's account |
| Email | The sending service, lightly | Swap the service and its DNS records. (Inference) |
| A hosted service | That company's prices and plans | Details can be exported. Passwords may not come along. Sign-in screens are rebuilt |
| Supabase Auth | The Supabase database, mostly | Open source, and runs elsewhere |

## Not verified

- **Nothing was tried.** No library was installed, no service signed up for, and no phone used. Every "works" above is from documentation.
- **Safari on iPhone and passkeys behind a warning.** Chrome's and Firefox's refusals are documented. Apple's was not found. The rule against number addresses is in the standard, so it should hold in every browser.
- **Whether GitHub and Discord accept a bare number address** as a return address. Their pages do not say.
- **Whether a hosted service works at the Wi-Fi address.** No page read says so for any of the five.
- **A setup that gives the phone a name and a trusted certificate** over home Wi-Fi. It would be needed for passkeys and Google sign-in on the phone before publishing. None was tried.
- **Whether Google lets a live app that asks only for basic sign-in details skip verification.** The page says exemptions exist. The list was not in what was read.
- **Firebase and passkeys.** No Firebase page on them was found.
- **How Firebase's two sets of limits fit together.** One page gives 3,000 players a day without a billing account. Another gives 50,000 a month free. That the second applies once a billing account is added is a reading, not a quote.
- **Whether Clerk's dashboard export keeps passwords, and how WorkOS and Firebase export them.**
- **Better Auth without an email address.** The source says email is required today. Whether its username or passkey add-ons get round that was not read.
- **Other sign-in services and self-run sign-in servers** (Kinde, Descope, Keycloak, Ory, Zitadel, SuperTokens) were not compared.
- **Exchange rates.** Prices are in dollars. The map's budget is in pounds.
- **UK law.** Which of these details count as personal data, and what sending them to a US company requires, belongs to the tickets on the law.

## Sources

All read on 2027-01-02.

**Standards and guidance**

- W3C, Web Authentication Level 3 (Recommendation, 2026-08-25): https://www.w3.org/TR/webauthn-3/
- NIST SP 800-63B-4: https://pages.nist.gov/800-63-4/sp800-63b.html
- OWASP Password Storage Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html
- Have I Been Pwned API: https://haveibeenpwned.com/API/v3
- Node 24 `crypto` API: https://nodejs.org/docs/latest-v24.x/api/crypto.html

**Browsers and devices**

- Chrome, passkeys and certificate errors: https://lists.w3.org/Archives/Public/public-webauthn/2022Nov/0135.html and https://chromium.googlesource.com/chromium/src/+/719ceecd0a7d7f7930d8361dccda2aee4e805229
- Firefox, bug 1954033: https://bugzilla.mozilla.org/show_bug.cgi?id=1954033
- Google, passkey support: https://developers.google.com/identity/passkeys/supported-environments
- Apple, passkey security: https://support.apple.com/en-us/102195
- Microsoft, passkeys on Windows: https://learn.microsoft.com/en-us/windows/security/identity-protection/passkeys/

**Signing in with an existing account**

- Google: https://developers.google.com/identity/protocols/oauth2/web-server, https://developers.google.com/identity/openid-connect/openid-connect, https://support.google.com/cloud/answer/15549945, https://support.google.com/cloud/answer/13464321
- GitHub: https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/authorizing-oauth-apps, https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/creating-an-oauth-app, https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/scopes-for-oauth-apps
- Discord: https://docs.discord.com/developers/topics/oauth2, https://docs.discord.com/developers/resources/user
- Apple: https://developer.apple.com/documentation/signinwithapple/configuring-your-webpage-for-sign-in-with-apple, https://developer.apple.com/help/account/capabilities/configure-sign-in-with-apple-for-the-web/, https://developer.apple.com/help/account/capabilities/configure-private-email-relay-service/, https://developer.apple.com/programs/whats-included/

**Libraries**

- Better Auth: https://www.better-auth.com/docs/introduction, https://www.better-auth.com/pricing, https://www.better-auth.com/docs/concepts/database, https://www.better-auth.com/docs/authentication/email-password, https://www.better-auth.com/docs/plugins/passkey, https://www.better-auth.com/docs/plugins/magic-link, https://www.better-auth.com/blog/authjs-joins-better-auth, https://github.com/better-auth/better-auth
- Auth.js: https://authjs.dev/
- Lucia: https://lucia-auth.com/
- SimpleWebAuthn: https://simplewebauthn.dev/docs/, https://github.com/MasterKale/SimpleWebAuthn
- Arctic: https://github.com/pilcrowonpaper/arctic
- Passport: https://github.com/jaredhanson/passport

**Hosted services**

- Clerk: https://clerk.com/pricing, https://clerk.com/docs/guides/development/managing-environments, https://clerk.com/docs/guides/development/deployment/production, https://clerk.com/docs/guides/configure/auth-strategies/sign-up-sign-in-options, https://clerk.com/docs/guides/development/migrating/overview
- Auth0: https://auth0.com/pricing, https://auth0.com/docs/authenticate/database-connections/passkeys, https://auth0.com/docs/troubleshoot/customer-support/manage-subscriptions/export-data
- Supabase: https://supabase.com/pricing, https://supabase.com/docs/guides/auth, https://supabase.com/docs/guides/auth/auth-smtp, https://supabase.com/docs/guides/auth/auth-email-templates, https://supabase.com/docs/guides/auth/redirect-urls, https://supabase.com/docs/guides/local-development, https://github.com/supabase/auth
- Firebase: https://firebase.google.com/docs/auth/limits, https://firebase.google.com/docs/auth/faq-and-troubleshooting, https://cloud.google.com/identity-platform/pricing
- WorkOS: https://workos.com/pricing, https://workos.com/docs/authkit/passkeys, https://workos.com/docs/sso/redirect-uris
- Stytch: https://stytch.com/pricing
- Amazon Cognito: https://aws.amazon.com/cognito/pricing/

**Email**

- Resend: https://resend.com/pricing, https://resend.com/docs/dashboard/domains/introduction, https://resend.com/docs/knowledge-base/403-error-resend-dev-domain
- Postmark: https://postmarkapp.com/pricing
- Amazon SES: https://aws.amazon.com/ses/pricing/, https://docs.aws.amazon.com/ses/latest/dg/request-production-access.html
- Mailpit: https://github.com/axllent/mailpit
