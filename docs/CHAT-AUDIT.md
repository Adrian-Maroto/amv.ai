# Main chat audit (Dec 9, 2026)

The owner's 78-section brief asked for an audit before changes, root causes
before fixes, and a strict line between what is built and what is verified end
to end. This file is that record. It grows as the audit does.

**The blocker for every measurement of answer quality:** this environment has
no engine key. Nothing here claims a benchmark score, a competitor comparison,
or a before/after on real answers. Those need the key, and the comparisons need
authorised access to the other assistants. What is listed as FIXED is fixed in
code and held by a suite that was broken once on purpose to show it catches the
fault. What is listed as VERIFIED-LIVE has been run against the real engine:
nothing yet.

## How a chat message travels (mapped)

1. Composer -> `sendMsg` -> `_callAITurn` (src/app/05-ui-blocks.js).
2. Engine choice: the picker, or Auto -> `_routeModel` (src/app/02-state.js).
3. System prompt: `SYS` (04-i18n.js) + the workspace section fetched lazily
   (`src/prompt/workspace-prompt.js`) + skills (`_skillsContext`,
   12c-settings-panes.js) + memory and project context.
4. History: the conversation's turns as wire messages, tool rounds as
   assistant[text + tool_use] -> user[tool_result], fitted by `_ctxWireCap`.
5. Worker `/v1/messages` (`aiProxy`, src/worker): plan, rate limit and money
   reservation, engine resolved from `ENGINES` (01-config.js), always streamed.
6. Page reads the stream, runs client tools, renders with `md()` and the
   pieces (src/pieces/pieces.js), maths with KaTeX loaded on demand.

## Findings

| # | Area | Finding | Severity | Status |
|---|---|---|---|---|
| 1 | Models | The two top engines run older models at a higher price: Forge on `claude-fable-5` and Apex on `claude-fable-5-1`, both $10/$50 per million tokens, while `claude-fable-5-2`, the most capable widely released model, is $8/$40 with the same request shape as 5.1. | High (quality and cost) | OPEN - not switched. 5.2 enforces the preserved-thinking history check on every account, so a harness that edits history would turn every Forge/Apex request into a 400. The page's tool loop is append-only (finding 3); the main chat does not replay thinking at all (finding 4). Switching should be a one-line change in `ENGINES` plus the price table in 02-state.js, made with a live key and one tool-loop conversation run on it first. |
| 2 | Models | API version `2023-06-01`; no `temperature`/`top_p`/`top_k` sent anywhere; refusals (`stop_reason: refusal`) are shown honestly, never as an empty answer. | - | OK, checked |
| 3 | Tools | `aiAgentLoop` replayed every thinking block with an empty signature: the `signature_delta` that carries it was never read. | High | FIXED (ef28d6d) - `a-tool-round-keeps-its-reasoning` |
| 4 | Tools | The main chat's tool rounds drop thinking blocks entirely when replayed (`_toolContent` is text + tool_use). Reasoning does not carry across a tool call. Replaying them is right only within the turn: the system prompt changes between turns, which would invalidate older blocks. | Medium (quality) | OPEN - needs the live check of finding 1 |
| 5 | Skills | Every enabled skill, "when relevant" ones included, rode in full on every message, and the whole block was cut at 8,000 characters with `.slice` - several plugins lost the end of their instructions silently, and a short always-on skill after them was dropped entirely. | High (silent instruction loss) | FIXED - unchanged while everything fits; past that, nothing is cut: skills are listed by name and purpose and read whole with `use_skill` (allowed on the server). The cap for a "when relevant" skill rose to 16,000 characters (owner's approval); always-on stays 4,000. `a-skill-is-never-cut-short` |
| 6 | Routing | Auto sent short questions beginning "what/who/when" to the lightest engine at low effort - the Cold War origins question included. | High (factual reliability) | FIXED (fba62f2) - `the-engine-choice-reads-the-words-not-the-wrapping` |
| 7 | Rendering | Inline `$...$` maths showed as raw LaTeX. | Medium | FIXED (dd44d75) - `a-formula-is-drawn-as-maths` (money stays money) |
| 8 | Rendering | Indented list items rendered as text lines beginning with a dash. | Medium | FIXED (dd44d75) - `a-numbered-list-keeps-its-numbers` |
| 9 | Rendering | Code blocks have no syntax colouring. | Low | OPEN |
| 10 | Charts | A chart sat in a narrower card than the text, with an empty read-out line, a hint and buttons under every plot; donuts had an unlabelled centre; pie legends were clipped on phones. | Medium | FIXED (294a87c) - `a-reply-reads-like-the-references` |
| 12 | Sources | A researched answer showed its sources only as a closed list under the answer, so which sentence each source backed could not be seen where it was said. | Medium | FIXED - each cited span ends with a chip naming its site, linking to it, the quoted passage as its tooltip; a span whose text moved gets no chip rather than a wrong one. `an-answer-shows-where-each-claim-came-from` |
| 11 | Output caps | Everyday engines cap a reply at 16,000 tokens including thinking; long essays fit, multi-chapter work ends with Continue, which exists and says why it stopped. | - | OK for now; revisit with live measurements |

## Not adopted from the brief, and why

The brief suggests React, TypeScript, Tailwind, Recharts, ECharts, D3, Shiki,
TipTap, Monaco and Zod. AMV is deliberately framework-free, ships one page under
a measured weight ceiling, and runs a strict content security policy. Each of
those would add weight and a supply chain to every visitor for capabilities that
are being built inside the existing architecture instead, loaded only when an
answer needs them (KaTeX already works that way). The brief itself says to
inspect the existing stack before adding libraries.

## Benchmark set

`tests/bench/chat-benchmark.jsonl` - 308 prompts across 25 areas, each area at
all four levels, the brief's mandatory scenarios included (Cold War origins with
"Benedict Arnold" as a critical failure, the Douglass close reading, the
3,000-word essay, the aggregate-demand model, repository analysis, source
reliability). Generated by `make-benchmark.py`; `tests/bench/RUBRIC.md` holds the
brief's weights, the critical-failure rule and how to run it. The suite
`the-benchmark-set-is-sound` keeps it well-formed and identical to its
generator. Every numeric expectation was checked by hand before it went in.

Running it needs the engine key; competitor columns need authorised access.
Until then there are no scores, and none will be claimed.
