# Connections: what is listed, what turns it on, and who never is

The owner, Dec 22: "Email, money, home, housing, these categories, and then the boxes below. You only
see the main ones, and then you press see more, then you see hundreds, and as you scroll down you're
seeing things from Germany, from Spain, from China, from the US, from Mexico, Italy ... make sure that
these are actually connected, like you could literally click it. It sends you to the website, you
connect ... and it has to be the most popular ones that you could possibly connect."

And Dec 23, about See more: "I see 10, I press see more, I get a new tab, then I just keep on scrolling and
I see various different jobs, kind of all together, not, no titles ... in the parentheses next to the name it
should say where it's from ... and then I go out of that, and then I scroll down to, for example, money."

So the page is a heading for each category with the dozen most used under it (eight on a phone). **See more
opens the category on a page of its own**: one long list, sixty boxes and sixty more each time the end comes
near, no titles in between, where a service is from in brackets behind its name ("(US)", "(Spain)"), nothing
behind one the whole world uses. Back - the page's own and the browser's - returns to the very button that was
pressed. The page has an address (`?in=money#/integrations`), so a refresh or a saved link opens it again. Its
search looks in that category, and when nothing there matches it says so and shows what the others have.

## Two kinds of box, and each says which it is

- **AMV signs in directly** (683 boxes). The service lets an app in: its own page asks for the yes, and AMV
  then works with it from the server, day and night.
- **It opens on the person's own computer** (6,016 boxes, the small screen before the address). Most banks,
  shops, railways, schools and newspapers let no app in. Their own site opens in AMV's browser on the
  person's computer, they sign in there themselves, and AMV works in that window, asking before each step.
  It is never called Connected: whether somebody signed in, only they can see. It says "Opened on your
  computer" while that window is open, and holds until it is closed.

One line under the search says what the small screen means. The second kind needs AMV's program on the computer
(`bridge/`), and the window that opens at the press says so and leads there; once it is connected the same
window is back. Without it a phone or a tablet cannot use that kind, and is told to press Connect on a computer.

## Where the boxes come from

| What | How many | How it connects | What turns it on |
|---|---|---|---|
| The big sign-ins (Google, Microsoft, GitHub, Slack, Dropbox, Spotify ...) | 25 boxes behind 15 providers | The provider's own page asks to allow AMV | That provider's id and secret, with `CONNECT_KEY` and `APP_URL` |
| Services with a connector of their own that AMV has read by hand (`REMOTE_APPS`: Notion, Canva, Stripe, PayPal ...) | 35 | The same, at the service | `CONNECT_KEY` and `APP_URL`; AMV registers itself |
| Companies from the official public register that somebody here has read (`data/connectors/listed.txt`) | 571, in 63 countries | The same, after one short window that says whose it is and where the sign-in is | The same two |
| Mailboxes (Yahoo, iCloud, QQ, Naver, WEB.DE, Orange ...) | 51, one of them for any other provider | An app password, made at the mail provider; the window opens the provider's page and says what to press there | `MAIL_CRED_KEY` |
| What people in each country use (`data/connectors/countries.txt`) | 6,016, in 105 countries | Its own site in AMV's browser on the person's computer | Nothing: AMV's program on that computer |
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

On the page: what the world uses and signs in directly, the visitor's country's own that does, then what the
world uses and the visitor's country's that open on their computer, then every other country's. Those are
mixed on purpose - every country's first, then every country's second ... - so nobody scrolls through seventy
of one country before meeting the next.

## Every country's services, and which of them really let somebody sign in

The owner asked for sixty to seventy per country, "all really connectable". Two steps, and both are kept:

1. **Who is on the list** is written by hand: `data/connectors/countries.txt`, about 14,000 lines, a
   country's most visited services by the Chrome UX Report first. A brand with an address in each country
   (decathlon.es, decathlon.fr) is one box that opens the address of the person's country.
2. **Whether somebody can sign in there was looked at**, in a real browser, address by address
   (`scripts/country-signins.mjs`, the `country-signins` workflow; what it saw stands in
   `data/connectors/signins.json`). Of 12,139 addresses 5,352 showed a sign-in form and 1,897 a sign-in link;
   2,069 answer only people and have a sign-in we know of; 2,747 showed none and 74 are gone. The last two are
   not listed, nor is a sign-in that would send a password without encryption, nor one that is for somebody
   else: the door of the people who write the website (`staff`), or of those who sell, work or deal there (`theirs`).

Of what is left a country gets its most visited seventy, with no category taking more than its share (twelve,
shops eighteen) unless it would then have fewer than sixty.

**All 105 countries have sixty or more.** Where too few of a country's own let somebody sign in (Myanmar, Cambodia,
Cameroon, Mozambique, Tanzania, Rwanda, Senegal) the list goes on with services of other countries that people there
visit most, by the same count, each named with the country it is from.
`node scripts/connections.mjs --countries` prints the number for every country.

To look again: change `data/connectors/signins-request.txt` on a `claude/**` branch (`again: none gone` looks at
those that ended so, new lines are always looked at), then build.

## The long list is written by hand

The register holds more than twelve thousand services and anybody can add one. Being in it is no reason
to show somebody a Connect button. A company is on AMV's list when

1. it runs the connector itself, on its own domain, and the connector answered
   (`scripts/connector-catalog.mjs`, the `connector-catalog` workflow);
2. people really visit its site (it is in the Chrome UX Report); and
3. somebody has read what it is and written one line for it in `data/connectors/listed.txt`.

**Never listed, however visited:** other AI assistants and AI builders; makers of images, video, voices and
songs; brokers, exchanges and trading robots (their tools place real orders, AMV places none); gambling,
adult (every address is held against public lists of such sites, `node scripts/not-listed.mjs --read`) and dating; proxies, throwaway mail and numbers, bulk texting, face and people search, lists of
strangers' addresses; paid clicks and followers; password managers; anything that stands in front of
another company's service or uses its name.

To add what is new: change `data/connectors/request.txt` on a `claude/**` branch (the robot reads the
register again), then `node scripts/connections.mjs --new` prints the companies nobody has read, most
visited first. Read each site, write its line, build.

## What protects people

- They sign in and say yes on the company's own page. AMV never sees that password.
- On their own computer neither: before AMV reads a page in that browser, and again before what it read goes
  any further, the browser is asked whether a password or a one-time code stands in a box that can be seen.
  While one does, nothing is read (`_shopRead`, `src/shopping/shopping.js`; LESSONS 807). A card's number is cut to
  its last four digits and its code is covered.
- The window names the address the sign-in is at before anything opens, and says to check it in the window.
- An address comes only from the list in the server. A name that is not on it opens nothing.
- A listed company sends people back to an address of its own (`/v1/remote/back/<name>`), so it cannot pass
  somebody on to another company's "Allow AMV?" page and keep the answer (`remoteBack`).
- The sign-in host is the one that was shown before the press, or the company's own site; if a company
  starts to send people elsewhere, AMV does not open it until the list is read again.
- "Connected" is said after AMV has been in and asked what can be done there, not when a key came back.
- Each action is asked for first, and one press takes the connection back.
- The big sign-ins and the thirty-five are asked every day whether they still answer (`tools/connector-health.mjs`).

Suites: `connections-are-categories-with-boxes`, `see-more-is-a-page-of-its-own`, `sign-in-to-anything-on-your-own-computer`,
`amv-looks-away-while-you-type-a-password`, `any-listed-service-connects-safely`, `what-is-set-up-is-offered`,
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
