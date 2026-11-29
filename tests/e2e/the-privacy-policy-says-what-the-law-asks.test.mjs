/* THE PRIVACY POLICY SAYS WHAT THE LAW ASKS A PRIVACY NOTICE TO SAY
   (GDPR Art. 13; read against the policy on Nov 29 2026).

   Opened in a real browser, as a visitor opens it. Each check is one item
   Article 13 requires, or one statement that was untrue:

     13(1)(c) why the data is used AND the legal basis for each use;
     13(1)(e) who receives it (by category);
     13(1)(f) that it may be processed outside the reader's country;
     13(2)(a) how long it is kept;
     13(2)(b) access, correction, erasure, restriction, objection, portability;
     13(2)(c) that consent can be withdrawn;
     13(2)(d) the right to complain to a data protection authority;
     what is collected for security (device, country, time, the connection's
              address) - collected, and never said before;
     and it no longer claims passwords are hashed "at current OWASP-
     recommended strength": OWASP asks 600,000 PBKDF2 rounds and the platform
     allows 100,000. A privacy notice that overstates its security is the
     notice a regulator quotes back. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat', viewport: { width: 1280, height: 900 } });
const { page, errors } = app;
await page.evaluate(() => openPrivacy());
await page.waitForSelector('#priv-bg', { timeout: 10000 });
const text = await page.evaluate(() => document.getElementById('priv-bg').textContent.replace(/\s+/g, ' '));

section('Each item of Article 13 is there');
{
  const need = [
    ['the legal basis for each use', /performing our contract/i, /legitimate interest/i, /with your consent/i, /as the law requires/i],
    ['who receives it', /payment/i, /AI model provider/i, /transactional email/i],
    ['that it may leave the country', /countries other than your own/i],
    ['how long it is kept', /Data retention/i, /while your account is active/i],
    ['every right', /access/i, /export/i, /correct/i, /delete/i, /restrict/i, /stop a use/i],
    ['that consent can be withdrawn', /withdraw any consent/i],
    ['a complaint to a data protection authority', /complain to the data protection authority/i],
    ['an answer within a month', /within one month/i],
    ['what is collected for security', /kind of device/i, /country your connection comes from/i, /address of your connection/i],
    ['the security emails', /We email you whenever your password/i],
    ['the email when the account is deleted', /one last email saying it was deleted/i],
    ['the new sign-in emails, and what they cannot tell apart', /signed into from a kind of device/i, /a second device of the same kind in the same country is not reported/i],
  ];
  for (const [what, ...res] of need) {
    const miss = res.filter(re => !re.test(text));
    ok(miss.length === 0, what, miss.map(String));
  }
}

section('It says nothing that is not so');
{
  ok(!/OWASP-recommended strength/i.test(text), 'no claim of OWASP\'s recommended hashing strength (600,000 rounds; the platform allows 100,000)');
  ok(/PBKDF2-SHA256/.test(text) && /never stored in plain text/i.test(text), 'and it still says how passwords are kept');
}

section('Its own date, and the Terms keep theirs');
{
  const own = await page.evaluate(() => (document.querySelector('#priv-bg .ob-sub') || {}).textContent || '');
  const want = await page.evaluate(() => _legalEffective(PRIVACY_EFFECTIVE));
  ok(own.includes(want), 'the policy shows the date it changed', [own, want]);
  /* Each document carries its own date (both changed on Nov 29, so they now
     agree - which is a fact about that day, not one shared constant). */
  const own2 = await page.evaluate(() => [typeof LEGAL_EFFECTIVE !== 'undefined' && LEGAL_EFFECTIVE, PRIVACY_EFFECTIVE]);
  ok(own2.every(d => /^\d{4}-\d\d-\d\d$/.test(String(d))), 'the Terms and the Policy each keep a date of their own', own2);
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
report();
done();
