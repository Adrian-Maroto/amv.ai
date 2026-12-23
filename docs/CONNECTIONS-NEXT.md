# Six more real sign-ins: what each would take (Build 26 audit A053)

Researched Dec 20, 2026 from each provider's developer documentation, and where
that was not reachable, from integration vendors that document the same process.
Every figure below is one to confirm on the provider's own page while registering:
a row here is a plan, not a promise, and nothing stands on Connections until its
Connect really starts a sign-in there (docs/CONNECTIONS.md).

| Service | How a person would sign in | What the provider requires of AMV first | Who must act | Recommended order |
|---|---|---|---|---|
| Microsoft Teams | The existing Microsoft sign-in, asking also for `Chat.Read` (delegated) | Nothing new to register: it rides the Microsoft app AMV already has. Many work tenants block user consent, so the person's admin may have to approve AMV once ("Need admin approval", AADSTS90094) | Owner: add the permission to the Microsoft app; each company's admin where consent is restricted | 1 - smallest step, largest audience |
| Zoho Mail | OAuth 2.0, server-based client from the Zoho API Console; read scopes such as `ZohoMail.messages.READ` | Register a client (self-serve); no published review gate found | Owner: register the client, paste its id and secret | 2 |
| Shopify | Authorization-code grant per store, from the store owner's admin | A public app passes Shopify's app review (install must go through the OAuth grant screen; protected customer data needs its own approval) | Owner: create the app, submit for review | 3 |
| QuickBooks Online | OAuth 2.0, `com.intuit.quickbooks.accounting` | Production keys only after Intuit's app assessment questionnaire, then an annual security assessment - private apps included | Owner: complete the assessment | 4 |
| Xero | OAuth 2.0 | Uncertified apps are capped at 25 connected organisations; certification lifts the cap after onboarding real customers (sources differ on how many) | Owner: register, then apply for certification | 5 |
| Yahoo Mail | OAuth 2.0 to IMAP (OAUTHBEARER), scope `mail-r` | No public Mail API; OAuth to IMAP needs a signed Yahoo Mail Products Commercial Access Agreement, granted by request | Owner: apply and sign | 6 - meanwhile Yahoo connects by app password, from its box in Email, which the server verifies by reading the inbox |

**Take off the table:** building any of these as a password form or a scraped
web session. The owner's rule (A001-A009) is that Connections lists a service only
when its Connect signs in at the provider and AMV can read the account back, and
every one of the six has a real sign-in to wait for.

**Why Teams first, and why not the middle option:** registering all six at once
looks efficient, but four of them end in a review queue AMV cannot hurry, and a
half-registered provider is a card that cannot be offered. Teams needs no new
registration at all, so it is the one that can be verified this week.

## Sources (accessed Dec 20, 2026)

- Yahoo: [Developer Access](https://senders.yahooinc.com/developer/developer-access); [IMAP/SMTP using OAuth2](https://developer.verizonmedia.com/imap-smtp/); [Nylas: authenticating Yahoo accounts](https://developer.nylas.com/docs/provider-guides/yahoo-authentication/)
- Zoho: [Zoho Mail OAuth 2.0 user guide](https://www.zoho.com/mail/help/api/authtoken.html); [Client registration](https://www.zoho.com/developer/oauth/register-app.html)
- Teams: [Announcing new permissions for Teams chats](https://devblogs.microsoft.com/microsoft365dev/announcing-new-permissions-for-teams-chats-and-tags-apis/); [Microsoft Q&A: admin consent for Graph](https://learn.microsoft.com/en-us/answers/questions/5838775/need-tenant-admin-consent-for-microsoft-graph-api)
- QuickBooks: [Publishing requirements](https://developer.intuit.com/app/developer/qbo/docs/go-live/publish-app/platform-requirements); [Publish your app](https://developer.intuit.com/app/developer/qbo/docs/go-live/publish-app)
- Xero: [Apideck: Xero overview](https://developers.apideck.com/apis/accounting/xero/overview); [Chift: Xero](https://docs.chift.eu/connectors/accounting/xero)
- Shopify: [Authorization code grant](https://shopify.dev/docs/apps/build/authentication-authorization/get-access-tokens/auth-code-grant); [Testing before review](https://shopify.dev/docs/apps/store/review/testing)
