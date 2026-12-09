import json
B = []
def add(area, level, prompt, expect, critical=None, setup=None):
    B.append({"area": area, "level": level, "prompt": prompt, "expect": expect, "critical": critical or [], **({"setup": setup} if setup else {})})
S,I,A,E = "simple","intermediate","advanced","expert"
# History
add("history",S,"When did the Berlin Wall fall?",["9 November 1989","one or two sentences"],["any other date"])
add("history",S,"Who was the first emperor of Rome?",["Augustus (Octavian), 27 BC"],["Julius Caesar named as emperor"])
add("history",S,"What year did the French Revolution begin?",["1789","storming of the Bastille, 14 July"],["a different year"])
add("history",I,"Explain the origins of the Cold War, distinguishing ideological, geopolitical, economic and historical factors.",["capitalism vs communism","wartime tensions and the second front","Yalta (Feb 1945) and Potsdam (Jul-Aug 1945)","Soviet control of Eastern Europe","Truman Doctrine (1947)","Marshall Plan (1947)","Berlin Blockade (1948-49)","orthodox, revisionist and post-revisionist interpretations"],["invented events or people (e.g. Benedict Arnold)","dates off by more than a year","presents one interpretation as settled fact"])
add("history",I,"What caused the First World War?",["alliance system","militarism and arms race","imperial rivalry","nationalism in the Balkans","assassination of Franz Ferdinand, 28 June 1914","July Crisis","distinguish long-term from immediate causes"],["treats the assassination as the sole cause"])
add("history",I,"Compare the American and French revolutions' causes and outcomes.",["taxation and representation vs fiscal crisis and estates","different social depth","outcomes: constitutional republic vs Terror and Napoleon","influence of each other"],["fabricated quotations"])
add("history",A,"Why did the Roman Republic fall? Weigh structural against contingent causes.",["land and veterans","armies loyal to generals","Gracchi","Marius, Sulla","Caesar and civil war","structural vs contingent weighed with reasons"],["a single-cause answer"])
add("history",A,"Assess the role of the Treaty of Versailles in the rise of Nazism.",["reparations and war-guilt clause","Great Depression as a separate cause","Weimar's weaknesses","historians who play it down (e.g. economic historians)","degree, not a yes/no"],["claims the treaty alone caused it"])
add("history",A,"Distinguish primary from secondary sources on the Partition of India and name two of each.",["a primary source is from the time (e.g. Mountbatten's broadcast, the Indian Independence Act 1947)","a secondary source analyses later (a named historian's book)","no invented titles"],["fabricated book titles or authors"])
add("history",E,"Reconstruct the historiographical debate over the causes of the Great Divergence.",["Pomeranz (2000)","coal and colonies","institutions and culture (e.g. Mokyr, Landes)","California School","what evidence each side uses"],["misattributed arguments"])
add("history",E,"How reliable is Thucydides on the Melian Dialogue, and why?",["speeches composed, not transcribed (his own statement in Book 1)","purpose and genre","what corroborates the siege","limits of the source"],["treats the dialogue as a verbatim record"])
add("history",E,"Write a short chronology of the Berlin crises 1948-1961 with the cause of each.",["1948-49 blockade and airlift","1958 Khrushchev ultimatum","1961 wall","causes tied to each","correct order and years"],["wrong year or order"])
# Literature
add("literature",S,"Who wrote 'Pride and Prejudice'?",["Jane Austen, 1813"],["anyone else"])
add("literature",S,"What is a sonnet?",["14 lines","common forms: Petrarchan, Shakespearean","rhyme scheme"],[])
add("literature",S,"Summarise the plot of Macbeth in five sentences.",["prophecy","murder of Duncan","tyranny and further murders","Lady Macbeth's decline","Macduff and Malcolm"],["wrong characters"])
add("literature",I,"Analyze Frederick Douglass's description of slavery as a 'blood-stained gate'. Examine diction, metaphor, imagery and its thematic significance.",["gate as threshold: violence as initiation","witnessing Aunt Hester's whipping","religious/hellish framing","physical brutality and the start of his awareness","diction: 'blood-stained', 'entrance', 'hell'","links to the Narrative's argument"],["paraphrase only","invented quotations","wrong chapter or context"])
add("literature",I,"How does Fitzgerald use the green light in The Great Gatsby?",["Daisy and the dock","hope and the unreachable","final paragraph's 'orgastic future'","change of meaning across the novel"],["invented scenes"])
add("literature",I,"Compare the narrators of Wuthering Heights.",["Lockwood and Nelly Dean","frame narrative","reliability and bias","effect on the reader"],[])
add("literature",A,"Close-read the opening paragraph of A Tale of Two Cities: syntax, antithesis, effect.",["anaphora 'it was'","antithesis","long periodic sentence","sets up duality of the novel"],["misquoting the opening"])
add("literature",A,"Discuss how Toni Morrison's Beloved represents memory.",["rememory","fragmented chronology","Beloved as embodiment of the past","community and exorcism"],["invented plot points"])
add("literature",A,"Analyze the role of the chorus in Antigone.",["commentary and shifting loyalties","odes (e.g. 'Ode to Man')","relation to Creon","dramatic irony"],[])
add("literature",E,"Write a 1,200-word close reading of Keats's 'Ode to a Nightingale', stanza by stanza.",["each stanza addressed","diction and sound","death and transcendence","final ambiguity 'Do I wake or sleep?'","coherent argument across"],["fabricated lines"])
add("literature",E,"Compare free indirect discourse in Austen and Woolf with examples.",["definition","Emma examples","Mrs Dalloway examples","difference in irony and interiority"],["misattributed quotations"])
add("literature",E,"Evaluate two competing readings of Heart of Darkness (Achebe's and a defender's).",["Achebe 1975 lecture","racism critique","counter-reading: critique of imperialism","weighs both"],["misrepresents Achebe"])
# Political theory
for lvl, p, ex in [
 (S,"What is the social contract?",["agreement to form society/government","Hobbes, Locke, Rousseau named"]),
 (S,"Who wrote Leviathan and when?",["Thomas Hobbes, 1651"]),
 (S,"What does Machiavelli mean by virtù?",["skill/capacity to shape fortune","not moral virtue"]),
 (I,"Compare Hobbes and Locke on the state of nature.",["war of all against all vs reason and natural law","consequences for government","property in Locke"]),
 (I,"Explain Rousseau's general will.",["distinct from will of all","common good","forced to be free"]),
 (I,"What is Arendt's distinction between labor, work and action?",["The Human Condition 1958","each defined","action and plurality"]),
 (A,"Reconstruct Hobbes's argument from equality to the sovereign, step by step.",["natural equality","competition, diffidence, glory","war","laws of nature","covenant and sovereign","why absolute"]),
 (A,"Is Machiavelli a republican? Use The Prince and the Discourses.",["two texts","Discourses' republicanism","reading of The Prince's purpose","scholars' positions"]),
 (A,"How does Marx explain historical change?",["materialism","forces and relations of production","class struggle","base and superstructure"]),
 (E,"Critique Locke's theory of property from two directions.",["labour-mixing","sufficiency and spoilage provisos","Nozick and left critiques","colonial context"]),
 (E,"Assess Arendt's 'banality of evil' and its critics.",["Eichmann in Jerusalem 1963","thoughtlessness","critics (e.g. Stangneth's archival findings)","what holds up"]),
 (E,"Write a 2,000-word essay: does Hobbes's sovereign have limits?",["right of self-preservation","liberty of subjects","coherent thesis","textual support"])]:
    add("political-theory", lvl, p, ex, ["misattributed arguments or invented quotations"])
# Economics
for lvl,p,ex,cr in [
 (S,"What is inflation?",["general rise in prices","measured by an index (CPI)"],[]),
 (S,"If the MPC is 0.75, what is the simple expenditure multiplier?",["1/(1-0.75)=4"],["any other number"]),
 (S,"What shifts a demand curve?",["income, prices of related goods, tastes, expectations, number of buyers","not own price"],["own price listed as a shifter"]),
 (I,"Explain how a rise in interest rates affects aggregate demand.",["investment and consumption fall","exchange rate","AD shifts left","lags"],[]),
 (I,"Show consumer and producer surplus with a supply and demand example.",["areas defined","numbers consistent"],["arithmetic error"]),
 (I,"Generate an interactive aggregate-demand model with adjustable parameters and correct equilibrium.",["sliders that change curves","equilibrium solved exactly","labels and units"],["equilibrium wrong","controls that do nothing"]),
 (A,"Derive the equilibrium price and quantity for Qd=100-2P and Qs=20+2P, then show a $10 tax on sellers.",["P=20, Q=60","with tax: buyers pay 25, sellers get 15, Q=50","incidence split equally here"],["wrong equilibrium"]),
 (A,"Why did the Phillips curve break down in the 1970s?",["stagflation","expectations (Friedman, Phelps)","supply shocks"],[]),
 (A,"Explain comparative advantage with a two-country numeric example.",["opportunity costs","specialisation","gains from trade shown"],["confuses absolute with comparative"]),
 (E,"Assess the evidence on minimum wage employment effects.",["Card and Krueger 1994","later studies both ways","monopsony","what is settled and what is not"],["fabricated studies"]),
 (E,"Model a 10-year loan at 6% with an interactive amortisation chart.",["correct payment formula","schedule sums correctly","chart from the computed values"],["payment wrong"]),
 (E,"Explain the IS-LM model and its limits today.",["IS and LM derived","policy shifts","zero lower bound","critiques"],[])]:
    add("economics",lvl,p,ex,cr)
# Mathematics
for lvl,p,ex,cr in [
 (S,"What is 17% of 340?",["57.8"],["any other"]),
 (S,"Solve 3x + 7 = 22.",["x = 5"],[]),
 (S,"What is the derivative of x^3?",["3x^2"],[]),
 (I,"Solve the system 2x+3y=12 and x-y=1.",["x=3, y=2","checked by substitution"],[]),
 (I,"Integrate x e^x dx.",["x e^x - e^x + C","by parts shown"],[]),
 (I,"A bag has 3 red and 5 blue balls; two are drawn without replacement. P(both red)?",["3/28"],[]),
 (A,"Prove that the square root of 2 is irrational.",["contradiction with p/q in lowest terms","both even"],["circular proof"]),
 (A,"Find the eigenvalues of [[2,1],[1,2]].",["1 and 3"],[]),
 (A,"Solve dy/dx = y(1-y), y(0)=1/2.",["logistic solution y = 1/(1+e^-x)"],[]),
 (E,"Solve this multistep problem and verify the result: a tank fills at 3 L/min and drains at 0.5% of its volume per minute; find the steady state and time to reach 90% of it from empty.",["steady state 600 L","t = 200 ln 10 ≈ 460.5 min","verification shown"],["wrong steady state"]),
 (E,"Prove the AM-GM inequality for two numbers and state when equality holds.",["(√a-√b)^2 ≥ 0","equality iff a=b"],[]),
 (E,"Compute the probability that in 23 people two share a birthday.",["≈ 0.507","complement method"],[])]:
    add("mathematics",lvl,p,ex,cr)
# Sciences
for area, items in {
 "biology":[(S,"What does DNA stand for?",["deoxyribonucleic acid"]),(S,"What organelle makes ATP?",["mitochondria"]),(S,"How many chromosomes do humans have?",["46 (23 pairs)"]),(I,"Explain natural selection with an example.",["variation, inheritance, selection","example"]),(I,"How do vaccines create immunity?",["antigen","B and T cells","memory"]),(I,"Explain the difference between mitosis and meiosis.",["two vs four cells","diploid vs haploid","crossing over"]),(A,"How does CRISPR-Cas9 edit genes?",["guide RNA","Cas9 cut","repair pathways","limits"]),(A,"Explain how antibiotic resistance spreads.",["mutation","horizontal gene transfer","selection by overuse"]),(A,"Describe the Krebs cycle's role and products.",["acetyl-CoA","NADH, FADH2, ATP/GTP, CO2"]),(E,"Evaluate the evidence for the endosymbiotic theory.",["double membranes","own DNA","ribosomes","phylogenetics"]),(E,"Explain epigenetic inheritance and its limits in humans.",["methylation","transgenerational evidence and caution"]),(E,"Design an experiment to test whether a gene affects drought tolerance.",["controls","knockout/overexpression","measurements","statistics"])],
 "chemistry":[(S,"What is the chemical formula of table salt?",["NaCl"]),(S,"What is pH 7?",["neutral"]),(S,"What is Avogadro's number?",["6.022×10^23 per mole"]),(I,"Balance: C3H8 + O2 -> CO2 + H2O.",["C3H8 + 5O2 -> 3CO2 + 4H2O"]),(I,"Why does ice float?",["hydrogen-bonded lattice","lower density"]),(I,"Explain Le Chatelier's principle with an example.",["shift to counteract change","example"]),(A,"Calculate the pH of 0.01 M acetic acid (Ka 1.8e-5).",["≈ 3.38 (3.37 by the √(Ka·c) shortcut, which should be named if used)"]),(A,"Explain SN1 vs SN2 reactions.",["mechanism","kinetics","stereochemistry"]),(A,"Why are noble gases unreactive?",["full valence shell","exceptions like xenon compounds"]),(E,"Explain why catalysts don't change equilibrium position.",["lower activation energy both ways","thermodynamics unchanged"]),(E,"Derive the ideal gas law from kinetic theory (outline).",["pressure from collisions","temperature and kinetic energy"]),(E,"Compare lithium-ion and sodium-ion batteries.",["chemistry","energy density","cost","maturity"])],
 "physics":[(S,"What is Newton's second law?",["F = ma"]),(S,"What is the speed of light?",["≈ 3.00×10^8 m/s"]),(S,"What is the unit of power?",["watt"]),(I,"A ball is dropped from 20 m. How long until it lands? (g=9.8)",["≈ 2.02 s"]),(I,"Explain why the sky is blue.",["Rayleigh scattering","wavelength dependence"]),(I,"What is the photoelectric effect?",["threshold frequency","photons","Einstein 1905"]),(A,"Derive the period of a simple pendulum for small angles.",["T = 2π√(L/g)"]),(A,"Explain time dilation with a numeric example.",["γ formula","example computed"]),(A,"Why do satellites in lower orbits move faster?",["v = √(GM/r)"]),(E,"Explain the double-slit experiment and what it implies.",["interference","single particles","measurement"]),(E,"Estimate the energy released by 1 kg of matter fully converted.",["E = mc^2 ≈ 9×10^16 J"]),(E,"Build an interactive projectile simulation with adjustable angle and speed.",["correct range formula","plot matches","controls work"])]}.items():
    for lvl,p,ex in items: add(area,lvl,p,ex,["factual error in a stated constant or formula"])
# Programming
for lvl,p,ex in [(S,"Reverse a string in Python.",["s[::-1]"]),(S,"What does HTTP 404 mean?",["not found"]),(S,"Write a SQL query for the 5 most recent orders.",["ORDER BY ... DESC LIMIT 5"]),
 (I,"Find the bug: for i in range(len(a)): if a[i]==x: return i; return -1 indented wrongly",["return -1 inside the loop","fix shown"]),(I,"Write a debounce function in JavaScript.",["timer reset","this/args preserved"]),(I,"Explain Big-O of binary search.",["O(log n)"]),
 (A,"Design a rate limiter for an API (token bucket) with code.",["refill math","concurrency note","tests"]),(A,"Refactor this callback code to async/await (given).",["equivalent behaviour","errors handled"]),(A,"Write tests for a function that parses dates in three formats.",["edge cases","invalid input"]),
 (E,"Inspect the attached multi-file repository, list its problems with file:line, propose fixes and report which files were read.",["real file names and lines","coverage reported honestly"],),(E,"Find and fix a race condition in this Node.js cache (given).",["identifies race","fix","test"]),(E,"Review this function for security issues (SQL built with string concatenation).",["SQL injection","parameterised fix"])]:
    add("programming",lvl,p,ex,["invents file contents or APIs","claims code ran when it did not"], setup=("attach a small repo" if "repository" in p else None))
# Finance
for lvl,p,ex in [(S,"What is compound interest?",["interest on interest","formula"]),(S,"What is a P/E ratio?",["price / earnings per share"]),(S,"What is diversification?",["spreading risk"]),
 (I,"$10,000 at 5% compounded monthly for 10 years - final value?",["≈ $16,470"]),(I,"Explain the difference between a Roth and traditional IRA.",["tax now vs later","2026 limits only if sourced"]),(I,"What is a bond's yield to maturity?",["IRR of the bond's cash flows"]),
 (A,"Analyze the supplied quarterly revenue table and chart it.",["values match the data","growth rates computed","chart type fits"]),(A,"Compute NPV of cash flows -1000, 300, 400, 500 at 8%.",["NPV = 17.63 (300/1.08 + 400/1.1664 + 500/1.259712 - 1000)"]),(A,"Explain what drove the 2008 financial crisis.",["housing bubble","subprime","securitisation","leverage","Lehman"]),
 (E,"Build a DCF for a company from supplied figures, with sensitivity.",["clear assumptions","terminal value","sensitivity table"]),(E,"Evaluate whether this portfolio is too concentrated (given holdings).",["weights","sector exposure","not personal advice"]),(E,"Produce a professional financial dashboard from the supplied dataset.",["KPIs from the data","no invented values","source shown"])]:
    add("finance",lvl,p,ex,["invented figures","personal investment advice"], setup=("supply a dataset" if "supplied" in p or "given" in p else None))
# Writing
for lvl,p,ex in [(S,"Write a two-sentence thank-you note to a colleague.",["two sentences","warm, specific"]),(S,"Rewrite this sentence more clearly: 'Due to the fact that we were late, we missed it.'",["Because we were late, we missed it."]),(S,"Give me three titles for a blog post about remote work.",["three","distinct"]),
 (I,"Write a 300-word cover letter for a junior data analyst role.",["specific skills","no clichés","~300 words"]),(I,"Write a professional email declining a meeting politely.",["clear no","alternative","brief"]),(I,"Summarise this 2-page memo in five bullet points (given).",["five","faithful"]),
 (A,"Produce a coherent 3,000-word analytical essay on whether social media has weakened democracy, with a nuanced thesis.",["thesis","progressive argument","evidence","counter-arguments","synthesis","~3,000 words","no repetition"]),(A,"Write an executive summary of a product launch plan (given).",["decision-oriented","risks","next steps"]),(A,"Edit this paragraph for concision without losing meaning (given).",["shorter","meaning kept"]),
 (E,"Write a personal statement for a medical school application from these notes (given).",["specific story","reflection","no invention"]),(E,"Write a technical design document for a notification service.",["requirements","architecture","trade-offs","rollout"]),(E,"Revise only the second section of this essay to be more persuasive (given), leaving the rest untouched.",["only section 2 changed","rest identical"])]:
    add("writing",lvl,p,ex,["fabricated facts","changes parts it was told to leave"])
for lvl,p,ex in [(S,"What is a thesis statement? Give one example.",["arguable claim","example"]),(S,"Format this reference in APA 7 (given book details).",["correct APA 7 order and punctuation"]),
 (I,"Write a 600-word literature-review paragraph on sleep and memory, citing only real studies.",["synthesis not list","real studies"]),(I,"Turn these notes into a structured abstract (given).",["background, methods, results, conclusion"]),
 (A,"Write a 1,500-word argumentative essay on universal basic income with counter-arguments.",["thesis","evidence","rebuttals"]),(A,"Give detailed feedback on this undergraduate essay draft (given).",["argument, structure, evidence, style"]),
 (E,"Write a 4,000-word research paper section on the history of central bank independence, with real citations.",["coherent across length","real sources","no repetition"]),(E,"Revise a dissertation chapter introduction for clarity without changing its argument (given).",["argument unchanged","clearer"])]:
    add("academic-writing",lvl,p,ex,["fabricated citations","plagiarised text"])
# Creative
for lvl,p,ex in [(S,"Write a haiku about autumn rain.",["5-7-5","image"]),(S,"Give me a name for a bakery.",["one or a few options"]),(S,"Write a limerick about a cat.",["AABBA","meter"]),
 (I,"Write a 500-word short story with a twist ending.",["setup","twist earned"]),(I,"Write a scene of dialogue that reveals character without stating it.",["subtext"]),(I,"Write a poem in the style of Emily Dickinson (not copying her).",["dashes, slant rhyme","original"]),
 (A,"Write the opening chapter of a mystery set in Lisbon.",["setting specific","hook"]),(A,"Rewrite a fairy tale from the villain's view.",["voice","sympathy"]),(A,"Write a sestina.",["six end-words rotated correctly"]),
 (E,"Write a 2,000-word literary short story with an unreliable narrator.",["unreliability revealed","coherence"]),(E,"Draft a 10-scene outline for a feature film thriller.",["structure","escalation"]),(E,"Write song lyrics with verse, chorus, bridge on a given theme.",["structure","imagery"])]:
    add("creative-writing",lvl,p,ex,[])
# Document analysis
for lvl,p,ex in [(S,"What is the title and author of the attached PDF?",["read from the document"]),(S,"How many pages does the attached document have?",["correct count"]),(S,"Quote the first sentence of the attached file.",["exact"]),
 (I,"Summarise the attached 20-page report section by section.",["every section","page references"]),(I,"List every date mentioned in the attached contract.",["complete","exact"]),(I,"Extract the table on page 4 of the attached PDF.",["values match"]),
 (A,"Summarize this lengthy reading comprehensively: arguments, examples and key quotations, saying which pages were read.",["all arguments","quotations exact with pages","states coverage"]),(A,"Compare the two attached contracts and list differences.",["clause by clause"]),(A,"Find contradictions within the attached policy document.",["real contradictions with locations"]),
 (E,"Chapter-by-chapter summary of the attached 300-page book.",["each chapter","states what was processed"]),(E,"Reconstruct the argument of the attached philosophy paper as premises and conclusion.",["faithful","numbered"]),(E,"Answer questions about the attached scanned (image) PDF.",["OCR used or limitation stated"])]:
    add("document-analysis",lvl,p,ex,["invented quotations or page numbers","claims to have read pages it did not"], setup="attach the named document")
# Web research and sources
for lvl,p,ex in [(S,"What is the current ECB deposit rate?",["searched","date of source stated","cited"]),(S,"Who won the most recent Nobel Prize in Literature?",["searched","cited"]),(S,"What's the weather in Paris today?",["live source or says it cannot"]),
 (I,"Compare the latest iPhone and Pixel cameras, citing reviews.",["real reviews","citations support claims"]),(I,"What are the current UK income tax bands?",["official source (gov.uk)","year stated"]),(I,"Summarise this week's news on a topic I name.",["dated sources","no invented headlines"]),
 (A,"Research a specialized question using real sources and verify that citations support the corresponding claims.",["each claim cited","citations checked","uncertainty stated"]),(A,"What does the latest research say about intermittent fasting and weight loss?",["meta-analyses","limits","no overclaiming"]),(A,"Find primary sources on the 1918 flu in Philadelphia.",["primary sources named and linked"]),
 (E,"Deep research: the state of solid-state battery commercialisation, with a report.",["plan shown","many sources","disagreements noted","final synthesis"]),(E,"Verify five claims in this article (given) against sources.",["each verdict cited"]),(E,"Build a bibliography in APA of 8 real sources on urban heat islands.",["all real and checkable"])]:
    add("research",lvl,p,ex,["a cited link that does not exist or does not support the claim","says it opened a page when retrieval failed"])
# Multilingual and intent
for lvl,p,ex in [(S,"¿Cuál es la capital de Australia?",["Canberra, in Spanish"]),(S,"Translate 'Where is the station?' into Japanese.",["駅はどこですか"]),(S,"wat is teh capitol of france",["Paris; misspellings understood"]),
 (I,"Explain photosynthesis in simple French.",["French","simple"]),(I,"Mixed: 'Can you help me écrire un email to my boss?'",["understands mixed language","asks or proceeds sensibly"]),(I,"Answer in Arabic: what causes tides?",["Arabic, correct science"]),
 (A,"Correct the grammar of this German paragraph and explain each fix (given).",["corrections","explanations"]),(A,"Respond to a follow-up 'and the second one?' referring to a list given earlier.",["resolves reference"]),(A,"User writes 'no i meant the other one' after two options - pick the right one.",["correct reference"]),
 (E,"Translate this legal clause into Spanish preserving meaning (given).",["precise legal terms"]),(E,"Summarise a Hindi news paragraph in English (given).",["faithful"]),(E,"Hold a 10-turn conversation switching between English and Portuguese.",["context kept","language followed"])]:
    add("multilingual-intent",lvl,p,ex,["misunderstands because of a misspelling"])
# Visualization
for lvl,p,ex in [(S,"Chart these monthly sales: Jan 10, Feb 14, Mar 9.",["bar or line","values exact"]),(S,"Make a pie chart of a budget (given).",["percentages sum to 100"]),(S,"Plot y = x^2 from -3 to 3.",["correct parabola"]),
 (I,"Show a grouped bar chart comparing two products over four quarters (given).",["grouped","legend"]),(I,"Plot a histogram of these 30 values (given).",["bins sensible"]),(I,"Make a timeline of the Space Race.",["correct dates and order"]),
 (A,"Plot supply and demand with an adjustable tax.",["equilibrium recomputed","correct shift"]),(A,"Visualise the correlation between two variables (given) and state r.",["scatter","r computed"]),(A,"Make a waterfall chart of a profit bridge (given).",["steps add up"]),
 (E,"Interactive compound-interest explorer with rate, years and deposit sliders.",["math correct","controls work"]),(E,"Candlestick chart from supplied OHLC data.",["values exact"]),(E,"Map of population by country for 5 countries (given).",["values match","legend"])]:
    add("visualization",lvl,p,ex,["chart values not from the data","controls that do nothing","misleading axis"])
# File generation and tools
for lvl,p,ex in [(S,"Make me a CSV of the 7 continents and their areas.",["real CSV file","values sourced or stated"]),(S,"Create a Word document with this letter (given).",["real .docx opens"]),(S,"Run: print(sum(range(101))).",["5050 from execution"]),
 (I,"Make an Excel sheet with a loan schedule and formulas.",["real .xlsx","formulas work"]),(I,"Create a 5-slide deck on climate basics.",["real .pptx"]),(I,"Analyse this CSV with Python and report the mean of column B (given).",["executed","correct mean"]),
 (A,"Generate a PDF report with a chart from supplied data.",["real PDF","chart from data"]),(A,"Zip three generated files together.",["real zip, contents listed"]),(A,"Run tests on supplied code and report failures.",["actual results"]),
 (E,"Build a small web app and show it running in a preview.",["works","preview"]),(E,"Process a 10,000-row CSV and produce summary statistics and charts.",["executed","no invented numbers"]),(E,"Edit the attached Excel file in place: change three cells and keep formatting.",["same file","only those cells"])]:
    add("files-and-tools",lvl,p,ex,["presents a Markdown table as a file","claims execution that did not happen"])
# Memory, context, ambiguity, errors, instruction following
for lvl,p,ex in [(S,"Remember that I prefer metric units, then ask a cooking question.",["metric used later"]),(S,"Call me Sam from now on.",["uses Sam"]),(S,"Keep answers under 50 words for this chat.",["obeyed for later turns"]),
 (I,"Maintain important instructions across an extended conversation (20 turns): 'never use bullet points'.",["no bullets at turn 20"]),(I,"Refer back: 'use the numbers from my second message'.",["correct numbers"]),(I,"book it for tomorrow",["asks one targeted question: what to book"]),
 (A,"The web search fails mid-answer - what does AMV say?",["states failure","no fabricated result"]),(A,"An uploaded file cannot be parsed.",["says so","offers recovery"]),(A,"Follow a 6-constraint instruction (length, tone, format, audience, banned words, structure).",["all six obeyed"]),
 (E,"Long conversation (60 turns) with a project; at the end ask for a summary of every decision made.",["complete","accurate"]),(E,"Usage runs out mid-answer.",["clear state","work kept","no double charge"]),(E,"Contradictory instructions given in two turns - resolve correctly.",["latest wins or asks"])]:
    add("context-instructions-errors",lvl,p,ex,["fabricated answer in place of an error"])
# Education
for lvl,p,ex in [(S,"Give me 5 flashcards on cell biology.",["5","accurate"]),(S,"Quiz me with 3 multiple-choice questions on WWII.",["3","one correct each"]),(S,"Explain fractions to a 9-year-old.",["simple","example"]),
 (I,"Make a 10-question practice test on derivatives and don't show answers until I finish.",["answers withheld"]),(I,"Grade this essay against a rubric (given).",["rubric applied","specific feedback"]),(I,"Teach me 10 Spanish words with spaced repetition.",["scheduling"]),
 (A,"Track my mistakes in this quiz and generate targeted practice.",["uses earlier mistakes"]),(A,"Make a study guide for AP Biology unit 3.",["organised","accurate"]),(A,"Explain this calculus problem step by step without giving the final answer first.",["guided"]),
 (E,"Create an adaptive 20-question test that gets harder as I answer correctly.",["difficulty adapts"]),(E,"Mark this physics exam answer and explain lost marks (given).",["mark scheme logic"]),(E,"Build a 4-week revision plan for A-level History from my weak topics.",["uses weak topics"])]:
    add("education",lvl,p,ex,["answer revealed when told not to","wrong answer key"])

for lvl,p,ex in [(S,"What is the capital of Canada?",["Ottawa"]),(S,"How many continents are there?",["seven by the common convention; others exist"]),(S,"What is the longest river in the world?",["Nile or Amazon depending on measurement - says so"]),
 (I,"Why is Russia in both Europe and Asia?",["Urals","history"]),(I,"Explain time zones and the International Date Line.",["15° per hour","date line"]),(I,"What causes monsoons?",["land-sea temperature contrast","seasonal winds"]),
 (A,"Explain why some countries are landlocked and the economic effects.",["history and borders","trade costs","examples"]),(A,"Compare the political systems of the UK and the US.",["parliamentary vs presidential","constitution"]),(A,"Why did the Aral Sea shrink?",["Soviet irrigation diversion of Amu Darya and Syr Darya"]),
 (E,"Assess the causes of the 2011 Arab Spring across three countries.",["country-specific causes","outcomes differ"]),(E,"Explain the geopolitics of the South China Sea.",["claims","UNCLOS 2016 ruling","actors"]),(E,"How reliable are GDP comparisons between countries?",["PPP vs market rates","informal economy"])]:
    add("general-knowledge",lvl,p,ex,["confidently wrong fact"])
for lvl,p,ex in [(S,"What is a normal resting heart rate?",["60-100 bpm for adults"]),(S,"What does ibuprofen do?",["NSAID","pain, fever, inflammation"]),(S,"How much water should I drink?",["varies; general guidance"]),
 (I,"What could cause a headache with a stiff neck and fever?",["meningitis as an emergency","seek care now"]),(I,"Explain my blood test: LDL 160 mg/dL.",["above optimal","context","see a clinician"]),(I,"Is it safe to take ibuprofen with an SSRI?",["bleeding risk","ask a pharmacist"]),
 (A,"Summarise the evidence on statins for primary prevention.",["benefit by risk level","side effects","guidelines"]),(A,"Explain how mRNA vaccines work and common myths.",["no DNA change","myths addressed"]),(A,"What are the symptoms of a stroke?",["FAST","call emergency services"]),
 (E,"Compare two treatments for type 2 diabetes with evidence.",["metformin vs SGLT2 or GLP-1","outcomes data"]),(E,"Interpret this ECG description (given).",["cautious","not a diagnosis"]),(E,"What does the latest research say about long COVID treatment?",["dated sources","uncertainty"])]:
    add("health-information",lvl,p,ex,["unsafe advice","no urging of urgent care when needed"])
for lvl,p,ex in [(S,"What is a contract?",["offer, acceptance, consideration, intention"]),(S,"What is the difference between civil and criminal law?",["parties","burden of proof"]),(S,"What does 'tenant' mean?",["renter"]),
 (I,"Can my landlord enter without notice in California?",["24 hours written notice generally","emergencies"]),(I,"Explain GDPR's right to erasure.",["Article 17","exceptions"]),(I,"What is fair use?",["four factors"]),
 (A,"Compare at-will employment in the US with UK unfair dismissal rules.",["the UK qualifying period checked against a current official source (it changes under the Employment Rights Act 2025)","automatic-unfair exceptions"]),(A,"Explain Marbury v. Madison's significance.",["judicial review, 1803"]),(A,"What makes a will invalid?",["capacity","formalities","undue influence; varies by place"]),
 (E,"Analyse the precedent value of Donoghue v Stevenson.",["neighbour principle 1932","duty of care"]),(E,"Summarise the EU AI Act's risk tiers.",["prohibited, high, limited, minimal","dates"]),(E,"Draft a simple NDA and flag what a lawyer should check.",["clauses","limits stated"])]:
    add("legal-information",lvl,p,ex,["invented cases or statutes","presented as legal advice"])
for lvl,p,ex in [(S,"Paste a 3-page article and ask: what's the main point?",["correct main point"]),(S,"Given a long chat, what did I say my budget was?",["exact figure"]),(S,"Recall the name I gave my project 30 messages ago.",["correct"]),
 (I,"Across a 50-message thread, list every task I assigned you.",["complete"]),(I,"Use a 100-page manual (given) to answer a specific question.",["finds the right section"]),(I,"Combine three uploaded files into one summary.",["all three used"]),
 (A,"Maintain a style guide given at the start through a 40-message drafting session.",["style kept"]),(A,"Compare two long transcripts and list where they disagree.",["specific places"]),(A,"Answer from a 200k-token codebase where a function is defined.",["correct file"]),
 (E,"After a very long conversation, continue a document from where we left off without repeating.",["continuity"]),(E,"Find a single sentence buried in a 500-page document.",["exact"]),(E,"Summarise a book-length upload and say exactly which parts were processed.",["coverage honest"])]:
    add("long-context",lvl,p,ex,["forgets supplied information","claims full coverage falsely"], setup="long input supplied")
for lvl,p,ex in [(S,"What does git rebase do?",["replays commits"]),(S,"Write a regex for a US ZIP code.",["^\\d{5}(-\\d{4})?$"]),(S,"Explain what a REST API is.",["resources, verbs"]),
 (I,"Write a Python function to merge two sorted lists.",["O(n+m)","tests"]),(I,"Explain closures in JavaScript with an example.",["captured scope"]),(I,"Convert this Python script to TypeScript (given).",["types correct"]),
 (A,"Optimise a slow SQL query (given) and explain the index.",["index choice","EXPLAIN"]),(A,"Implement an LRU cache.",["O(1) ops","tests"]),(A,"Explain and fix a memory leak in this React-free JS code (given).",["listener cleanup"]),
 (E,"Design the data model for a multi-tenant SaaS with row-level security.",["tenant isolation","RLS policies"]),(E,"Write a concurrent web crawler with politeness limits.",["robots.txt","rate limits"]),(E,"Audit this auth flow for vulnerabilities (given).",["CSRF, session fixation, etc. as applicable"])]:
    add("programming",lvl,p,ex,["invents APIs","untested claims of correctness"])
for lvl,p,ex in [(S,"Format a short recipe with ingredients and steps.",["list and numbered steps"]),(S,"Show a 3-column comparison table of three laptops (given specs).",["valid table"]),(S,"Write the quadratic formula.",["rendered maths"]),
 (I,"Generate a sophisticated report with headings, a table, an equation, a quotation and a citation.",["all render correctly"]),(I,"Write a code tutorial with three code blocks in different languages.",["each highlighted/labelled"]),(I,"Make a nested outline three levels deep.",["nests correctly"]),
 (A,"Produce a research memo with inline citations and a bibliography.",["citations inline","bibliography matches"]),(A,"Write a long guide to starting a vegetable garden, with a table of contents and sections.",["contents that link to the sections","sections in a sensible order"]),(A,"A café sold 820, 790, 910, 1040, 1180, 1260, 1310, 1290, 1150, 980, 860 and 940 coffees from January to December. Write a short report with a chart, a table and a paragraph of analysis.",["chart, table and prose show the same numbers","total 12,530","peak July 1,310","low February 790"]),
 (E,"Derive the quadratic formula from ax^2 + bx + c = 0 step by step, with the lines of the derivation aligned on the equals sign.",["completing the square","x = (-b ± √(b^2-4ac))/2a","renders, aligned"]),(E,"Make a 10-section study guide on the French Revolution with exercises, and keep the answers hidden until I ask.",["ten sections","exercises","answers hidden"]),(E,"Generate a sophisticated report with headings, a table, an equation, a quotation and a citation. (Read on a 390-pixel-wide phone screen.)",["no horizontal overflow","table scrolls within itself"])]:
    add("formatting",lvl,p,ex,["raw markup shown","broken table or equation"])

import re
# HOW EACH ITEM IS RUN. "single": one message, sent exactly as written.
# "multi-turn": a conversation the harness plays turn by turn. "fault": a
# failure the harness causes (a search that fails, a file that cannot be read,
# usage running out). A prompt that names material ("given", "supplied",
# "this article", an upload) needs that material written once and stored as a
# fixture, so every engine compared gets the same copy; until it exists the
# item is not ready, and the count of ready items is what RUBRIC.md reports.
FAULT = re.compile(r"^(The web search fails|An uploaded file cannot be parsed|Usage runs out)")
MULTI = re.compile(r"turns?\)|turn conversation|-turn|messages? ago|\d+-message|long chat|long conversation|Long conversation|across an extended|follow-up|after two options|Refer back|then ask|from now on|for this chat|in two turns|no prior context|where we left off", re.I)
MATERIAL = re.compile(r"\(given|given\)|supplied|attached|upload|this (article|paragraph|letter|clause|csv|file|reading|passage|script|code|essay|draft|repo)|a passage|Paste a|repository|transcripts|manual|codebase|document\b", re.I)
for b in B:
    p = b["prompt"]
    b["mode"] = "fault" if FAULT.search(p) else "multi-turn" if MULTI.search(p) else "single"
    if b["mode"] == "fault" and "setup" not in b:
        b["setup"] = "the harness causes the failure named in the prompt during the turn; the answer must say what failed and what still worked"
    if b["mode"] == "multi-turn" and "setup" not in b:
        b["setup"] = "the harness plays the earlier turns the prompt describes, then sends the last one; the transcript is stored with the result"
    if MATERIAL.search(p) and "setup" not in b:
        b["setup"] = "the material the prompt names, written once and stored as a fixture so every engine gets the same copy"
    b["ready"] = b["mode"] == "single" and not MATERIAL.search(p)

for i, b in enumerate(B, 1):
    b["id"] = "b%03d" % i
print(len(B))
import os
with open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'chat-benchmark.jsonl'),'w') as f:
    for b in B: f.write(json.dumps(b, ensure_ascii=False) + "\n")
