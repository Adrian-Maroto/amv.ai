/* ═════════════════════════════════════════════════
   TASKS, INTEGRATIONS AND AUTOMATION - the screens. Published as
   integrations-view.js (see build.mjs) and fetched when one is first drawn,
   or when the browser is idle.

   Moved out of the page, unchanged, by following what the rest of the app
   calls (audit #40): everything here is reached only from these screens.
   What other parts of the app call stays in src/app/13-integrations.js,
   beside stand-ins that this file's real renderers replace when it loads.
   A classic script, like the page.
   ═════════════════════════════════════════════════ */
/* CONNECTED ACCOUNTS READ AS ONE CLEAR LIST (queue item 20, owner Dec 13:
   "clear, not square boxes, like the best connected screens"). One rounded
   list with a hairline between accounts instead of a box each; each account
   marked by its letter in a round tile of its own colour - the same mark as
   the apps below (a letter, never a brand's logo: see _appMarkHTML) - so
   Google and GitHub no longer share one grey "G"; one that stopped working
   carries a red edge as well as its sentence. */
;(function(){
  if (document.getElementById('iv-css')) return;
  const st = document.createElement('style'); st.id = 'iv-css';
  st.textContent = `
#conn-sec .conn-grid{display:flex!important;flex-direction:column;align-items:stretch!important;gap:0!important;border:1px solid var(--bd);border-radius:var(--r-lg);background:var(--s1);overflow:hidden}
#conn-sec .conn-grid .conn-row{flex-wrap:nowrap!important;width:auto!important;border:0!important;border-radius:0!important;background:none!important;box-shadow:none!important;padding:var(--sp-4)!important}
#conn-sec .conn-grid .conn-row + .conn-row{border-top:1px solid var(--bd)!important}
#conn-sec .conn-grid .conn-row.broken{box-shadow:inset 3px 0 0 var(--red)!important}
#conn-sec .conn-grid .conn-row.broken{flex-wrap:wrap!important}
#conn-sec .conn-row.broken .conn-main{flex:1 1 0!important;min-width:calc(100% - 40px - var(--sp-3))!important}
@media (max-width:560px){#conn-sec .conn-grid .conn-row{flex-wrap:wrap!important}#conn-sec .conn-row .conn-main{flex:1 1 0!important;min-width:calc(100% - 40px - var(--sp-3))!important}#conn-sec .conn-row .conn-acts{flex:0 0 calc(100% - 40px - var(--sp-3));margin:0 0 0 calc(40px + var(--sp-3))!important;padding:0!important;display:flex;align-items:center;gap:var(--sp-3)}}
#conn-sec .conn-row.broken .conn-acts{flex:0 0 calc(100% - 40px - var(--sp-3));margin:0 0 0 calc(40px + var(--sp-3))!important;padding:0!important;display:flex;align-items:center;gap:var(--sp-3)}
#conn-sec .conn-tile{flex:none;display:grid;width:40px!important;height:40px!important;padding:0!important;border:0!important;border-radius:50%!important;background:none!important;overflow:hidden}
#conn-sec .conn-tile .int-mono{display:grid;place-items:center;width:40px!important;height:40px!important;border-radius:50%;background:hsl(var(--mono-h,220) 55% 50% / .2);color:hsl(var(--mono-h,220) 60% 84%);font-weight:700}
body.light #conn-sec .conn-tile .int-mono{background:hsl(var(--mono-h,220) 55% 50% / .14);color:hsl(var(--mono-h,220) 65% 24%)}
`;
  document.head.appendChild(st);
})();
/* WHERE AN APP WITHOUT A CONNECTOR IS USED (Nov 15, the owner: "how is Crew
   going to do it if it is not connected?"). AMV's own browser is how chat and
   Crew reach any service with a sign-in: the person signs in on the real
   site, and every action there is asked for one at a time. So an app with a
   real website offers Use, which opens it there, instead of only Notify me.

   Each is the app's own official web address, written out - never searched
   for, because a search result is where a look-alike site would come in.
   Deliberately NOT here, so they stay Notify me: money and banking apps and
   health apps (AMV's saved sign-ins refuse both, for the same reason),
   accounting, cloud consoles and databases (a browser session there can
   delete infrastructure), smart-home and car apps (they move physical
   things), apps with no website at all, and apps whose sign-in is a school's
   or a company's own address (Moodle, Zendesk, a Mastodon server) - there is
   no one right site to open for those. */
const AMV_APP_WEB = {
  "Proton Mail":'mail.proton.me',
  "HEY":'app.hey.com',
  "Superhuman":'mail.superhuman.com',
  "Spark Mail":'web.sparkmailapp.com',
  "Front":'app.frontapp.com',
  "Cal.com":'app.cal.com',
  "Microsoft Bookings":'outlook.office.com/bookings',
  "Doodle":'doodle.com',
  "Notion Calendar":'calendar.notion.so',
  "Acuity Scheduling":'secure.acuityscheduling.com',
  "WhatsApp":'web.whatsapp.com',
  "Microsoft Teams":'teams.microsoft.com',
  "Messenger":'www.messenger.com',
  "Google Chat":'chat.google.com',
  "Google Meet":'meet.google.com',
  "Webex":'web.webex.com',
  "iCloud Drive":'www.icloud.com/iclouddrive',
  "Evernote":'www.evernote.com',
  "OneNote":'www.onenote.com',
  "Adobe Acrobat":'acrobat.adobe.com',
  "Google Keep":'keep.google.com',
  "Coda":'coda.io',
  "Bitbucket":'bitbucket.org',
  "Netlify":'app.netlify.com',
  "Firebase":'console.firebase.google.com',
  "Stack Overflow":'stackoverflow.com',
  "Docker Hub":'hub.docker.com',
  "npm":'www.npmjs.com',
  "Replit":'replit.com',
  "Expo":'expo.dev',
  "Schoology":'app.schoology.com',
  "Seesaw":'app.seesaw.me',
  "ClassDojo":'www.classdojo.com',
  "Remind":'www.remind.com',
  "Duolingo":'www.duolingo.com',
  "Khan Academy":'www.khanacademy.org',
  "Coursera":'www.coursera.org',
  "Udemy":'www.udemy.com',
  "edX":'www.edx.org',
  "Quizlet":'quizlet.com',
  "Zotero":'www.zotero.org',
  "Mendeley":'www.mendeley.com',
  "Google Scholar":'scholar.google.com',
  "LinkedIn":'www.linkedin.com',
  "Indeed":'www.indeed.com',
  "Glassdoor":'www.glassdoor.com',
  "ZipRecruiter":'www.ziprecruiter.com',
  "Upwork":'www.upwork.com',
  "Fiverr":'www.fiverr.com',
  "Monster":'www.monster.com',
  "Handshake":'app.joinhandshake.com',
  "Wellfound":'wellfound.com',
  "Freelancer":'www.freelancer.com',
  "Seek":'www.seek.com.au',
  "Dice":'www.dice.com',
  "Toptal":'www.toptal.com',
  "CareerBuilder":'www.careerbuilder.com',
  "Trello":'trello.com',
  "ClickUp":'app.clickup.com',
  "Microsoft To Do":'to-do.office.com',
  "Basecamp":'basecamp.com',
  "Wrike":'www.wrike.com',
  "Smartsheet":'app.smartsheet.com',
  "TickTick":'ticktick.com',
  "Microsoft Planner":'tasks.office.com',
  "Zoho Projects":'projects.zoho.com',
  "Loom":'www.loom.com',
  "Adobe Express":'new.express.adobe.com',
  "Framer":'framer.com',
  "Squarespace":'www.squarespace.com',
  "WordPress":'wordpress.com',
  "Behance":'www.behance.net',
  "Dribbble":'dribbble.com',
  "Unsplash":'unsplash.com',
  "Picsart":'picsart.com',
  "CapCut":'www.capcut.com',
  "TikTok":'www.tiktok.com',
  "Netflix":'www.netflix.com',
  "Twitch":'www.twitch.tv',
  "Vimeo":'vimeo.com',
  "Disney+":'www.disneyplus.com',
  "Prime Video":'www.primevideo.com',
  "Max":'play.max.com',
  "Hulu":'www.hulu.com',
  "Crunchyroll":'www.crunchyroll.com',
  "Plex":'app.plex.tv',
  "Riverside":'riverside.fm',
  "StreamYard":'streamyard.com',
  "Apple Music":'music.apple.com',
  "YouTube Music":'music.youtube.com',
  "SoundCloud":'soundcloud.com',
  "Amazon Music":'music.amazon.com',
  "Deezer":'www.deezer.com',
  "Tidal":'listen.tidal.com',
  "Pandora":'www.pandora.com',
  "Audible":'www.audible.com',
  "Apple Podcasts":'podcasts.apple.com',
  "Pocket Casts":'play.pocketcasts.com',
  "JioSaavn":'www.jiosaavn.com',
  "Anghami":'play.anghami.com',
  "Boomplay":'www.boomplay.com',
  "Bandcamp":'bandcamp.com',
  "Last.fm":'www.last.fm',
  "Instagram":'www.instagram.com',
  "Facebook":'www.facebook.com',
  "X":'x.com',
  "Threads":'www.threads.net',
  "Bluesky":'bsky.app',
  "Tumblr":'www.tumblr.com',
  "Quora":'www.quora.com',
  "Nextdoor":'nextdoor.com',
  "Amazon":'www.amazon.com',
  "eBay":'www.ebay.com',
  "Walmart":'www.walmart.com',
  "Etsy":'www.etsy.com',
  "Mercado Libre":'www.mercadolibre.com',
  "Flipkart":'www.flipkart.com',
  "Rakuten":'www.rakuten.co.jp',
  "Shopee":'shopee.com',
  "Lazada":'www.lazada.com',
  "Coupang":'www.coupang.com',
  "Target":'www.target.com',
  "Costco":'www.costco.com',
  "IKEA":'www.ikea.com',
  "Zalando":'www.zalando.com',
  "Best Buy":'www.bestbuy.com',
  "Instacart":'www.instacart.com',
  "Vinted":'www.vinted.com',
  "Wayfair":'www.wayfair.com',
  "Airbnb":'www.airbnb.com',
  "Booking.com":'www.booking.com',
  "Expedia":'www.expedia.com',
  "Tripadvisor":'www.tripadvisor.com',
  "Skyscanner":'www.skyscanner.net',
  "Google Flights":'www.google.com/travel/flights',
  "Kayak":'www.kayak.com',
  "Trip.com":'www.trip.com',
  "Agoda":'www.agoda.com',
  "Hotels.com":'www.hotels.com',
  "Hopper":'www.hopper.com',
  "TripIt":'www.tripit.com',
  "Trainline":'www.thetrainline.com',
  "Rome2Rio":'www.rome2rio.com',
  "Hostelworld":'www.hostelworld.com',
  "Google Maps":'www.google.com/maps',
  "Citymapper":'citymapper.com',
  "Moovit":'moovitapp.com',
  "BlaBlaCar":'www.blablacar.com',
  "Uber Eats":'www.ubereats.com',
  "DoorDash":'www.doordash.com',
  "Deliveroo":'deliveroo.co.uk',
  "Just Eat":'www.just-eat.co.uk',
  "Swiggy":'www.swiggy.com',
  "Rappi":'www.rappi.com',
  "Glovo":'glovoapp.com',
  "Grubhub":'www.grubhub.com',
  "iFood":'www.ifood.com.br',
  "foodpanda":'www.foodpanda.com',
  "Talabat":'www.talabat.com',
  "OpenTable":'www.opentable.com',
  "Yelp":'www.yelp.com',
  "Kindle":'read.amazon.com',
  "Goodreads":'www.goodreads.com',
  "Medium":'medium.com',
  "Substack":'substack.com',
  "Feedly":'feedly.com',
  "Flipboard":'flipboard.com',
  "Google News":'news.google.com',
  "The New York Times":'www.nytimes.com',
  "BBC News":'www.bbc.com/news',
  "Instapaper":'www.instapaper.com',
  "Readwise":'readwise.io',
  "Wattpad":'www.wattpad.com',
  "Webtoon":'www.webtoons.com',
  "Inoreader":'www.inoreader.com',
  "Salesforce":'login.salesforce.com',
  "Pipedrive":'app.pipedrive.com',
  "Zoho CRM":'crm.zoho.com',
  "Copper":'app.copper.com',
  "Google Forms":'docs.google.com/forms',
  "SurveyMonkey":'www.surveymonkey.com',
  "Tally":'tally.so',
  "Mailchimp":'login.mailchimp.com',
  "Klaviyo":'www.klaviyo.com',
  "Google Ads":'ads.google.com',
  "Meta Ads Manager":'adsmanager.facebook.com',
  "Google Analytics":'analytics.google.com',
  "Semrush":'www.semrush.com',
  "Ahrefs":'app.ahrefs.com',
  "Hootsuite":'hootsuite.com',
  "Buffer":'buffer.com',
  "Later":'later.com',
  "Brevo":'app.brevo.com',
  "Constant Contact":'www.constantcontact.com',
  "LinkedIn Ads":'www.linkedin.com/campaignmanager',
  "TikTok Ads":'ads.tiktok.com',
  "Sprout Social":'app.sproutsocial.com',
  "Intercom":'app.intercom.com',
  "Help Scout":'secure.helpscout.net',
  "Zoho Desk":'desk.zoho.com',
  "Crisp":'app.crisp.chat',
  "LiveChat":'my.livechatinc.com',
  "Tidio":'www.tidio.com',
  "Trustpilot":'www.trustpilot.com',
  "Power Automate":'make.powerautomate.com',
  "Pipedream":'pipedream.com',
  "Power BI":'app.powerbi.com',
  "Looker Studio":'lookerstudio.google.com',
  "Mixpanel":'mixpanel.com',
};
/* Here, in the Integrations screen's own file, rather than in the page: only
   somebody opening Integrations needs it, and the page every visitor downloads
   is held to a weight ceiling. 13-integrations.js reads it with a typeof. */
try{ window.AMV_APP_WEB = AMV_APP_WEB; }catch(e){}

/* 3. TASK LAUNCHER */
const TASKS={
  email:"Write a professional email.\n\nTo: [name/role]\nAbout: [explain]\nTone: [professional/friendly/formal]",
  emailreply:"Write a reply to this email:\n\n[Paste email here]\n\nMatch the tone and be concise.",
  text:"Write a text message to [name].\n\nSituation: [what you need to say]",
  trip:"Plan a trip to [destination] for [number] days.\nInclude: daily itinerary, hotels, restaurants, costs, tips.",
  shopping:"Create a shopping list for [occasion/meal/week]. Organize by category.",
  meal:"Create a 7-day meal plan for [dietary preference].\nInclude breakfast, lunch, dinner, snacks, shopping list.",
  fitness:"Build a workout plan.\nGoal: [lose weight/build muscle/get fit]\nDays/week: [number]\nEquipment: [gym/home/none]",
  essay:"Write an essay on: [topic]\nLevel: [high school/college]\nLength: [word count]",
  homework:"Help me with this assignment:\n\n[Paste assignment here]\n\nCourse: [subject]",
  study:"Create study notes for: [subject/chapter]\nInclude: key concepts, definitions, examples, practice questions.",
  flashcards:"Create 20 flashcard Q&As for: [topic]",
  summarize:"Summarize this:\n\n[Paste text/article here]\n\nGive: 1-sentence summary, key points, takeaways.",
  explain:"Explain [concept] simply.\nUse analogies, examples, step-by-step breakdown.",
  resume:"Write a resume for a [job title] role.\nExperience: [years]\nKey skills: [list them]",
  coverletter:"Write a cover letter for [job title] at [company].\nMy background: [describe]\nJob requires: [requirements]",
  linkedin:"Rewrite my LinkedIn to get more views.\nHeadline: [current headline]\nTarget role: [what you want]",
  bizplan:"Write a business plan for: [business idea]\nInclude: market analysis, revenue model, projections.",
  proposal:"Write a proposal for [client] for [project].\nScope: [what you will do]\nPrice: $[amount]",
  meeting:"Write meeting notes from:\n\n[Paste discussion/transcript]\n\nInclude action items.",
  social:"Write 10 [Instagram/Twitter/LinkedIn] posts about [topic].\nVoice: [casual/professional]",
  script:"Write a video script for [YouTube/TikTok] about [topic].\nLength: [duration]\nAudience: [who]",
  story:"Write a short story about [topic/genre].\nSetting: [where]\nCharacter: [describe]\nConflict: [what happens]",
  code:"Build [describe what to build] in [language/framework].\nRequirements: [list them]\nDo not truncate.",
  debug:"Debug this code:\n\n[Paste code]\n\nError: [paste error message]\nExpected: [what it should do]",
  api:"Build a REST API for [what it does].\nEndpoints: [list]\nAuth: [JWT/API key/none]",
  budget:"Analyze spending and build a budget:\n\n[Paste transactions]\n\nGoal: [save/pay debt/invest]",
  invest:"Investment strategy.\nAmount: $[number]\nRisk: [low/medium/high]\nGoal: [retirement/growth/income]",
  contract:"Review this contract - explain terms, risks, what to negotiate:\n\n[Paste contract]",
  excel:"Analyze this data:\n\n[Paste CSV/spreadsheet data]\n\nQuestions: [what do you want to know?]",
  pptx:"Create a presentation on: [topic]\nSlides: [number]\nAudience: [who]\nKey message: [main point]",
  word:"Write a [report/proposal/memo] on: [topic]\nAudience: [who reads it]\nLength: [approximate]",
  compare:"Help me choose [what I am buying].\nBudget: [amount]\nWhat matters most: [list]\n\nFind the three best options available where I live, compare them on price and quality with sources, and tell me which you would pick and why.",
  lookup:"Find out [what I need to know].\n\nGive me the current answer with the source and the date of each fact, and say plainly if sources disagree.",
  cook:"I have [ingredients] and [time] minutes.\nWhat can I cook tonight? Give me two options with steps, and what to buy if one ingredient is missing.",
  edit:"Improve this - clearer and tighter, without changing what I mean or how I sound:\n\n[Paste your text]",
  translate:"Translate this into [language], keeping the tone and anything that should stay as it is:\n\n[Paste your text]"
};

/* SIXTY MORE TASKS (Nov 10), written in the build-13 audit and kept after
   review: each asks for the detail it needs, drafts rather than sends, and
   says what it will not invent. Filed into the groups people already read -
   and two new ones, Study and Money & home - with Code still last. */
const TASK_EXTRA=[
  ["x-meeting-agenda","Work","\uD83D\uDCBC","Prepare a meeting agenda","Turn [meeting goal] into an agenda with decisions, time boxes and preparation."],
  ["x-follow-up","Work","\uD83D\uDCBC","Draft a follow-up","Draft a polite follow-up about [topic]. Do not send it; give me text to review."],
  ["x-weekly-update","Work","\uD83D\uDCBC","Write a weekly update","Turn [notes] into completed work, blockers and next steps. Do not invent results."],
  ["x-project-scope","Work","\uD83D\uDCBC","Define a project scope","For [project], separate objectives, deliverables, exclusions, dependencies and acceptance tests."],
  ["x-risk-register","Work","\uD83D\uDCBC","Build a risk register","For [project], identify risks, warning signs, mitigations and owners to assign."],
  ["x-decision-memo","Work","\uD83D\uDCBC","Compare a decision","Compare [options] against [criteria]. Separate known evidence, assumptions and missing information."],
  ["x-interview-practice","Work","\uD83D\uDCBC","Practice an interview","Ask me one interview question at a time for [role]. Give specific feedback after each answer."],
  ["x-onboarding","Work","\uD83D\uDCBC","Plan onboarding","Create a first-week checklist for [role]. Flag access permissions that an administrator must grant."],
  ["x-handover","Work","\uD83D\uDCBC","Prepare a handover","Turn [notes] into a handover with current status, open decisions and source links."],
  ["x-proposal-review","Work","\uD83D\uDCBC","Review a proposal","Review [proposal] for unclear scope, contradictory terms, deliverables and unanswered questions."],
  ["x-quiz-me","Study","\uD83D\uDCDA","Quiz me one question at a time","Quiz me on [topic], one question at a time. Explain errors and adjust difficulty."],
  ["x-study-calendar","Study","\uD83D\uDCDA","Plan revision","Build a realistic revision schedule for [exam date, subjects, available time]. Ask for missing details."],
  ["x-essay-outline","Study","\uD83D\uDCDA","Outline an argument","Help outline my argument about [topic], with thesis, counterargument and evidence gaps. Do not invent citations."],
  ["x-rubric-check","Study","\uD83D\uDCDA","Check work against a rubric","Compare [my work] with [rubric]. Quote specific evidence and propose concrete edits."],
  ["x-citation-audit","Study","\uD83D\uDCDA","Check citations","Check [citations] against the sources I provide. Flag unverifiable references instead of inventing them."],
  ["x-lab-report","Study","\uD83D\uDCDA","Organize a lab report","Organize [experiment notes] into hypothesis, method, observations and limitations. Do not fabricate data."],
  ["x-worked-example","Study","\uD83D\uDCDA","Walk through a problem","Guide me through [problem] step by step. Ask me to attempt the next step before giving it."],
  ["x-language-practice","Study","\uD83D\uDCDA","Practice a conversation","Practice [language] with me about [topic]. Keep corrections short and explain useful expressions."],
  ["x-debate-prep","Study","\uD83D\uDCDA","Prepare both sides of a debate","Build arguments and counterarguments for [motion]. Distinguish sourced facts from opinions."],
  ["x-reading-questions","Study","\uD83D\uDCDA","Discuss a reading","From [reading], create questions that require close reading. Use only quotations actually in the supplied text."],
  ["x-bill-explain","Money & home","\uD83C\uDFE0","Understand a bill","Explain [redacted bill]. Separate usage, fixed fees, taxes and due dates. Do not pay it."],
  ["x-subscription-inventory","Money & home","\uD83C\uDFE0","List subscriptions","From [redacted receipts or connected email with consent], list subscriptions, renewals and evidence. Do not cancel anything."],
  ["x-refund-draft","Money & home","\uD83C\uDFE0","Draft a refund request","Draft a refund request for [order issue] using the seller policy I provide or a current official source. Do not submit it."],
  ["x-utility-compare","Money & home","\uD83C\uDFE0","Compare utility plans","Compare utility options for [postcode and needs] from current official pricing. State exclusions and dates."],
  ["x-move-checklist","Money & home","\uD83C\uDFE0","Organize a move","Build a moving checklist for [origin, destination, date] with documents and tasks. Verify local official requirements."],
  ["x-rental-questions","Money & home","\uD83C\uDFE0","Prepare rental questions","From [listing or lease], suggest questions about fees, repairs and renewal. Flag legal questions for a qualified adviser."],
  ["x-insurance-compare","Money & home","\uD83C\uDFE0","Compare insurance documents","Compare [policy documents] on coverage, exclusions, limits and deductibles. Do not recommend a policy without the missing facts."],
  ["x-renewal-calendar","Money & home","\uD83C\uDFE0","Identify renewal dates","From [documents], list renewal dates and deadlines with the exact source for each. Do not create calendar events without my review."],
  ["x-receipt-table","Money & home","\uD83C\uDFE0","Organize receipts","Turn [receipts] into a table of merchant, date, currency, amount and category. Never add unlike currencies."],
  ["x-savings-scenarios","Money & home","\uD83C\uDFE0","Model savings scenarios","Calculate savings scenarios from [income, expenses, target]. Label assumptions and show the arithmetic."],
  ["x-source-check","Find out","\uD83D\uDD0E","Check a claim","Verify [claim] using primary sources when possible. Give dates, disagreement and confidence."],
  ["x-compare-sources","Find out","\uD83D\uDD0E","Compare sources","Compare [sources] on evidence, methods, conflicts of interest and what each cannot establish."],
  ["x-country-services","Find out","\uD83D\uDD0E","Find official local services","Find official services for [need] in the selected country. Verify domains and eligibility; do not submit personal data."],
  ["x-market-map","Find out","\uD83D\uDD0E","Map a market","Map [market] by customer segment, competitors and evidence. Distinguish revenue data from estimates."],
  ["x-company-brief","Find out","\uD83D\uDD0E","Research a company","Create a sourced brief on [company], including business model, recent official filings and open questions."],
  ["x-product-compare","Find out","\uD83D\uDD0E","Compare local products","Compare [product requirements] using current country-specific prices and seller policies. I will complete any checkout."],
  ["x-fact-timeline","Find out","\uD83D\uDD0E","Build an evidence timeline","Build a dated timeline of [topic]. Distinguish the event date from publication date."],
  ["x-paper-explain","Find out","\uD83D\uDD0E","Explain a research paper","Explain [paper] with its question, method, results, limitations and what the evidence does not show."],
  ["x-public-data","Find out","\uD83D\uDD0E","Find public datasets","Find datasets for [research question]. Report source, license, geography, update date and missing values."],
  ["x-accessibility-review","Find out","\uD83D\uDD0E","Review accessibility","Review [page or interface] for keyboard access, labels, contrast and readable content. Separate measured checks from hypotheses."],
  ["x-test-plan","Code","\uD83D\uDEE0\uFE0F","Design a test plan","For [feature], define happy paths, permission checks, failure injection and acceptance criteria."],
  ["x-bug-repro","Code","\uD83D\uDEE0\uFE0F","Write a bug report","Turn [observations] into steps, expected versus actual behavior, environment and a minimal reproduction."],
  ["x-api-contract","Code","\uD83D\uDEE0\uFE0F","Review an API contract","Review [API specification] for authorization, idempotency, validation, error responses and versioning."],
  ["x-db-migration","Code","\uD83D\uDEE0\uFE0F","Plan a database migration","Plan [migration] with backups, compatibility, rollback conditions and verification. Do not run it."],
  ["x-security-review","Code","\uD83D\uDEE0\uFE0F","Review code security","Review [code] defensively for access control, injection, secret handling and failure behavior. Cite exact lines and label untested risks."],
  ["x-release-checklist","Code","\uD83D\uDEE0\uFE0F","Prepare a release checklist","For [application], make a release checklist with required tests, rollback, monitoring and owners."],
  ["x-incident-notes","Code","\uD83D\uDEE0\uFE0F","Organize an incident","From [incident notes], separate timeline, observed impact, hypotheses, mitigation and follow-up evidence."],
  ["x-sql-review","Code","\uD83D\uDEE0\uFE0F","Review a query","Review [SQL] for correctness, permissions and performance. Suggest a safe plan; do not execute production changes."],
  ["x-docs-draft","Code","\uD83D\uDEE0\uFE0F","Write developer documentation","Document [feature or code] with setup, examples, errors and known limitations. Do not claim behavior not in the code."],
  ["x-data-validation","Code","\uD83D\uDEE0\uFE0F","Check a dataset","Inspect [dataset] for missing values, duplicates, types and inconsistent units. Report checks, not invented cleaned data."],
  ["x-travel-docs","Advice & how-to","\uD83E\uDDED","Check travel documents","Identify official document requirements for [nationality, destination, dates]. Verify current government sources; do not submit an application."],
  ["x-packing","Advice & how-to","\uD83E\uDDED","Make a packing list","Make a packing list for [destination, dates, activities] and explain the assumptions."],
  ["x-meal-budget","Advice & how-to","\uD83E\uDDED","Plan meals on a budget","Plan meals for [people, budget, restrictions] using local units. Ask about allergies before choosing ingredients."],
  ["x-appointment-prep","Advice & how-to","\uD83E\uDDED","Prepare appointment questions","Help organize questions and information for [appointment]. Do not diagnose or replace the professional."],
  ["x-event-plan","Advice & how-to","\uD83E\uDDED","Plan a small event","Plan [event] with budget, timeline, accessibility, roles and contingency options."],
  ["x-gift-research","Advice & how-to","\uD83E\uDDED","Research a gift","Compare gift options for [recipient interests, budget, delivery deadline] from sellers in the selected country. Do not buy anything."],
  ["x-document-checklist","Advice & how-to","\uD83E\uDDED","Create a document checklist","From the official rules for [process], make a checklist and show the source for each requirement."],
  ["x-repair-options","Advice & how-to","\uD83E\uDDED","Compare repair options","For [item and issue], compare safe troubleshooting, official repair and replacement. Do not suggest hazardous repairs."],
  ["x-calendar-review","Advice & how-to","\uD83E\uDDED","Review a week","From [calendar export or an authorized connection], identify conflicts and open blocks. Propose changes without making them."],
  ["x-writing-tone","Advice & how-to","\uD83E\uDDED","Adjust the tone","Rewrite [text] in [tone] while preserving its meaning and all commitments. Do not add promises."],
];
/* Prompts for every task that is not in TASKS - the sixty, and the country's. */
const _TASK_PROMPTS={};
TASK_EXTRA.forEach(t=>{ _TASK_PROMPTS[t[0]]=t[4]; });
/* A task's name for counting (90-task-use.js): its English title as a slug,
   so inserting a task never hands one task's count to the next. */
function _tkSlug(t){
  return String((t && (t.tpl || t.title)) || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+/, '').split('-').filter(Boolean).slice(0, 16).join('-').slice(0, 80).replace(/-+$/, '');
}
/* Counted when a signed-in person starts it - once per task per country,
   decided by the server. Fire and forget: a count is never in the way. */
/* COUNTED WHEN IT IS SENT, NOT WHEN IT IS PICKED (Build 21 audit AMV21-56).
   Pressing a task only fills the composer of a fresh chat; somebody can read
   it and leave. The press is remembered (`_tkPending`: which task, which
   country, which chat); the count is made only when a message is actually
   sent from that chat (`_tkOnSend`, called by sendMsg). So the ranking is
   "tasks people here sent", and says so. */
let _tkPending = null;
function _tkCountStart(key){
  try{
    if(!(window.AMV_API && AMV_API.live && AMV_API.hasSession)) return;
    const t = _tkList.find(x => x.id === key); const cc = String(_tkCc).split('|')[0];
    if(!t || !t.lead || !cc) return;
    _tkPending = { slug: _tkSlug(t), cc, conv: null, at: Date.now() };
  }catch(e){ /* a count, never a reason to stop a task */ }
}
function _tkOnSend(text){
  try{
    const p = _tkPending; if(!p || !String(text || '').trim()) return;
    _tkPending = null;
    if(p.conv && typeof S !== 'undefined' && S.cur !== p.conv) return;     // sent somewhere else
    if(Date.now() - p.at > 6 * 3600 * 1000) return;                         // picked long ago
    AMV_API._fetch('/v1/tasks/used', { method:'POST', body: JSON.stringify({ task: p.slug, country: p.cc }) }).catch(() => {});
    /* Waiting for its answer, in the chat it was sent from (AMV21-56). */
    _tkSent = { slug: p.slug, cc: p.cc, conv: (typeof S !== 'undefined' && S.cur) || null, at: Date.now() };
  }catch(e){ /* a count, never a reason to stop a send */ }
}
/* THE ANSWER CAME: counted as the task's second step when the turn for the
   chat it was sent from ends with a real answer - not stopped, not an error,
   not a limit or pace notice, not cut off. Called by _turnEnd (02-state.js). */
let _tkSent = null;
function _tkOnTurnEnd(cid, stopped){
  try{
    const p = _tkSent; if(!p || !p.conv || cid !== p.conv) return;
    _tkSent = null;
    if(stopped || Date.now() - p.at > 30 * 60 * 1000) return;
    const c = (S.convs || []).find(x => x && x.id === cid);
    const last = c && Array.isArray(c.msgs) ? c.msgs[c.msgs.length - 1] : null;
    const ok = !!(last && last.r === 'a' && typeof last.c === 'string' && last.c.trim() && !last._error && !last._quota && !last._interrupted && !last.streaming
      && !(typeof _isPaceNotice === 'function' && _isPaceNotice(last)));
    if(!ok) return;
    AMV_API._fetch('/v1/tasks/used', { method:'POST', body: JSON.stringify({ task: p.slug, country: p.cc, stage: 'done' }) }).catch(() => {});
  }catch(e){ /* a count, never a reason to stop anything */ }
}
try{ window._tkOnSend = _tkOnSend; window._tkOnTurnEnd = _tkOnTurnEnd; }catch(e){}
/* WHAT PEOPLE HERE START MOST, once enough people are behind it (the server's
   floors). Measured tasks lead each section and Popular, most-started first;
   the rest keep their order. Until then nothing moves. */
let _tkMeasured = false;
async function _tkMeasure(cc, key){
  let d = null;
  try{ const r = await AMV_API._fetch('/v1/tasks/popular?country=' + encodeURIComponent(cc)); d = await r.json().catch(() => null); }catch(e){ d = null; }
  if(key !== _tkCc || !d || !d.enough || !d.counts) return;
  const n = (t) => (d.counts[_tkSlug(t)] | 0);
  const lead = (list) => list.map((t, i) => [t, i]).sort((a, b) => (n(b[0]) - n(a[0])) || (a[1] - b[1])).map(z => z[0]);
  /* THE POOL FIRST, THEN THE TOP (Build 21 audit AMV21-55). Popular used to
     re-sort only its own seed list, so a task people here send most could
     never enter it. Now the pool is the seed plus every measured task in the
     country's list; it is ranked by the measurement (seed order, then list
     order, break ties) and the first N are Popular. */
  const seed = _tkPop.length ? _tkPop : _tkList.slice(0, TK_POPULAR_N);
  const seen = new Set(seed.map(t => t.id));
  const pool = seed.concat(_tkList.filter(t => !seen.has(t.id) && n(t) > 0));
  _tkList = lead(_tkList); _tkPop = lead(pool).slice(0, seed.length || TK_POPULAR_N);
  _tkMeasured = true;
  _tkPaint();
}
function launchTask(key){
  const prompt=TASKS[key]||_TASK_PROMPTS[key];
  if(!prompt){ toast('Task not found','error'); return; }
  _tkCountStart(key);
  /* A NEW CHAT, every time (Nov 28, the owner: "when I click on something it
     should start a new chat, not go to the most recent one"). setTab('chat')
     reopened whatever conversation was last open and dropped the task into
     the middle of it. openFreshChat is the sidebar's New chat: it starts one,
     or uses the empty one already open rather than stacking blanks. */
  openFreshChat();
  try{ if(_tkPending && !_tkPending.conv) _tkPending.conv = S.cur; }catch(e){}
  setTimeout(()=>{
    const ta=$('mta');
    if(ta){
      ta.value=prompt;
      fitChatComposer(ta);
      ta.focus();
      const s=prompt.indexOf('[');
      if(s>-1) ta.setSelectionRange(s,prompt.indexOf(']')+1);
    }
  },150);
}

/* 4. TASKS VIEW (rebuilt Nov 15).

   The owner: "remove Only on AMV, remove the advice / find out / writing
   sections - all of that - and only keep 'For Spain': the tasks naming the
   real services there, without 'Source: Wikidata'. For every country. Show
   all of them, with a search bar, organized - and at the top, 'Not in this
   country?' so you can choose your country."

   So the page is the country's own tasks and nothing else: a heading for the
   country, the country switch, a search, the categories, and the tasks -
   grouped under their category with the first few showing, every one of them
   a press away. Anything the person has set running (_autoServerHTML) stays,
   because it is theirs. */
let _tkQ = '', _tkC = 'all', _tkN = 60, _tkList = [], _tkCc = '';
function _tkCatOf(t){ try{ return _cjCat({ ccKind: t.kind }); }catch(e){ return 'Home & life'; } }
function _tkRow(t){
  /* The task and nothing else (Nov 28): no company's letter, no site under
     it - the mark is the kind of thing it is about (a bank, a flight). */
  let ic = '\u2022'; try{ ic = t.ic || (CC_KINDS[t.kind] || [ic])[0]; }catch(e){}
  return `<button class="tk-row tk2-row" data-cc="${escH(t.kind)}" data-dact="launchTask" data-darg="${escH(t.id)}"><span class="tk-ic" aria-hidden="true">${escH(ic)}</span><span class="tk-body"><span class="tk-t" data-no-i18n>${escH(t.title)}</span></span><span class="tk-arrow" aria-hidden="true">→</span></button>`;
}
/* Which country's list has been answered (even with nothing), so the body
   says Loading only while it is - in the list's own place, where the rows
   will land, not as a header line that vanishes and moves the page up. */
let _tkAnswered = '';
function _tkListHTML(){
  if(!_tkList.length) return (_tkCc && _tkAnswered !== _tkCc) ? `<p class="tk2-wait" role="status" aria-busy="true">${escH(T('Loading…'))}</p>` : '';
  const words = _tkQ.toLowerCase().split(/\s+/).filter(Boolean);
  const hit = (t) => !words.length || words.every(w => (t._h || (t._h = (t.title + ' ' + T(_tkCatOf(t))).toLowerCase())).indexOf(w) >= 0);
  /* A search or a category: one list, the first rows and Show more. */
  if(words.length || _tkC !== 'all'){
    const rows = (_tkC === 'popular' ? (_tkPop.length ? _tkPop : _tkList.slice(0, TK_POPULAR_N)) : _tkUniversalFirst(_tkList)).filter(t => (_tkC === 'all' || _tkC === 'popular' || _tkCatOf(t) === _tkC) && hit(t));
    if(!rows.length) return `<div class="cj-empty">${escH(T('No ready-made task for that. Ask AMV in your own words instead.'))} <button class="cj-link" id="tk-none-go">${escH(T('Ask in chat'))} →</button></div>`;
    const note = _tkC === 'popular' ? (_tkMeasured ? T('First, the tasks people here sent most on AMV; then what they visit most.') : (() => { try{ return window.ccPopularNote(String(_tkCc).split('|')[0]); }catch(e){ return ''; } })()) : '';
    return (note ? `<p class="cc-measure">${escH(note)}</p>` : '') + `<div class="tk2-list">${rows.slice(0, _tkN).map(_tkRow).join('')}</div>`
      + (rows.length > _tkN ? `<div class="cj-more-w"><button class="btn bs" id="tk-more">${escH(T('Show more'))} <span class="cj-n">${(rows.length - _tkN).toLocaleString()}</span></button></div>` : '');
  }
  /* Everything: under each category, the first few and See all - the
     universal tasks first, the ones that name the country after them
     (_tkUniversalFirst). */
  const by = {}; _tkUniversalFirst(_tkList).forEach(t => { const c = _tkCatOf(t); (by[c] = by[c] || []).push(t); });
  return _tkCats().filter(c => by[c]).map(c => `<section class="tk2-cat">
      <div class="tk2-cat-h"><h2>${escH(T(c))}</h2><span>${escH(T('{0} examples').replace('{0}', by[c].length.toLocaleString()))}</span></div>
      <div class="tk2-list">${by[c].filter(t => !_tkNamesCountry(t)).slice(0, 6).map(_tkRow).join('')}</div>
      ${by[c].length > by[c].filter(t => !_tkNamesCountry(t)).slice(0, 6).length ? `<button class="cj-link tk2-all" data-tkcat="${escH(c)}">${escH(T('See all {0}').replace('{0}', by[c].length.toLocaleString()))}</button>` : ''}
    </section>`).join('');
}
/* TASKS ARE UNIVERSAL FIRST (owner, Dec 13): money, travel and the rest as
   anyone anywhere asks them; a task that names the country ("See a doctor in
   the United States") comes after them in its section, so it shows only
   when See all is pressed and the list scrolled. Its order is otherwise
   kept (docs/RESEARCH.md). */
const _tkNamesCountry = (t) => /\{c\}/.test(t.tpl || '');
const _tkUniversalFirst = (list) => list.filter(t => !_tkNamesCountry(t)).concat(list.filter(_tkNamesCountry));
/* POPULAR: THE COUNTRY'S FIFTY (Nov 17, the owner). Most visited from that
   country first (Chrome UX Report - _ccByPop, docs/RESEARCH.md); since Nov 23
   only the everyday kinds, each brand once, with its everyday task
   (ccTasksPopular). */
const TK_POPULAR_N = 50;
let _tkPop = [];
function _tkChipsHTML(){
  const n = {}; _tkList.forEach(t => { const c = _tkCatOf(t); n[c] = (n[c] || 0) + 1; });
  /* No counts on the chips (owner, Nov 24): "Travel 273" read as "AMV can do
     273 travel things", when these are examples and AMV does far more - the
     same reason Crew's chips carry none. */
  const chip = (k, label) => `<button class="cj-chip${_tkC === k ? ' on' : ''}" data-tkcat="${escH(k)}" aria-pressed="${_tkC === k}">${escH(label)}</button>`;
  return chip('all', T('All'), _tkList.length) + chip('popular', T('Popular'), _tkPop.length || Math.min(TK_POPULAR_N, _tkList.length))
    + _tkCats().filter(c => n[c]).map(c => chip(c, T(c), n[c])).join('');
}
/* The categories in the order their first task appears - the list is the
   country's most visited services first, so the categories are too. */
function _tkCats(){
  const at = {}; _tkList.forEach((t, i) => { const c = _tkCatOf(t); if(!(c in at)) at[c] = i; });
  return CJ_CATS.slice().sort((a, b) => ((a in at ? at[a] : 1e9) - (b in at ? at[b] : 1e9)) || (CJ_CATS.indexOf(a) - CJ_CATS.indexOf(b)));
}
function _tkPaint(){
  const l = $('tk2-body'); if(l) l.innerHTML = _tkListHTML();
  const c = $('tk2-cats'); if(c) c.innerHTML = _tkChipsHTML();
  on($('tk-more'), 'click', () => { _tkN += 120; _tkPaint(); });
  on($('tk-none-go'), 'click', () => { const v = _tkQ; setTab('chat'); setTimeout(() => { const ta = $('mta'); if(ta){ ta.value = v; fitChatComposer(ta); ta.focus(); } }, 150); });
}
function tkCountry(){
  const fail = () => { try{ toast(T('The country list could not be loaded. Check your connection and try again.'), 'error', 5000); }catch(e){} };
  _ccReady().then(ok => { if(ok && window.ccPickCountry) window.ccPickCountry(() => { _tkQ = ''; _tkC = 'all'; _tkN = 60; renderTasksView(); }); else fail(); }).catch(fail);
}
try{ window.tkCountry = tkCountry; }catch(e){}
function renderTasksView(){
  const vc=$('vc'); if(!vc) return;
  const cc0=(typeof _cwCountryGuess==='function')?_cwCountryGuess():'';
  const row=(typeof _cwCountryRow==='function')?_cwCountryRow(cc0):null;
  /* The list holds titles already in a language, so it is kept per country
     AND language (Build 16 audit D16-12): switching language draws the
     country's tasks again in the new one. */
  let lang = ''; try{ lang = typeof _lang === 'function' ? _lang() : ''; }catch(e){}
  const cc = cc0, key = cc0 + '|' + lang;
  if(key !== _tkCc){ _tkList = []; _tkPop = []; _tkCc = key; _tkAnswered = ''; _tkMeasured = false;
    /* The country's file already here (read while the app was idle): the
       list is built now and drawn with the screen, not after a Loading line. */
    try{ const d = cc && window.ccLoadedNow ? window.ccLoadedNow(cc) : null;
      if(d){ const list = window.ccTasks(d); list.forEach(t => { _TASK_PROMPTS[t.id] = t.prompt; }); _tkList = list; _tkAnswered = key; _tkPop = window.ccTasksPopular ? window.ccTasksPopular(d, list) : []; if(list.length) _tkMeasure(cc, key); } }catch(e){} }
  /* The page is Tasks, not "For the United States": the tasks are for
     anyone; the country is the chip beside it (owner, Dec 13). */
  const head = T('Tasks');
  vc.innerHTML = `<div class="sv fi"><div class="cj tk2">
    <div class="tk2-top">
      <div class="tk2-h"><h1>${escH(head)}</h1>
        <p class="tk2-sub" id="tk2-sub" hidden></p>
        ${row ? `<p class="tk2-go">${escH(T('Examples to start from - AMV can do far more than what is listed here. Ask for anything in chat.'))} ${escH(T('Pick one to open it in chat, ready for you to send.'))}</p>` : ''}</div>
      <button class="cj-country" data-dact="tkCountry">${row ? `<span aria-hidden="true">${row[2]}</span> ${escH(_cwSayPlace('Not in {country}?', row[1], _cwThe(row[1])))}` : escH(T('Choose your country'))}</button>
    </div>
    ${_autoServerHTML()}
    <div class="cj-find"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
      <input id="tk-find" type="search" autocomplete="off" value="${escH(_tkQ)}" placeholder="${escH(T('Search tasks'))}" aria-label="${escH(T('Search tasks'))}"></div>
    <div class="cj-cats" id="tk2-cats" data-hscroll role="group" aria-label="${escH(T('Categories'))}">${_tkChipsHTML()}</div>
    <div id="tk2-body">${_tkListHTML()}</div>
  </div></div>`;
  try{ _wireAutoServer(vc); }catch(e){}
  let t = 0;
  /* The matching tasks under the box as you type; picking one starts it. */
  /* Kept while the list is the same list - see _cjWire in crew-view.js. */
  let taSrc = null, taItems = [];
  amvTypeahead($('tk-find'), { items: () => { if(_tkList !== taSrc){ taSrc = _tkList; taItems = _tkList.map(x => ({ label: x.title, sub: T(_tkCatOf(x)), id: x.id })); } return taItems; },
    onPick: (it) => launchTask(it.id) });
  on($('tk-find'), 'input', function(){ const v = this.value; clearTimeout(t); t = setTimeout(() => { _tkQ = v.trim(); _tkN = 60; _tkPaint(); }, 120); });
  on($('tk2-cats'), 'click', (e) => { const b = e.target.closest && e.target.closest('[data-tkcat]'); if(b){ _tkC = b.dataset.tkcat; _tkN = 60; _tkPaint(); } });
  on($('tk2-body'), 'click', (e) => { const b = e.target.closest && e.target.closest('.tk2-all[data-tkcat]'); if(b){ _tkC = b.dataset.tkcat; _tkN = 60; _tkPaint(); try{ $('tk2-cats').scrollIntoView({ block:'nearest' }); }catch(_){} } });
  on($('tk-more'), 'click', () => { _tkN += 120; _tkPaint(); });
  if(!_tkList.length) _tkLoad(cc, key);
}
/* The country's tasks, from its file (country-catalog.js). */
async function _tkLoad(cc, key){
  key = key || cc;
  try{
    const d = (cc && await _ccReady()) ? await window.ccLoad(cc) : null;
    const list = d ? window.ccTasks(d) : [];
    /* An answer for a country somebody has already left changes nothing -
       not the list, and not the prompts a press reads (Build 19 audit
       NEW-07: they were stored before this check). */
    if(key !== _tkCc) return;
    list.forEach(t => { _TASK_PROMPTS[t.id] = t.prompt; });
    _tkList = list; _tkAnswered = key;
    _tkPop = (d && window.ccTasksPopular) ? window.ccTasksPopular(d, list) : [];
    if(list.length && !_tkMeasured) _tkMeasure(cc, key);
    const sub = $('tk2-sub');
    /* No grand total (the owner: "don't write 5000"): the line is only for
       the things worth saying. A download that failed is NOT "no tasks for
       this country" (Build 21 audit AMV21-21): it says so and offers to try
       again, for this country, in the language on screen. A country AMV has
       no catalogue for says that, plainly (AMV21-20). */
    const why = (!d && cc && window.ccLoadFailure) ? window.ccLoadFailure(cc) : null;
    if(sub){
      sub.hidden = !!list.length;
      if(list.length) sub.innerHTML = '';
      else if(why === 'unavailable'){
        sub.innerHTML = escH(T('The tasks for this country could not load just now. This is not the same as no tasks.'))
          + ' <button type="button" class="btn bs" id="tk2-retry">' + escH(T('Try again')) + '</button>';
        on($('tk2-retry'), 'click', () => { _tkAnswered = ''; sub.textContent = T('Loading…'); _tkLoad(cc, key); });
      }
      else if(why === 'missing') sub.innerHTML = escH(T('AMV does not have a task catalogue for this country yet. You can still type any task in chat.'));
      else sub.innerHTML = escH(cc ? T('AMV has no tasks for this country yet.') : T('Choose your country to see its tasks.'));
    }
    _tkPaint();
  }catch(e){
    /* A failure for a country somebody has already left paints nothing
       (Build 21 audit AMV21-32), the same rule as the answer above. */
    if(key !== _tkCc) return;
    _tkAnswered = key; try{ _tkPaint(); }catch(_){}
    const sub = $('tk2-sub'); if(sub){ sub.hidden = false; sub.textContent = T('The tasks could not load. Check your connection and try again.'); }
  }
}
/* launchUnique (the "Only on AMV" cards' doors) left with that section, Nov 15. */
let _taskCat=null;

function _connSectionHTML(){
  try{ setTimeout(()=>_connLoad(false), 0); }catch(e){}
  return '<section class="conn-sec" id="conn-sec"'+(_connSecShown()?'':' hidden')+'>'+
    '<div class="sec-head"><h3>'+escH(T('Connected accounts'))+'</h3>'+
      '<span class="sec-sub">'+escH(T('Accounts AMV holds a key to, so Crew jobs keep running with this tab closed. Every one shows what it may do and which job used it last.'))+'</span></div>'+
    '<div id="conn-body" class="conn-body">'+_connBodyHTML()+'</div>'+
  '</section>';
}
/* EACH TOPIC IN THE ORDER PEOPLE THERE USE ITS APPS (Nov 16, the owner: "all
   backed up by research - every section, every country, every integration").

   app-reach.json (scripts/app-reach.mjs) holds, for every app on this screen,
   its Chrome UX Report bucket - how many people load its website in Chrome -
   worldwide and in each of 104 countries. Inside a topic, after what is
   connected and what can connect (13-integrations.js), apps go most-visited
   in the visitor's country first, then most-visited worldwide, then the ones
   the report does not reach. AMV's own doors (Bank account, Mail worldwide,
   Any other calendar) have no website to measure and stand right after the
   apps in the top thousand, since they reach every bank, mailbox and
   calendar. Fetched as this file arrives; the screen waits for it briefly so
   it is drawn once, in its order. */
let _appReach = null, _appReachP = null, _appReachWaited = false;
const _APP_DOORS = new Set(['mail', 'cal', 'tg', 'sms', 'canvas', 'bank', 'jobs', 'everyday', 'coverage', 'file', 'vscode']);
function _appReachLoad(){
  if(_appReachP) return _appReachP;
  _appReachP = fetch('app-reach.json').then(r => r.ok ? r.json() : null).then(d => {
    if(d && Array.isArray(d.apps) && typeof d.g === 'string' && d.g.length === d.apps.length && d.c && typeof d.c === 'object'){
      const idx = Object.create(null); d.apps.forEach((a, i) => { idx[a] = i; });
      _appReach = { idx, g: d.g, c: d.c, month: String(d.month || '') };
    }
    return _appReach;
  }).catch(() => null);
  return _appReachP;
}
function _appReachKey(a, cc){
  if(!_appReach || !a) return null;
  const i = _appReach.idx[a.name]; if(i == null) return null;
  const row = cc && typeof _appReach.c[cc] === 'string' ? _appReach.c[cc] : '';
  const here = +(row[i] || 0), world = +(_appReach.g[i] || 0);
  if(here) return here;
  if(world) return 7 + world;
  return _APP_DOORS.has(String(a.how || '').split(':')[0]) ? 1.5 : 50;
}
/* Whether people in the country use an app at all: its site among the
   country's 100,000 most visited (bucket 1-5). Null until the file is here,
   and for AMV's own doors, which have no site to measure. */
function _appUsedHere(a, cc){
  if(!_appReach || !a || !cc || typeof _appReach.c[cc] !== 'string') return null;
  if(_APP_DOORS.has(String(a.how || '').split(':')[0])) return null;
  const i = _appReach.idx[a.name]; if(i == null) return null;
  const h = +(_appReach.c[cc][i] || 0);
  return h > 0 && h <= 5;
}
try{ window._appReachKey = _appReachKey; window._appReachLoad = _appReachLoad; window._appUsedHere = _appUsedHere; }catch(e){}
try{ _appReachLoad(); }catch(e){}

/* THE COUNTRY, ON INTEGRATIONS TOO (Nov 23). The owner: "you should be able
   to change your country, just as you do it in Crew ... if I change it in
   Crew it should match Integrations". One saved country (amv_cw_country,
   _cwCountryGuess) and one picker (ccPickCountry, country-catalog.js), so
   changing it in either place changes both. */
function _intCountryBtnHTML(){
  let row = null; try{ row = _cwCountryRow(_cwCountryGuess()); }catch(e){}
  return '<button class="cj-country int-country" id="int-where" type="button" data-dact="intCountry" aria-label="' + escH(T('Change country')) + '">'
    + (row ? '<span aria-hidden="true">' + row[2] + '</span> ' + escH(T(row[1])) : escH(T('Choose your country')))
    + '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></button>';
}
function intCountry(){
  const fail = () => { try{ toast(T('The country list could not be loaded. Check your connection and try again.'), 'error', 5000); }catch(e){} };
  _ccReady().then(ok => { if(ok && window.ccPickCountry) window.ccPickCountry(() => { try{ if(S.tab === 'integrations' || S.tab === 'apps') renderIntegrationsView(); }catch(e){} }); else fail(); }).catch(fail);
}
try{ window.intCountry = intCountry; }catch(e){}
const _intHeadHTML = () => '<div class="int2-top"><h2 class="int2-h">' + escH(T('Integrations')) + '</h2>' + _intCountryBtnHTML() + '</div>';

function renderIntegrationsView(){
  const vc=$('vc'); if(!vc) return;
  if(!_appReach && !_appReachWaited){
    _appReachWaited = true;
    Promise.race([_appReachLoad(), new Promise(r => setTimeout(r, 1200))]).then(() => {
      try{ if(S.tab === 'integrations' || S.tab === 'apps') renderIntegrationsView(); }catch(e){}
    });
    /* The screen changes the moment it is pressed: its heading and a loading
       shape where the apps go, while the order (at most 1.2s) arrives - not
       the screen somebody just left, which in a slower engine (WebKit,
       nightly) stood there long enough to read as a dead button. No search
       box here: one typed into now would be replaced under the cursor. */
    vc.innerHTML = '<div class="sv fi"><div class="vi vi-conn" aria-busy="true">'
      + _intHeadHTML()
      + '<p class="vsub int2-sub">' + escH(T('Connect gives AMV a key to the account that you can take back at any time. Ask AMV starts a new chat about that service, and AMV does nothing there without asking you.')) + ' ' + escH(T('Check the address before you sign in.')) + '</p>'
      + '<div class="int-wait" role="status" aria-label="' + escH(T('Loading…')) + '">' + '<div class="skel"></div>'.repeat(6) + '</div></div></div>';
    return;
  }
  /* SEE ALL OPENS A PAGE, NOT A LONGER SCROLL.

     The first version rendered the full directory in place, under the
     connected accounts, the machine panel and the whole native catalogue - so
     pressing See all left you looking at exactly what you had been looking at,
     with more of it somewhere below. What was asked for was a page, and a page
     is a screen with one thing on it and a way back. */
  if(typeof _cdirOpenNow === 'function' && _cdirOpenNow()){
    /* The search comes with you. A topic page with no way to search from it
       meant going back to the overview first, which is two steps to do the one
       thing this screen exists for - and it is also where somebody lands after
       searching, so the box they just used would have vanished. */
    vc.innerHTML = '<div class="sv fi"><div class="vi vi-conn">'
      + ((typeof cdirSearchBarHTML === 'function') ? cdirSearchBarHTML() : '')
      + connectorDirectoryHTML() + '</div></div>';
    try{ _cdirWireFind&&_cdirWireFind(); }catch(e){}
    try{ _wireIntegrationCatalog(vc); }catch(e){}
    /* A search: the services of every country that match, below the apps. */
    const sq = (typeof window._cdirSearchQ === 'function') ? window._cdirSearchQ() : '';
    if(sq) _ccReady().then(ok => { if(ok && window.ccSearchServices) window.ccSearchServices(sq); });
    return;
  }
  vc.innerHTML=
    '<div class="sv fi"><div class="vi vi-conn">'+
      /* ONE NAME FOR ONE THING. This screen said "Integrations" while the
         Settings pane showing the same catalogue said "Connectors", so the
         product had two words for the thing somebody is looking for - which
         is how you fail to find it. Connectors, in both places.

         The copy also predated Connected accounts. "Click Connect, you
         approve in a popup, no keys to paste" was true of the old per-service
         buttons; what matters now, and what somebody deciding whether to hand
         over a mailbox actually wants to know, is that the grant is scoped,
         held by the server rather than this browser, and revocable. */
      _intHeadHTML()+
      /* Counted, not claimed: the number is the length of the list below. */
      /* ONLY WHAT IS BACKED. This said "of the apps people use most", and no
         usage data or survey stands behind that ranking - the list is curated.
         What IS measured is said instead: the sign-ins are checked against
         each provider every day (tools/connector-health.mjs, run daily by the
         connectors workflow), and every Notify me is recorded on the server
         (/waitlist, one entry per app). */
      /* Two ways in, said once (Nov 15): Connect is a key AMV holds and you can
         take back; Use is AMV's browser on the real site, where you sign in
         yourself. Nothing on this page claims more than that. */
      '<p class="vsub int2-sub">'+escH(T('Connect gives AMV a key to the account that you can take back at any time. Ask AMV starts a new chat about that service, and AMV does nothing there without asking you.'))+' '+
        /* The sites come from a source anybody can edit, and a site is where
           somebody types a password - so the one habit that protects them is
           said where they meet the sites. */
        escH(T('Check the address before you sign in.'))+'</p>'+
      /* THE SEARCH FIRST, AND OUTSIDE THE DIRECTORY.

         Asked for in that order - "it has to be search bar, then the main
         ones" - and it is also the fix for "the search bar is very laggy".
         It used to be rendered by connectorDirectoryHTML, inside the `.cdir`
         node that `_cdirPaint` replaces wholesale, so the element somebody was
         typing into was destroyed and rebuilt under them while the topic rows
         filled in. Up here it belongs to this view, and nothing the directory
         repaints can reach it. See cdirSearchBarHTML. */
      ((typeof cdirSearchBarHTML === 'function') ? cdirSearchBarHTML() : '')+
      _connSectionHTML()+
      /* THE SETUP, FOLDED AWAY UNTIL IT IS WANTED.

         The bridge card and the connector form are two of the largest blocks
         in this product and they used to open this page - above the catalogue,
         inside a section called "Email & calendar" that they have nothing to
         do with. So the first thing somebody saw when they came looking for
         what AMV connects to was a download button and a command line.

         They are not moved or reduced; they are closed. Anybody who needs them
         is looking for them, and anybody browsing is not. */
      '<details class="conn-machine"'+(_connMachineOpen?' open':'')+'>'+
        '<summary><span class="conn-machine-t">Your computer</span>'+
          '<span class="conn-machine-s">'+
            ((typeof BRIDGE!=='undefined' && BRIDGE.cloud && BRIDGE.connected)
              ? 'AMV\u2019s cloud workspace \u00b7 commands and files; connectors need your own computer'
              : (typeof BRIDGE!=='undefined' && BRIDGE.connected)
              ? 'Connected \u00b7 AMV can run connectors and work in your files'
              : 'Not connected \u00b7 required for local computer connectors')+
          '</span></summary>'+
        '<div class="conn-machine-b">'+_bridgeCardHTML()+_neverRunHTML()+_mcpCardHTML()+'</div>'+
      '</details>'+
      '<div id="int-catalog">'+_integrationsCatalogHTML()+'</div>'+
      /* NOTHING AFTER THE TOPICS. There used to be a last section called
         "Everything else, by topic" - a wall of doors into the open registry.
         Asked for: "no part should say everything else by topic, it should
         stay consistent". Every topic above now ends in its own door to the
         same registry, and the search box at the top reaches all of it. */
    '</div></div>';
  _wireIntegrationCatalog(vc);
  /* In this frame when the services are already here; otherwise as they come. */
  let drawn = false; try{ drawn = !!(window.ccFillIntegrationsNow && window.ccFillIntegrationsNow()); }catch(e){}
  if(!drawn){
    /* NOTHING ON SCREEN TURNS INTO SOMETHING ELSE (Nov 27, the owner:
       "it lags for a quick second... I don't want it to show something and
       then something else"). Opened before the country's services had
       arrived, each topic drew its apps and a count, then a moment later
       the country's services pushed in, the count jumped (47 to 221) and
       News and Jobs swapped their rows for the country's own. Now the slots
       they will fill are held by placeholders of the same size, the count
       waits, and they are filled in one draw (ccFillIntegrations clears
       the placeholders in the frame it draws). */
    const cat = document.getElementById('int-catalog');
    const free = () => { try{ if(cat){ cat.classList.remove('int-filling'); cat.querySelectorAll('.int-ph').forEach(n => n.remove()); } }catch(e){} };
    if(cat){
      cat.classList.add('int-filling');
      const ph = document.createElement('div'); ph.className = 'int-card int-ph'; ph.setAttribute('aria-hidden', 'true');
      ph.innerHTML = '<div class="int-ic"></div><div class="int-body"><div class="int-top"><span class="int-name">&nbsp;</span></div><div class="int-desc">&nbsp;</div></div><div class="int-act"><span class="btn bs">&nbsp;</span></div>';
      cat.querySelectorAll('.ss2[data-topic]').forEach(sec => {
        const t = sec.dataset.topic, list = sec.querySelector('.int-list');
        if(!list || (typeof _appOpen !== 'undefined' && _appOpen.has(t))) return;
        /* News and Jobs lead with the country's own outlets and job sites, so
           every slot there is the country's to fill. */
        if(t === 'news' || t === 'jobs') list.classList.add('int-wait-all');
        for(let i = list.querySelectorAll('.int-card').length; i < APP_ROWS_SHOWN; i++) list.appendChild(ph.cloneNode(true));
      });
    }
    /* A catalogue that cannot be fetched (offline) leaves the apps as they
       are rather than placeholders that never fill. */
    _ccReady().then(ok=>{ if(ok) return window.ccFillIntegrations(); free(); }).catch(free).then(() => setTimeout(free, 0));
  }
  try{
    const d=vc.querySelector('details.conn-machine');
    if(d) on(d,'toggle',()=>{ _connMachineOpen = !!d.open; });
  }catch(e){}
  /* Enter searches, because a search box that only responds to a button is a
     search box somebody presses Enter on and thinks is broken. Through the
     directory's own wiring, so the keystroke listener and the one that keeps
     the typed value are attached in one place rather than two. */
  try{ _cdirWireFind&&_cdirWireFind(); }catch(e){}
  try{ _killTokenAutofill&&_killTokenAutofill(); }catch(e){}
  /* Which apps this account has signed in to. Asked once per situation; the
     page repaints only if the answer changed what it shows. */
  try{ if(typeof _rmcpLoad==='function') setTimeout(()=>{ _rmcpLoad(false).then(ch=>{ if(ch) _paintIntegrations(); }); }, 0); }catch(e){}
}
window.renderIntegrationsView=renderIntegrationsView;
function _bgAddGmailCheck(){ _bgAddTask({type:'gmail_check',title:'Check Gmail inbox'}); }
function _bgAddCalendarCheck(){ _bgAddTask({type:'calendar_check',title:'Optimize my week'}); }
function _toastResultCopied(){ toast('Result copied','success'); }

window.amvOpenFile=amvOpenFile;
function _bgAddTask(task){
  const t={id:'bg'+Date.now(),status:'queued',created:Date.now(),progress:0,...task};
  _bgQueue.tasks.push(t);
  toast('Task queued - running in background','info',3000);
  _bgRunNext();
  return t;
}
function renderAutomationView(){
  const vc=$('vc'); if(!vc) return;
  const sc=s=>s==='done'?'#5bb37f':s==='running'?'#5784da':s==='failed'?'#e06464':'#cfa851';
  const si=s=>s==='done'?'✓':s==='running'?'⟳':s==='failed'?'✕':'⏳';
  const cards=['<button type="button" class="bgq-card" data-dact="_bgAddGmailCheck"><span class="bgq-ic" aria-hidden="true">📧</span><span class="bgq-t">Check Gmail</span><span class="bgq-s">Analyze unread emails</span></button>',
  '<button type="button" class="bgq-card" data-dact="_bgAddCalendarCheck"><span class="bgq-ic" aria-hidden="true">📅</span><span class="bgq-t">Plan my week</span><span class="bgq-s">Calendar optimization</span></button>',
  '<button type="button" class="bgq-card" data-dact="showCustomTask"><span class="bgq-ic" aria-hidden="true">⚡</span><span class="bgq-t">Custom Task</span><span class="bgq-s">Any AI task in background</span></button>'].join('');
  const taskList=_bgQueue.tasks.length ? _bgQueue.tasks.slice().reverse().map(function(t){
    let h='<div style="background:rgba(22,27,34,.7);border:1px solid rgba(255,255,255,.08);border-radius:var(--r-lg);padding:14px;margin-bottom:8px">';
    h+='<div style="display:flex;align-items:center;gap:8px;margin-bottom:6px">';
    h+='<span style="color:'+sc(t.status)+';font-size:var(--t-lg)">'+si(t.status)+'</span>';
    h+='<span style="font-size:var(--t-base);font-weight:600;flex:1">'+escH(t.title)+'</span>';
    h+='<span style="font-size:var(--t-2xs);color:'+sc(t.status)+';background:'+sc(t.status)+'22;border-radius:var(--r-md);padding:2px 10px;font-weight:600">'+t.status+'</span>';
    h+='</div>';
    if(t.status==='running') h+='<div style="height:4px;background:rgba(255,255,255,.1);border-radius:var(--r-2xs);margin-bottom:8px"><div style="height:100%;width:'+(t.progress||30)+'%;background:var(--blue);border-radius:var(--r-2xs);transition:width .5s"></div></div>';
    if(t.error) h+='<div style="font-size:var(--t-sm);color:var(--red-txt);padding:8px;background:rgba(248,81,73,.08);border-radius:var(--r-sm);margin-top:4px">'+escH(t.error)+'</div>';
    if(t.result){
      h+='<div style="font-size:var(--t-sm);color:var(--mu);background:rgba(0,0,0,.25);border-radius:var(--r-sm);padding:10px;margin-top:8px;max-height:180px;overflow-y:auto;white-space:pre-wrap;line-height:1.65">'+escH(t.result.slice(0,500))+(t.result.length>500?' ...(truncated)':'')+'</div>';
      h+='<div style="display:flex;gap:6px;margin-top:8px"><button class="btn bs" data-dact="_toastResultCopied">Copy result</button></div>';
    }
    h+='<div style="font-size:var(--t-2xs);color:var(--dim);margin-top:6px">'+new Date(t.created).toLocaleString()+'</div>';
    h+='</div>';
    return h;
  }).join('') : emptyState({svg:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',title:'No automations yet',sub:'Set AMV to run on a schedule - a daily news brief, a weekly report - and it works while you don\u2019t. Pick a quick automation above to start.'});
  vc.innerHTML=`<div class="sv fi"><div class="vi"><h2>Automation</h2><p class="vsub">Hand the AI a repeating job and it runs on its own in the background - checking email, summarizing, monitoring - even after you close the tab. Tap a card to queue a task; results land here when each one finishes.</p>
<div class="ss2" style="background:linear-gradient(135deg,rgba(87, 132, 218,.08),rgba(87, 132, 218,.05));border-color:rgba(88,166,255,.2)">
<h3>&#9889; Quick Automations</h3>
<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px">${cards}</div>
</div>
<div class="ss2">
<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px"><h3 style="margin:0">Task Queue</h3><button class="btn bs" data-dact="renderAutomationView">Refresh</button></div>
${taskList}
</div>
</div></div>`;
}

/* ── THE JOBS THAT ACTUALLY RUN ON THE SERVER ─────────────────────────────────

   This screen used to render one thing: a queue held in this browser. The jobs
   that run unattended on the server, and the results they produce while AMV is
   shut, were fetched into `_AUTOS` / `_AUTO_RESULTS` and then displayed
   nowhere - while the unread badge was pinned to THIS tab and the scheduling
   confirmations said the result would be waiting here. So the product counted
   results, pointed at this screen, and this screen did not have them.

   They are rendered here, where the badge already sends people. */
function _autoJobsNow(){ try{ return Array.isArray(_AUTOS) ? _AUTOS : []; }catch(e){ return []; } }
function _autoResultsNow(){ try{ return Array.isArray(_AUTO_RESULTS) ? _AUTO_RESULTS : []; }catch(e){ return []; } }

function _autoWhenLabel(it){
  if(it.done) return 'ran once' + (it.doneAt ? ' · ' + _dayLabel(it.doneAt) : '');
  const every = { hourly:'every hour', daily:'every day', weekly:'every week', once:'once',
                  '10min':'every 10 minutes' }[it.repeat] || ('every ' + (it.repeat || 'day'));
  let next = '';
  try{ if(it.next) next = new Date(it.next).toLocaleString([], {month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}); }catch(e){}
  return every + (next ? ' · next ' + next : '');
}

function _autoServerHTML(){
  const jobs = _autoJobsNow(), results = _autoResultsNow();
  /* No section at all when there is nothing. An empty "Running on the server"
     box reads as "set up and idle", which is a different state from "you have
     never scheduled anything" and would be a quiet lie about the former. */
  if(!jobs.length && !results.length){
    /* Except when the read FAILED. Then the same nothing means something
       different, and showing it silently tells somebody with jobs running that
       they have none - which is how they end up scheduling a duplicate. */
    const st = (typeof _autoLoadState === 'function') ? _autoLoadState() : { error:'' };
    if(!st.error) return '';
    return '<section class="uniq-sec asrv"><div class="sec-head"><h3>Running on the server</h3></div>'
      +'<div class="asrv-failed">AMV could not check what is scheduled ('+escH(String(st.error))+'). '
      +'Anything already running is still running - this is not a list of nothing. '
      +'<button class="btn bs" data-asrv-retry="1" style="font-size:var(--t-sm)">Try again</button></div></section>';
  }

  const jobRows = jobs.map(it=>{
    /* An investing check-in reads accounts directly. Calling that "writes a
       result" would misdescribe the one job whose provenance matters most. */
    const tag = it.kind === 'invest' ? 'Reads your accounts'
              : it.kind === 'research' ? 'Searches the web' : 'Writes a result';
    /* A recorded problem is shown as one. "It ran and could not read your bank"
       is a different thing from "it is broken", and different again from the
       silence that used to stand for both. */
    const err = it.lastError
      ? '<div class="asrv-err">Last run: '+escH(String(it.lastError))+'</div>' : '';
    /* A job the quiet-hours window pushed back. Said in its own words rather
       than through `lastError`, which this row prefixes with "Last run:" - a
       job that was held did not have a run, and calling a deferral the outcome
       of one is how a row starts lying in small ways. */
    const held = (it.heldUntil && it.heldUntil > Date.now())
      ? '<div class="asrv-held">Held until your quiet hours end</div>' : '';
    /* Running, and deliberately not emailing, because this job kept saying the
       same thing and the person accepted "only when it changes". Said out loud
       for the same reason as the line above: a job that stopped working must
       never look like a job with nothing new to report. */
    const same = it.quietSince
      ? '<div class="asrv-held">Same answer since ' + escH(_dayLabel(it.quietSince))
        + ' \u00b7 in AMV, not your inbox</div>' : '';
    /* And what it WILL need, resolved by the server for every job on this
       list. Without this, the only place a missing permission is said is
       against a run that already stopped - so somebody schedules a job at noon
       and finds out at 7pm that AMV could not finish it. */
    const willNeed = (typeof _mcWillNeed === 'function') ? _mcWillNeed(it) : '';
    const runs = +it.runs||0;
    return '<div class="asrv-job">'
      +'<div class="asrv-top">'
      +'<span class="asrv-name">'+escH(it.detail||'Scheduled job')+'</span>'
      +'<span class="asrv-tag">'+escH(tag)+'</span>'
      +'<span class="asrv-tag '+(it.active?'on':'off')+'">'+(it.active?'Active':'Paused')+'</span>'
      +'</div>'
      +'<div class="asrv-meta">'+escH(_autoWhenLabel(it))+' · run '+runs+' time'+(runs===1?'':'s')+'</div>'
      + err
      + held
      + same
      + willNeed
      +'<div class="asrv-acts">'
      +'<button class="btn bs asrv-b" data-auto-act="'+(it.active?'pause':'resume')+'" data-auto-id="'+escH(String(it.id))+'">'+(it.active?'Pause':'Resume')+'</button>'
      +'<button class="btn bs asrv-b" data-auto-act="delete" data-auto-id="'+escH(String(it.id))+'">Delete</button>'
      +'</div></div>';
  }).join('');

  const unread = results.filter(r=>!r.read).length;
  const resRows = results.slice().sort((a,b)=>(b.at||0)-(a.at||0)).slice(0,20).map(r=>{
    let when=''; try{ when=new Date(r.at).toLocaleString([], {month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}); }catch(e){}
    const body = String(r.out||'');
    return '<div class="asrv-res'+(r.read?'':' unread')+'">'
      +'<div class="asrv-top">'
      +(r.read?'':'<span class="asrv-dot" aria-label="Unread"></span>')
      +'<span class="asrv-name">'+escH(r.detail||'Scheduled job')+'</span>'
      +'<span class="asrv-when">'+escH(when)+'</span></div>'
      +'<div class="asrv-out" data-no-i18n>'
      + escH(body.slice(0,2000)) + (body.length>2000?'\n...(truncated)':'')
      +'</div>'
      /* THE TWO BUTTONS, AND WHY THEY ARE NOT ANALYTICS.

         They buy the person something. A run of "not worth it" earns an offer
         to stop emailing this job, or to pause it if it was never emailing -
         and a run of "worth it" on a job AMV has been holding back earns an
         offer to undo that. A button whose only effect is a number on somebody
         else's dashboard costs a tap and gives nothing back.

         The answer is shown, not just taken, and it can be changed: a first tap
         that cannot be corrected is a trap, and people are allowed to change
         their minds. */
      +'<div class="asrv-feel">'
      +'<span class="asrv-feel-q">Worth telling you about?</span>'
      +'<button class="btn bs asrv-feel-b'+(r.feel==='up'?' on':'')+'" data-feel="up" data-feel-id="'+escH(String(r.id||''))+'"'
      +(r.feel==='up'?' aria-pressed="true"':' aria-pressed="false"')+'>Yes</button>'
      +'<button class="btn bs asrv-feel-b'+(r.feel==='down'?' on':'')+'" data-feel="down" data-feel-id="'+escH(String(r.id||''))+'"'
      +(r.feel==='down'?' aria-pressed="true"':' aria-pressed="false"')+'>Not really</button>'
      +'</div>'
      +'</div>';
  }).join('');

  return '<section class="asrv">'
    +'<div class="sec-head asrv-head"><h3>Running on the server</h3>'
    +(unread?'<button class="btn bs asrv-b" data-auto-act="markread">Mark '+unread+' read</button>':'')
    +'</div>'
    +'<p class="vsub asrv-sub">These run whether or not AMV is open. Results appear here when each one finishes.</p>'
    +(jobRows||'<div class="asrv-none">No scheduled jobs yet.</div>')
    +(resRows?'<div class="asrv-lbl">Results</div>'+resRows:'')
    +'</section>';
}

function _wireAutoServer(root){
  /* The retry on the "could not check" state, so it is a control and not a
     sentence about one. */
  root.querySelectorAll('[data-asrv-retry]').forEach(b=>{
    b.addEventListener('click', async ()=>{
      b.disabled=true; b.textContent='Checking\u2026';
      try{ await _autoRefresh(); }catch(e){}
      try{ renderTasksView(); }catch(e){}
    });
  });
  /* One answer per result, posted where it is given. The pair shows the answer
     immediately so the tap is acknowledged before the round trip, and the whole
     view IS redrawn afterwards - an answer can earn an offer, and an offer
     somebody has to reload to find is one they never see.

     A failure says so and puts both buttons back the way they were, because a
     tap that silently did nothing is worse than one that says it could not.
     `aria-pressed` moves with the class: a screen reader announcing the old
     answer while the screen shows the new one is the same defect, for the
     person least able to check. */
  root.querySelectorAll('[data-feel]').forEach(b=>{
    b.addEventListener('click', async ()=>{
      const said = b.dataset.feel, id = b.dataset.feelId;
      if(!id) return;
      const row = b.parentNode;
      const pair = row ? [...row.querySelectorAll('[data-feel]')] : [];
      const was = pair.map(x=>({ cls:x.className, pressed:x.getAttribute('aria-pressed') }));
      pair.forEach(x=>{
        x.disabled = true;
        x.classList.toggle('on', x === b);
        x.setAttribute('aria-pressed', x === b ? 'true' : 'false');
      });
      try{
        await _autoApi('/auto/update', { action:'feel', result:id, said });
        try{ await _autoRefresh(); }catch(e){}
        try{ renderTasksView(); }catch(e){}
      }catch(e){
        pair.forEach((x,i)=>{
          x.disabled = false;
          if(was[i]){
            x.className = was[i].cls;
            if(was[i].pressed === null) x.removeAttribute('aria-pressed');
            else x.setAttribute('aria-pressed', was[i].pressed);
          }
        });
        if(typeof toast==='function')
          toast('AMV could not record that: '+((e&&e.message)||'try again'),'error',4500);
      }
    });
  });
  root.querySelectorAll('[data-auto-act]').forEach(b=>{
    b.addEventListener('click', async ()=>{
      const act=b.dataset.autoAct, id=b.dataset.autoId;
      b.disabled=true;
      try{
        if(act==='markread'){ await _autoMarkRead(); }
        else if(act==='delete'){
          /* Deleting a running job is not undoable from here, so it is asked
             about rather than done on a single tap. */
          if(!await _askDestructive('Delete this scheduled job?',
              'It stops running straight away and is not kept. You can create it again later.',
              'Delete job')){ b.disabled=false; return; }
          await _autoAction(id,'delete');
        }
        else await _autoAction(id, act);
        renderTasksView();
      }catch(e){
        b.disabled=false;
        if(typeof toast==='function') toast('Could not update that job: '+((e&&e.message)||'try again'),'error',4500);
      }
    });
  });
}

/* 8. CUSTOM TASK MODAL - dark background guaranteed */
function showCustomTask(){
  const r=$('ovr'); if(!r) return;
  const div=document.createElement('div');
  div.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,.75);display:flex;align-items:center;justify-content:center;z-index:9999;backdrop-filter:blur(8px)';
  div.innerHTML='<div style="background:var(--s1);border:1px solid var(--hair);border-radius:var(--r-3xl);padding:28px;width:100%;max-width:460px;box-shadow:0 24px 60px rgba(0,0,0,.4);position:relative">'
    +'<div style="font-size:var(--t-xl);font-weight:700;color:var(--tx);margin-bottom:4px">Custom Background Task</div>'
    +'<div style="font-size:var(--t-sm);color:var(--mu);margin-bottom:20px">Runs automatically - navigate away and it will complete</div>'
    +'<div style="display:flex;flex-direction:column;gap:14px">'
    +'<div><label style="font-size:var(--t-xs);font-weight:600;color:var(--mu);text-transform:uppercase;letter-spacing:.05em;display:block;margin-bottom:6px">Task Name</label><input type="text" id="ct-name" placeholder="e.g. Research competitors" style="width:100%;padding:10px 12px;background:var(--s2);border:1px solid var(--hair);border-radius:var(--r-md);color:var(--tx);font-size:var(--t-base);outline:none;box-sizing:border-box"></div>'
    +'<div><label style="font-size:var(--t-xs);font-weight:600;color:var(--mu);text-transform:uppercase;letter-spacing:.05em;display:block;margin-bottom:6px">Instructions</label><textarea id="ct-prompt" rows="4" placeholder="What do you want AMV to do?" style="width:100%;padding:10px 12px;background:var(--s2);border:1px solid var(--hair);border-radius:var(--r-md);color:var(--tx);font-size:var(--t-base);outline:none;resize:vertical;box-sizing:border-box;font-family:inherit"></textarea></div>'
    +'<button id="ct-go" style="width:100%;padding:13px;background:var(--accent);border:none;border-radius:var(--r-lg);color:var(--on-accent);font-size:var(--t-md);font-weight:700;cursor:pointer;font-family:inherit">&#9889; Run in Background</button>'
    +'</div></div>';
  r.innerHTML=''; r.appendChild(div);
  div.addEventListener('click',e=>{if(e.target===div)r.innerHTML='';});
  document.getElementById('ct-go').addEventListener('click',()=>{
    const name=document.getElementById('ct-name')&&document.getElementById('ct-name').value.trim()||'Custom Task';
    const prompt=document.getElementById('ct-prompt')&&document.getElementById('ct-prompt').value.trim();
    if(!prompt){toast('Enter task instructions','error');return;}
    r.innerHTML='';
    _bgAddTask({type:'ai_task',title:name,prompt});
    setTab('automation');
  });
}
try{ window._bgAddGmailCheck=_bgAddGmailCheck; window._bgAddCalendarCheck=_bgAddCalendarCheck; window._toastResultCopied=_toastResultCopied; }catch(e){}

/* Here once: the page's loader reads this before fetching again. */
try{ window._intViewHere = true; }catch(e){}
