# Connections: what is offered, and how one gets offered

Build 26 audit A001-A009 (owner, Dec 16): Connections lists a service only when
its Connect really signs in at the provider and AMV can read the account back.
Everything else - Ask AMV, Notify me, Open in chat, website links, mailbox
passwords, calendar feeds, Telegram, SMS, Canvas tokens, the generic bank card,
VS Code, the country's directory of services - is not a connection and is not
on that screen.

## The register

`src/worker/09c-connection-registry.js` holds one record per candidate: the
provider and product, how it authorizes, the permission its row asks for, the
one harmless read that proves it worked, where the person signs in, the kinds
of account it is for, and other names people search for it by. The 37 apps
with their own connector are records too (`r:<slug>`, from `REMOTE_APPS`).

A record is **offered** only when both are true:

1. **Configured** - the provider's client id and secret are set (an app's own
   connector registers AMV itself at sign-in, so it needs none), and
2. **Tested here** - its id is in `CONNECT_VERIFIED`.

Nothing is offered until somebody tests it. The server checks the same register
again where a grant begins (`connStart`, `remoteStart`), so a page that drew a
stale list, or a crafted request, starts nothing.
`tests/worker/a-connection-is-offered-only-once-tested` holds all of this.

The readiness screen (Connections offered) lists what is offered now and what
is configured but not yet tested - the next one to test.

## Testing one, before you add it

Use a real test account you own, on this deployment.

1. Add the id to `CONNECT_VERIFIED` on a **staging** deployment first (or test
   on production with the id added, and remove it again if anything fails).
2. Press Connect on its card. The panel must say **Connect to [product]** and
   name the host you will sign in at - check the address bar says the same.
3. Sign in and allow. Cancel once first, too: you must come back to the same
   card, still disconnected.
4. Back on AMV: the account appears under **Connected accounts** with the
   right name, and the permission you allowed - and only that.
5. Ask chat or a Crew job for the record's **operation** (the "read that
   proves it", e.g. "list my newest mail headers"). It must return real data
   from that account.
6. Disconnect it. It must leave Connected accounts, and the provider's own
   "apps with access" page must no longer list AMV.
7. Only then: add `<id>@<date>` to `CONNECT_VERIFIED` (comma separated), e.g.
   `gmail@2026-12-20,github@2026-12-20`, and add a row below.

A Google sign-in that works does not prove Sheets or Classroom. A public MCP
page does not prove a connector. Each id is its own test.

## Tested

| Id | Date | Account class | Market | Who | Evidence (what came back on the read; disconnect confirmed) |
|---|---|---|---|---|---|
| - | - | - | - | - | Nothing tested yet. |

## Not offered on purpose, and where those things went

| What | Why | Where it is now |
|---|---|---|
| Mailbox passwords (49 cards) | An app password is not a sign-in at the provider (A005) | Hidden; a mailbox already connected stays listed with Disconnect |
| Calendar feeds | A shared link is not an account (A006) | Not offered |
| Telegram, SMS | Notification channels, not accounts (A007) | Their own connect flows, outside Connections |
| Canvas LMS | A token copied by hand (A008) | Hidden; a school already connected stays listed with Disconnect |
| Generic bank card | No named institution behind it (A024) | The bank link in Spending; named banks need a provider agreement |
| VS Code | No pairing AMV can read back (A019, A020) | Coding → More → AMV in VS Code |
| Ask AMV, Notify me, Open in chat, websites, country services | Not connections (A002-A004, A041) | Chat and Crew still use websites and country data |
