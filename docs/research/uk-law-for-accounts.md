# What UK law asks of a small game with accounts

Research for [issue #207](https://github.com/whereareyoumurphy/CompileAndConquer/issues/207), part of the map in [issue #203](https://github.com/whereareyoumurphy/CompileAndConquer/issues/203).

Researched on 2027-01-02. This document reports facts and trade-offs. It does not make a choice, and it is not legal advice. Where an answer is uncertain or needs a lawyer, it says so.

## Summary

**Four sets of UK rules apply once the game is published and other people have accounts. None of them stops a one-person free game. Together they ask for a handful of written documents, a few small features in the game, and about £52 a year. While the game runs only on the owner's computer with the owner's own accounts, there are no other people's details and no other users, so on the researcher's reading these duties have not started.**

| Rules | Do they apply? | What they ask for | How sure |
|---|---|---|---|
| Data protection (UK GDPR) | Yes, once anyone else has an account | A privacy notice, a stated reason for holding the data, a time limit for keeping it, answers to players' requests within a month, a way to complain, security, and probably a yearly fee of £52 | Sure, except the fee |
| Cookies and browser storage (PECR) | Yes | Nothing to ask permission for if storage is used only for signing in. A plain explanation if the player stays signed in between visits | Sure |
| Online Safety Act | Very probably yes, because players see names that other players typed | Two or three written assessments, terms of use, a way to report a name, the means to remove it quickly, and one named person responsible | Probable, not certain |
| Children's code | Probably yes, unless children are unlikely to play | Fifteen design standards, most of which the game already meets by having no adverts, payments or tracking | Probable, not certain |
| Terms of use | Required by the Online Safety Act if it applies | Short, clear terms that say how players are protected and how complaints are handled | Follows the row above |
| EU law | Only if the game is aimed at people in the EU | A second set of duties, and a representative in the EU | Needs a lawyer if the EU is ever targeted |
| US law | Only the children's privacy law, and only for under-13s | Not knowingly taking personal details from children under 13 in the US | Probable |

Seven findings matter most:

1. **Names are what bring the Online Safety Act in.** The Act covers any service where one person can meet content another person made. Ofcom treats a username as that kind of content. There is no exemption for small, free or hobby services, and no way to apply for one.
2. **Ofcom expects little of a small, low-risk service,** but it expects it in writing. The written assessments are due within three months of the game opening to UK players.
3. **A minimum age written into the terms does not switch off the children's rules.** Both regulators say that a stated age, or asking players to type their age, does not prove who is playing.
4. **The new law on under-16s and social media very probably does not touch the game.** It exempts services whose main purpose is playing video games. It is still a draft, due to take effect on 26 May 2027.
5. **What counts for data sent abroad is which company the owner signs up with, not where the servers are.** A contract with a US company is a transfer abroad even if the data sits in London.
6. **A sign-in needs no cookie banner,** as long as the storage is used for nothing else.
7. **An email that the game sends to a friend's address, typed in by a player, is risky.** The regulator treats "tell a friend" emails as marketing that needs the friend's permission, which cannot be had. A link the player shares themselves avoids this.

## How to read this

- **Sources** are the regulators' own pages and documents: the Information Commissioner's Office (ICO), Ofcom, GOV.UK, the European Data Protection Board and the US Federal Trade Commission. All were read on 2027-01-02. Each claim links to its source.
- **legislation.gov.uk was down all day** for technical faults, with an update promised for Monday. So no Act or regulation was read in its official text. Where the wording of the Online Safety Act matters, this document uses Ofcom's own quotations of it. This is the biggest gap in the research.
- **"Needs a lawyer"** marks a question where the sources do not settle the answer and being wrong would matter.
- The game's own words are used as in `GLOSSARY.md`. "Account" and "invitation" are not in the glossary yet and are used in their everyday sense.
- **The regulator changed its legal form.** On 30 September 2026 the Information Commissioner's Office became the Information Commission. It says it "will continue to be known as the ICO" ([ICO](https://ico.org.uk/about-the-ico/media-centre/news-and-blogs/2026/09/ico-governance-changes-confirmed-for-30-september-2026/)). This document calls it the ICO.

## The game this assumes

From the ticket and the map:

- One person in the UK owns and runs the game. It is free and shows no advertising.
- A player signs in, saves robots under names they choose, writes programs, and enters battles against players they invite.
- Other players may see a player's name, their robot names and results. No player sees another's program. There is no chat, no friends list and no messages between players.
- Version three runs only on the owner's computer. Publishing comes later and must be simple.

If any of this changes, some answers below change with it. The section [What each choice changes](#what-each-choice-changes) lists which.

## While the game is not published

No source read says that any of these rules bites on a game that only its owner uses.

- Data protection law protects other people's personal details. With only the owner's own accounts, there are none.
- The Online Safety Act's deadlines count from the day a service is available to UK users ([Ofcom](https://www.ofcom.org.uk/online-safety/illegal-and-harmful-content/quick-guide-to-online-safety-risk-assessments)).

So the duties in this document start on the day of publishing, or shortly after. What version three can do is leave room for them. The section [What the rules need from the game itself](#what-the-rules-need-from-the-game-itself) lists what that means.

## 1. Data protection

### Does it apply?

Yes, once anyone other than the owner has an account. A sign-in email address, a chosen name and a record of battles are all personal details of an identifiable person.

There is an exemption for "purely personal or household activity", such as "writing to friends and family" ([ICO](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/exemptions/a-guide-to-the-data-protection-exemptions/)). The ICO's page does not say whether it could cover a person who runs an online service for others. A published game that anyone can join is hard to describe as household activity. **Treat the law as applying.** A lawyer could say whether a game limited to a few real-life friends falls outside it.

The owner, as the person who decides what is collected and why, is the "controller". There is no exemption for small size.

### Registering and paying

- Anyone who is a controller must pay a yearly data protection fee "unless they are exempt" ([ICO](https://ico.org.uk/for-organisations/data-protection-fee/)). The fee ranges "from £52 to £3,763"; the lowest tier is £52 ([ICO](https://ico.org.uk/for-organisations/data-protection-fee/data-protection-fee/data-protection-fee-faqs/)).
- Registering and paying are one step. The form takes "about 15 minutes" ([ICO](https://ico.org.uk/for-organisations/data-protection-fee/register/)).
- Not paying when the fee is due can bring a fine of up to £4,350 ([ICO](https://ico.org.uk/for-organisations/data-protection-fee/data-protection-fee/data-protection-fee-faqs/)).
- The ICO publishes what is registered: "We will publish all the information you provide, except where we say otherwise" ([ICO](https://ico.org.uk/for-organisations/data-protection-fee/register/)). For a person working from home, that means a name and an address on a public register. A search result from the ICO's privacy notice said another address, such as a PO box, can be given instead; that page was not read directly.

**Is the owner exempt?** Uncertain. Two exemptions might fit, and neither clearly does:

- *Personal, family or household affairs.* The ICO says this covers "recreational activities" and "personal information held in connection with a hobby", and "social networking and online activity, including blogging", "as long as this is done in a purely personal capacity". It "will only apply to you if you are not running a business" ([ICO](https://ico.org.uk/for-organisations/data-protection-fee/paying-a-data-protection-fee-what-do-you-need-to-know/activities-of-households-sector/)). That page is marked as under review. Whether running a public game with strangers' accounts is still "purely personal" is not answered.
- *Not-for-profit purposes.* The conditions found describe a body set up as not-for-profit that holds details of its members. They do not obviously fit one person.

The ICO's own [fee self-assessment](https://ico.org.uk/for-organisations/data-protection-fee/data-protection-fee-self-assessment/shared/questions/q12/) or its helpline gives the answer for a real case. The trade-off is small: £52 a year and an address on a public register, against the chance of a fine.

Being exempt from the fee changes nothing else: "you still need to comply with your other data protection obligations" ([ICO](https://ico.org.uk/for-organisations/data-protection-fee/data-protection-fee/exemptions/)).

### The privacy notice

A privacy notice must be given when the details are collected, which means at sign-up. The ICO's list of what it must say ([ICO](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/individual-rights/the-right-to-be-informed/what-privacy-information-should-we-provide/)):

| Always | Only if it applies |
|---|---|
| The name and contact details of whoever runs the game | Who else receives the details, such as the company that hosts the database |
| What the details are used for | Transfers outside the UK, and what protects them |
| The lawful basis (see below) | The legitimate interests relied on, if that is the basis |
| How long the details are kept | The right to withdraw consent, if consent is the basis |
| The player's rights | Whether giving the details is required, and what happens if not |
| The right to complain to the ICO | Any decisions made by machine alone |

So the owner's name and a way to reach them are public from the first day, whatever else is decided.

If the Children's code applies, the notice must also be "concise, prominent" and in language a child can follow (section 4).

### The lawful basis

The law lists seven reasons for holding someone's details. One must be chosen "before starting", written down, and named in the privacy notice. It should not be swapped later "without good reason" ([ICO](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/lawful-basis/a-guide-to-lawful-basis/)).

Three could fit an account:

| Basis | What it means | Trade-off |
|---|---|---|
| Contract | The details are needed to give the player the service they signed up for | Natural fit for an account. But a child may lack the legal standing to make a contract: generally 18 in England, Wales and Northern Ireland, 16 in Scotland. Where in doubt, the ICO says another basis "must" be considered ([ICO](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/childrens-information/children-and-the-uk-gdpr/how-do-the-lawful-bases-apply-to-children-s-personal-information/)) |
| Legitimate interests | The owner has a fair reason, and it does not override the player's interests | Works for children too, with "extra care". Needs a short written balancing test. Gives the player a right to object |
| Consent | The player agreed, and can withdraw as easily | Under 13s cannot give it for an online service; a parent must, and the owner "must make reasonable efforts to verify" that. Withdrawal must stop the use |

The age of 13 matters only when consent is the basis. The ICO says a different basis may be "more appropriate" for an online service.

### How long details are kept

- The law sets no periods: "The UK GDPR does not set specific time limits" ([ICO](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/data-protection-principles/a-guide-to-the-data-protection-principles/storage-limitation/)). The owner decides, based on what the details are needed for.
- The periods, or the rule for working them out, must be in the privacy notice.
- A small organisation "may not need a documented retention policy", but must still review what it holds and delete or anonymise what it no longer needs.
- When no longer needed, details can be erased or anonymised. Taking them offline is not deleting them.
- The ICO's page does not cover accounts that are never used again. Its nearest example is a bank keeping details "for as long as the customer has an account". A rule for idle accounts is the owner's to set and state.

A saved battle that expires, leaving only its result, fits this rule well.

### Deleting an account

The law does not require a "delete my account" button as such. It requires the result. A player can ask for their details to be erased when, among other reasons, they are "no longer necessary", consent is withdrawn, or they were collected "to offer information society services to a child" ([ICO](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/individual-rights/individual-rights/right-to-erasure/)).

- The answer is due "without undue delay and at the latest within one month".
- Backups count. It is acceptable for details to stay in a backup for a time if they are put "beyond use" and the player is told.
- Requests from people who gave their details as children carry extra weight, "even after they are no longer children".

A button does the job with no work per request. Without one, each request is handled by hand within the month.

**Not answered by the ICO:** what happens to a battle that a deleted player shared with others. The other players' records include the deleted player's name and robot name. The ICO accepts anonymising as an alternative to erasing, which points to replacing the name rather than deleting other players' battles. This is a reading, not a quoted rule.

### A player's requests for their details

A player can ask for a copy of everything held about them ([ICO](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/subject-access-requests/a-guide-to-subject-access/)):

- The answer is due "at the latest within one month". Two more months are allowed for a complex request, if the player is told within the first month.
- No fee "in most cases".
- The request can come "verbally or in writing, including via social media". No special words are needed.
- Identity checks must be proportionate. Someone signed in to the account has largely proved who they are.
- A request made electronically is answered in "a commonly used electronic format".
- Only "a reasonable and proportionate search" is required.

For this game that means being able to gather one player's account details, robots, programs, battles and logs. A download feature answers most requests without the owner doing anything.

### Complaints: new in June 2026

Since 19 June 2026, every organisation must handle data protection complaints itself. "There are no exemptions to this." The owner must ([ICO](https://ico.org.uk/for-organisations/how-to-deal-with-data-protection-complaints/), [ICO news](https://ico.org.uk/about-the-ico/media-centre/news-and-blogs/2026/06/new-data-protection-complaints-law-now-in-force/)):

- "give people a way of making data protection complaints";
- "acknowledge receipt of complaints within 30 days";
- look into them and keep the person informed, "without undue delay";
- tell them the outcome.

An email address and a habit of replying meets this. A complaint sent by another route still counts.

### Security, breaches and the hosting company

- A breach that is likely to put people at risk must be reported to the ICO "not later than 72 hours after becoming aware of it". People must be told directly if the risk is high. Every breach should be written down, reported or not ([ICO](https://ico.org.uk/for-organisations/report-a-breach/personal-data-breach/personal-data-breaches-a-guide/)).
- Any company that holds the details for the owner, such as a database host, is a "processor". "A written contract needs to be in place" with it ([ICO](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/accountability-and-governance/guide-to-accountability-and-governance/contracts/)). Hosts usually offer this as a standard data processing agreement; whether a given host's free plan includes one was not checked.

## 2. Cookies and browser storage

The rule covers "any technology that stores information, or accesses information stored" on a player's device. It names cookies, `localStorage` and `sessionStorage`. It applies whether or not the stored information is personal ([ICO](https://ico.org.uk/for-organisations/direct-marketing-and-privacy-and-electronic-communications/guidance-on-the-use-of-storage-and-access-technologies/what-are-storage-and-access-technologies/)). The ICO's guidance was rewritten and published in final form on 29 April 2026.

The basic rule is: tell people and get consent, unless an exception applies ([ICO](https://ico.org.uk/for-organisations/direct-marketing-and-privacy-and-electronic-communications/guidance-on-the-use-of-storage-and-access-technologies/how-do-we-comply-with-the-pecr-rules/)).

**A sign-in falls under the "strictly necessary" exception.** The ICO's examples of what is likely to meet it ([ICO](https://ico.org.uk/for-organisations/direct-marketing-and-privacy-and-electronic-communications/guidance-on-the-use-of-storage-and-access-technologies/what-are-the-exceptions/)):

- "Identifying a user once they have logged in to an online service for the duration of their visit";
- "Using link decoration to authenticate a user", which covers a sign-in link sent by email;
- storage needed for security.

Three conditions and limits:

- **Only for that purpose.** Storage claimed as necessary for sign-in must be used for sign-in alone. Used to track, it needs consent.
- **Staying signed in between visits is less clear-cut.** The ICO's plain example is "for the duration of their visit". For storage that outlasts the visit, "the exception may in some cases also apply to persistent cookies, but the user must be given sufficient information in a prominent location". So a "keep me signed in" choice with a plain explanation fits the guidance. Staying signed in silently fits it less well.
- **Telling players.** Under an exception the cookie rules themselves do not demand a notice. But where the storage holds personal details, data protection law does: "you must provide it anyway". A sign-in token is tied to a person, so the privacy notice should mention it.

Other points:

- **No banner is needed** if sign-in storage is all there is.
- **The game's existing storage of robots in the browser** is the same kind of thing: storage the player asked for by using the feature.
- **Visitor statistics** no longer need consent since the Data (Use and Access) Act 2025, if they are only counted in aggregate, not used for advertising, explained clearly, and the player has "a simple means of objecting, free of charge".
- **Signing in through another company** (such as a "Sign in with" button) can set that company's own storage. The ICO says that where a social plugin "tracks users, the exception does not apply".
- **Fines** for breaking these rules now match data protection law "in most cases" ([ICO](https://ico.org.uk/about-the-ico/what-we-do/legislation-we-cover/data-use-and-access-act-2025/the-data-use-and-access-act-2025-duaa-summary-of-the-changes/privacy-and-electronic-communications/)).

## 3. The Online Safety Act

### Does it apply when players see only names, robot names and results?

**Very probably yes.** The reasoning, from Ofcom's own documents:

- The Act covers a "user-to-user service": "an internet service by means of which content that is generated directly on the service by a user of the service, or uploaded to or shared on the service by a user of the service, may be encountered by another user" (section 3(1), quoted in [Ofcom's overview of regulated services](https://www.ofcom.org.uk/siteassets/resources/documents/online-safety/information-for-industry/illegal-harms/overview-of-regulated-services.pdf?v=387540)).
- The test is not chat or posting. It is whether one person can read, see or hear something another person made.
- Ofcom's codes of practice define a user profile as "a collection of information that has been shared by a user and may be viewed by other users", which "can include, but is not limited to, a username" ([Ofcom codes](https://www.ofcom.org.uk/siteassets/resources/documents/online-safety/information-for-industry/illegal-harms/illegal-content-codes-of-practice-for-user-to-user-services-24-feb.pdf?v=391889)). One of its measures lists "the username is the same as" the name of a banned terrorist organisation among the signs that an account should be removed.
- Ofcom's page for games lists "creating or manipulating player profiles, avatars, objects" among the features that bring a game in ([Ofcom](https://www.ofcom.org.uk/online-safety/illegal-and-harmful-content/the-online-safety-act-and-gaming-know-the-risks-know-the-rules-know-how-to-comply)).
- The exemptions do not fit. They cover email, text messages, one-to-one voice calls, and services where users can only comment on the provider's own content. Ofcom notes that usernames are exempt content only where they accompany such comments.
- Size does not matter: the Act "covers services of all sizes". Revenue does not matter: "revenue models are not a factor in whether services are regulated" (both from Ofcom's overview). And "regulated services cannot apply for an exemption" ([Ofcom Q&A](https://www.ofcom.org.uk/siteassets/resources/documents/online-safety/information-for-industry/other/online-safety-act-explained-qa-web.pdf?v=409647)).
- The game has "links with the UK" if UK users are a target market. A UK game played with UK friends meets that.

**What is not certain.** No page read says in so many words that a game showing only names is in scope. Ofcom's [regulation checker](https://www.ofcom.org.uk/os-toolkit/regulation-checker/regulation-checker) gives an answer for a real case, but calls it "indicative only". Two things are open:

- Whether a robot's behaviour in a battle, which comes from a player's program, is itself content made by that player. If so, watching a battle is also meeting another player's content.
- Whether names picked from a list the game supplies, rather than typed, would still count. If they would not, a game with no typed text visible to others might fall outside the Act. **Needs a lawyer** before relying on it.

### Who is responsible

The "provider" is whoever controls who can use the service. Where that is not a company, "the provider would be treated as that individual". So the owner is responsible in person.

### What a small, low-risk service must do

Ofcom: "We will not expect the same for a small low-risk service as we do for the largest or riskiest services." For a small service that has assessed its risks properly and found them low, Ofcom lists the basics ([Ofcom Q&A](https://www.ofcom.org.uk/siteassets/resources/documents/online-safety/information-for-industry/other/online-safety-act-explained-qa-web.pdf?v=409647), [Ofcom for small services](https://www.ofcom.org.uk/online-safety/illegal-and-harmful-content/helping-small-services-navigate-the-online-safety-act)):

- "easy-to-find, understandable terms and conditions";
- "a complaints tool that allows users to report illegal material when they see it, backed up by a process to deal with those complaints";
- "the ability to review content and take it down quickly if they have reason to believe it is illegal";
- "a specific individual responsible for compliance who we can contact if we need to".

Behind that short list sit written duties:

| Duty | What it is | When |
|---|---|---|
| Illegal content risk assessment | A written judgement of how likely each of 18 kinds of illegal content is on the game, and how bad it would be. Ofcom gives four steps, an online tool and a template | Within three months of launch. Reviewed at least yearly, and before any significant change to the game ([Ofcom](https://www.ofcom.org.uk/online-safety/illegal-and-harmful-content/quick-guide-to-online-safety-risk-assessments)) |
| Children's access assessment | A written judgement of whether children are likely to play (section 4) | Within three months of the game being available in the UK. Repeated yearly if the answer is no ([Ofcom](https://www.ofcom.org.uk/online-safety/illegal-and-harmful-content/quick-guide-to-childrens-access-assessments)) |
| Children's risk assessment | Only if children are likely to play. A written judgement on kinds of content harmful to children | Within three months of that duty applying ([Ofcom](https://www.ofcom.org.uk/online-safety/illegal-and-harmful-content/quick-guide-to-childrens-risk-assessments)) |
| Records | "A written record of every risk assessment", and of the measures taken | Ongoing. Ofcom does not ask for them routinely but can |
| Terms of use | Must say how players are protected from illegal content and how complaints are handled (section 5) | From launch |
| Reporting and complaints | A report control next to the content itself, and an easy route for other complaints | From launch |
| Taking content down | The means to review a reported name and remove or replace it "swiftly". Not every name need be checked in advance | From launch |
| Reporting child abuse content | Since 7 April 2026, any such content that is detected must be reported to the National Crime Agency. This applies "regardless of service size". It is a duty to report what is found, not to go looking. Services are told to register with the Agency's reporting portal ([Ofcom](https://www.ofcom.org.uk/online-safety/illegal-and-harmful-content/duty-to-report-child-sexual-exploitation-and-abuse-csea-content-know-the-rules-and-how-to-comply)) | Ongoing |

Also:

- **No fee and no registration with Ofcom.** Fees start at £250 million of worldwide revenue ([Ofcom](https://www.ofcom.org.uk/online-safety/illegal-and-harmful-content/online-safety-fees-and-penalties)).
- **Penalties** can reach £18 million or 10% of worldwide revenue. Ofcom says: "We are not setting out to penalise small, low risk services trying to comply in good faith." It says it will normally explain a concern and give time to fix it before acting.
- **The risk level is the owner's to judge and justify.** Where the evidence is unclear, Ofcom expects "the higher risk level". Ofcom's page for games names voice and text chat, matchmaking that connects strangers, and livestreaming as the features that can be misused. A game with names only, and battles only between invited players, has none of those. Grooming is still one of the kinds the assessment must cover. Ofcom's full risk guidance was not read, so which level the game would come out at is not known.

### The under-16s law

In December 2026 the government laid draft regulations that stop under-16s holding accounts on certain social media services. They are due to take effect on 26 May 2027 if Parliament approves. Ofcom's guidance on them is a draft, open for comment until 27 January 2027 ([Ofcom](https://www.ofcom.org.uk/online-safety/protecting-children/consultation-guidance-for-social-media-services-on-new-duties-to-raise-the-user-age-to-16)).

**The game very probably falls outside them**, for two separate reasons given in [Ofcom's draft guidance](https://www.ofcom.org.uk/siteassets/resources/documents/consultations/category-3-4-weeks/consultation-guidance-for-social-media-services-on-new-duties-to-raise-the-age-for-accounts-to-16/guidance-on-self-assessment-notification-and-other-duties.pdf?v=430471):

- A service is caught only if it has an endless feed, or has a display of likes and similar counts, a recommendation system or disappearing content. The game has none of these.
- A service is exempt if its "primary function" is to let users "play video games". Ofcom's draft says such services typically let users "create and customise usernames" and use "profiles, invitations, friend systems".

The draft also says an exempt service "may still be in scope of the Act". The exemption is from the under-16 rule only.

### Later features

The map keeps open a public armoury, a hall of fame, leagues, and teams with communication. Each widens what players see of each other. None changes whether the Act applies, since names already bring it in. Each changes the risk assessment, which must be redone "before making a significant change". Communication between players is the largest step: free text or voice between people is where most of Ofcom's higher-risk measures attach.

## 4. If children might play

A child is anyone under 18 for the Children's code and the Online Safety Act. Three separate sets of rules look at age, and they use different ages.

### The Children's code (ICO)

- **Scope.** The code applies to online services "likely to be accessed by children", and "is not restricted to services specifically directed at children". "Likely" means "more probable than not". The factors are "the nature and content of the service and whether that has particular appeal for children", and how it is reached ([ICO](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/childrens-information/childrens-code-guidance-and-resources/age-appropriate-design-a-code-of-practice-for-online-services/services-covered-by-this-code/)).
- **Does a free hobby game count as a service at all?** Probably. The code covers services "normally provided for remuneration". The ICO reads that widely: it "also covers not-for-profit apps, games and educational sites", as long as the type of service is one typically provided commercially. Online games are. The page does not mention a hobby run by one person. **Needs a lawyer** if the owner wants to rely on being outside it.
- **A game about programming cartoon robots** could plausibly appeal to teenagers. If the owner decides children are not likely to play, the ICO says to "document and support your reasons".
- **What it asks.** Fifteen standards ([ICO](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/childrens-information/childrens-code-guidance-and-resources/age-appropriate-design-a-code-of-practice-for-online-services/code-standards/)). Those that bear on this game: put the child's best interests first; write an impact assessment; privacy information a child can follow; keep your own published rules; private settings by default; collect only what is needed; no sharing of details without strong reason; no profiling by default; no nudging children to give more; easy tools to use their rights and report concerns. The rest concern location, parental controls and connected toys, which the game does not have.
- **A choice the code itself offers.** Either "establish age with a level of certainty that is appropriate to the risks", or "apply the standards in this code to all your users instead" ([ICO](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/childrens-information/childrens-code-guidance-and-resources/age-appropriate-design-a-code-of-practice-for-online-services/3-age-appropriate-application/)). Treating every player as if they might be a child means no age needs to be asked or checked. A game with no adverts, payments, profiling or chat already meets most of the standards.
- **New legal duty.** The law itself now says that an online service covered by the code "must take children's needs into account (and be able to demonstrate this)" when designing how it handles their details ([ICO](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/childrens-information/children-and-the-uk-gdpr/what-should-our-general-approach-be-to-handling-children-s-personal-information/)).

### The Online Safety Act (Ofcom)

Every service in scope must do the children's access assessment ([Ofcom](https://www.ofcom.org.uk/online-safety/illegal-and-harmful-content/quick-guide-to-childrens-access-assessments)):

- **Step one: can children get in?** The owner can only answer no with "highly effective age assurance", such as matching photo ID or estimating age from a face. Self-declared age is "not capable of being highly effective".
- **Step two: are children likely to?** Yes if a significant number of children use it, or it "is of a kind likely to attract" them. Ofcom's factors are whether it benefits children, whether its content and design appeal to them, and whether they are part of its plans. "Even a relatively small number of children could be significant."
- **If yes:** a children's risk assessment, and the measures for a low-risk service: an accountable person, clear terms, reporting and complaints. Ofcom's Q&A says age checks are needed where hosting the most serious kinds of harmful content is the main purpose of the service, or where its terms do not prohibit them. A game that bans such content in its terms and has no channel for it is in neither group. Ofcom's quick guide adds that other measures may still call for age checks, depending on the service.
- **If no:** write down why, and repeat within 12 months.

### What a minimum age would change

| Minimum age in the terms | Data protection | Children's code | Online Safety Act | US law |
|---|---|---|---|---|
| None | Age 13 matters only if consent is the lawful basis | Applies if children are likely to play | Step two decides | Applies if the owner knows a player is under 13 |
| 13, typed in by the player | Avoids needing a parent's consent, if consent is the basis | Still applies: 13 to 17 are children | No change. Stated age does not count | A neutral age question is the accepted way to avoid knowingly signing up under-13s |
| 18, typed in by the player | Contract becomes a safer lawful basis | May still apply. The ICO calls self-declaration suitable for "low risk processing or when used in conjunction with other techniques" | No change at step one. "Even if a service says it is for over-18s", it may still attract children | As above |
| 18, properly checked | As above | Should not apply, as children are not likely to get in | Children's duties do not apply | As above |

Two costs of a minimum age sit outside the table. A real check costs money or effort and collects more personal details. And a game that could teach programming shuts out the young people it might suit.

## 5. Terms of use

**No source read says that a free website must have terms of use as a general rule.** The requirement comes from the Online Safety Act, if it applies.

What the Act and Ofcom's codes require of the terms ([Ofcom Q&A](https://www.ofcom.org.uk/siteassets/resources/documents/online-safety/information-for-industry/other/online-safety-act-explained-qa-web.pdf?v=409647)):

- They must be "easy to access and understand".
- They "must include provisions specifying how individuals are to be protected from illegal content, any proactive technology used, and provide users with information on how complaints are handled".
- They "must be consistently applied".
- Where children may use the service, complaint routes should be understandable at "the likely reading age of the youngest individual permitted to use the service".
- Ofcom gives no model terms: "It is the responsibility of the service provider."

The Children's code adds that a service must keep to its own published rules.

What a small game's terms usually cover. This list is general practice, not taken from a regulator:

- who runs the game and how to reach them;
- who may have an account, including any minimum age;
- rules for names and robot names, and what happens when one breaks them: replaced, or the account removed;
- how to report a name and how to complain or appeal;
- that the player keeps their programs, and allows the game to store and run them;
- how an account is deleted, by the player or by the owner;
- that the game is free, may change or stop, and comes with no promise of being available;
- how the terms may change, and which country's law governs them.

**Consumer law.** Unfair-terms rules apply to contracts between "traders" and consumers, and traders "include sole traders" ([GOV.UK](https://www.gov.uk/guidance/writing-a-fair-contract-for-customers)). Where they apply, a term must be fair and in plain language, and an unfair term does not bind the player. Whether a person running a free game as a hobby is a "trader" at all is not answered by the guidance. **Needs a lawyer** if the terms try to limit the owner's liability in any strong way. Plain, fair terms are safe either way.

**Not checked:** whether the Electronic Commerce Regulations 2002 require the owner to show a postal address on the site. The text could not be read today.

## 6. If the details are kept outside the UK

Sending personal details to an organisation outside the UK is a "restricted transfer". The ICO's test has three steps, and all three must be yes ([ICO](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/international-transfers/a-guide-to-international-transfers/are-we-making-a-restricted-transfer/)):

1. Does UK data protection law apply to the details?
2. Is the owner sending them to an organisation outside the UK?
3. Is that organisation a separate legal entity?

**What decides it is the company on the contract, not the place of the servers:**

| The owner's contract is with | Servers are in | Restricted transfer? |
|---|---|---|
| A UK company | Anywhere | No, between the owner and that company. The company must handle its own transfers |
| A US company | The UK | "Very likely" yes |
| A US company | The US | Yes |
| A company in an EU country | Anywhere | Yes, but covered (see below) |

A player abroad sending their own details to the game is not a restricted transfer.

A restricted transfer is lawful by one of three routes ([ICO](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/international-transfers/a-guide-to-international-transfers/how-do-we-comply-with-the-transfer-rules-if-were-initiating-the-restricted-transfer/)):

- **The country is approved** ("adequacy regulations"). Nothing more is needed. The list: every EU country, Iceland, Norway, Liechtenstein, Switzerland, Gibraltar, Guernsey, Jersey, the Isle of Man, Andorra, Argentina, the Faroe Islands, Israel, New Zealand, Uruguay and South Korea. Canada and Japan in part. **The United States only for companies signed up to the "UK Extension to the EU-US Data Privacy Framework"** ([ICO](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/international-transfers/adequacy-regulations/is-the-restricted-transfer-covered-by-adequacy-regulations/)).
- **A standard contract** with the company: the ICO's International Data Transfer Agreement or its Addendum. Before relying on it, the owner must write a short assessment that protection in the other country is "not materially lower" than in the UK. Large hosts commonly build the contract into their terms; that is general knowledge and was not checked for any host. The assessment is still the owner's to do.
- **An exception**, which the ICO says does not suit regular transfers.

Either way the privacy notice must say that details go abroad and what protects them.

The trade-off for choosing a host and a database: a UK or EU company on the contract means no extra paperwork. A US company means checking that it is on the Data Privacy Framework list with the UK Extension, or doing the contract and the assessment. Whether any particular host qualifies was not checked here.

## 7. Players in the EU or the United States

### The EU

**EU data protection law** (the EU's own GDPR) reaches an organisation outside the EU only if it offers its service to people in the EU, or monitors their behaviour there. From the European Data Protection Board's guidelines ([EDPB](https://www.edpb.europa.eu/system/files/documents/files/file1/edpb_guidelines_3_2018_territorial_scope_after_public_consultation_en_1.pdf)):

- Being free makes no difference: the rule applies "irrespective of whether a payment by the data subject is required".
- Being reachable from the EU is not enough: "the mere accessibility" of a website "is insufficient".
- What counts is apparent intent to serve people there. Signs include naming EU countries, advertising to them, using their languages or currencies where these differ from the owner's own, or an EU domain name.
- Where a service is "inadvertently or incidentally provided to a person on the territory of the Union", EU law does not apply to it.

So an English-language UK game that does not address the EU is probably outside EU law even if a player's friend in France joins. **Needs a lawyer** if the game is ever promoted to EU players or if many join.

If EU law did apply, the duties are close to the UK ones, plus one more: a representative based in the EU. There is an exemption for "occasional" processing, but the Board says that means not "carried out regularly", which ongoing accounts are.

**The EU's Digital Services Act** covers services with a "substantial connection" to the EU: a significant number of users there relative to population, or targeting. Mere accessibility is again not enough. Its official text could not be opened today; this comes from extracts returned by a search of the EU's law site, and from the European Commission's summary that "small and micro-enterprises are exempted from some rules" ([European Commission](https://digital-strategy.ec.europa.eu/en/faqs/digital-services-act-questions-and-answers)). Treat this paragraph as weakly sourced.

**Details flowing from the EU to the UK** are not an obstacle. The European Commission renewed its approval of UK data protection law on 19 December 2025, to run until 27 December 2031. It lets details "flow from the EEA to the UK without the need for additional safeguards" ([ICO](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/international-transfers/receiving-personal-information-from-the-eea/)).

### The United States

The one US federal law that plainly bears on a free game is the Children's Online Privacy Protection Act. From the Federal Trade Commission ([FTC](https://www.ftc.gov/business-guidance/resources/complying-coppa-frequently-asked-questions)):

- It applies to "operators of commercial websites and online services" that are "directed to children under 13", or that have "actual knowledge" they are collecting personal details from children under 13.
- "Foreign-based websites and online services must comply with COPPA if they are directed to children in the United States, or if they knowingly collect personal information from children in the U.S."
- Personal details include "online contact information", and a screen name that works as a way to contact someone.
- A general-audience service does not have to ask ages. If it does, it should ask "in a neutral manner", and may then rely on the answer.
- If the owner learns that a player is under 13, the duties to notify and get a parent's consent begin.
- Whether a free hobby game is "commercial" is not addressed.

US state privacy laws were not researched. Those known to the researcher apply above thresholds of revenue or of numbers of people that a small free game would not reach; that is from memory and was not checked today.

## 8. Messages the game sends

The map lists messages sent outside the game, such as a sign-in email or an invitation, as not yet specified. Two findings bear on them.

- **A sign-in email** is sent to the player at their own request to provide the service. The ICO separates such service messages from marketing, as long as they carry no promotion. This distinction was seen only in search extracts of ICO guidance, not read in full.
- **An invitation sent by the game to an address a player typed in** is different. The friend has no account and has agreed to nothing. The ICO's guidance on "refer a friend" schemes says that if an organisation encourages people to send its messages to friends, "you're likely to be instigating those messages and you must comply" with the marketing rules, and it has no way to get the friend's consent. "You are not responsible … for messages that people choose to send without your encouragement" ([ICO](https://ico.org.uk/for-organisations/direct-marketing-and-privacy-and-electronic-communications/guidance-on-direct-marketing-using-electronic-mail/how-do-we-comply-with-the-pecr-electronic-mail-marketing-rules/)).

Whether an invitation to one battle in a free game is "marketing" at all is not certain. The ICO's idea of marketing includes promoting an organisation's aims, not just selling; that point too was seen only in search extracts. The trade-off:

| How the invitation travels | Standing |
|---|---|
| The player copies a link or code and sends it however they like | The game sends nothing and holds no details of the friend. No marketing question arises |
| The game emails an address the player typed | The game holds a non-player's email address and sends them an unrequested message. Arguably marketing without consent. **Needs a lawyer** |
| The player invites an existing player by name, inside the game | No outside message. The friend already has an account and has seen the privacy notice |

## What the rules need from the game itself

These are the points where the law asks for something the software must do, as distinct from a document the owner writes. They are facts about the duties, not a design.

| The rule | What the game must be able to do |
|---|---|
| Privacy notice at sign-up | Show the notice where a player creates an account, and keep it reachable afterwards |
| Terms of use | Show them, easy to find, in plain words |
| Erasure within a month | Remove or anonymise everything tied to one player: account, names, robots, programs, battles, logs. Including, in time, backups |
| Copy of details within a month | Gather the same things for one player in a common format |
| Keeping details no longer than needed | Apply whatever periods the owner sets, for saved battles and for idle accounts |
| Reporting under the Online Safety Act | Let a player report a name from the place where they see it |
| Swift removal | Let the owner replace a name or remove an account without editing the database by hand under pressure |
| Complaints | Give a route to reach the owner: one address can serve data protection and online safety complaints |
| Storage only for sign-in | Keep sign-in storage free of any other use, and explain staying signed in |
| Children's code, if applied to all | Keep defaults private, collect the least, and add nothing that profiles or nudges |
| Breach record | Nothing in the game itself; the owner needs to be able to tell that a breach happened |

## What each choice changes

| If the game | Then |
|---|---|
| Shows players nothing that another player typed or made | It may fall outside the Online Safety Act altogether. Uncertain; needs a lawyer |
| Shows more free text between players, such as logs written by another player's program | The Act applies in the same way, but the risk assessment has more to cover. A log is text a player controls and another player reads |
| Adds chat, messages or team communication | The largest change to the risk assessment and to the measures expected |
| Lets anyone see results without an account | More people meet the names. Ofcom treats content shown publicly and privately differently in some measures; that guidance was not read |
| Sets a minimum age and only asks players to state it | Little changes for either children's regime |
| Applies the Children's code standards to everyone | No age needs to be asked or checked for that code |
| Uses consent as its lawful basis | Under-13s need a parent's verified consent |
| Signs in through another company | That company is named in the privacy notice, may be a transfer abroad, and may set its own storage |
| Contracts with a US host | Check the Data Privacy Framework list, or do the contract and assessment |
| Emails invitations to non-players | Possible marketing without consent |
| Is promoted to people in the EU | EU law may apply, with a representative in the EU |
| Takes payment or shows adverts later | Consumer law applies in full, more of the Children's code bites, and the fee exemption for household activity is gone |

## Not verified, and where a lawyer is needed

**Could not be read**

- **Any Act or regulation in its official text.** legislation.gov.uk was down all day. The Online Safety Act's definitions are quoted from Ofcom. The Consumer Rights Act 2015, the Electronic Commerce Regulations 2002, the fee regulations and the child abuse reporting regulations were not read.
- **The official text of EU law.** The EU's law site would not load for the tools used. The EU GDPR is quoted through the European Data Protection Board's guidelines. The Digital Services Act is weakly sourced.
- **Ofcom's codes as they stand today.** The copy read is dated February 2025. Ofcom has added measures since, including a statement in autumn 2026. Its children's codes were read only through Ofcom's quick guide.
- **Ofcom's regulation checker and online toolkit** were not run with this game's answers.
- **Ofcom's guidance on content shown publicly or privately.**
- **The full text of the ICO's Children's code**, beyond its scope page, its list of standards and the standard on age.

**Uncertain**

- Whether the owner is exempt from the data protection fee.
- Whether a game showing only names, robot names and results is a user-to-user service. Everything read points to yes; nothing says it in those words.
- Whether a robot's behaviour in a battle counts as content made by its player.
- Whether the Children's code reaches a free hobby game run by one person.
- Whether the owner must register with the National Crime Agency's portal before anything has ever been detected.
- Which risk level the game would come out at in the illegal content risk assessment. Ofcom's full risk guidance and risk profiles were not read.
- Whether an invitation email counts as marketing.
- Whether any particular host or database company offers a data processing agreement on its free plan, is a UK or EU contracting company, or is on the Data Privacy Framework list.
- The under-16 regulations are a draft before Parliament, and Ofcom's guidance on them is a draft.
- Several ICO pages say they are under review after the Data (Use and Access) Act 2025 and may change.

**Needs a lawyer**

- Relying on being outside the Online Safety Act, by any route.
- Relying on being outside the Children's code.
- Relying on the household exemption from data protection law for a game limited to real-life friends.
- Terms that limit the owner's liability, and whether the owner is a "trader".
- Emailing invitations to people who are not players.
- Promoting the game to players in the EU or the United States, or to children.

**From memory, not checked today**

- That US state privacy laws have size thresholds a small free game would not reach.

## Sources

All read on 2027-01-02.

**Information Commissioner's Office**

- [Data protection fee](https://ico.org.uk/for-organisations/data-protection-fee/), [exemptions](https://ico.org.uk/for-organisations/data-protection-fee/data-protection-fee/exemptions/), [frequently asked questions](https://ico.org.uk/for-organisations/data-protection-fee/data-protection-fee/data-protection-fee-faqs/), [register](https://ico.org.uk/for-organisations/data-protection-fee/register/), [households](https://ico.org.uk/for-organisations/data-protection-fee/paying-a-data-protection-fee-what-do-you-need-to-know/activities-of-households-sector/), [small organisations](https://ico.org.uk/for-organisations/advice-for-small-organisations/getting-started-with-gdpr/data-protection-fee-what-you-need-to-do/)
- [A guide to the data protection exemptions](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/exemptions/a-guide-to-the-data-protection-exemptions/)
- [What privacy information should we provide?](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/individual-rights/the-right-to-be-informed/what-privacy-information-should-we-provide/)
- [A guide to lawful basis](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/lawful-basis/a-guide-to-lawful-basis/)
- [Storage limitation](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/data-protection-principles/a-guide-to-the-data-protection-principles/storage-limitation/)
- [Right to erasure](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/individual-rights/individual-rights/right-to-erasure/)
- [A guide to subject access](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/subject-access-requests/a-guide-to-subject-access/)
- [How to deal with data protection complaints](https://ico.org.uk/for-organisations/how-to-deal-with-data-protection-complaints/), and [the news item on the law coming into force](https://ico.org.uk/about-the-ico/media-centre/news-and-blogs/2026/06/new-data-protection-complaints-law-now-in-force/)
- [Personal data breaches: a guide](https://ico.org.uk/for-organisations/report-a-breach/personal-data-breach/personal-data-breaches-a-guide/)
- [Contracts between controllers and processors](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/accountability-and-governance/guide-to-accountability-and-governance/contracts/)
- Storage and access technologies: [what they are](https://ico.org.uk/for-organisations/direct-marketing-and-privacy-and-electronic-communications/guidance-on-the-use-of-storage-and-access-technologies/what-are-storage-and-access-technologies/), [how to comply](https://ico.org.uk/for-organisations/direct-marketing-and-privacy-and-electronic-communications/guidance-on-the-use-of-storage-and-access-technologies/how-do-we-comply-with-the-pecr-rules/), [the exceptions](https://ico.org.uk/for-organisations/direct-marketing-and-privacy-and-electronic-communications/guidance-on-the-use-of-storage-and-access-technologies/what-are-the-exceptions/), and [the final guidance announcement](https://ico.org.uk/about-the-ico/media-centre/news-and-blogs/2026/04/final-storage-and-access-technologies-guidance-published/)
- Children's code: [services covered](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/childrens-information/childrens-code-guidance-and-resources/age-appropriate-design-a-code-of-practice-for-online-services/services-covered-by-this-code/), [the standards](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/childrens-information/childrens-code-guidance-and-resources/age-appropriate-design-a-code-of-practice-for-online-services/code-standards/), [age appropriate application](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/childrens-information/childrens-code-guidance-and-resources/age-appropriate-design-a-code-of-practice-for-online-services/3-age-appropriate-application/)
- Children and the UK GDPR: [lawful bases](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/childrens-information/children-and-the-uk-gdpr/how-do-the-lawful-bases-apply-to-children-s-personal-information/), [general approach](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/childrens-information/children-and-the-uk-gdpr/what-should-our-general-approach-be-to-handling-children-s-personal-information/)
- [Receiving personal information from the EEA](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/international-transfers/receiving-personal-information-from-the-eea/)
- International transfers: [are we making a restricted transfer?](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/international-transfers/a-guide-to-international-transfers/are-we-making-a-restricted-transfer/), [how to comply](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/international-transfers/a-guide-to-international-transfers/how-do-we-comply-with-the-transfer-rules-if-were-initiating-the-restricted-transfer/), [countries covered](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/international-transfers/adequacy-regulations/is-the-restricted-transfer-covered-by-adequacy-regulations/)
- [Electronic mail marketing rules](https://ico.org.uk/for-organisations/direct-marketing-and-privacy-and-electronic-communications/guidance-on-direct-marketing-using-electronic-mail/how-do-we-comply-with-the-pecr-electronic-mail-marketing-rules/)
- Data (Use and Access) Act 2025: [what it means for organisations](https://ico.org.uk/about-the-ico/what-we-do/legislation-we-cover/data-use-and-access-act-2025/the-data-use-and-access-act-2025-what-does-it-mean-for-organisations/), [changes to the electronic communications rules](https://ico.org.uk/about-the-ico/what-we-do/legislation-we-cover/data-use-and-access-act-2025/the-data-use-and-access-act-2025-duaa-summary-of-the-changes/privacy-and-electronic-communications/)
- [Governance changes on 30 September 2026](https://ico.org.uk/about-the-ico/media-centre/news-and-blogs/2026/09/ico-governance-changes-confirmed-for-30-september-2026/)

**Ofcom**

- [Online Safety Act compliance guide](https://www.ofcom.org.uk/online-safety/illegal-and-harmful-content/guide-for-services), last updated 17 December 2026
- [Overview of regulated services](https://www.ofcom.org.uk/siteassets/resources/documents/online-safety/information-for-industry/illegal-harms/overview-of-regulated-services.pdf?v=387540) (PDF)
- [Online Safety Act Explained: Q&A](https://www.ofcom.org.uk/siteassets/resources/documents/online-safety/information-for-industry/other/online-safety-act-explained-qa-web.pdf?v=409647) (PDF, 28 May 2025)
- [Regulation checker](https://www.ofcom.org.uk/os-toolkit/regulation-checker/regulation-checker)
- [Helping small services navigate the Online Safety Act](https://www.ofcom.org.uk/online-safety/illegal-and-harmful-content/helping-small-services-navigate-the-online-safety-act)
- [Gaming: know the online safety risks, the rules, and how to comply](https://www.ofcom.org.uk/online-safety/illegal-and-harmful-content/the-online-safety-act-and-gaming-know-the-risks-know-the-rules-know-how-to-comply)
- [Illegal content risk assessments](https://www.ofcom.org.uk/online-safety/illegal-and-harmful-content/quick-guide-to-online-safety-risk-assessments), last updated 25 June 2026, and [the tool for working through them](https://www.ofcom.org.uk/online-safety/illegal-and-harmful-content/check-how-to-comply-with-the-illegal-content-rules)
- [Children's access assessments](https://www.ofcom.org.uk/online-safety/illegal-and-harmful-content/quick-guide-to-childrens-access-assessments), last updated 29 June 2026
- [Children's risk assessments](https://www.ofcom.org.uk/online-safety/illegal-and-harmful-content/quick-guide-to-childrens-risk-assessments), last updated 1 April 2026
- [Illegal content codes of practice for user-to-user services](https://www.ofcom.org.uk/siteassets/resources/documents/online-safety/information-for-industry/illegal-harms/illegal-content-codes-of-practice-for-user-to-user-services-24-feb.pdf?v=391889) (PDF, February 2025 version)
- [Duty to report child sexual exploitation and abuse content](https://www.ofcom.org.uk/online-safety/illegal-and-harmful-content/duty-to-report-child-sexual-exploitation-and-abuse-csea-content-know-the-rules-and-how-to-comply), last updated 23 July 2026
- [Online safety fees](https://www.ofcom.org.uk/online-safety/illegal-and-harmful-content/online-safety-fees-and-penalties), last updated 4 December 2026
- [Important dates for online safety compliance](https://www.ofcom.org.uk/online-safety/illegal-and-harmful-content/important-dates-for-online-safety-compliance), last updated 10 December 2026
- [Consultation on raising the age for social media accounts to 16](https://www.ofcom.org.uk/online-safety/protecting-children/consultation-guidance-for-social-media-services-on-new-duties-to-raise-the-user-age-to-16), and its [draft guidance](https://www.ofcom.org.uk/siteassets/resources/documents/consultations/category-3-4-weeks/consultation-guidance-for-social-media-services-on-new-duties-to-raise-the-age-for-accounts-to-16/guidance-on-self-assessment-notification-and-other-duties.pdf?v=430471) (PDF, 10 December 2026)

**GOV.UK**

- [Data (Use and Access) Act 2025: plans for commencement](https://www.gov.uk/guidance/data-use-and-access-act-2025-plans-for-commencement), last updated 18 December 2026
- [Online Safety Act: explainer](https://www.gov.uk/government/publications/online-safety-act-explainer/online-safety-act-explainer)
- [Writing a fair contract for customers](https://www.gov.uk/guidance/writing-a-fair-contract-for-customers), last updated 22 July 2026

**Outside the UK**

- European Data Protection Board, [Guidelines 3/2018 on the territorial scope of the GDPR](https://www.edpb.europa.eu/system/files/documents/files/file1/edpb_guidelines_3_2018_territorial_scope_after_public_consultation_en_1.pdf) (PDF, version 2.1)
- European Commission, [Digital Services Act: questions and answers](https://digital-strategy.ec.europa.eu/en/faqs/digital-services-act-questions-and-answers)
- US Federal Trade Commission, [Complying with COPPA: frequently asked questions](https://www.ftc.gov/business-guidance/resources/complying-coppa-frequently-asked-questions)
