# Connections: what is listed, what turns it on, and who never is

The owner, Dec 22: "Email, money, home, housing, these categories, and then the boxes below. You only
see the main ones, and then you press see more, then you see hundreds, and as you scroll down you're
seeing things from Germany, from Spain, from China, from the US, from Mexico, Italy ... make sure that
these are actually connected, like you could literally click it. It sends you to the website, you
connect ... and it has to be the most popular ones that you could possibly connect."

So the page is a heading for each category with the dozen most used under it (eight on a phone). See more
opens the rest in place: what the whole world uses, then each country's own, the visitor's first. Every
box connects when it is pressed. Nothing else is on the page: no website links, no waiting lists, no
country to pick. The search looks through all of it, by name, by other names people use, and by address.

## Where the boxes come from

| What | How many | How it connects | What turns it on |
|---|---|---|---|
| The big sign-ins (Google, Microsoft, GitHub, Slack, Dropbox, Spotify ...) | 25 boxes behind 15 providers | The provider's own page asks to allow AMV | That provider's id and secret, with `CONNECT_KEY` and `APP_URL` |
| Services with a connector of their own that AMV has read by hand (`REMOTE_APPS`: Notion, Canva, Stripe, PayPal ...) | 35 | The same, at the service | `CONNECT_KEY` and `APP_URL`; AMV registers itself |
| Companies from the official public register that somebody here has read (`data/connectors/listed.txt`) | 571, in 63 countries | The same, after one short window that says whose it is and where the sign-in is | The same two |
| Mailboxes (Yahoo, iCloud, QQ, Naver, WEB.DE, Orange ...) | 51, one of them for any other provider | An app password, made at the mail provider; the window opens the provider's page and says what to press there | `MAIL_CRED_KEY` |
| A bank | 1 box; the provider covers 20 countries | The bank's own page, through a licensed bank-data provider | `FINANCE_CLIENT_ID`, `FINANCE_SECRET` |

A connection is offered when it can really be started on this deployment, and not before
(`connOffered`, `connListedOffered`, `connOwnOffered` in `src/worker/09c-connection-registry.js`). Until
Dec 22 one also had to be tried by hand and written into `CONNECT_VERIFIED`; nobody had, so the page
said that there were no connections while nine providers with their keys set were hidden. That variable is
read by nothing now and can be removed.

**Switched off in seconds, without a deploy**, from the console: `connector:<id>` for one box
(`connector:gmail`), `connector:<provider>` for everything behind one sign-in (`connector:google`),
`connector:listed` for the whole long list, `connector:mail` and `connector:bank`. A connection somebody
already has always stays in their list, with Disconnect.

## The order

One measure for all of it: the Chrome UX Report's list of the sites people load
(`scripts/connections.mjs`, docs/RESEARCH.md). By the worldwide band first, inside a band by how many
countries load it and how much. A company that belongs to one country stands under that country.

## The long list is written by hand

The register holds more than twelve thousand services and anybody can add one. Being in it is no reason
to show somebody a Connect button. A company is on AMV's list when

1. it runs the connector itself, on its own domain, and the connector answered
   (`scripts/connector-catalog.mjs`, the `connector-catalog` workflow);
2. people really visit its site (it is in the Chrome UX Report); and
3. somebody has read what it is and written one line for it in `data/connectors/listed.txt`.

**Never listed, however visited:** other AI assistants and AI builders; makers of images, video, voices and
songs; brokers, exchanges and trading robots (their tools place real orders, AMV places none); gambling,
adult and dating; proxies, throwaway mail and numbers, bulk texting, face and people search, lists of
strangers' addresses; paid clicks and followers; password managers; anything that stands in front of
another company's service or uses its name.

To add what is new: change `data/connectors/request.txt` on a `claude/**` branch (the robot reads the
register again), then `node scripts/connections.mjs --new` prints the companies nobody has read, most
visited first. Read each site, write its line, build.

## What protects people

- They sign in and say yes on the company's own page. AMV never sees that password.
- An address comes only from the list in the server. A name that is not on it opens nothing.
- A listed company sends people back to an address of its own (`/v1/remote/back/<name>`), so it cannot pass
  somebody on to another company's "Allow AMV?" page and keep the answer (`remoteBack`).
- The sign-in host is the one that was shown before the press, or the company's own site; if a company
  starts to send people elsewhere, AMV does not open it until the list is read again.
- "Connected" is said after AMV has been in and asked what can be done there, not when a key came back.
- Each action is asked for first, and one press takes the connection back.
- The big sign-ins and the thirty-five are asked every day whether they still answer (`tools/connector-health.mjs`).

Suites: `connections-are-categories-with-boxes`, `any-listed-service-connects-safely`, `what-is-set-up-is-offered`,
`the-connections-list-is-read-by-hand`, `an-app-connects-by-signing-in`.

## Trying one with a real account

Nothing on this page has met a real account yet. What came back is written down below. For each:

1. Press Connect on its box. The service's own page must open - check the address bar.
2. Cancel once first: you come back to the same box, still "Connect".
3. Connect again and allow. The account stands above the list with the right name and what was allowed.
4. Ask chat for the thing the box is about ("list my newest mail"). It returns real data from that account.
5. Disconnect it. It leaves the list, and the service's own "apps with access" page no longer names AMV.

### One that sends (Slack, Gmail, Outlook), once more

An approved draft goes out from the person's own account (`26a-send-as-you.js`).
The suites hold it against stand-ins that refuse what the real ones refuse; none
has met the real ones. With a test account and a channel or a second mailbox you own:

1. In chat: "Every Friday write what we shipped and post it in #test on Slack"
   (or "... and email it to <your second address>"). The question must name the
   channel or the address before you say yes.
2. Run it now from its row. **Nothing may arrive yet.** The draft waits in Crew
   with the exact words, the place and the account it goes from.
3. Approve it. It arrives once, word for word. Slack: press Undo in the notice and
   the message goes. Email: open it and read the subject and a long paragraph, in
   a language with accents too.
4. Take the account away at the provider (Slack: Settings > Apps; Google: Third-party
   access; Microsoft: My Apps), and approve another. It must say it was NOT sent and
   ask for the account to be connected again; Reconnect must bring it back with the
   same permissions, and the next approval must work.
5. Outlook only: Microsoft takes a message without saying it went, so AMV says to
   look in the Sent folder. Check it is there. Then run a job that reads the inbox
   and one that reads the calendar: both must name your account.

## Tried

| Id | Date | Account class | Market | Who | Evidence (what came back on the read; disconnect confirmed) |
|---|---|---|---|---|---|
| - | - | - | - | - | Nothing tried yet. |

## What needs somebody outside AMV first

| What | Who has to act |
|---|---|
| Gmail and Drive for people who are not on Google's test list | Google approves AMV's app; it asks for a public address of the Privacy Policy and the Terms |
| Microsoft, Box, HubSpot, Pinterest, Reddit, Strava | The owner registers AMV there once and pastes the id and secret (GO-LIVE.md) |
| Banks | A contract with a licensed bank-data provider. Banks in Germany, Spain, Mexico or China have no page of their own where an app like AMV may sign somebody in |
| Companies whose connector takes only apps they have registered by hand | Each company; `docs/CONNECTIONS-NEXT.md` has the first six |

## Not on the page, and where those things are

| What | Where it is now |
|---|---|
| Calendar feeds | Settings > Privacy > Import a calendar |
| Telegram | Settings > Notifications |
| Canvas and other schools | Chat and Crew, when a job needs one |
| VS Code, and programs run on somebody's own computer | "Your computer" beside the page's title; Settings > API keys |
| Any website without a connection | Chat: AMV's own browser on the person's computer, each step asked for |
