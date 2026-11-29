// Notes Vault: LOGIC LAYER, quiz cards (study by remembering, not rereading)
// Why it works (learning science): pulling an answer out of memory ("retrieval practice")
// makes it stick far better than reading it again, and reviewing just before you'd forget
// ("spaced repetition") saves time. Mixing lessons in one round ("interleaving") helps on tests.
//
// Cards are made from YOUR notes, never invented:
//   - flash cards you write yourself on a note (front and back)
//   - your sticky notes, KEY POINTS lines, CORRECTION lines and IN PLAIN WORDS sentences
//   - "A → B", "A: B", "A = B" lines become: front A, back B
//   - other lines become fill-in-the-blank: the most important word is hidden
//   - a code line with a comment becomes "What does this line do?" (or "What does this print?")
// Each card remembers a "box" (Leitner system). Knew it → next box, seen again later.
// Missed it → back to box 1, seen again this round and tomorrow.

const qzSearch = typeof normalize === "function" ? { normalize } : require("./search.js");

const BOX_DAYS = [0, 1, 3, 7, 14, 30];   // box 1 → tomorrow, box 2 → 3 days, ... box 5 → a month
const CARD_SECTIONS = /^(KEY POINTS?|CORRECTIONS?|IN PLAIN WORDS|KEY IDEAS)\b/;
const CAPS = /^[A-Z][A-Z0-9 ,'’()\-:&]{3,}$/;

// A short, stable id for a card, so its box survives edits elsewhere in the note.
function cardId(noteId, text) {
  let h = 5381;
  for (const ch of text) h = ((h << 5) + h + ch.codePointAt(0)) >>> 0;
  return `${noteId}#${h.toString(36)}`;
}

function cleanLine(t) {
  return t.replace(/^\s*(\d+[.)]|[-•*])\s+/, "").replace(/\s+/g, " ").trim();
}

// A sticky-note line that holds a login, password or token never becomes a card:
// an email address, "password", "API key", "Bearer", "token:" / "secret=", or a JWT (eyJ...).
const LOGIN_LINE = /[\w.+-]+@[\w-]+\.[\w.-]+|\bpass(word|wd)\b|\bpwd\b|\bapi[ _-]?key\b|\bbearer\b|\b(token|secret)\s*[:=]|eyJ[\w-]{8,}/i;
function looksLikeLogin(line) { return LOGIN_LINE.test(line || ""); }

// The lines a note offers: [{ text, section }]. Code boxes are skipped (they make poor cards).
// opts.noSticky (Recording mode): your sticky note is left out completely.
function cardLines(note, opts = {}) {
  const out = [];
  if (note.sticky && !opts.noSticky)
    for (const l of note.sticky.split("\n")) if (cleanLine(l).length >= 12 && !looksLikeLogin(l)) out.push({ text: cleanLine(l), section: "MY STICKY NOTE" });
  let section = "", inCode = false;
  for (const raw of (note.refined || "").split("\n")) {
    if (raw.startsWith("```")) { inCode = !inCode; continue; }
    if (inCode) {   // a code line with a comment on it: "what does this do?" card
      const m = raw.match(CODE_COMMENT);
      const prints = m && /^\s*(print|console\.log)\(/.test(m[1]);
      if (m && !/^\s*(#|\/\/)/.test(raw) && (prints || m[3].trim().length >= 6)) out.push({ text: m[1].trim(), answer: m[3].trim(), section: "CODE", code: true });   // short comments only make sense as output
      continue;
    }
    const t = raw.trim();
    if (CAPS.test(t)) { section = t; continue; }
    if (/^—+ YOUR NOTES/.test(t)) { section = ""; continue; }
    if (!CARD_SECTIONS.test(section) || !t) continue;
    if (section.startsWith("IN PLAIN WORDS")) {
      for (const s of t.split(/(?<=[.!?])\s+(?=[A-Z])/)) if (cleanLine(s).length >= 25) out.push({ text: cleanLine(s), section });
    } else {
      const c = cleanLine(t);
      if (c.length >= 12 && c.length <= 320) out.push({ text: c, section });
    }
  }
  return out;
}

// A code line followed by its comment: `db.session.add(team)  # stage the new team`
const CODE_COMMENT = /^(.{4,100}?)\s+(#|\/\/)\s+(?:explanation\s*[-–:]\s*)?(.{1,160})$/;

// "401 = who are you?" → front "401", back "who are you?"
const SPLIT = /^(.{2,70}?)\s*(?:→|->|=>|:|=|\bmeans\b)\s+(.{3,})$/;
// The word to hide in a fill-in-the-blank, best first: code (has _ ( . or /), an acronym (JWT, HS256),
// a number like 401, a word from the lesson title, then the longest plain word (verbs last).
const STOP = new Set("about after again because before being between could every first found other their there these those through under until where which while would should never always really still".split(" "));
function keyWord(text, title = "") {
  const words = (text.match(/[A-Za-z_][\w.()\/]*\w|\d{3,}/g) || [])
    .map(w => (w.includes(")") && !w.includes("(")) ? w.replace(/\)+$/, "") : w)
    .map(w => (w.includes("(") && !w.includes(")") && text.includes(w + ")")) ? w + ")" : w)
    .filter(w => w.length >= 3);
  const code = words.filter(w => /[_(\/]|\w\.\w/.test(w) && w.length >= 4 && !/^(e\.g|i\.e)/i.test(w));
  if (code.length) return code.sort((a, b) => b.length - a.length)[0];
  const acro = words.filter(w => /^[A-Z][A-Z0-9]{1,7}$/.test(w) && !/^(I|A|OK|THE|AND)$/.test(w));
  if (acro.length) return acro[0];
  const nums = words.filter(w => /^\d{3,}$/.test(w));
  if (nums.length) return nums[0];
  const titleWords = new Set((title.toLowerCase().match(/[a-z]{4,}/g) || []));
  const inTitle = words.filter(w => titleWords.has(w.toLowerCase()));
  if (inTitle.length) return inTitle.sort((a, b) => b.length - a.length)[0];
  const plain = words.filter(w => w.length >= 6 && /^[A-Za-z]+$/.test(w) && !STOP.has(w.toLowerCase()));
  const notVerb = plain.filter(w => !/(ed|es|ing|s)$/.test(w));
  return (notVerb.length ? notVerb : plain).sort((a, b) => b.length - a.length)[0] || null;
}

// ---------- card quality (rules from "20 rules of formulating knowledge", SuperMemo) ----------
// A good card asks for ONE specific fact, with enough context to know what's asked.
// So we drop: blanks that hide an everyday word ("message", "screen", "Without"), blanks that cut a
// word in half ("_____-Type"), fronts too vague to answer ("Scale →", "or →"), long lists
// on the back, and lines about your own lesson or project rather than the subject.
const EVERYDAY = new Set(("about above across action actually added adding after again against agree almost along already also although always among amount another answer answers anyone anything appear apply around asked audience avoid based basic become before begin being below better between beyond bigger body build built called calls cannot careful case cases cause certain change changed changes check checks choose clear close common compare complete content correct could create created data different doing done during each early easier easy either else empty enough error errors even every everything example except expect explain fact facts fast feel field fields file files final find fine first follow follows form found friend from front full function functions gives giving goal goes going good great group happen happens hard having help helps here high hold idea ideas important inside instead into item items itself just keep keeps kind know large last later learn least left less level like line lines list little long look looks lose made main make makes many matter maybe mean means message method methods might more most move much must name names need needs never next nothing number numbers often only open order other others output outside over page part parts pass pattern people place plain point points problem problems program pull push put quick quite rather read reader ready real really reason result results return right rule rules same save says screen second seem send sense show shows side simple since single small some something sometimes start state step steps still stop story such sure take takes tell than that their them then there these thing things think this those though through time times today together told took tool tools true turn type under until upon used user users uses using value values very wait want ways well what when where which while whole will with within without word words work works world would write wrong years your").split(" "));

function wordRarity(notes) {   // in how many of these notes each word appears (worked out once per set)
  const df = new Map();
  for (const n of notes) for (const w of new Set((qzSearch.normalize(`${n.title || ""} ${n.refined || ""}`).match(/[a-z][a-z0-9_]+/g)) || [])) df.set(w, (df.get(w) || 0) + 1);
  return { df, n: notes.length };
}

function goodCard(card, rarity) {
  if (!card) return false;
  if (card.own) return true;                                    // yours: always kept
  const back = card.back.trim(), front = card.front.trim();
  if (/\b(your project|this lesson|next lesson|last lesson|you practiced|project summary|lesson \d)\b/i.test(card.source)) return false;
  if (card.kind === "code") return back.length >= 1 && !/^(see above|same|etc\.?)$/i.test(back);
  if (card.kind === "pair") {
    const fw = front.split(/\s+/);
    if (front.length < 4 || /[<>=]\s*$/.test(front)) return false;          // "or", "0 <"
    if (back.split(/,/).length >= 4 && back.length > 90) return false;      // a long list: hard to recall as one fact
    if (back.split(/\s+/).length > 30) return false;
    if (fw.length === 1 && !/[_().A-Z0-9-]/.test(front.slice(1)) && (rarity.df.get(front.toLowerCase()) || 0) > rarity.n * 0.03) return false;   // one common word, like "Scale"
    if (EVERYDAY.has(front.toLowerCase())) return false;
    return true;
  }
  // fill in the blank
  const w = back;
  const i = card.source.indexOf(w);
  const before = card.source[i - 1] || " ", after = card.source[i + w.length] || " ";
  if (/[\w-]/.test(before) || /[\w-]/.test(after)) return false;          // cut a word: "_____-Type"
  if (/[_().\/]/.test(w) || /^[A-Z][A-Z0-9]{1,7}$/.test(w)) return true;   // code or an acronym: specific
  if (/^\d+$/.test(w)) return /^[1-5]\d\d$/.test(w) && /status|code|error|ok|created|not found|forbidden|unauthori|conflict|request/i.test(card.source);   // status codes, not ports or sums
  const low = w.toLowerCase();
  if (EVERYDAY.has(low) || low.length < 5) return false;
  const df = rarity.df.get(low) || 0;
  return df <= Math.max(2, rarity.n * 0.04);                                // a term specific to a few lessons
}

function makeCard(note, line) {
  const id = cardId(note.id, line.text);
  const base = { id, noteId: note.id, section: line.section, source: line.text };
  if (line.code) {
    const prints = /^(print|console\.log)\(/.test(line.text);
    return { ...base, kind: "code", front: line.text, ask: prints ? "What does this print?" : "What does this line do?", back: line.answer, source: `${line.text}   # ${line.answer}` };
  }
  const m = line.text.match(SPLIT);
  if (m && !/https?$/.test(m[1]) && m[1].split(" ").length <= 9 && !/["'{[(]/.test(m[1]) && m[2].length <= 220) {
    return { ...base, kind: "pair", front: m[1].replace(/[.,;]$/, ""), back: m[2] };
  }
  const word = keyWord(line.text, note.title || "");
  if (!word) return null;
  const at = line.text.indexOf(word);
  return { ...base, kind: "blank", front: line.text.slice(0, at) + "_____" + line.text.slice(at + word.length), back: word };
}

// Every card for these notes: at most `perNote` from each lesson's text, plus up to
// `perNoteCode` code cards (the first lines of each part).
const cardCache = new WeakMap();   // note → its cards, rebuilt only when the note changes
const rarityCache = new WeakMap();
function makeCards(notes, perNote = 10, perNoteCode = 5, opts = {}) {
  const cards = [];
  let rarity = rarityCache.get(notes);
  if (!rarity || rarity.n !== notes.length) { rarity = wordRarity(notes); rarityCache.set(notes, rarity); }
  const seenText = new Set();   // the same line in two lessons: one card
  for (const note of notes) {
    if (/^welcome\b/i.test(note.title || "") && !(note.cards || []).length && !(note.struggles || []).length) continue;   // course welcomes make weak cards
    const hit = cardCache.get(note);
    const ownKey = JSON.stringify([note.cards || [], note.struggles || []]);
    const stickyKey = opts.noSticky ? "\u0000hidden" : note.sticky;   // Recording mode builds its own set
    if (hit && hit.refined === note.refined && hit.sticky === stickyKey && hit.own === ownKey && hit.perNote === perNote && hit.rarity === rarity) { cards.push(...hit.cards); continue; }
    // Cards you wrote yourself always come in, and don't count toward the per-lesson limit.
    const mine = (note.struggles || []).filter(c => c && c.front && c.back).map(c => ({
      id: `${note.id}#str-${c.id}`, noteId: note.id, section: c.type === "core" ? "KEY IDEA" : "STRUGGLE", source: `${c.front} → ${c.back}`,
      kind: "pair", front: c.front, back: c.back, why: c.why || "", hint: c.hint || "", example: c.example || "", template: c.template || "", solution: c.solution || "", own: true,
      answer: ANSWER_PROMPTS[c.answer] ? c.answer : "",
      struggle: c.type !== "core", core: c.type === "core" }))
      .concat((note.cards || []).filter(c => c && c.front && c.back).map(c => ({
      id: `${note.id}#own-${c.id}`, noteId: note.id, section: "MY CARD", source: `${c.front} → ${c.back}`,
      kind: "pair", front: c.front, back: c.back, own: true })));
    const seen = new Set();
    let n = 0, nc = 0;
    const checked = (note.struggles || []).length > 0;   // a checked deck replaces the guessed text cards
    for (const line of (/^welcome\b/i.test(note.title || "") ? [] : cardLines(note, opts).filter(l => !checked || l.code || /^CORRECTION/.test(l.section) || l.section === "MY STICKY NOTE"))) {
      if (line.code ? nc >= perNoteCode : n >= perNote) continue;
      const card = makeCard(note, line);
      if (!goodCard(card, rarity) || seen.has(card.id) || seenText.has(card.source)) continue;
      seenText.add(card.source);
      seen.add(card.id);
      mine.push(card);
      line.code ? nc++ : n++;
    }
    cardCache.set(note, { refined: note.refined, sticky: stickyKey, own: ownKey, perNote, rarity, cards: mine });
    cards.push(...mine);
  }
  return cards;
}

// ---------- the schedule ----------
function addDays(day, days) {
  const d = new Date(day + "T12:00:00");
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

// ---------- hints ----------
// Two hints, each a real cue, never the whole answer:
//   1: a struggle card's own hint; else for one word, what kind of thing it is and its first letter
//      ("a code name: starts with t, 16 letters"); else the answer's key words ("key words: user type · resource")
//   2: the start of the answer, the rest hidden
// A card answered with a hint isn't fully learned yet, so it doesn't move up a box (see grade).
const HINT_LEVELS = 2;
function hintFor(card, level) {
  const answer = (card.back || "").trim();
  const words = answer.split(/\s+/).filter(Boolean);
  if (level <= 1) {
    if (card.hint) return card.hint;
    if (words.length === 1) {
      const kind = /[_().\/]/.test(answer) ? "a code name" : /^\d+$/.test(answer) ? "a number" : /^[A-Z][A-Z0-9]+$/.test(answer) ? "an abbreviation" : "a word";
      return `${kind}: starts with "${answer[0]}", ${answer.length} characters`;
    }
    const key = [...new Set(answer.replace(/[“”"()[\]{}.,;:!?]/g, " ").split(/\s+/)
      .filter(w => w.length >= 4 && !EVERYDAY.has(w.toLowerCase())))]
      .sort((x, y) => y.length - x.length).slice(0, 3);
    const keep = answer.split(/\s+/).filter(w => key.includes(w.replace(/[“”"()[\]{}.,;:!?]/g, "")));
    return key.length ? `key words: ${keep.map(w => w.replace(/[“”"()[\]{}.,;:!?]/g, "")).filter((w, i, a) => a.indexOf(w) === i).join(" · ")}  (${words.length} words in all)` : `${words.length} words`;
  }
  if (words.length <= 3) return answer.slice(0, Math.ceil(answer.length / 2)) + " …";
  return words.slice(0, Math.ceil(words.length / 3)).join(" ") + " …";
}

// ---------- faded practice for code cards ----------
// A card with a template and a full solution gets harder as you learn it:
//   level 1: the code with one ____ blank (the template)
//   level 2: the comments and code, with one whole line to write
//   level 3: only the comments (pseudocode): write every code line
//   level 4: an empty box: write it from memory
// Knew it = one level up (box + 1). Missed it = one level back.
const COMMENT_LINE = /^\s*(#|--|\/\/|<!--|\/\*|\{\/\*)/;   // Python/shell, SQL, JS, HTML, CSS, JSX
const isCodeLine = l => l.trim() !== "" && !COMMENT_LINE.test(l);
const blankLine = l => l.match(/^\s*/)[0] + "____";

// What form the answer takes, set on each checked card: "code" (a command or code to write),
// "short" (a word, name, number or choice) or "words" (an explanation). Shown under the question.
const ANSWER_PROMPTS = {
  code: "Write the command or code.",
  short: "Give a short answer.",
  words: "Explain in a sentence or two.",
};

// The line under a card's question: where the card comes from, then what kind of answer it wants.
// e.g. "Common mistake · Write the command or code."
function cardInstruction(card, misses = 0) {
  const parts = [];
  if (card.struggle) parts.push("Common mistake");
  else if (card.core) parts.push("Key idea");
  else if (/^CORRECTION/.test(card.section || "")) parts.push("Correction from the lesson");
  else if (card.section === "MY STICKY NOTE") parts.push("From your sticky note");
  const asks = /\?\s*$/.test(card.front || "");
  if (card.kind === "pair") parts.push(ANSWER_PROMPTS[card.answer] || (asks ? "Answer the question." : "What goes with this?"));
  else if (card.kind === "code") parts.push(card.ask);
  else parts.push("Fill in the blank.");
  if (misses >= 2) parts.push(`missed ${misses} times`);
  return parts.filter(Boolean).join(" · ");
}

function practiceLevel(card, state) {
  if (!card.template || !card.solution) return 0;
  return Math.min((state[card.id] && state[card.id].box) || 0, 3) + 1;
}

function practiceText(card, level) {
  if (level <= 1) return card.template;
  if (level >= 4) return "";
  const tpl = card.template.split("\n"), sol = card.solution.split("\n");
  const key = Math.max(0, tpl.findIndex(l => l.includes("____")));   // the line that holds the answer
  if (level === 2) {   // only the key line (the one that had the blank) is left to write
    return sol.map((l, i) => i === key ? blankLine(l) : l).join("\n");
  }
  // level 3: write the line under each comment. A code line with its own comment just above it
  // becomes a blank; other lines (a `def ...:` header, a closing `return`) stay, as scaffolding.
  // The line that holds the answer is always a blank.
  return sol.map((l, i) => i === key || (i > 0 && isCodeLine(l) && COMMENT_LINE.test(sol[i - 1])) ? blankLine(l) : l).join("\n");
}

// The solution's code without its comments, for checking what you wrote.
function solutionCode(card) {
  return (card.solution || "").split("\n").filter(isCodeLine).join("\n");
}

// Hint for levels 2–4: fill the first still-blank line with the solution's line.
function fillNextLine(typed, card, level) {
  const sol = card.solution.split("\n");
  if (level >= 4 || !typed.trim()) {   // empty box: start with the first comment and its line
    const firstCode = sol.findIndex(isCodeLine);
    return sol.slice(0, firstCode + 1).join("\n") + "\n";
  }
  const lines = typed.split("\n");
  const i = lines.findIndex(l => /^\s*____\s*$/.test(l));
  if (i === -1) return typed;
  const solCode = sol.map((l, j) => [l, j]).filter(([l]) => isCodeLine(l));
  const before = lines.slice(0, i).filter(isCodeLine).length;   // how many code lines come before this blank
  const match = solCode[before];
  if (match) lines[i] = match[0];
  return lines.join("\n");
}

// state = { [cardId]: { box, due, seen } }. Returns the new state (the old one isn't changed).
// knewIt with { hinted: true }: you got there with help, so the card stays in its box and comes back tomorrow.
function grade(state, card, knewIt, today, { hinted = false } = {}) {
  const old = state[card.id] || { box: 0, seen: 0 };
  if (knewIt && hinted) {
    const box = Math.max(1, old.box);
    return { ...state, [card.id]: { ...old, box, due: addDays(today, 1), seen: (old.seen || 0) + 1, last: today } };
  }
  const box = knewIt ? Math.min(old.box + 1, BOX_DAYS.length - 1)
    : card.solution ? Math.max(0, (old.box || 0) - 1)   // a code card goes back one level
    : 1;
  const due = knewIt ? addDays(today, BOX_DAYS[box]) : addDays(today, 1);
  const misses = (old.misses || 0) + (knewIt ? 0 : 1);
  return { ...state, [card.id]: { box, due, seen: (old.seen || 0) + 1, last: today, ...(misses ? { misses } : {}) } };
}

// One round: cards due now first (oldest first), then up to `newCount` never-seen cards,
// shuffled so lessons mix. `random` can be passed in for tests.
// Which new cards come first: what you struggled with, then what you wrote, then what the
// lessons got wrong, then code, then everything else.
function cardPriority(c) {
  if (c.struggle) return 0;
  if (c.core || c.own || c.section === "MY STICKY NOTE") return 1;
  if (/^CORRECTION/.test(c.section)) return 2;
  if (c.kind === "code") return 3;
  if (/^KEY POINTS?/.test(c.section)) return 4;
  return 5;
}

// A card you keep missing is a struggle too: 2+ misses.
function isWeak(c, state) { return !!(state[c.id] && (state[c.id].misses || 0) >= 2); }

function pickRound(cards, state, today, { size = 20, newCount = 10, random = Math.random } = {}) {
  cards = cards.filter(c => !(state[c.id] && state[c.id].bad));
  const due = cards.filter(c => state[c.id] && state[c.id].due <= today)
    .sort((a, b) => (isWeak(b, state) - isWeak(a, state)) || state[a.id].due.localeCompare(state[b.id].due));
  const fresh = cards.map((c, i) => [c, i]).filter(([c]) => !state[c.id])
    .sort((a, b) => cardPriority(a[0]) - cardPriority(b[0]) || a[1] - b[1]).map(([c]) => c).slice(0, newCount);
  const round = due.concat(fresh).slice(0, size);
  for (let i = round.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [round[i], round[j]] = [round[j], round[i]]; }
  return round;
}

// Which cards a round uses: "all", "struggle" (real struggles from your lessons) or "weak" (missed 2+ times).
const DECKS = ["all", "struggle", "weak"];
function deckCards(cards, state, deck) {
  if (deck === "struggle") return cards.filter(c => c.struggle);
  if (deck === "weak") return cards.filter(c => isWeak(c, state));
  return cards;
}

// A practice round you can do any time, not only when cards are due:
// due cards first, then new ones, then the rest, least-learned first. Shuffled.
function drillRound(cards, state, today, { size = 20, random = Math.random } = {}) {
  cards = cards.filter(c => !(state[c.id] && state[c.id].bad));
  const rank = c => { const s = state[c.id]; return !s ? 1 : s.due <= today ? 0 : 2; };
  const box = c => (state[c.id] && state[c.id].box) || 0;
  const round = cards.map((c, i) => [c, i])
    .sort((a, b) => rank(a[0]) - rank(b[0]) || box(a[0]) - box(b[0]) || isWeak(b[0], state) - isWeak(a[0], state) || a[1] - b[1])
    .map(([c]) => c).slice(0, size);
  for (let i = round.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [round[i], round[j]] = [round[j], round[i]]; }
  return round;
}

function quizCounts(cards, state, today) {
  let due = 0, fresh = 0, learned = 0, weak = 0, struggles = 0;
  for (const c of cards) {
    const s = state[c.id];
    if (s && s.bad) continue;
    if (c.struggle) struggles++;
    if (isWeak(c, state)) weak++;
    if (!s) fresh++;
    else if (s.due <= today) due++;
    if (s && s.box >= 3) learned++;
  }
  return { total: cards.filter(c => !(state[c.id] && state[c.id].bad)).length, due, fresh, learned, weak, struggles };
}

// Loose check of a typed answer: every important word of the answer appears in what you typed.
function typedMatches(typed, answer) {
  const words = s => (qzSearch.normalize(s).match(/[a-z0-9_]+/g) || []).filter(w => w.length > 2);
  const want = words(answer), got = new Set(words(typed));
  return want.length > 0 && want.every(w => got.has(w));
}

if (typeof module !== "undefined") module.exports = { looksLikeLogin, ANSWER_PROMPTS, cardInstruction, DECKS, deckCards, drillRound, practiceLevel, practiceText, solutionCode, fillNextLine, cardPriority, isWeak, goodCard, wordRarity, hintFor, HINT_LEVELS, cardLines, makeCard, makeCards, keyWord, grade, pickRound, quizCounts, addDays, typedMatches, BOX_DAYS };
