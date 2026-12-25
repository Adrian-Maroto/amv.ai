/* AMV - THE TERMS OF SERVICE AND THE PRIVACY POLICY.

   Fetched when one of them is opened (legal.js), not sent with every page:
   they are long, everyone may read them and few people do on a given visit.
   Loaded by the stand-ins openTerms / openPrivacy in 12d-app-setup.js, which
   these replace; _legalEffective and the dates stay in the page. */
/* The one writer of all three documents: each is a fixed text in this file,
   and every value it carries from elsewhere (the support address, the dates)
   is escaped where it is put in. */
/* THE DOCUMENTS READ AS DOCUMENTS (Build 26 audit A208): they were 12px muted
   text with 12px headings in a 280px window on any screen. Kept here, not in
   the page, because only somebody reading one needs it. */
function _legalCss(){
  if(document.getElementById('legal-css')) return;
  const st=document.createElement('style'); st.id='legal-css';
  st.textContent='.ts{font-size:var(--t-md);line-height:1.65;color:var(--tx);max-height:max(280px,calc(100dvh - 300px))}'
    +'.ts h4{font-size:var(--t-lg);margin:var(--sp-5) 0 var(--sp-1)}.ts h4:first-child{margin-top:0}';
  document.head.appendChild(st);
}
function _legalShow(html, id){
  const r=document.getElementById('ovr'); if(!r) return;
  _legalCss();
  r.innerHTML=html;
  onBackdrop($(id),closeOvr);
}
/* The documents are in English, the language they are binding in. Somebody reading AMV in another
   language is told so, and how to have any part of it explained. */
function _legalNote(){
  return typeof _lang === 'function' && !/^(en|auto)$/.test(_lang())
    ? '<p class="ob-sub">'+escH(T('This document is in English. Ask AMV in chat to explain any part of it in your language.'))+'</p>' : '';
}
function openTerms(){
  _legalShow(
    '<div class="ov" id="terms-bg"><div class="ob wide tall">'+
      '<button class="oc" data-dact="closeOvr">&#215;</button>'+
      '<h2>Terms of Service</h2>'+
      '<p class="ob-sub">'+escH(_tf('Effective {0} - please read carefully.', _legalEffective()))+'</p>'+
      _legalNote()+'<div class="ts" lang="en" dir="ltr">'+
        '<h4>1. Acceptance</h4>By using AMV.AI you agree to these terms. If you disagree, stop using the platform.'+
        /* ELIGIBILITY, WHICH THESE TERMS DID NOT STATE AT ALL.

           The Privacy Policy already says AMV is not directed to under-13s, so
           the product had a position on age in the document that explains data
           handling and none in the one that forms the agreement. Stated here
           to match it rather than inventing a second number.

           The payment line is not decoration. A minor cannot form a binding
           contract, which is the reason the compliance module gives for gating
           money at all - "which is exactly why a teenager's purchases come
           straight back as chargebacks" - and it is what _moneyAgeGate
           enforces on spending, buying and withdrawing.

           The family sentence is there because AMV actually supports it: a
           family manager pays, sets what may be spent, and decides whether
           that person can buy or withdraw. Terms that ignored it would be
           terms this product breaks on its own feature. */
        '<h4>2. Who may use AMV</h4>You must be at least 13 to use AMV.AI, and at least 16 where your country sets a higher minimum for online services. You must be 18 or older to buy a subscription, purchase anything in the marketplace, withdraw money, or let AMV spend on your behalf - a minor cannot enter a binding contract. If you are under 18 you may use AMV through a family manager who is over 18, has accepted these terms, pays, and controls what may be spent. We may suspend an account we believe is held by somebody below these ages.'+
        '<h4>3. Content Policy</h4>Prohibited: explicit sexual/pornographic content; child sexual abuse material (CSAM - all violations reported to NCMEC and law enforcement); content intended to harass or harm; impersonation for fraud; attempts to generate malware or facilitate illegal activity. We may suspend accounts that violate this policy. The full rules - including what a job AMV runs in your name may not do, and how to ask us to look again at a decision - are in our <button class="lnk-inline" data-dact="_closeThenUsage">Usage Policy</button>.'+
        '<h4>4. Automation &amp; Connected Tools</h4>By enabling automation or connected features you grant AMV.AI permission to access the accounts and files you configure (e.g. browser, email, calendar), used solely for tasks you request. Revoke access in Settings at any time.'+
        '<h4>5. AI Disclaimer</h4>AI outputs may be inaccurate. Do not rely on AMV.AI for medical, legal, or financial decisions without independent professional verification. AMV.AI does not provide financial advice; scheduled research reports information only.'+
        '<h4>6. Payments &amp; Refunds</h4>Subscriptions are billed monthly or yearly, as you choose at checkout, by our payment processor, and can be cancelled any time; access continues to the end of the paid period. If you change plans, the new plan is charged in full when it starts, with a full allowance, and the old one ends. The part of the old plan you had not used, by its days or by its allowance, whichever is less, is credited to your next payment, except when it was paid through PayPal, which cannot carry it over, or is past due. Within 14 days of a plan charge, if less than 20% of what your plan includes has been used since that charge, you can refund that charge yourself from Billing, once in any 12 months; the plan then ends straight away. Anything else can be asked for from Billing, and nothing here limits a right to withdraw or a refund that the law where you live gives you. Chargeback or refund abuse may result in account suspension.'+
        '<h4>7. Acceptable Use &amp; Limits</h4>Each plan includes usage limits. Automated scraping of the service, reselling access, or circumventing limits is prohibited.'+
        '<h4>8. Privacy</h4>Your use of AMV.AI is also governed by our <button class="lnk-inline" data-dact="_closeThenPrivacy">Privacy Policy</button>, which explains what we collect and how it is handled.'+
        '<h4>9. Contact</h4>'+(_supportEmail()?escH(_supportEmail()):'Contact support from the Help Center in the app.')+
      '</div>'+
      '<div style="display:flex;gap:9px"><button class="btn bp" data-dact="_acceptCookies" style="flex:1">I Accept</button><button class="btn bs" data-dact="closeOvr">Close</button></div>'+
    '</div></div>', 'terms-bg');
}

/* Real, SEPARATE privacy policy - required to take payments (Stripe) and to
   comply with GDPR/CCPA. Written to be ACCURATE to how AMV actually works:
   server-side storage in Cloudflare, PBKDF2-hashed passwords, and the specific
   third parties that receive data. Keep this in sync if the stack changes. */
function openPrivacy(){
  const contact=_supportEmail()?escH(_supportEmail()):'the Help Center in the app';
  _legalShow(
    '<div class="ov" id="priv-bg"><div class="ob wide tall">'+
      '<button class="oc" data-dact="closeOvr">&#215;</button>'+
      '<h2>Privacy Policy</h2>'+
      '<p class="ob-sub">'+escH(_tf('Effective {0} - how AMV.AI handles your data.', _legalEffective(PRIVACY_EFFECTIVE)))+'</p>'+
      _legalNote()+'<div class="ts" lang="en" dir="ltr">'+
        '<h4>1. What we collect</h4>'+
          '<b>Account:</b> your name and email. '+
          '<b>Content:</b> the chats, projects, memory, and automations you create. '+
          '<b>Usage:</b> counts and timestamps of requests, for limits, billing, and abuse prevention. '+
          '<b>Payment:</b> handled entirely by our payment processor - we never see or store your full card number. '+
          /* GDPR Art. 13 asks what is collected; these were collected and not said:
             the activity list records device, country and time (45-abuse-and-
             activity.js), limits key on the connection's address, the Terms
             acceptance keeps it as evidence (23-consent.js), and the rest is
             what somebody chooses to hand over. */
          '<b>Security:</b> when you sign in or change how your account is protected, the time, the kind of device (browser and system) and the country your connection comes from - shown to you in Account activity. The address of your connection is used to limit repeated attempts, and is recorded once with your acceptance of the Terms, as a record of when and where you accepted them. '+
          '<b>What you choose to add:</b> files you upload, what you say in a voice conversation, your location if you allow it, and data from accounts you connect - read only to do what you ask.'+
        '<h4>2. How we store it</h4>Your account and content are stored on Cloudflare\u2019s infrastructure (its key-value store, file storage and Durable Objects), encrypted in transit and at rest. Passwords are never stored in plain text: each is salted and hashed with PBKDF2-SHA256, so it cannot be read back by anyone, us included. Access tokens are short-lived and can be revoked. AMV runs on a global network, so your data may be processed in countries other than your own.'+
        /* CATEGORIES, not the vendor's name. AMV is branded as AMV throughout,
           and naming the model provider in copy every visitor can open is the
           one place that leaked. GDPR Art. 13(1)(e) asks for "the recipients or
           categories of recipients" - categories are sufficient on their own,
           and the current list is offered on request, which is how a
           subprocessor list is normally maintained. Nothing is hidden: what
           leaves, why, and to what kind of company is all still stated. */
        '<h4>3. Who we share it with</h4>We do <b>not</b> sell your data. We share the minimum necessary with the providers that make the service work: '+
          'our <b>AI model provider</b> (processes your prompts to generate AI responses), '+
          '<b>Stripe</b> (payments), '+
          '<b>Resend</b> (transactional email such as password resets), '+
          'and an <b>analytics provider</b> only if you accept analytics. '+
          'If you sign in with Google, Google authenticates you. When you connect an account - for example Google, Microsoft, Slack, GitHub, or your bank through Plaid - AMV exchanges data with that service only to do what you ask, and you can disconnect it in Settings at any time. Each provider handles data under its own privacy terms. '+
          'For the current list of the specific companies in each category, contact us at '+contact+'.'+
        /* What Google asks of every app that reads a mailbox, a calendar or a file through its
           sign-in, and what is true here of every other service too. */
        '<h4>Accounts you connect</h4>When you connect an account, the service\u2019s own page shows what AMV is asking for, and AMV can do only what you approve there. What it reads - a message, an event, a file - is used to do what you asked, or what a job you switched on says, and for nothing else: not for advertising, not to build a profile of you, and not to train AI models. It goes to our AI model provider only as part of doing that. What comes of it, such as an answer or a draft, is kept in your AMV account with your other work. The sign-in is kept encrypted until you disconnect it in Connections, and AMV then asks the service to cancel it wherever the service allows that. Nobody at AMV reads what comes from a connected account, unless you ask us to, the law requires it, or it is needed to look into abuse or a security problem. AMV\u2019s use of information received from Google\u2019s services follows the <a class="lnk-inline" href="https://developers.google.com/terms/api-services-user-data-policy" target="_blank" rel="noopener noreferrer">Google API Services User Data Policy</a>, including its Limited Use requirements.'+
        /* GDPR Art. 13(1)(c): the purposes AND the legal basis for each. */
        '<h4>Why we use it</h4>To provide the service you signed up for (performing our contract with you); to keep accounts and payments secure and to prevent fraud and abuse (our legitimate interest in a safe service); for analytics and optional features only with your consent, which you can withdraw in Settings at any time - if you accept analytics, AMV also counts how long five steps take (connecting an account, the first words of an answer, reopening your work, paying, and handing work over) and whether they worked, with no account, address or content attached; and to keep payment and tax records as the law requires.'+
        '<h4>4. What we do NOT do</h4>We do not sell or rent your data, do not show third-party ads, and do not use your private chats to train models.'+
        /* GDPR Art. 13(2)(b)-(d): every right, the withdrawal of consent and a
           complaint to a supervisory authority - the last two were missing. */
        '<h4>5. Your rights</h4>You can access, export, correct or delete your data, ask us to restrict or stop a use of it, and withdraw any consent you gave. Deleting your account removes your account record, content, and automations from our storage. To exercise these rights, use the controls in Settings or contact us at '+contact+'; we answer within one month. You also have the right to complain to the data protection authority where you live.'+
        '<h4>Security notices</h4>We email you whenever your password, two-step sign-in, passkeys or recovery codes change, saying what changed, when and from what kind of device, and what to do if it was not you. We also email you when your account is signed into from a kind of device (a browser and system, such as Chrome on a Mac) and country it has not been signed into from before; we tell these apart only by those two things, so a second device of the same kind in the same country is not reported. When you delete your account we send one last email saying it was deleted; it is never kept to retry, so if it cannot be delivered at that moment it is not sent. These emails cannot be turned off. Every other email we send - results from your jobs, messages, team tasks, launch notices - can be: in Settings, or with the unsubscribe link at the foot of each one.'+
        '<h4>6. Data retention</h4>We keep your data while your account is active. Usage counters expire automatically. When you delete your account, your data is removed from active storage; residual copies in routine backups age out on their normal cycle. One exception: when a charge is refunded automatically, we keep a one-way code made from your email and one made from the card used (not the card number) for 12 months, even if the account is deleted, only so the once-a-year automatic refund applies once per person and card. The codes cannot be turned back into your email or card, and they expire on their own.'+
        '<h4>7. Cookies &amp; local storage</h4>We use essential storage to keep you signed in and remember your preferences, and optional analytics only if you consent. You can change this any time in Settings.'+
        '<h4>8. Children</h4>AMV.AI is not directed to children under 13 (or the minimum age in your region), and we do not knowingly collect their data.'+
        '<h4>9. Changes &amp; contact</h4>We may update this policy; material changes will be noted with a new effective date. Questions: '+contact+'.'+
      '</div>'+
      '<div style="display:flex;gap:9px"><button class="btn bp" data-dact="closeOvr" style="flex:1">Got it</button></div>'+
    '</div></div>', 'priv-bg');
}
try{ window.openPrivacy=openPrivacy; }catch(e){}
/* THE ACCESSIBILITY STATEMENT (Nov 29; European Accessibility Act,
   Directive (EU) 2019/882, applying since 28 June 2025 to services sold to
   consumers online, which a subscription is). It says what AMV aims for, what
   is measured and how, and - as plainly - what is not measured yet. Every
   claim below is a suite in tests/e2e; nothing here is a hope. */
function openAccessibility(){
  const contact=_supportEmail()?escH(_supportEmail()):'the Help Center in the app';
  _legalShow(
    '<div class="ov" id="a11y-bg"><div class="ob wide tall">'+
      '<button class="oc" data-dact="closeOvr" aria-label="Close">&#215;</button>'+
      '<h2>Accessibility</h2>'+
      '<p class="ob-sub">'+escH(_tf('Updated {0} - how AMV.AI works for everyone, and where it does not yet.', _legalEffective(PRIVACY_EFFECTIVE)))+'</p>'+
      _legalNote()+'<div class="ts" lang="en" dir="ltr">'+
        '<h4>What AMV aims for</h4>AMV is built to meet the Web Content Accessibility Guidelines (WCAG) 2.2 at level AA, on phones, tablets and computers, in light and dark mode and in all 18 languages it speaks.'+
        '<h4>What is checked, every time AMV changes</h4>'+
          'These are tested automatically in a real browser before any change reaches you:'+
          '<ul><li>everything can be reached and used with a keyboard alone, with a visible focus</li>'+
          '<li>every button and field has a name a screen reader can say</li>'+
          '<li>every screen has a title and a main heading, and changes are announced</li>'+
          '<li>text has enough contrast in both light and dark mode</li>'+
          '<li>every control is at least 44 by 44 pixels on a phone (WCAG asks for 24)</li>'+
          '<li>every screen fits from 320 pixels wide without scrolling sideways</li>'+
          '<li>no field zooms the page when you tap it</li>'+
          '<li>motion is reduced when your device asks for it</li></ul>'+
        '<h4>What is not measured yet</h4>'+
          'AMV has not yet been tested by hand with every screen reader on every system (for example VoiceOver on a Mac and an iPhone, NVDA and JAWS on Windows, TalkBack on Android). Automated checks find most problems but not all of them. '+
          'Answers written by AMV are formatted with headings and lists, but their content comes from the model and is not checked for accessibility before you see it. '+
          'A site you ask AMV to open or a file you upload is shown as it is.'+
        '<h4>Tell us when something does not work</h4>If anything in AMV is hard or impossible for you to use, tell us at '+contact+', and say what you were trying to do and what you use (for example a screen reader or switch access). We aim to answer within five working days, and to tell you how and when it will be fixed.'+
      '</div>'+
      '<div style="display:flex;gap:9px"><button class="btn bp" data-dact="closeOvr" style="flex:1">Got it</button></div>'+
    '</div></div>', 'a11y-bg');
}
try{ window.openAccessibility=openAccessibility; }catch(e){}
/* THE USAGE POLICY (Nov 29; owner decision 27, approved). What AMV may not
   be used for - including by jobs that act in someone's name, which an
   assistant that only answers does not need to say - and what happens when
   a rule is broken, with a way to ask for a second look. The Terms' section 3
   points here; the rules in it were already the Terms' own, said in full. */
function openUsage(){
  _legalShow(
    '<div class="ov" id="usage-bg"><div class="ob wide tall">'+
      '<button class="oc" data-dact="closeOvr" aria-label="Close">&#215;</button>'+
      '<h2>Usage Policy</h2>'+
      '<p class="ob-sub">'+escH(_tf('Effective {0} - what AMV may not be used for.', _legalEffective()))+'</p>'+
      _legalNote()+'<div class="ts" lang="en" dir="ltr">'+
        'AMV does real work: it writes, builds and researches, and with your permission it acts on your accounts and spends your money. These rules apply to everything you do with it - in chat, in Build, in jobs that run while you are away, through the API, and in anything you share or sell on the marketplace.'+
        '<h4>Never</h4><ul>'+
          '<li>Sexual content involving anyone under 18, or anything that sexualises children. Reported to NCMEC and law enforcement.</li>'+
          '<li>Help making or using weapons that can kill many people - biological, chemical, nuclear or radiological - or explosives meant to hurt people.</li>'+
          '<li>Malware, or breaking into systems, accounts or devices you are not authorised to test.</li>'+
          '<li>Threats, harassment, stalking, or tracking a person without their consent.</li>'+
          '<li>Fraud and scams: phishing, fake reviews, impersonating a person or a company, forged documents, or deceiving people out of money.</li>'+
          '<li>Content meant to incite violence against people for who they are.</li>'+
          '<li>Encouraging suicide or self-harm.</li></ul>'+
        '<h4>Not with AMV acting for you</h4>Jobs and connected accounts act in the world under your name. They may not:<ul>'+
          '<li>send bulk messages to people who did not ask for them;</li>'+
          '<li>sign up for, buy or book things for someone else without their permission;</li>'+
          '<li>collect personal data about people from sites or accounts to build profiles of them;</li>'+
          '<li>get around a site’s rate limits, captchas or terms, or AMV’s own limits.</li></ul>'+
        '<h4>With care</h4>Medical, legal and financial answers are information, not professional advice: check what matters. Anything AMV writes that you publish is yours to stand behind.'+
        '<h4>What happens</h4>The engines AMV uses may refuse a request. Breaking these rules can lead to a warning, a feature switched off, a suspended account, or - for the first list - a closed account and a report to the authorities. If you think we got it wrong, tell us through the Help Center and we will look at it again.'+
        '<h4>Report misuse</h4>Use the Report button on a shared page or a marketplace listing, or write to us through the Help Center.'+
      '</div>'+
      '<div style="display:flex;gap:9px"><button class="btn bp" data-dact="closeOvr" style="flex:1">Got it</button></div>'+
    '</div></div>', 'usage-bg');
}
function _closeThenUsage(){ closeOvr(); openUsage(); }
try{ window.openUsage=openUsage; window._closeThenUsage=_closeThenUsage; }catch(e){}
try{ window.openTerms=openTerms; window.__amvLegal=true; }catch(e){}
