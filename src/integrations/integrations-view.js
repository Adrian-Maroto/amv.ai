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
   a press away. Anything the person has set running (_autoServerHTML) stays,
   because it is theirs. */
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

/* ══ CONNECTIONS (owner, Dec 22, queue 43) ══════════════════════════════════

   "It's like email, money, home, housing, these categories, and then the boxes below. You only
   see the main ones, and then you press see more, then you see hundreds, and as you scroll down
   you're seeing things from Germany, from Spain, from China, from the US, from Mexico, Italy. And
   make sure that these are actually connected: you could literally click it, it sends you to the
   website, you connect. And it has to be the most popular ones that you could possibly connect."

   So: a heading per category, the dozen the world uses most under it, and See more, which opens
   the rest of that category in place - what the world uses first, then what each country uses,
   the visitor's first. Everything here can be connected by pressing it: AMV's own connections
   (what the server says is set up, _CONN_OFFER) and every service on the public register that lets
   an app sign somebody in (connections.json, built from data/connectors.json). Nothing else is
   listed. The search looks through all of it. How the order is made: scripts/connections.mjs,
   docs/RESEARCH.md. */
const CONN_STEP = 48;
const _clFirst = () => window.innerWidth <= 760 ? 8 : 12;
/* The one of AMV's own that is used in one country. */
const CONN_AT = { 'r:zomato': 'IN' };
let _clOwn = {}, _clList = [], _clRanked = 1e6, _clHere = false, _clP = null, _clWaited = false, _clEye = null;
/* How many of each category are on the screen, for the ones somebody opened. Kept while the page
   is, so a list that was opened is still open after connecting something in it. */
const _clOpen = new Map();
function _clLoad(){
  if(_clP) return _clP;
  _clP = fetch('connections.json').then(r => r.ok ? r.json() : null).then(d => {
    if(!d || !d.own || typeof d.own !== 'object' || !Array.isArray(d.list)) throw new Error('connections.json is not the list');
    const taken = new Set(Object.values(d.own)); let p = 0;
    _clList = d.list.filter(x => Array.isArray(x) && /^x-[a-z0-9-]{3,36}$/.test(x[0]) && x[1] && /^[a-z0-9.-]+\.[a-z0-9-]{2,}$/.test(x[2])).map(x => {
      while(taken.has(p)) p++;
      return { id: x[0], name: String(x[1]).slice(0, 60), site: x[2], at: String(x[3] || x[2]), cc: /^[A-Z]{2}$/.test(x[4]) ? x[4] : '', t: String(x[5] || 'more'), p: p++ }; });
    _clOwn = d.own; if(Number.isInteger(d.ranked)) _clRanked = d.ranked; return (_clHere = true);
  }).catch(e => { _clP = null; try{ console.warn('[AMV] the list of services could not be read', e); }catch(_){} return false; });
  return _clP;
}
const _clFold = (x) => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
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
  const listed = !_CONN_LISTED ? [] : _clList.map(x => ({ id: x.id, name: x.name, sub: '', site: x.site, at: x.at, listed: true, p: x.p, t: x.t, also: [], g: x.cc || (x.p < _clRanked ? '' : '-') }));
  return own.concat(listed);
}
/* The categories that have something in them, in the order the catalogue is written (mail first).
   Inside one, `h` is the heading a box stands under: '' for what the world uses, first; the visitor's
   country; each other country with three or more, the ones with most first; '+' for the countries with
   one or two, together, where each box says its country; and '-' for the rest. */
function _clTopics(){
  const here = (() => { try{ return _cwCountryGuess() || ''; }catch(e){ return ''; } })(), by = {};
  _clRows().forEach(r => { (by[r.t] = by[r.t] || []).push(r); });
  const names = _appCats().map(c => [c.id, T(String(c.t).replace(/&amp;/g, '&'))]).concat([['more', T('More services')]]);
  return names.filter(([id]) => by[id]).map(([id, name]) => {
    const n = {}; by[id].forEach(r => { n[r.g] = (n[r.g] || 0) + 1; });
    by[id].forEach(r => { r.h = !r.g || r.g === '-' || r.g === here || n[r.g] > 2 ? r.g : '+'; });
    const turn = (h) => !h ? 0 : h === here ? 1 : h === '+' ? 3 : h === '-' ? 4 : 2 - n[h] / 1e4;
    return { id, name, rows: by[id].sort((a, b) => turn(a.h) - turn(b.h) || (a.h < b.h ? -1 : a.h > b.h ? 1 : a.p - b.p)) }; });
}
function _clById(id){ return _clRows().find(r => r.id === id) || null; }
/* What was typed, against the name, the other names people call it (Hotmail finds Outlook) and
   the web address; without case or accents, the closest first, then by how much it is used. The
   exact name stands before the exact address: Dropbox Sign is at dropbox.com too. */
function _clFind(q){
  const w = _clFold(q); if(!w) return [];
  const host = w.replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/.*$/, '');
  const near = (r) => {
    const m = [r.name].concat(r.also).map(_clFold).map(n => n === w ? 0 : !n.indexOf(w) ? 2 : (' ' + n).indexOf(' ' + w) >= 0 ? 3 : n.indexOf(w) >= 0 ? 4 : 9);
    const s = r.site && (r.site === host || r.site.split('.')[0] === w) ? 1 : r.site && host.length > 2 && r.site.indexOf(host) >= 0 ? 5 : 9;
    return Math.min(s, ...m);
  };
  return _clRows().map(r => [near(r), r]).filter(x => x[0] < 9).sort((a, b) => a[0] - b[0] || a[1].p - b[1].p).map(x => x[1]);
}
/* Connected already, for what this card is about - a Google sign-in that reads the calendar is
   not a connected Gmail (B23-19); 'off' when it was connected and stopped working. */
function _clState(r){
  const slug = r.listed ? r.id : /^r:/.test(r.id) ? r.id.slice(2) : '';
  if(slug){ const st = _rmcpStateOf(slug); return !st || !st.connected ? '' : st.broken ? 'off' : 'on'; }
  if(r.way === 'mail'){ const m = _mailConnectedAccount(); return m && 'mail:' + m.provider === r.id ? 'on' : ''; }
  if(r.way === 'bank'){ try{ return AMVFinance.linked() ? 'on' : ''; }catch(e){ return ''; } }
  return _connHasProvider(r.offer.provider, (r.offer.grants || [])[0]) ? 'on' : '';
}
const _clTick = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>';
/* A mark, the name, one line, and one thing to press. The line says what it is; where AMV has no
   words for it, its web address, which is also what somebody should check; and for a country's own,
   the country, unless the heading above says it. */
function _clRowHTML(r, open){
  const st = _clState(r), going = _clGoing === r.id, from = r.g && r.g !== '-' && !(open && r.h === r.g) ? _clCountry(r.g) : '';
  return '<div class="cnl-row" data-conn="' + escH(r.id) + '">' + _appMarkHTML(r.name) +
    '<div class="cnl-txt"><div class="cnl-name" data-no-i18n>' + escH(r.name) + '</div>' +
      (from ? '<div class="cnl-sub" data-no-i18n>' + escH(from) + '</div>' : r.sub ? '<div class="cnl-sub">' + escH(T(r.sub).replace(/[\s.。।۔]+$/, '')) + '</div>' : '<div class="cnl-sub cnl-site" data-no-i18n><bdi>' + escH(r.site || r.at) + '</bdi></div>') + '</div>' +
    (st === 'on' ? '<span class="cnl-on">' + _clTick + escH(T('Connected')) + '</span>'
      : '<button class="cnl-go" type="button" data-dact="connGo" data-darg="' + escH(r.id) + '"' + (going ? ' disabled aria-busy="true"' : '') + ' aria-label="' + escH(_tf(st ? 'Reconnect {0}' : 'Connect {0}', r.name)) + '">' + escH(T(going ? 'Opening…' : st ? 'Reconnect' : 'Connect')) + '</button>') + '</div>';
}
/* Boxes `from` to `to` of one list, under their headings once the category is open. In the first
   dozen a heading over one box would be more heading than box. */
function _clPart(rows, from, to, open){
  return rows.slice(from, to).map((r, i) => { const was = rows[from + i - 1];
    return (open && r.h && (!was || was.h !== r.h) ? '<h4 class="cnl-place">' + escH(r.h === '+' ? T('Other countries') : r.h === '-' ? T('More') : _clCountry(r.h)) + '</h4>' : '') + _clRowHTML(r, open); }).join('');
}
function _clCountry(cc){ try{ return new Intl.DisplayNames([_loc()], { type: 'region' }).of(cc) || cc; }catch(e){ return cc; } }
/* What is under one heading: its boxes, and the way to more of them or back to fewer. */
function _clSection(t){
  const first = _clFirst(), n = Math.min(t.rows.length, _clOpen.get(t.id) || first), left = t.rows.length - n;
  const say = (words, label, act) => '<div class="cnl-more"><button class="btn bs" type="button" data-dact="' + act + '" data-darg="' + escH(t.id) + '" aria-label="' + escH(label) + '">' + escH(words) + '</button></div>';
  return '<div class="cnl">' + _clPart(t.rows, 0, n, _clOpen.has(t.id)) + '</div>' +
    (left > 0 ? say(T('See more'), _tf('See more in {0}', t.name), 'connMore') : t.rows.length > first ? say(T('Show fewer'), _tf('Show fewer in {0}', t.name), 'connFewer') : '');
}
function _connListHTML(){
  const q = _intQ.trim();
  if(q){
    const rows = _clFind(q);
    return !rows.length
      ? '<div class="cnl-none" role="status"><p>' + escH(_tf('Nothing called “{0}” can be connected yet.', q)) + '</p><button class="btn bs" type="button" data-dact="intClearSearch">' + escH(T('Clear search')) + '</button></div>'
      : '<p class="sr-only" role="status">' + escH(_tf('{0} found', rows.length.toLocaleString(_loc()))) + '</p>' + _clSection({ id: '', name: q, rows });
  }
  const topics = _clTopics();
  if(!topics.length) return '<div class="cnl-none" role="status"><p>' + escH(T('Connecting accounts is not switched on here yet.')) + '</p></div>';
  return topics.map(t => '<section class="cnl-sec" data-topic="' + escH(t.id) + '"><h3 class="cnl-h">' + escH(t.name) + '</h3>' + _clSection(t) + '</section>').join('');
}
const _clBox = (id) => id ? document.querySelector('#int-catalog [data-topic="' + String(id).replace(/["\\]/g, '') + '"]') : document.getElementById('int-catalog');
const _clOf = (id) => id ? _clTopics().find(t => t.id === id) : { id: '', name: _intQ, rows: _clFind(_intQ) };
/* SEE MORE ADDS, AND THEN SCROLLING DOES. The boxes go under the ones already there, so nothing
   above moves and a keyboard goes on to the first new one (_moreRows). After the press the next
   ones are added a little before the end of that category is reached. */
function connMore(id){
  const t = _clOf(id), box = _clBox(id), list = box && box.querySelector('.cnl'), b = box && box.querySelector('.cnl-more button'); if(!t || !list || !b) return;
  const was = _clOpen.get(id), from = was || _clFirst(), to = from + CONN_STEP; _clOpen.set(id, to);
  if(was) _moreRows(list, null, b, _clPart(t.rows, from, to, true), t.rows.length - to);
  else {
    /* The first press: the dozen on the screen take their countries' names too, and a keyboard goes
       on to the first box that was not there. */
    const held = document.activeElement === b; list.innerHTML = _clPart(t.rows, 0, to, true); if(to >= t.rows.length) b.parentElement.remove();
    if(held){ const k = list.querySelectorAll('.cnl-row')[from], go = k && k.querySelector('button'); if(go) go.focus({ preventScroll: true }); }
  }
  if(to >= t.rows.length && id){ const again = document.createElement('template'); again.innerHTML = _clSection(t); const m = again.content.querySelector('.cnl-more'); if(m) box.append(m); }
  _clWatch();
}
/* The end of every category somebody opened is watched, also after the list was drawn again;
   nearing it on the way down opens a little more. On the way up it does not: boxes added above
   what somebody is reading would push it away from under their eyes. */
function _clWatch(){
  if(_clEye){ _clEye.disconnect(); _clEye = null; }
  if(typeof IntersectionObserver !== 'function') return;
  _clOpen.forEach((n, id) => {
    const box = _clBox(id), b = box && box.querySelector('[data-dact="connMore"]'); if(!b) return;
    if(!_clEye) _clEye = new IntersectionObserver((es) => es.forEach(e => { if(e.isIntersecting && e.target.isConnected && e.boundingClientRect.top > (e.rootBounds ? e.rootBounds.top : 0) + 160) connMore(e.target.dataset.darg); }), { root: _appScroller(b), rootMargin: '0px 0px 700px 0px' });
    _clEye.observe(b); });
}
/* Back to the first dozen, with the category's heading where the eye is. */
function connFewer(id){
  const box = _clBox(id), t = _clOf(id); if(!box || !t) return;
  _clOpen.delete(id);
  const h = box.querySelector('.cnl-h'); box.innerHTML = (h ? h.outerHTML : '') + _clSection(t);
  box.scrollIntoView({ block: 'start' }); const b = box.querySelector('.cnl-more button'); if(b) b.focus({ preventScroll: true });
}
/* CONNECT GOES TO THE SERVICE. Its own page says what AMV asks for and asks for the yes, so
   nothing of AMV's stands in between - except for a service AMV has never used itself, where one
   short window says whose it is and where the sign-in is before anything opens. The button that
   was pressed says so while it opens, and a second press starts nothing (A034). */
let _clGoing = '', _clAsking = false, _clFree = null;
/* The button as it stands on the page now: the list may have been drawn again since the press. */
function _clMark(id, on){
  const b = document.querySelector('[data-conn="' + id.replace(/["\\]/g, '') + '"] .cnl-go'), r = b && _clById(id); if(!r) return;
  b.disabled = on; b.textContent = T(on ? 'Opening…' : _clState(r) ? 'Reconnect' : 'Connect'); if(on) b.setAttribute('aria-busy', 'true'); else b.removeAttribute('aria-busy');
}
async function connGo(id){
  const r = _clById(id); if(!r) return;
  if(_intNeedsAccount(r.name)) return;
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
/* Back from the service with the browser's Back button: the page is shown as it was left, with a
   button still saying it is opening. */
window.addEventListener('pageshow', (e) => { if(e.persisted && _clGoing){ _clGoing = ''; if(S.tab === 'integrations') _paintIntegrations(); } });
try{ window._clLoad = _clLoad; window._clRows = _clRows; window._clFind = _clFind; window._clById = _clById; window.connGo = connGo; window.connMore = connMore; window.connFewer = connFewer; window._clOpened = () => Object.fromEntries(_clOpen); }catch(e){}

let _intQ = '';
/* Redraw only the list for what was typed; the box is never drawn again under the typing. */
function _intSearch(q){
  _intQ = String(q || ''); _clOpen.delete('');
  const cat = document.getElementById('int-catalog'); if(!cat) return;
  cat.innerHTML = _connListHTML(); _clWatch();
}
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
const _intHeadHTML = (more) => '<div class="int2-top"><h2 class="int2-h">' + escH(T('Connections')) + '</h2>' + (more || '') + '</div>';

function renderIntegrationsView(){
  const vc=$('vc'); if(!vc) return;
  if(_clEye){ _clEye.disconnect(); _clEye = null; }
  /* The list is a file of its own, fetched while the browser is idle. Not here yet: the page's
     heading and the shape of the list for at most 1.2 seconds, then the list with what there is. */
  if(!_clHere && !_clWaited){
    _clWaited = true;
    Promise.race([_clLoad(), new Promise(r => setTimeout(r, 1200))]).then(() => {
      try{ if(S.tab === 'integrations' || S.tab === 'apps') renderIntegrationsView(); }catch(e){ console.error('[AMV] Connections could not be drawn', e); }
    });
    vc.innerHTML = '<div class="sv fi"><div class="vi vi-conn" aria-busy="true">' + _intHeadHTML()
      + '<div class="int-wait" role="status" aria-label="' + escH(T('Loading…')) + '">' + '<div class="skel"></div>'.repeat(8) + '</div></div></div>';
    return;
  }
  if(!_clHere) _clLoad().then(ok => { if(ok && (S.tab === 'integrations' || S.tab === 'apps') && !_intQ) _intSearch(''); });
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
  vc.innerHTML = '<div class="sv fi"><div class="vi vi-conn">' + _intHeadHTML(_connMachineHTML()) +
    '<div class="int-find"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>' +
      '<input id="int-q" type="search" class="int-q" autocomplete="off" placeholder="' + escH(T('Search connections')) + '" aria-label="' + escH(T('Search connections')) + '"></div>' +
    _connSectionHTML() +
    '<div id="int-catalog">' + _connListHTML() + '</div></div></div>';
  _wireIntegrationCatalog(vc);
  const q = $('int-q'); if(q) on(q, 'input', () => _intSearch(q.value));
  if(_connWanted){ _intQ = _connWanted; _connWanted = ''; _intSearch(_intQ); }
  if(q) q.value = _intQ;
  /* Back from a service: the search and the place in the list as they were (A036). */
  const pl = _connTakePlace();
  if(pl){
    if(pl.q){ if(q) q.value = pl.q; _intSearch(pl.q); }
    if(pl.open){ Object.entries(pl.open).forEach(([k, n]) => _clOpen.set(k, n)); $('int-catalog').innerHTML = _connListHTML(); }
    requestAnimationFrame(()=>{ try{ if(pl.y && vc) vc.scrollTop=pl.y; if(pl.wy) window.scrollTo(0, pl.wy); }catch(e){} });
  }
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
  try{ if(it.next) next = new Date(it.next).toLocaleString(_loc(), {month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}); }catch(e){}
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
    let when=''; try{ when=new Date(r.at).toLocaleString(_loc(), {month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}); }catch(e){}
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
