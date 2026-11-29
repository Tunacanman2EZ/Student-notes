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

// The lines a note offers: [{ text, section }]. Code boxes are skipped (they make poor cards).
function cardLines(note) {
  const out = [];
  if (note.sticky) for (const l of note.sticky.split("\n")) if (cleanLine(l).length >= 12) out.push({ text: cleanLine(l), section: "MY STICKY NOTE" });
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
function makeCards(notes, perNote = 10, perNoteCode = 5) {
  const cards = [];
  for (const note of notes) {
    if (/^welcome\b/i.test(note.title || "") && !(note.cards || []).length) continue;   // course welcomes make weak cards
    const hit = cardCache.get(note);
    const ownKey = JSON.stringify(note.cards || []);
    if (hit && hit.refined === note.refined && hit.sticky === note.sticky && hit.own === ownKey && hit.perNote === perNote) { cards.push(...hit.cards); continue; }
    // Cards you wrote yourself always come in, and don't count toward the per-lesson limit.
    const mine = (note.cards || []).filter(c => c && c.front && c.back).map(c => ({
      id: `${note.id}#own-${c.id}`, noteId: note.id, section: "MY CARD", source: `${c.front} → ${c.back}`,
      kind: "pair", front: c.front, back: c.back, own: true }));
    const seen = new Set();
    let n = 0, nc = 0;
    for (const line of (/^welcome\b/i.test(note.title || "") ? [] : cardLines(note))) {
      if (line.code ? nc >= perNoteCode : n >= perNote) continue;
      const card = makeCard(note, line);
      if (!card || seen.has(card.id)) continue;
      seen.add(card.id);
      mine.push(card);
      line.code ? nc++ : n++;
    }
    cardCache.set(note, { refined: note.refined, sticky: note.sticky, own: ownKey, perNote, cards: mine });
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
// Two hints, each giving a little more, never the whole answer:
//   1: the shape: first letter of each word, the rest as dots ("p······· (8 letters)")
//   2: the first half of the answer, the rest still hidden
// Hints help you get there, but a card answered with a hint isn't fully learned yet,
// so it doesn't move up a box (see grade).
const HINT_LEVELS = 2;
function hintFor(card, level) {
  const answer = card.back || "";
  if (level <= 1) {
    const words = answer.split(/\s+/).filter(Boolean);
    const shape = words.slice(0, 8).map(w => w[0] + "·".repeat(Math.max(0, Math.min(w.length, 14) - 1))).join(" ") + (words.length > 8 ? " …" : "");
    return words.length === 1 ? `${shape}  (${answer.length} letters)` : `${shape}  (${words.length} words)`;
  }
  const half = Math.max(1, Math.ceil(answer.length / 2));
  const cut = answer.length > 12 ? answer.slice(0, half).replace(/\s+\S*$/, "") || answer.slice(0, half) : answer.slice(0, half);
  return cut + " …";
}

// state = { [cardId]: { box, due, seen } }. Returns the new state (the old one isn't changed).
// knewIt with { hinted: true }: you got there with help, so the card stays in its box and comes back tomorrow.
function grade(state, card, knewIt, today, { hinted = false } = {}) {
  const old = state[card.id] || { box: 0, seen: 0 };
  if (knewIt && hinted) {
    const box = Math.max(1, old.box);
    return { ...state, [card.id]: { box, due: addDays(today, 1), seen: (old.seen || 0) + 1, last: today } };
  }
  const box = knewIt ? Math.min(old.box + 1, BOX_DAYS.length - 1) : 1;
  const due = knewIt ? addDays(today, BOX_DAYS[box]) : addDays(today, 1);
  return { ...state, [card.id]: { box, due, seen: (old.seen || 0) + 1, last: today } };
}

// One round: cards due now first (oldest first), then up to `newCount` never-seen cards,
// shuffled so lessons mix. `random` can be passed in for tests.
function pickRound(cards, state, today, { size = 20, newCount = 10, random = Math.random } = {}) {
  const due = cards.filter(c => state[c.id] && state[c.id].due <= today).sort((a, b) => state[a.id].due.localeCompare(state[b.id].due));
  const fresh = cards.filter(c => !state[c.id]).slice(0, newCount);
  const round = due.concat(fresh).slice(0, size);
  for (let i = round.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [round[i], round[j]] = [round[j], round[i]]; }
  return round;
}

function quizCounts(cards, state, today) {
  let due = 0, fresh = 0, learned = 0;
  for (const c of cards) {
    const s = state[c.id];
    if (!s) fresh++;
    else if (s.due <= today) due++;
    if (s && s.box >= 3) learned++;
  }
  return { total: cards.length, due, fresh, learned };
}

// Loose check of a typed answer: every important word of the answer appears in what you typed.
function typedMatches(typed, answer) {
  const words = s => (qzSearch.normalize(s).match(/[a-z0-9_]+/g) || []).filter(w => w.length > 2);
  const want = words(answer), got = new Set(words(typed));
  return want.length > 0 && want.every(w => got.has(w));
}

if (typeof module !== "undefined") module.exports = { hintFor, HINT_LEVELS, cardLines, makeCard, makeCards, keyWord, grade, pickRound, quizCounts, addDays, typedMatches, BOX_DAYS };
