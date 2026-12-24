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
    const t = _tkList.find(x => x.id === key); let cc = t && t.cc; if(!cc){ try{ cc = _cwCountryGuess(); }catch(e){ cc = ''; } }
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
   a press away. What the person has set running is on Crew, and nowhere else. */
let _tkQ = '', _tkC = 'all', _tkN = 60, _tkList = [], _tkCc = '';
function _tkCatOf(t){ try{ return _cjCat({ ccKind: t.kind }); }catch(e){ return 'Home & life'; } }
function _tkRow(t){
  /* The task and nothing else (Nov 28): no company's letter, no site under it - and no picture
     beside it either (Dec 22, "minimalistic, professional"). */
  return `<button class="tk-row tk2-row" data-cc="${escH(t.kind)}" data-dact="launchTask" data-darg="${escH(t.id)}"><span class="tk-body"><span class="tk-t" data-no-i18n>${escH(t.title)}</span></span><span class="tk-arrow" aria-hidden="true">→</span></button>`;
}
/* Which country's list has been answered (even with nothing), so the body
   says Loading only while it is - in the list's own place, where the rows
   will land, not as a header line that vanishes and moves the page up. */
let _tkAnswered = '';
/* What a search or a category holds; null for everything, which is drawn in sections. */
function _tkRows(){
  const words = _tkQ.toLowerCase().split(/\s+/).filter(Boolean);
  if(!words.length && _tkC === 'all') return null;
  const hit = (t) => words.every(w => (t._h || (t._h = (t.title + ' ' + T(_tkCatOf(t))).toLowerCase())).indexOf(w) >= 0);
  return (_tkC === 'popular' ? (_tkPop.length ? _tkPop : _tkList.slice(0, TK_POPULAR_N)) : _tkUniversalFirst(_tkList)).filter(t => (_tkC === 'all' || _tkC === 'popular' || _tkCatOf(t) === _tkC) && hit(t));
}
function _tkListHTML(){
  if(!_tkList.length) return (_tkCc && _tkAnswered !== _tkCc) ? _waitRows(6) : '';
  /* A search or a category: one list, the first rows and Show more. */
  const rows = _tkRows();
  if(rows){
    if(!rows.length) return `<div class="cj-empty">${escH(T('No ready-made task for that. Ask AMV in your own words instead.'))} <button class="cj-link" id="tk-none-go">${escH(T('Ask in chat'))} →</button></div>`;
    return `<div class="tk2-list">${rows.slice(0, _tkN).map(_tkRow).join('')}</div>`
      + (rows.length > _tkN ? `<div class="cj-more-w"><button class="btn bs" id="tk-more">${escH(T('Show more'))} <span class="cj-n">${(rows.length - _tkN).toLocaleString(_loc())}</span></button></div>` : '');
  }
  /* Everything: under each category, the first few and See all - the
     universal tasks first, the ones that name the country after them
     (_tkUniversalFirst). */
  const by = {}; _tkUniversalFirst(_tkList).forEach(t => { const c = _tkCatOf(t); (by[c] = by[c] || []).push(t); });
  return _tkCats().filter(c => by[c]).map(c => `<section class="tk2-cat">
      <div class="tk2-cat-h"><h2>${escH(T(c))}</h2><span>${escH(T('{0} examples').replace('{0}', by[c].length.toLocaleString(_loc())))}</span></div>
      <div class="tk2-list">${by[c].filter(t => !_tkNamesCountry(t)).slice(0, 6).map(_tkRow).join('')}</div>
      ${by[c].length > by[c].filter(t => !_tkNamesCountry(t)).slice(0, 6).length ? `<button class="cj-link tk2-all" data-tkcat="${escH(c)}" aria-label="${escH(_seeAllLabel(false, by[c].length.toLocaleString(_loc()), c))}">${escH(T('See all {0}').replace('{0}', by[c].length.toLocaleString(_loc())))}</button>` : ''}
    </section>`).join('');
}
/* TASKS ARE UNIVERSAL FIRST (owner, Dec 13): money, travel and the rest as
   anyone anywhere asks them; a task that names the country ("See a doctor in
   the United States") comes after them in its section, so it shows only
   when See all is pressed and the list scrolled. Its order is otherwise
   kept (docs/RESEARCH.md). */
const _tkNamesCountry = (t) => !!t.local;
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
  _tkWire();
}
/* The list's own two buttons, the same whether the screen was opened on it or drew it again. */
function _tkWire(){
  on($('tk-more'), 'click', function(){
    const rows = _tkRows() || [], from = _tkN; _tkN += 120;
    if(!_moreRows(document.querySelector('#tk2-body .tk2-list'), (rows[from - 1] || {}).id, this, rows.slice(from, _tkN).map(_tkRow).join(''), rows.length - _tkN)) _tkPaint();
  });
  on($('tk-none-go'), 'click', () => { const v = _tkQ; setTab('chat'); setTimeout(() => { const ta = $('mta'); if(ta){ ta.value = v; fitChatComposer(ta); ta.focus(); } }, 150); });
}
function renderTasksView(){
  const vc=$('vc'); if(!vc) return;
  /* THE SAME LIST FOR EVERYONE (owner, Dec 15, queue 36): no country to
     choose; the general tasks first, the same tasks in particular countries
     further down each section (ccWorldTasks, country-catalog.js). Kept per
     language: the titles are in one. */
  let lang = ''; try{ lang = typeof _lang === 'function' ? _lang() : ''; }catch(e){}
  const key = 'world|' + lang;
  if(key !== _tkCc){ _tkList = []; _tkPop = []; _tkCc = key; _tkAnswered = '';
    try{ if(window.ccWorldTasks) _tkTake(window.ccWorldTasks(), key); }catch(e){ console.warn('[AMV] tasks could not be built', e); } }
  const head = T('Tasks');
  vc.innerHTML = `<div class="sv fi"><div class="cj tk2">
    <div class="tk2-top">
      <div class="tk2-h"><h1>${escH(head)}</h1>
        <p class="tk2-sub" id="tk2-sub" hidden></p>
        <p class="tk2-go">${escH(T('Examples to start from - AMV can do far more than what is listed here. Ask for anything in chat.'))} ${escH(T('Pick one to open it in chat, ready for you to send.'))}</p></div>
    </div>
    <div class="cj-find"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
      <input id="tk-find" type="search" autocomplete="off" value="${escH(_tkQ)}" placeholder="${escH(T('Search tasks'))}" aria-label="${escH(T('Search tasks'))}"></div>
    <div class="cj-cats" id="tk2-cats" data-hscroll role="group" aria-label="${escH(T('Categories'))}">${_tkChipsHTML()}</div>
    <div id="tk2-body">${_tkListHTML()}</div>
  </div></div>`;
  let t = 0;
  /* The matching tasks under the box as you type; picking one starts it. */
  /* Kept while the list is the same list - see _cjWire in crew-view.js. */
  let taSrc = null, taItems = [];
  amvTypeahead($('tk-find'), { items: () => { if(_tkList !== taSrc){ taSrc = _tkList; taItems = _tkList.map(x => ({ label: x.title, sub: T(_tkCatOf(x)), id: x.id })); } return taItems; },
    onPick: (it) => launchTask(it.id) });
  on($('tk-find'), 'input', function(){ const v = this.value; clearTimeout(t); t = setTimeout(() => { _tkQ = v.trim(); _tkN = 60; _tkPaint(); }, 120); });
  on($('tk2-cats'), 'click', (e) => { const b = e.target.closest && e.target.closest('[data-tkcat]'); if(b){ _tkC = b.dataset.tkcat; _tkN = 60; _tkPaint(); } });
  on($('tk2-body'), 'click', (e) => { const b = e.target.closest && e.target.closest('.tk2-all[data-tkcat]'); if(b){ _tkC = b.dataset.tkcat; _tkN = 60; _tkPaint(); try{ $('tk2-cats').scrollIntoView({ block:'nearest' }); }catch(_){} } });
  _tkWire();
  if(!_tkList.length) _tkLoad(key);
}
/* The tasks, once the catalogue's code is here (country-catalog.js). */
function _tkTake(w, key){
  const list = w.general.concat(w.local);
  list.forEach(t => { _TASK_PROMPTS[t.id] = t.prompt; });
  _tkList = list; _tkPop = w.popular; _tkAnswered = key;
}
async function _tkLoad(key){
  let ok = false;
  try{
    ok = await _ccReady() && !!window.ccWorldTasks;
    if(ok && key === _tkCc) _tkTake(window.ccWorldTasks(), key);
  }catch(e){ ok = false; console.error('[AMV] tasks could not be built', e); }
  if(key !== _tkCc) return;
  /* Not fetched, or fetched and broken: either way the page says so. It used to say nothing in the
     second case and stood empty (Dec 22). */
  if(!ok){
    _tkAnswered = key;
    const sub = $('tk2-sub');
    if(sub){ sub.hidden = false; sub.innerHTML = escH(T('The tasks could not load just now.')) + ' <button type="button" class="btn bs" id="tk2-retry">' + escH(T('Try again')) + '</button>';
      on($('tk2-retry'), 'click', () => { _tkCc = ''; renderTasksView(); }); }
  }
  _tkPaint();
}
/* launchUnique (the "Only on AMV" cards' doors) left with that section, Nov 15. */
let _taskCat=null;

/* ══ CONNECTIONS (owner, Dec 22 and 23, queue 43 and 61) ════════════════════

   "It's like email, money, home, housing, these categories, and then the boxes below. You only
   see the main ones, and then you press see more." And See more is a page of its own: "I get a new
   tab, then I just keep on scrolling and I see various different jobs, kind of all together, not, no
   titles, none of that, and then I go out of that, and then I scroll down to, for example, money,
   then I press see more." Where a service is from stands in brackets behind its name.

   TWO KINDS OF SERVICE STAND IN IT, and a box says which it is.
     - Those AMV signs in to directly: its own connections (what the server says is set up,
       _CONN_OFFER) and every service on the public register that lets an app sign somebody in
       (connections.json).
     - Those people in each country use that have no such door (connections-more.json): their own
       site opens in AMV's browser on the person's own computer, they sign in there themselves, and
       AMV works in that window. They carry the small screen, and never say Connected: AMV cannot
       see whether somebody signed in.
   Every one was opened in a real browser and its sign-in found. Nothing else is listed. The search
   looks through all of it. How the list and its order are made: scripts/connections.mjs,
   docs/CONNECTIONS.md, docs/RESEARCH.md. */
const CONN_STEP = 60;
const _clFirst = () => window.innerWidth <= 760 ? 8 : 12;
/* The one of AMV's own that is used in one country. */
const CONN_AT = { 'r:zomato': 'IN' };
let _clOwn = {}, _clList = [], _clMore = [], _clHere = false, _clP = null, _clWait = 0, _clEye = null;
const _clFile = (f) => fetch(f).then(r => { if(!r.ok) throw new Error(f + ' answered ' + r.status); return r.json(); });
function _clLoad(){
  if(_clP) return _clP;
  /* Without the countries' own the page still has everything that signs in directly; they are asked
     for again the next time it is opened. */
  const more = _clFile('connections-more.json').catch(e => { try{ console.warn('[AMV] the countries\u2019 services could not be read', e); }catch(_){} return null; });
  _clP = Promise.all([_clFile('connections.json'), more]).then(([d, m]) => {
    if(!d || !d.own || typeof d.own !== 'object' || !Array.isArray(d.list)) throw new Error('connections.json is not the list');
    const taken = new Set(Object.values(d.own)), ranked = Number.isInteger(d.ranked) ? d.ranked : 1e6; let p = 0;
    _clList = d.list.filter(x => Array.isArray(x) && /^x-[a-z0-9-]{3,36}$/.test(x[0]) && x[1] && /^[a-z0-9.-]+\.[a-z0-9-]{2,}$/.test(x[2])).map(x => {
      while(taken.has(p)) p++;
      const cc = /^[A-Z]{2}$/.test(x[4]) ? x[4] : '';
      return { id: x[0], name: String(x[1]).slice(0, 60), sub: '', site: x[2], at: String(x[3] || x[2]), listed: true, t: String(x[5] || 'more'), also: [], g: cc || (p < ranked ? '' : '-'), p: p++ }; });
    _clOwn = d.own; _clMore = m && Array.isArray(m.list) ? m.list.filter(_clSound) : []; _clWebs = null;
    if(!_clMore.length) _clP = null;
    return (_clHere = true);
  }).catch(e => { _clP = null; try{ console.warn('[AMV] the list of services could not be read', e); }catch(_){} return false; });
  return _clP;
}
const _clFold = (x) => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const _clMine = () => { try{ return _cwCountryGuess() || ''; }catch(e){ return ''; } };

/* A COUNTRY'S OWN, as connections-more.json holds it: [name, category, the country it is from ('' for
   one used all over the world), site, address, 1 when it answers only people, its name in its own
   letters, the other countries]. In an address "@" stands for the site, and none at all is its front
   page. The other countries are a line of them for a service with one address, or each one's own
   address for a brand that has several: decathlon.es, decathlon.fr. */
const _clHost = /^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/;
const _clSound = (x) => Array.isArray(x) && !!x[0] && _clHost.test(x[3]) && !/[\s"'<>\\]/.test(x[4] || '');
const _clUrl = (site, at) => 'https://' + (at ? String(at).replace('@', site) : site + '/');
/* One of them as somebody in `cc` has it: the address there when the brand has one, else where it is from. */
function _clWeb(i, cc, id){
  const [name, t, home, site, at, wall, own, more] = _clMore[i], each = more && typeof more === 'object' ? more : null;
  const part = each && each[cc] ? [].concat(each[cc]) : null, from = each ? Object.keys(each).find(c => [].concat(each[c])[0] === site) : '';
  const used = each ? Object.keys(each) : String(more || '').split(' ').filter(Boolean), g = part ? cc : from || home || '';
  return { id: id || 'w:' + site, name: String(name).slice(0, 60), own: own ? String(own).slice(0, 60) : '', sub: '', web: true, wall: !!wall,
           site: part ? part[0] : site, at: part ? _clUrl(part[0], part[1]) : _clUrl(site, at),
           p: 2e6 + i, t: String(t || 'more'), g, mine: !!cc && (g === cc || used.indexOf(cc) >= 0), used, also: own ? [String(own)] : [] };
}
let _clWebs = null, _clWebsFor = '';
/* Not without a server: the browser would open, and nothing could be asked of AMV in it. */
function _clWebRows(){
  if(!(window.AMV_API && AMV_API.live)) return [];
  const cc = _clMine();
  if(!_clWebs || _clWebsFor !== cc){ _clWebs = _clMore.map((x, i) => _clWeb(i, cc)); _clWebsFor = cc; }
  return _clWebs;
}
/* Everything that can be connected here. A row is { id, name, sub, site, at, p, t, g }: `p` its place
   by how much the world uses it, `t` its category (13c-app-catalog.js), `g` the country it is
   for - '' for what the world uses, '-' for one of every country's that is not in the report. */
function _clRows(){
  const words = new Map(); _appCats().forEach(c => c.apps.forEach(a => { const id = _appRegId(a); if(!words.has(id)) words.set(id, []); words.get(id).push(Object.assign({ t: c.id }, a)); }));
  const own = (_CONN_OFFER || []).map(f => { const w = words.get(f.id) || [], w0 = w.find(a => a.name === f.product) || w[0], p = _clOwn[f.id];
    return { id: f.id, name: f.product, sub: (w0 && w0.desc) || '', site: '', at: f.consent || '', offer: f, p: Number.isInteger(p) ? p : 1e6, t: (w0 && w0.t) || 'more', g: CONN_AT[f.id] || '',
             also: (f.aliases || []).concat(w.map(a => a.name)) }; });
  /* AMV's own two ways in: a mailbox with an app password, one box each, under the country it is
     used in; and a bank. A mailbox the list has no place for is one AMV is not connecting now. */
  if(_CONN_OWN.indexOf('mail') >= 0) _appCats().forEach(c => c.apps.forEach(a => { const p = _clOwn[a.how];
    if(/^mail:/.test(a.how || '') && Number.isInteger(p)) own.push({ id: a.how, name: a.name, sub: a.desc || 'With an app password', site: '', at: '', p, t: c.id, g: AMV_MAIL_CC[a.how.slice(5)] || '', also: [], way: 'mail' }); }));
  if(_CONN_OWN.indexOf('bank') >= 0) own.push({ id: 'bank', name: T('Your bank'), sub: 'Balances and payments.', site: '', at: '', p: -1, t: 'money', g: '', also: ['bank account'], way: 'bank' });
  return own.concat(_CONN_LISTED ? _clList : [], _clWebRows());
}
/* THE ORDER, ON THE PAGE AND IN THE FIRST DOZEN ALIKE: what the world uses and signs in directly, the
   visitor's country's own that does, then what the world uses and the visitor's country that open on
   their computer - and then every other country's, mixed (the file is written in that order), so
   nobody scrolls through one country before meeting the next. */
const _clTurn = (r, cc) => r.web ? (!r.g ? 2 : r.mine ? 3 : 5) : !r.g ? 0 : r.g === cc ? 1 : r.g === '-' ? 6 : 4;
/* The categories that have something in them, in the order the catalogue is written (mail first). */
function _clTopics(only){
  const cc = _clMine(), by = {};
  _clRows().forEach(r => { if(!only || r.t === only) (by[r.t] = by[r.t] || []).push([_clTurn(r, cc), r]); });
  return _appCats().map(c => [c.id, _clTitle(c)]).concat([['more', T('More services')]]).filter(([id]) => by[id])
    .map(([id, name]) => ({ id, name, rows: by[id].sort((a, b) => a[0] - b[0] || a[1].p - b[1].p).map(x => x[1]) }));
}
const _clTitle = (c) => T(String(c.t).replace(/&amp;/g, '&'));
/* `w:zara.com@ES` is one of them as another country has it (_clFind). */
function _clById(id){
  const m = /^(w:([^@]+))@([A-Z]{2})$/.exec(id || ''), i = m ? _clMore.findIndex(x => x[3] === m[2]) : -1;
  return i >= 0 ? _clWeb(i, m[3], id) : _clRows().find(r => r.id === id) || null;
}
/* A country's name, in the language of the page and as short as people write it: "US", "Spain". */
let _clNames = null, _clNamesIn = '';
function _clCountry(cc){
  const l = _loc();
  if(!_clNames || _clNamesIn !== l){ _clNamesIn = l; try{ _clNames = new Intl.DisplayNames([l], { type: 'region', style: 'short' }); }catch(e){ _clNames = { of: (x) => x }; } }
  try{ return _clNames.of(cc) || cc; }catch(e){ return cc; }
}
/* The country somebody typed, whole or from its first four letters on when only one starts so; in
   the page's language or in English. */
function _clCountryNamed(w){
  if(w.length < 2) return '';
  const all = new Set(); _clMore.forEach(x => { if(x[2]) all.add(x[2]); }); _clList.forEach(r => { if(/^[A-Z]{2}$/.test(r.g)) all.add(r.g); });
  let en = null; try{ en = new Intl.DisplayNames(['en'], { type: 'region' }); }catch(e){ return ''; }
  let long = en; try{ long = new Intl.DisplayNames([_loc()], { type: 'region' }); }catch(e){ long = en; }
  const said = [...all].map(cc => [cc, [_clCountry(cc), long.of(cc), en.of(cc)].map(_clFold)]);
  const whole = said.find(([, n]) => n.indexOf(w) >= 0); if(whole) return whole[0];
  const near = w.length > 3 ? said.filter(([, n]) => n.some(x => !x.indexOf(w))) : []; return near.length === 1 ? near[0][0] : '';
}
/* What was typed, against the name, the other names people call it (Hotmail finds Outlook), its name
   in its own letters and the web address; without case or accents, the closest first, then by how
   much it is used. The exact name stands before the exact address: Dropbox Sign is at dropbox.com
   too. The name of a country finds what people there use, after everything called that. */
function _clFind(q){
  const w = _clFold(q); if(!w) return [];
  const host = w.replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/.*$/, '');
  const near = (r) => {
    const m = (r.f || (r.f = [r.name].concat(r.also).map(_clFold))).map(n => n === w ? 0 : !n.indexOf(w) ? 2 : (' ' + n).indexOf(' ' + w) >= 0 ? 3 : n.indexOf(w) >= 0 ? 4 : 9);
    const s = r.site && (r.site === host || r.site.split('.')[0] === w) ? 1 : r.site && host.length > 2 && r.site.indexOf(host) >= 0 ? 5 : 9;
    return Math.min(s, ...m);
  };
  const all = _clRows(), hit = all.map(r => [near(r), r]).filter(x => x[0] < 9).sort((a, b) => a[0] - b[0] || a[1].p - b[1].p).map(x => x[1]);
  const cc = _clCountryNamed(w); if(!cc) return hit;
  const have = new Set(hit.map(r => r.id)), mine = _clMine();
  return hit.concat(all.filter(r => !have.has(r.id) && (r.web ? r.g === cc || r.used.indexOf(cc) >= 0 : r.g === cc)).sort((a, b) => a.p - b.p)
    .map(r => r.web && r.g !== cc && cc !== mine ? _clWeb(r.p - 2e6, cc, r.id + '@' + cc) : r));
}
/* Connected already, for what this card is about - a Google sign-in that reads the calendar is
   not a connected Gmail (B23-19); 'off' when it was connected and stopped working; 'open' for a
   site that AMV opened in the browser running on this computer now. */
const _clWent = new Map();
function _clState(r){
  if(r.web){ try{ const b = MCP.live[MCP_BROWSER.id]; return b && !b.error && bridgeLocal() && b.session === BRIDGE.token && _clWent.get(r.site) === BRIDGE.token ? 'open' : ''; }catch(e){ return ''; } }
  const slug = r.listed ? r.id : /^r:/.test(r.id) ? r.id.slice(2) : '';
  if(slug){ const st = _rmcpStateOf(slug); return !st || !st.connected ? '' : st.broken ? 'off' : 'on'; }
  if(r.way === 'mail'){ const m = _mailConnectedAccount(); return m && 'mail:' + m.provider === r.id ? 'on' : ''; }
  if(r.way === 'bank'){ try{ return AMVFinance.linked() ? 'on' : ''; }catch(e){ return ''; } }
  return _connHasProvider(r.offer.provider, (r.offer.grants || [])[0]) ? 'on' : '';
}
const _clTick = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>';
const _clScreen = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/></svg>';
const _clSay = (st) => st === 'open' ? 'Open again' : st ? 'Reconnect' : 'Connect';
const _clSayOf = (st) => st === 'open' ? 'Open {0} again' : st ? 'Reconnect {0}' : 'Connect {0}';
/* Its name in its own letters, for a page in a language that is written in them: カーセンサー to
   somebody reading Japanese, Carsensor to everybody else. */
function _clNamed(r){
  if(!r.own) return r.name;
  const l = _loc().slice(0, 2), o = r.own, kana = /[\u3040-\u30ff]/.test(o), han = /[\u3400-\u9fff]/.test(o);
  const reads = { ja: r.g === 'JP' && (kana || han), zh: han && !kana && /^(CN|TW|HK|SG|MY)$/.test(r.g), ko: /[\uac00-\ud7af]/.test(o), ru: /[\u0400-\u04ff]/.test(o), ar: /[\u0600-\u06ff]/.test(o),
    ur: r.g === 'PK', hi: /[\u0900-\u097f]/.test(o), bn: /[\u0980-\u09ff]/.test(o), ta: /[\u0b80-\u0bff]/.test(o) };
  return reads[l] ? o : r.name;
}
/* A mark, the name with where it is from behind it, one line, and one thing to press. The line says
   what it is; where AMV has no words for it, its web address, which is also what somebody should
   check - with the small screen before it when that opens on their own computer. */
function _clRowHTML(r){
  const st = _clState(r), going = _clGoing === r.id, name = _clNamed(r), from = r.g && r.g !== '-' ? _clCountry(r.g) : '', on = T('Opens on your computer');
  return '<div class="cnl-row" data-conn="' + escH(r.id) + '">' + _appMarkHTML(r.name) +
    '<div class="cnl-txt"><div class="cnl-name" data-no-i18n><bdi>' + escH(name) + '</bdi>' + (from ? ' <span class="cnl-cc">(<bdi>' + escH(from) + '</bdi>)</span>' : '') + '</div>' +
      (st === 'open' ? '<div class="cnl-sub">' + escH(T('Opened on your computer')) + '</div>'
        : r.sub ? '<div class="cnl-sub">' + escH(T(r.sub).replace(/[\s.。।۔]+$/, '')) + '</div>'
        : '<div class="cnl-sub cnl-site" data-no-i18n>' + (r.web ? '<span class="cnl-pc" role="img" aria-label="' + escH(on) + '" title="' + escH(on) + '">' + _clScreen + '</span>' : '') + '<bdi>' + escH(r.site || r.at) + '</bdi></div>') + '</div>' +
    (st === 'on' ? '<span class="cnl-on">' + _clTick + escH(T('Connected')) + '</span>'
      : '<button class="cnl-go" type="button" data-dact="connGo" data-darg="' + escH(r.id) + '"' + (going ? ' disabled aria-busy="true"' : '') + ' aria-label="' + escH(_tf(_clSayOf(st), name)) + '">' + escH(T(going ? 'Opening…' : _clSay(st))) + '</button>') + '</div>';
}
/* ONE LONG LIST: a category's own page, and what a search found. Sixty, and sixty more a little
   before the end of them is reached; the button stands there for a keyboard, and for a browser
   that cannot watch. */
let _clN = 0, _clLongRows = [];
function _clLong(rows){
  _clLongRows = rows; _clN = Math.max(CONN_STEP, _clN);
  return '<div class="cnl">' + rows.slice(0, _clN).map(_clRowHTML).join('') + '</div>' +
    (rows.length > _clN ? '<div class="cnl-more"><button class="btn bs" type="button" data-dact="connNext">' + escH(T('See more')) + '</button></div>' : '');
}
function connNext(){
  const box = $('int-catalog'), list = box && box.querySelector('.cnl'), b = box && box.querySelector('[data-dact="connNext"]'); if(!list || !b) return;
  const from = _clN; _clN += CONN_STEP;
  _moreRows(list, null, b, _clLongRows.slice(from, _clN).map(_clRowHTML).join(''), _clLongRows.length - _clN);
  _clWatch();
}
/* Nearing the end on the way down opens a little more. On the way up it does not: boxes added above
   what somebody is reading would push it away from under their eyes. */
function _clWatch(){
  if(_clEye){ _clEye.disconnect(); _clEye = null; }
  const b = document.querySelector('#int-catalog [data-dact="connNext"]'); if(!b || typeof IntersectionObserver !== 'function') return;
  _clEye = new IntersectionObserver((es) => es.forEach(e => { if(e.isIntersecting && e.target.isConnected && e.boundingClientRect.top > (e.rootBounds ? e.rootBounds.top : 0) + 160) connNext(); }), { root: _appScroller(b), rootMargin: '0px 0px 700px 0px' });
  _clEye.observe(b);
}
/* What stands under the search box: what was typed, or this category whole, or every category with
   its first dozen and See more. `t` is the category whose page this is. */
function _connListHTML(t){
  const q = _intQ.trim();
  if(q){
    const all = _clFind(q), here = t ? all.filter(r => r.t === t.id) : all, rows = here.length ? here : all;
    if(!rows.length) return '<div class="cnl-none" role="status"><p>' + escH(_tf('Nothing called “{0}” can be connected yet.', q)) + '</p><button class="btn bs" type="button" data-dact="intClearSearch">' + escH(T('Clear search')) + '</button></div>';
    return (here.length ? '<p class="sr-only" role="status">' + escH(_tf('{0} found', rows.length.toLocaleString(_loc()))) + '</p>'
      : '<p class="cnl-else" role="status">' + escH(_tf('Nothing called “{0}” is in {1}. This is what the other categories have.', q, t.name)) + '</p>') + _clLong(rows);
  }
  if(t) return _clLong(t.rows);
  const topics = _clTopics(), first = _clFirst();
  if(!topics.length) return '<div class="cnl-none" role="status"><p>' + escH(T('Connecting accounts is not switched on here yet.')) + '</p></div>';
  return topics.map(t => '<section class="cnl-sec" data-topic="' + escH(t.id) + '"><h3 class="cnl-h">' + escH(t.name) + '</h3><div class="cnl">' + t.rows.slice(0, first).map(_clRowHTML).join('') + '</div>' +
    (t.rows.length > first ? '<div class="cnl-more"><button class="btn bs" type="button" data-dact="connMore" data-darg="' + escH(t.id) + '" aria-label="' + escH(_tf('See more in {0}', t.name)) + '">' + escH(T('See more')) + '</button></div>' : '') + '</section>').join('');
}

/* SEE MORE OPENS THAT CATEGORY ON A PAGE OF ITS OWN, and Back - the page's and the browser's - comes
   back to the very spot: the button that was pressed, where it stood. S.connPage is the page
   somebody is on, `?in=` says it in the address, and setTab writes both (03-sessions.js). */
let _clPressed = '';
function connMore(id){ _clPressed = String(id || ''); _connTo = _clPressed; setTab('integrations'); }
function connBack(){
  const was = _NAV.stack[_NAV.stack.length - 1];
  if(was && was.tab === 'integrations' && !was.pane && navBack()) return;
  _connTo = ''; setTab('integrations');
}
/* WHERE SOMEBODY WAS on each of these pages: what was typed, how many boxes were drawn, and which
   one stood at the top of the window. The box rather than a number of pixels: one far away has no
   height of its own until it is near (content-visibility), so the number lands somewhere else.
   setTab asks for it before a page is left, and a sign-in at a service takes it along. */
const _clWas = new Map();
function _clPlace(){
  const vi = document.querySelector('#vc .vi-conn[data-page]'); if(!vi) return null;
  const sc = _appScroller(vi), y = Math.round(sc.scrollTop), edge = Math.max(0, sc.getBoundingClientRect().top) + 8;
  const at = y > 0 ? [...vi.querySelectorAll('.cnl-row')].find(e => e.getBoundingClientRect().bottom > edge) : null;
  return { page: vi.dataset.page, q: _intQ, n: _clN, y, a: at ? at.dataset.conn : '', d: at ? Math.round(at.getBoundingClientRect().top) : 0, b: vi.dataset.page ? '' : _clPressed };
}
function _clKeep(){ const p = _clPlace(); if(p) _clWas.set(p.page, p); }
const _clAt = (root, name, id) => id ? [...root.querySelectorAll('[' + name + ']')].find(e => e.getAttribute(name) === id) : null;
function _clPut(vi, was){
  const sc = _appScroller(vi); try{ _vcForgetScroll(); }catch(e){}
  if(!was || !(was.y > 0)) sc.scrollTop = 0;
  else {
    /* A box gets its own height only as it comes near, and pushes the ones under it: put right in
       every frame until it stands still - never against somebody who has begun to move the page. */
    let left = 24, still = 0, theirs = false; const moved = () => { theirs = true; }, ways = ['wheel', 'touchstart', 'pointerdown', 'keydown'];
    const to = () => {
      const e = _clAt(vi, 'data-conn', was.a), off = theirs || !vi.isConnected ? 0 : e ? e.getBoundingClientRect().top - was.d : was.y - sc.scrollTop;
      if(Math.abs(off) >= 1){ sc.scrollTop += off; still = 0; } else still++;
      if(!theirs && vi.isConnected && still < 4 && left-- > 0) requestAnimationFrame(to); else ways.forEach(w => window.removeEventListener(w, moved, true));
    };
    ways.forEach(w => window.addEventListener(w, moved, { capture: true, passive: true })); to();
  }
  const b = was && was.b && [...vi.querySelectorAll('[data-dact="connMore"]')].find(e => e.dataset.darg === was.b); if(b) b.focus({ preventScroll: true });
}
/* CONNECT GOES TO THE SERVICE. Its own page says what AMV asks for and asks for the yes, so
   nothing of AMV's stands in between - except for a service AMV has never used itself, where one
   short window says whose it is and where the sign-in is before anything opens. The button that
   was pressed says so while it opens, and a second press starts nothing (A034). */
let _clGoing = '', _clAsking = false, _clFree = null;
/* The button as it stands on the page now: the list may have been drawn again since the press. */
function _clMark(id, on){
  const row = _clAt(document, 'data-conn', id), b = row && row.querySelector('.cnl-go'), r = b && _clById(id); if(!r) return;
  b.disabled = on; b.textContent = T(on ? 'Opening…' : _clSay(_clState(r))); if(on) b.setAttribute('aria-busy', 'true'); else b.removeAttribute('aria-busy');
}
async function connGo(id, now){
  const r = _clById(id); if(!r) return;
  if(_intNeedsAccount(r.name)) return;
  if(r.web) return _connWebPick(now === true ? Object.assign({}, r, { go: true }) : r);
  if(r.way === 'mail') return openMailConnect(id.slice(5));
  if(r.way === 'bank') return openBankLink();
  if(r.listed) return _connScopePick({ name: r.name, scopes: [] }, { product: r.name, consent: r.at, site: r.site, listed: true }, () => rmcpConnect(r.id, true));
  /* The same one pressed again starts nothing; another one, once the first has its answer, is a
     change of mind and goes instead. */
  if(_clAsking || _clGoing === id) return;
  if(_clFree) _clFree();
  _clGoing = id; _clAsking = true; _clMark(id, true);
  let leaving = false; const free = _clFree = () => { if(_clGoing !== id) return; _clGoing = ''; _clFree = null; _clMark(id, false); };
  try{ leaving = (/^r:/.test(id) ? await rmcpConnect(id.slice(2)) : await connAddWhenReady(r.offer.provider, r.offer)) === undefined; }
  /* On its way: still here ten seconds later means the service's page did not open, or was stopped. */
  finally{ _clAsking = false; if(leaving) setTimeout(free, 10000); else free(); }
}
/* A SERVICE THAT GIVES APPS NO DOOR OPENS ITS OWN SITE (owner, Dec 23: "you click connect, you go to
   the website, you connect, and then it actually works"). One short window first: which site, who
   types the password, and how long it holds - and, on a computer AMV is not connected to, what that
   takes and the way there. It opens on the person's own computer because their password then never
   leaves it, and because a shop or a bank lets their own computer in and turns a data centre away
   (38-mcp.js). It never says Connected: whether somebody signed in, only they can see.
   `r.go`: the card in chat has said all of this already, so pressing it starts right away. */
let _cwbBusy = false;
function _connWebPick(r){
  const o = $('ovr'); if(!o) return;
  if(_cwbBusy) return void toast(T('A browser is already being opened on your computer. Give it a moment.'), 'info', 5000);
  let host = ''; try{ host = new URL(r.at).hostname.replace(/^www\./, ''); }catch(e){}
  const name = r.name || host || T('the website'), own = bridgeLocal(), hand = !own && !!(window.matchMedia && matchMedia('(hover:none) and (pointer:coarse)').matches);
  const p = (t) => '<p class="cpk-d">' + escH(t) + '</p>';
  const draw = (title, eye, body, yes, no) => {
    o.innerHTML = '<div class="ov cpk-ov" id="conn-bg"><div class="cpk" role="dialog" aria-modal="true" aria-labelledby="conn-t" aria-describedby="conn-d">' +
      '<div class="cpk-head"><span class="cpk-mark" aria-hidden="true">' + escH(String(name).charAt(0).toUpperCase()) + '</span>' +
        '<div class="cpk-titles"><h2 class="cpk-t" id="conn-t">' + escH(title) + '</h2>' + (eye ? '<div class="cpk-eyebrow">' + escH(eye) + '</div>' : '') + '</div>' +
        '<button class="cpk-x" id="conn-x" type="button" aria-label="' + escH(T('Close')) + '"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>' +
      '<div class="cpk-body" id="conn-d">' + body + '</div><p class="cpk-wait" id="conn-wait" role="status" hidden></p><p class="cpk-err" id="conn-err" role="alert" hidden></p>' +
      '<div class="cpk-foot">' + (no ? '<button class="btn cpk-cancel" id="conn-cancel" type="button">' + escH(no) + '</button>' : '') + '<button class="btn bp cpk-go" id="conn-go" type="button">' + escH(yes) + '</button></div></div></div>';
    const shut = () => closeOvr();
    on($('conn-x'), 'click', shut); if(no) on($('conn-cancel'), 'click', shut); onBackdrop($('conn-bg'), shut);
    _focusSoon(() => $('conn-go'));
  };
  const opened = () => {
    draw(_tf('{0} is open on your computer', name), '', p(host ? _tf('Check that the address in that window is {0}’s own, then sign in there.', name) : T('Go to the website in that window and sign in there.')) +
      p(T('When you are in, tell AMV what you need. It works in that window and asks you before each step.')), T('Ask AMV'), T('Close'));
    on($('conn-go'), 'click', () => { closeOvr(); amvUseSite(name, host || name); });
  };
  /* What stands in the way, and the one thing that helps. */
  if(!own){
    const cloud = BRIDGE.cloud;
    draw(_tf('Connect to {0}', name), host ? _tf('You will sign in at {0}', host) : '',
      p(_tf('AMV opens {0} in a browser window on your own computer. You sign in there yourself, so your password never reaches AMV.', name)) +
      p(T(hand ? 'That needs a computer. Open AMV on one and press Connect there.'
        : cloud ? 'AMV is using its cloud workspace just now. Connect your own computer instead for this.'
        : 'For that, a small program of AMV’s runs on your computer. Setting it up takes a few minutes, once.')),
      T(hand ? 'OK' : 'Set up your computer'), hand ? '' : T('Cancel'));
    on($('conn-go'), 'click', () => { if(hand) return closeOvr();
      /* Once it is connected this window is back by itself (36-bridge.js). */
      try{ sessionStorage.setItem('amv_conn_after', JSON.stringify({ when: Date.now(), name: r.name || '', site: r.site || '', at: r.at || '', wall: !!r.wall })); }catch(e){}
      closeOvr(); connMachine(); });
    return;
  }
  draw(_tf('Connect to {0}', name), host ? _tf('You will sign in at {0}', host) : '',
    p(_tf('AMV opens {0} in a browser window on this computer. You sign in there yourself, so your password never reaches AMV.', name)) +
    p(T('AMV then works in that window until you close it, and asks you before each step.') + (r.wall ? ' ' + T('The site may ask you to show that you are a person.') : '')), T('Connect'), T('Cancel'));
  const go = async () => {
    if(_cwbBusy) return; _cwbBusy = true;
    const b = $('conn-go'), w = $('conn-wait'), er = $('conn-err');
    er.hidden = true; w.hidden = false; w.textContent = T('Opening a browser on your computer. The first time can take a minute.'); b.disabled = true; b.setAttribute('aria-busy', 'true'); b.textContent = T('Opening…');
    let why = '';
    try{ await browserOpen(r.at || ''); if(r.site) _clWent.set(r.site, BRIDGE.token); }
    catch(e){ why = T(String((e && e.message) || 'The browser could not be opened.')); }
    finally{ _cwbBusy = false; }
    if(S.tab === 'integrations' && !why) _paintIntegrations();
    /* Closed meanwhile: said where the person is now. */
    if(!b.isConnected){ toast(why || _tf('{0} is open on your computer', name), why ? 'error' : 'success', 8000); return; }
    if(!why) return opened();
    w.hidden = true; er.hidden = false; er.textContent = why; b.disabled = false; b.removeAttribute('aria-busy'); b.textContent = T('Try again');
  };
  on($('conn-go'), 'click', go);
  if(r.go) go();
}
/* The computer has just been connected, and somebody had come for a service: the same window again. */
function connAfterPair(){
  let was = null; try{ was = JSON.parse(sessionStorage.getItem('amv_conn_after') || 'null'); sessionStorage.removeItem('amv_conn_after'); }catch(e){}
  if(was && Date.now() - (was.when || 0) < 60 * 60 * 1000 && bridgeLocal()) _connWebPick(was);
}
/* An address that names no category of this page - mistyped, or one that is gone - is Connections itself. */
function connPageGone(){
  S.connPage = '';
  try{ const q = new URLSearchParams(location.search); q.delete('in'); const s = q.toString(); history.replaceState(history.state, '', location.pathname + (s ? '?' + s : '') + location.hash); }catch(e){}
}
/* Back from the service with the browser's Back button: the page is shown as it was left, with a
   button still saying it is opening. */
window.addEventListener('pageshow', (e) => { if(e.persisted && _clGoing){ _clGoing = ''; if(S.tab === 'integrations') _paintIntegrations(); } });
try{ window._clLoad = _clLoad; window._clRows = _clRows; window._clFind = _clFind; window._clById = _clById; window._clTopics = _clTopics; window._clPlace = _clPlace; window._clKeep = _clKeep;
     window.connGo = connGo; window.connMore = connMore; window.connNext = connNext; window.connBack = connBack; window._connWebPick = _connWebPick; window.connAfterPair = connAfterPair; }catch(e){}

let _intQ = '';
/* Redraw only the list for what was typed; the box is never drawn again under the typing. */
function _intSearch(q){
  _intQ = String(q || ''); _clN = 0;
  const cat = $('int-catalog'); if(!cat) return;
  cat.innerHTML = _connListHTML(_clOn()); _clWatch();
}
const _clOn = () => S.connPage ? _clTopics(S.connPage)[0] || null : null;
try{ window._intSearch = _intSearch; }catch(e){}
function _connSectionHTML(){
  try{ setTimeout(()=>_connLoad(false), 0); }catch(e){}
  return '<section class="conn-sec" id="conn-sec"'+(_connSecShown()?'':' hidden')+'>'+
    '<h3 class="conn-sec-h">'+escH(T('Your connections'))+'</h3>'+
    '<div id="conn-body" class="conn-body">'+_connBodyHTML()+'</div>'+
  '</section>';
}
/* YOUR COMPUTER is beside the title, folded: it is how AMV works in somebody's own files, and
   the people who want it look for it. It used to be a box as wide as the page above the list. */
function _connMachineHTML(){
  const on = typeof BRIDGE !== 'undefined' && BRIDGE.connected;
  return '<details class="conn-machine"' + (_connMachineOpen ? ' open' : '') + '><summary><span class="conn-machine-t">' + escH(T('Your computer')) + '</span>' +
      '<span class="conn-machine-s">' + escH(T(on ? (BRIDGE.cloud ? 'AMV’s cloud workspace' : 'Connected') : 'Not connected')) + '</span></summary>' +
    '<div class="conn-machine-b">' + _bridgeCardHTML() + _neverRunHTML() + _mcpCardHTML() + '</div></details>';
}
/* The heading: Connections with the computer beside it, or a category with the way back above it. */
const _intHeadHTML = (more, page) => (page ? '<button class="cnp-back" type="button" data-dact="connBack"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg>' + escH(T('Connections')) + '</button>' : '') +
  '<div class="int2-top"><h2 class="int2-h">' + escH(page || T('Connections')) + '</h2>' + (more || '') + '</div>';

/* The page before it can be drawn: its heading and the shape of the list. */
function _clWaiting(vc){
  const on = vc.querySelector('.vi-conn'); if(on && on.hasAttribute('aria-busy')) return;
  const cat = S.connPage && _appCats().find(c => c.id === S.connPage);
  vc.innerHTML = '<div class="sv fi"><div class="vi vi-conn" aria-busy="true">' + _intHeadHTML('', cat ? _clTitle(cat) : '')
    + '<div class="int-wait" role="status" aria-label="' + escH(T('Loading…')) + '">' + '<div class="skel"></div>'.repeat(8) + '</div></div></div>';
}
/* Whether AMV's server has said which services it signs in to itself, or cannot. */
const _clOffered = () => _publicConfigDone || !!_publicConfigFail || !(window.AMV_API && AMV_API.live);
function renderIntegrationsView(){
  const vc=$('vc'); if(!vc) return;
  if(_clEye){ _clEye.disconnect(); _clEye = null; }
  /* DRAWN ONCE, WHOLE. The list is two files of its own, fetched while the browser is idle, and what
     this account has connected is asked of the server. Until they are here the page is its heading
     and the shape of the list, for at most a second; then what there is. It used to draw
     the list, and a moment later "Your connections" pushed it down. */
  if(_clWait < 2 && !(_clHere && _clOffered() && !/^(idle|loading)$/.test(_connState.state))){
    _clWaiting(vc);
    if(_clWait) return;
    _clWait = 1;
    Promise.race([Promise.all([_clLoad(), _loadPublicConfig(), _connLoad(false), _connWaysToo()]).catch(e => { console.error('[AMV] what is connected could not be asked', e); }), new Promise(r => setTimeout(r, 1000))]).then(() => {
      _clWait = 2; try{ if(S.tab === 'integrations' || S.tab === 'apps') renderIntegrationsView(); }catch(e){ console.error('[AMV] Connections could not be drawn', e); }
    });
    return;
  }
  if(!_clHere || !_clMore.length) _clLoad().then(ok => { if(ok && _clMore.length && (S.tab === 'integrations' || S.tab === 'apps') && !_intQ) _paintIntegrations(); });
  /* The open registry's own page (13b): programs for somebody's own computer, reached from chat
     and from a job, not from here. */
  if(typeof _cdirOpenNow === 'function' && _cdirOpenNow()){
    vc.innerHTML = '<div class="sv fi"><div class="vi vi-conn">'
      + ((typeof cdirSearchBarHTML === 'function') ? cdirSearchBarHTML() : '')
      + connectorDirectoryHTML() + '</div></div>';
    try{ _cdirWireFind&&_cdirWireFind(); }catch(e){}
    try{ _wireIntegrationCatalog(vc); }catch(e){}
    return;
  }
  /* WHOSE PAGE THIS IS, AND WHETHER SOMEBODY HAS JUST COME TO IT. Drawn again where they are, all of
     it stays; Back and Forward find it as it was left; opened any other way it starts at the top. */
  const t = _clOn();
  if(S.connPage && !t){
    /* What AMV signs in to itself is still on its way: a category that only that fills is not gone. */
    if(!_clOffered() && _appCats().some(c => c.id === S.connPage)) return _clWaiting(vc);
    connPageGone();
  }
  const key = t ? t.id : '', drawn = vc.querySelector('.vi-conn'), same = !!drawn && drawn.dataset.page === key;
  const taken = _connTakePlace(), pl = taken && (taken.page || '') === key ? taken : null;
  const was = pl || (same ? _clPlace() : _NAV.popping ? _clWas.get(key) || null : null);
  if(!same || pl){ _intQ = (was && was.q) || ''; _clN = (was && was.n) || 0; }
  if(_connWanted && !t){ _intQ = _connWanted; _connWanted = ''; _clN = 0; }
  const hint = t ? _tf('Search in {0}', t.name) : T('Search connections');
  vc.innerHTML = '<div class="sv fi"><div class="vi vi-conn" data-page="' + escH(key) + '">' + (t ? _intHeadHTML('', t.name) : _intHeadHTML(_connMachineHTML())) +
    '<div class="int-find"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>' +
      '<input id="int-q" type="search" class="int-q" autocomplete="off" placeholder="' + escH(hint) + '" aria-label="' + escH(hint) + '"></div>' +
    ((t ? t.rows : _clWebRows()).some(r => r.web) ? '<p class="cnl-key"><span class="cnl-pc">' + _clScreen + '</span><span>' + escH(T('Opens in a browser window on your computer, where you sign in yourself.')) + '</span></p>' : '') +
    (t ? '' : _connSectionHTML()) +
    '<div id="int-catalog">' + _connListHTML(t) + '</div></div></div>';
  _wireIntegrationCatalog(vc);
  const q = $('int-q'); if(q){ q.value = _intQ; on(q, 'input', () => _intSearch(q.value)); }
  const vi = vc.querySelector('.vi-conn'); _clPut(vi, was); if(!same || !t) _clPressed = '';
  _clWatch();
  const d = vc.querySelector('details.conn-machine');
  if(d) on(d, 'toggle', () => { _connMachineOpen = !!d.open; });
  try{ _killTokenAutofill&&_killTokenAutofill(); }catch(e){}
  /* What this account has signed in to. Asked once per situation; the page is drawn again only
     if the answer changed what it shows. */
  setTimeout(() => { _connWaysToo().then(ch => { if(ch) _paintIntegrations(); }); }, 0);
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
  const sc=s=>s==='done'?'#5bb37f':s==='running'?'#5784da':s==='failed'?'#e06464':'var(--mu)';
  const si=s=>s==='done'?'✓':s==='running'?'⟳':s==='failed'?'✕':'⏳';
  const cards=['<button type="button" class="bgq-card" data-dact="_bgAddGmailCheck"><span class="bgq-t">Check Gmail</span><span class="bgq-s">Analyze unread emails</span></button>',
  '<button type="button" class="bgq-card" data-dact="_bgAddCalendarCheck"><span class="bgq-t">Plan my week</span><span class="bgq-s">Calendar optimization</span></button>',
  '<button type="button" class="bgq-card" data-dact="showCustomTask"><span class="bgq-t">Custom Task</span><span class="bgq-s">Any AI task in background</span></button>'].join('');
  const taskList=_bgQueue.tasks.length ? _bgQueue.tasks.slice().reverse().map(function(t){
    let h='<div style="background:rgba(22,27,34,.7);border:1px solid rgba(255,255,255,.08);border-radius:var(--r-lg);padding:14px;margin-bottom:8px">';
    h+='<div style="display:flex;align-items:center;gap:8px;margin-bottom:6px">';
    h+='<span style="color:'+sc(t.status)+';font-size:var(--t-lg)">'+si(t.status)+'</span>';
    h+='<span style="font-size:var(--t-base);font-weight:500;flex:1">'+escH(t.title)+'</span>';
    h+='<span style="font-size:var(--t-2xs);color:'+sc(t.status)+';background:'+sc(t.status)+'22;border-radius:var(--r-md);padding:2px 10px;font-weight:500">'+t.status+'</span>';
    h+='</div>';
    if(t.status==='running') h+='<div style="height:4px;background:rgba(255,255,255,.1);border-radius:var(--r-2xs);margin-bottom:8px"><div style="height:100%;width:'+(t.progress||30)+'%;background:var(--blue);border-radius:var(--r-2xs);transition:width .5s"></div></div>';
    if(t.error) h+='<div style="font-size:var(--t-sm);color:var(--red-txt);padding:8px;background:rgba(248,81,73,.08);border-radius:var(--r-sm);margin-top:4px">'+escH(t.error)+'</div>';
    if(t.result){
      h+='<div style="font-size:var(--t-sm);color:var(--mu);background:rgba(0,0,0,.25);border-radius:var(--r-sm);padding:10px;margin-top:8px;max-height:180px;overflow-y:auto;white-space:pre-wrap;line-height:1.65">'+escH(t.result.slice(0,500))+(t.result.length>500?' ...(truncated)':'')+'</div>';
      h+='<div style="display:flex;gap:6px;margin-top:8px"><button class="btn bs" data-dact="_toastResultCopied">Copy result</button></div>';
    }
    h+='<div style="font-size:var(--t-2xs);color:var(--dim);margin-top:6px">'+new Date(t.created).toLocaleString(_loc())+'</div>';
    h+='</div>';
    return h;
  }).join('') : emptyState({svg:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',title:'No automations yet',sub:'Set AMV to run on a schedule - a daily news brief, a weekly report - and it works while you don\u2019t. Pick a quick automation above to start.'});
  vc.innerHTML=`<div class="sv fi"><div class="vi"><h2>Automation</h2><p class="vsub">Hand the AI a repeating job and it runs on its own in the background - checking email, summarizing, monitoring - even after you close the tab. Tap a card to queue a task; results land here when each one finishes.</p>
<div class="ss2" style="background:linear-gradient(135deg,rgba(87, 132, 218,.08),rgba(87, 132, 218,.05));border-color:rgba(88,166,255,.2)">
<h3>Quick Automations</h3>
<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px">${cards}</div>
</div>
<div class="ss2">
<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px"><h3 style="margin:0">Task Queue</h3><button class="btn bs" data-dact="renderAutomationView">Refresh</button></div>
${taskList}
</div>
</div></div>`;
}

/* 8. CUSTOM TASK MODAL - dark background guaranteed */
function showCustomTask(){
  const r=$('ovr'); if(!r) return;
  const div=document.createElement('div');
  div.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,.75);display:flex;align-items:center;justify-content:center;z-index:9999;backdrop-filter:blur(8px)';
  div.innerHTML='<div style="background:var(--s1);border:1px solid var(--hair);border-radius:var(--r-3xl);padding:28px;width:100%;max-width:460px;box-shadow:0 24px 60px rgba(0,0,0,.4);position:relative">'
    +'<div style="font-size:var(--t-xl);font-weight:500;color:var(--tx);margin-bottom:4px">Custom Background Task</div>'
    +'<div style="font-size:var(--t-sm);color:var(--mu);margin-bottom:20px">Runs automatically - navigate away and it will complete</div>'
    +'<div style="display:flex;flex-direction:column;gap:14px">'
    +'<div><label class="lbl">Task name</label><input type="text" id="ct-name" placeholder="e.g. Research competitors" style="width:100%;padding:10px 12px;background:var(--s2);border:1px solid var(--hair);border-radius:var(--r-md);color:var(--tx);font-size:var(--t-base);outline:none;box-sizing:border-box"></div>'
    +'<div><label class="lbl">Instructions</label><textarea id="ct-prompt" rows="4" placeholder="What do you want AMV to do?" style="width:100%;padding:10px 12px;background:var(--s2);border:1px solid var(--hair);border-radius:var(--r-md);color:var(--tx);font-size:var(--t-base);outline:none;resize:vertical;box-sizing:border-box;font-family:inherit"></textarea></div>'
    +'<button id="ct-go" style="width:100%;padding:13px;background:var(--accent);border:none;border-radius:var(--r-lg);color:var(--on-accent);font-size:var(--t-md);font-weight:500;cursor:pointer;font-family:inherit">Run in Background</button>'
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
