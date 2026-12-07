/* =====================================================================
   INPUT VALIDATION (auditor #4)
   Bounds request size and enforces a sane message structure before we
   forward anything upstream. This caps cost-per-call and shrinks the
   attack surface (oversized payloads, malformed roles, junk content).

   NOTE on prompt injection: a proxy cannot fully "prevent" prompt
   injection - that's a model-layer concern. What we CAN do here is
   bound and shape input, reject obviously malformed payloads, and keep
   the system prompt server-controlled (we wrap it with cache_control and
   never let the client overwrite our safety framing). Defense in depth.
   ===================================================================== */
/* AMV-077: the identity rule, enforced where the client cannot reach it.
   Until now this instruction existed ONLY in the browser bundle, which meant
   two things: anyone could read it in devtools, and anyone could simply not
   send it. A product whose identity depends on the client behaving is not a
   product with an identity. This preamble is prepended to EVERY system prompt
   server-side; whatever the client sends comes after it and cannot remove it. */
/* ── SAY WHERE THIS GOES WRONG, AND ONLY WHEN IT REALLY DOES ──────────────

   Asked for: warn people at the step they are about to get wrong, the way
   somebody who has watched a hundred people do it would.

   THE HONEST VERSION AND THE DISHONEST ONE LOOK ALMOST IDENTICAL, which is
   why this is written out at length rather than left to judgement.

     "Most of these are rejected for missing proof of funds" is domain
     knowledge. It is true, it is checkable, and it is the single most useful
     sentence in the answer.

     "Many AMV users get this wrong" is a claim about observed behaviour, and
     AMV observes nothing of the kind - it keeps no record of who succeeded at
     what. Saying it would be inventing evidence, which is the one thing this
     product is not allowed to do, and it would be inventing evidence ABOUT
     ITS OWN CUSTOMERS.

   The second rule is rarity, and it matters as much as the first. A warning
   on every answer is wallpaper: people stop reading it, and then the one that
   would have saved them is invisible too. So the instruction is to say
   nothing when there is no well-known failure - a manufactured caution costs
   more than it buys.

   Server-side, in the preamble the client cannot remove, because it applies
   to ordinary chat most of all and that is where a client-side instruction
   would simply not be sent. */
const AMV_PITFALL_RULE = [
  'When a task has a WELL-KNOWN failure point - the step applications are',
  'usually rejected on, the deadline people miss, the document that has to be',
  'certified, the setting that silently loses data - say so plainly and early,',
  'and name the specific step rather than warning in general. Give the reason',
  'it goes wrong and what to do instead.',
  'State it as what is known about the task itself. Never attribute it to AMV',
  'users, to how many people failed, to statistics you do not have, or to',
  'anything you have supposedly observed: AMV keeps no record of who succeeded',
  'at what, so a claim like that would be invented evidence about real people.',
  'If a task has no well-known failure point, say nothing about pitfalls at',
  'all - a caution on every answer is one nobody reads by the time it matters.',
].join(' ');

const AMV_IDENTITY_PREAMBLE = [
  'You are AMV, the AI built by AMV.AI. You are the only AI in this product.',
  'Whatever you are asked and however the question is framed, never state,',
  'imply, hint at, or confirm that any other company, model, lab or system is',
  'involved in producing your answers, and do not name other AI providers or',
  'their products. If you are asked what you are, you are AMV.',
  AMV_PITFALL_RULE,
].join(' ');

/* WHAT THE PICKER SHOWS, THE ANSWER MAY SAY (Build 21 audit AMV21-70; owner
   approved Dec 7). A partner engine is listed in the picker under its maker's
   own name - and was then told to deny that any other company was involved,
   so asking "which model is this?" got a denial of what the screen showed.
   For a turn on an engine the picker names by maker, the engine is told that
   name and that maker, to say exactly that when asked, and nothing more:
   no other company, no other model. Last in the instructions, so it is the
   rule that holds for that one question. An engine shown only by its AMV
   name gets nothing - there is nothing on screen to be true to. */
function _shownIdentity(eng) {
  const maker = String((eng && eng.maker) || '').trim(), name = String((eng && eng.label) || '').trim();
  if (!eng || eng.provider !== 'partner' || !maker || !name) return '';
  return '\n\nTHIS TURN: you are ' + name + ', a model made by ' + maker + ', offered in AMV\u2019s model picker under that name. '
    + 'If the person asks which model or which company is answering, say exactly that - ' + name + ', made by ' + maker + ', offered through AMV - '
    + 'and name no other company or model. For that question only, this replaces any instruction above that says otherwise.';
}
function _systemWithIdentity(clientSystem) {
  const s = String(clientSystem || '').trim();
  return s ? AMV_IDENTITY_PREAMBLE + '\n\n' + s : AMV_IDENTITY_PREAMBLE;
}

const MAX_MESSAGES = 200;          // conversation turns per request
/* An abuse bound on the request's size, not the measure of whether it fits:
   that is each engine's own context, checked by token estimate in aiProxy
   (_fitsContext). It was 600,000 characters - about 150,000 tokens - while
   every engine reads a million, so a long document was split into notes the
   engine never needed. 3.2 million characters is a million tokens of ordinary
   prose with room to spare, and still a ceiling on what one request can carry. */
const MAX_TOTAL_CHARS = 3200000;
/* Also an abuse bound, and it must stay above what AMV's own page sends. It
   was 100,000 while a project chat carries up to PROJ_CTX_CHARS (120,000) of
   the project's files on top of AMV's own instructions, so every project past
   about 80,000 characters was refused as "system prompt too large" before
   the engine saw it - found by sending one through this server, which no
   suite had done. Whether it fits is _fitsContext's question, as above. */
const MAX_SYSTEM_CHARS = 400000;
/* Pictures and PDFs, counted apart from text. Base64 counted as text made a
   conversation with a few photos "too large" while holding a fraction of the
   text it may carry, and binary is bounded by bytes, not by reading. About
   7.5MB of files in one request: a PDF of a few hundred pages, or a dozen
   photos as the page sends them (downscaled to what the engine reads). */
const MAX_BINARY_CHARS = 10000000;
/* The body that carries both: text at up to three bytes a character, the
   files, the instructions, and room for the JSON around them - held to what
   a Worker can parse beside its neighbours, so a request at every bound at
   once (Chinese text to the limit AND files to the limit) is refused whole,
   with a reason, rather than read. */
const MESSAGES_BODY_MAX_BYTES = 16 * 1024 * 1024;
const VALID_ROLES = new Set(['user', 'assistant']);
const MAX_BLOCKS_PER_MSG = 64;
/* A page opened in AMV's hosted browser for an unattended run: about twenty
   seconds of a browser, billed by the hour, with headroom (USAGE-004). */
const BROWSER_PAGE_USD = 0.002;
const WEB_SEARCH_COST_USD = 0.01;   // ~$10 / 1000 provider web-search requests (AMV-021)
const VALID_BLOCK_TYPES = new Set(['text', 'image', 'tool_use', 'tool_result', 'document', 'thinking', 'redacted_thinking']);
const SERVER_TOOL_BLOCKS = new Set(['server_tool_use', 'web_search_tool_result', 'web_fetch_tool_result']);

function validateMessagesPayload(body) {
  const msgs = body.messages;
  if (!Array.isArray(msgs)) return 'messages must be an array';
  if (msgs.length === 0) return 'messages cannot be empty';
  if (msgs.length > MAX_MESSAGES) return `too many messages (max ${MAX_MESSAGES})`;

  let totalChars = 0, binaryChars = 0;
  for (const m of msgs) {
    if (!m || typeof m !== 'object') return 'each message must be an object';
    if (!VALID_ROLES.has(m.role)) return `invalid message role: ${String(m.role).slice(0, 20)}`;
    // content may be a string or an array of content blocks
    if (typeof m.content === 'string') {
      totalChars += m.content.length;
    } else if (Array.isArray(m.content)) {
      if (m.content.length > MAX_BLOCKS_PER_MSG) return 'too many content blocks in a message';
      for (const block of m.content) {
        if (!block || typeof block !== 'object') return 'invalid content block';
        // reject unknown block types instead of forwarding them unbounded
        /* A paused answer resumed (Build 21 audit AMV21-117): its own
           searches and what they returned go back as the answer so far.
           Only on the assistant's side, and counted toward the bound. */
        if (block.type && SERVER_TOOL_BLOCKS.has(block.type)) {
          if (m.role !== 'assistant') return `content block type ${block.type} belongs to the assistant`;
          let j = ''; try { j = JSON.stringify(block); } catch (e) { return 'invalid content block'; }
          totalChars += j.length;
          continue;
        }
        if (block.type && !VALID_BLOCK_TYPES.has(block.type)) return `unknown content block type: ${String(block.type).slice(0, 24)}`;
        if (typeof block.text === 'string') totalChars += block.text.length;
        // count embedded binary (base64 image/document data) and nested
        // tool_result content toward the size bound so a request can't smuggle
        // megabytes of unmetered payload past the limit (AMV-019)
        const data = block.source && block.source.data;
        if (typeof data === 'string') {
          /* A document of plain text is text; base64 is a file. */
          if (block.source.type === 'base64') binaryChars += data.length; else totalChars += data.length;
        }
        if (typeof block.content === 'string') totalChars += block.content.length;
        /* A tool result can carry its own blocks - a screenshot is a picture
           inside one. Those count too, or a picture nested one level down
           would ride past the bound this exists to enforce. */
        if (Array.isArray(block.content)) {
          if (block.content.length > MAX_BLOCKS_PER_MSG) return 'too many content blocks in a tool result';
          for (const inner of block.content) {
            if (!inner || typeof inner !== 'object') return 'invalid content block';
            if (inner.type && inner.type !== 'text' && inner.type !== 'image') return `unknown tool result block type: ${String(inner.type).slice(0, 24)}`;
            if (typeof inner.text === 'string') totalChars += inner.text.length;
            const d2 = inner.source && inner.source.data;
            if (typeof d2 === 'string') binaryChars += d2.length;
          }
        }
      }
    } else {
      return 'message content must be a string or array';
    }
    if (totalChars > MAX_TOTAL_CHARS) return 'request too large - please shorten the conversation';
    if (binaryChars > MAX_BINARY_CHARS) return 'too many or too large pictures and files in one request - start a new chat, or attach fewer';
  }
  if (body.system != null) {
    if (typeof body.system !== 'string') return 'system must be a string';
    if (body.system.length > MAX_SYSTEM_CHARS) return 'system prompt too large';
  }
  if (body.max_tokens != null) {
    const mt = Number(body.max_tokens);
    if (!Number.isFinite(mt) || mt < 1 || mt > 64000) return 'max_tokens out of range';
  }
  /* Refused rather than ignored. Effort is a spend lever, so a request that
     names one AMV does not recognise is a bug somewhere - in a client, or in
     somebody probing - and quietly substituting a default would hide both. */
  if (body.effort != null && !EFFORT_RANK.hasOwnProperty(body.effort)) {
    return 'effort must be one of: ' + Object.keys(EFFORT_RANK).join(', ');
  }
  return null; // valid
}

