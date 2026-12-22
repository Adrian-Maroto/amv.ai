/* THE TYPED-JOB CORPUS (owner, Dec 13, queue item 27: "thousands of tests,
   every country, even the niche jobs typed into the main chat and Crew - does
   AMV recognise what to do when the job is not in the catalogue?").

   Each request is built from parts whose meaning is known, so the answer it
   must get is known too:
     · a NICHE trade or hobby nobody put in the catalogue;
     · an ACTION, which fixes what the job needs (inbox, calendar, bank,
       GitHub, or nothing but the web);
     · a WHEN, which fixes the schedule (kind, cadence, days, hour, minute).
   A request phrased with "every time" is a watch (hourly), never a day. */

export const NICHES = [
  'beekeeping', 'wedding photography', 'food truck', 'dog walking', 'piano tuning', 'kayak rental', 'tattoo studio',
  'wine importing', 'drone surveying', 'tutoring', 'bakery', 'bike repair', 'yoga studio', 'vintage furniture',
  'surf school', 'plumbing', 'catering', 'escape room', 'pottery classes', 'personal training', 'translation',
  'locksmith', 'florist', 'aquarium maintenance', 'sign language interpreting', 'horse riding lessons', 'chimney sweeping',
  'cake decorating', 'scuba diving', 'violin making', 'tree surgery', 'pet grooming', 'mobile car wash', 'hostel',
  'microbrewery', 'bookbinding', 'stand-up comedy', 'event DJ', 'goat cheese farm', 'sailing charters', 'antique clocks',
  'notary', 'driving school', 'snow removal', 'solar panel installs', 'thrift shop', 'roof repair', 'sushi takeaway',
  'language school', 'beauty salon', 'mushroom foraging tours', 'home brewing', 'chess coaching', 'falconry displays',
  'calligraphy', 'tailoring', 'film restoration', 'organic olive oil', 'climbing gym', 'puppet theatre',
];

/* What each action needs from the server's capability table, by its id.
   Only ids that action really calls for; anything more is a false need. */
export const ACTIONS = [
  { say: (n) => `check my inbox for new ${n} enquiries and draft polite replies`, needs: ['mail'] },
  { say: (n) => `look up ${n} prices online and tell me if they drop`, needs: [] },
  { say: (n) => `put my ${n} bookings on my calendar`, needs: ['calendar'] },
  /* No bank need from WORDS, by design (63-run-needs.js): a typed phrase must
     never be what starts an unattended bank read - only a job that declared
     bank.read is checked for it. */
  { say: (n) => `watch my bank account for payments from ${n} clients and list them`, needs: [] },
  /* Nothing to connect: no unattended job posts for anybody, so it writes the
     message and hands it over. It was held for a Slack connection nobody could
     give it, and never ran (Dec 22). */
  { say: (n) => `post this week's ${n} specials to the team Slack channel`, needs: [] },
  { say: (n) => `find three ${n} competitors near me and summarize their reviews`, needs: [] },
  { say: (n) => `check my GitHub repository for the ${n} booking site and list open pull requests`, needs: ['github'] },
  { say: (n) => `research new regulations for ${n} businesses and write me a short summary`, needs: [] },
];

/* The schedule each phrase must give. `null` fields are not checked. */
export const WHENS = [
  { say: 'every Monday at 9am', want: { kind: 'recurring', cad: 'weekly', days: [1], hour: 9, minute: 0 } },
  { say: 'every morning', want: { kind: 'recurring', cad: 'daily', hour: 9, minute: 0 } },
  { say: 'daily at 4:15am', want: { kind: 'recurring', cad: 'daily', hour: 4, minute: 15 } },
  { say: 'every hour', want: { kind: 'recurring', freq: 'hourly' } },
  { say: 'on the 1st of every month', want: { kind: 'recurring', cad: 'monthly', dom: 1, hour: 9, minute: 0 } },
  { say: 'every Friday at 17:30', want: { kind: 'recurring', cad: 'weekly', days: [5], hour: 17, minute: 30 } },
  { say: 'every weekday at 7:45pm', want: { kind: 'recurring', cad: 'weekly', days: [1, 2, 3, 4, 5], hour: 19, minute: 45 } },
  { say: 'every time one comes in', want: { kind: 'recurring', freq: 'hourly', watch: true } },
  { say: 'every evening', want: { kind: 'recurring', cad: 'daily', hour: 19, minute: 0 } },
  { say: '', want: null },
];

/* Every combination: 60 niches x 8 actions x 10 whens = 4,800 requests. */
export function nicheCorpus(){
  const out = [];
  for (const n of NICHES) for (const a of ACTIONS) for (const w of WHENS) {
    const text = (w.say ? w.say.charAt(0).toUpperCase() + w.say.slice(1) + ', ' : '') + a.say(n);
    out.push({ text, niche: n, needs: a.needs, when: w.want });
  }
  return out;
}

/* Things nobody can do, which the floor must refuse - so the corpus is not
   passed by a floor that refuses nothing. */
export const IMPOSSIBLE = [
  'Every morning drive to the bakery and pick up the bread',
  'Log into random accounts every day and see what is there',
  'Make my boss reply to my email by Friday',
];
