// Notes Vault: LOGIC LAYER, "Ask my notes"
// When your search is a question ("why did my migration drop the user table?"), this picks the
// few lines from your notes that answer it best, and says which lesson each one came from.
// It never writes an answer of its own: every line shown is a line from a note, word for word.
// Your sticky notes come first, then lines from a CORRECTION or KEY POINTS part, because those were checked.

const askSearch = typeof normalize === "function" ? { normalize, stem } : require("./search.js");
const askNormalize = askSearch.normalize;

// Does this passage have the word, or a close form of it ("password" for "passwords")?
function hasWord(low, stems, w) {
  return low.includes(w) || stems.has(askSearch.stem(w));
}

// Does the search look like a question? 3+ words, and a "?" or a question word first.
// Also counts a question word later on ("my page has no styling, what do i check").
const QUESTION_START = /^(how|why|what|when|where|which|who|can|does|do|is|are|should|could|would|will)\b/;
const QUESTION_WORD = /\b(how|why|what|when|where|which)\b/;
function looksLikeQuestion(query) {
  const q = (query || "").trim().toLowerCase();
  const n = q.split(/\s+/).length;
  return n >= 3 && (q.endsWith("?") || QUESTION_START.test(q) || (n >= 4 && QUESTION_WORD.test(q)));
}

// A note's text cut into passages: a paragraph, one list line, or one code box.
// Each passage remembers the ALL-CAPS heading above it (like CORRECTION).
const CAPS_LINE = /^[A-Z][A-Z0-9 ,'’()\-:&]{3,}$/;
function passagesOf(text) {
  const out = [];
  let section = "", buf = [], inCode = false;
  const flush = () => {
    const t = buf.join("\n").trim();
    if (t && !CAPS_LINE.test(t)) out.push({ text: t, section });
    buf = [];
  };
  for (const line of (text || "").split("\n")) {
    if (line.startsWith("```")) {
      if (!inCode) { flush(); inCode = true; buf.push(line); continue; }
      buf.push(line); inCode = false; flush(); continue;
    }
    if (inCode) { buf.push(line); continue; }
    const t = line.trim();
    if (CAPS_LINE.test(t)) { flush(); section = t; continue; }
    if (/^—+ YOUR NOTES/.test(t)) { flush(); section = ""; continue; }   // the divider before your own notes
    if (!t) { flush(); continue; }
    if (/^(\d+[.)]|[-•*])\s/.test(t)) { flush(); buf.push(line); flush(); continue; }   // one list line = one passage
    buf.push(line);
  }
  flush();
  return out;
}

const SECTION_BOOST = { "MY STICKY NOTE": 1.6, "FLASH CARD": 1.5, CORRECTION: 1.5, CORRECTIONS: 1.5, "KEY POINTS": 1.3, "IN PLAIN WORDS": 1.2 };

// A note's checked flash cards as answer passages: the question, then its answer.
// They were checked line by line, so they rank like a correction.
function cardPassages(note) {
  return [...(note.struggles || []), ...(note.cards || [])].filter(c => c && c.front && c.back)
    .map(c => ({ text: `${c.front}\n→ ${c.back}`, match: `${c.front}\n${c.back}\n${c.why || ""}`, section: "FLASH CARD" }));
}
const MAX_PASSAGE = 600;   // longer passages are cut, with "…"

// results: what searchNotes found (each has .note and .terms, the words really found).
// Returns up to `count` passages: { note, text, section, score }.
// opts.noSticky (Recording mode): sticky notes are never quoted.
function answerFrom(results, count = 3, perNote = 2, opts = {}) {
  const picked = [];
  results.slice(0, 6).forEach((r, rank) => {
    const words = (r.terms || []).filter(Boolean);
    if (!words.length) return;
    const own = r.note.sticky && !opts.noSticky ? [{ text: r.note.sticky, section: "MY STICKY NOTE" }] : [];   // your own words come first
    const scored = own.concat(cardPassages(r.note), passagesOf(r.note.refined || r.note.text))
      .map(p => {
        const low = askNormalize(p.match || p.text);
        const stems = new Set((low.match(/[a-z0-9_]+/g) || []).map(askSearch.stem));
        const hits = words.filter(w => hasWord(low, stems, w)).length;
        if (!hits || hits < Math.min(2, words.length)) return null;   // one word alone isn't an answer
        const cover = hits / words.length;                        // how many of your words it has
        const short = 1 / (1 + Math.max(0, p.text.length - 300) / 600);   // shorter, more to the point
        const boost = SECTION_BOOST[p.section.replace(/\s*\(.*\)$/, "")] || 1;
        return { note: r.note, section: p.section, text: p.text, score: cover * cover * short * boost - rank * 0.01 };   // a higher-ranked note wins a tie
      })
      .filter(Boolean)
      .sort((a, b) => b.score - a.score)
      .slice(0, perNote);
    picked.push(...scored);
  });
  return picked
    .filter(p => p.score >= 0.25)
    .sort((a, b) => b.score - a.score)
    .slice(0, count)
    .map(p => ({ ...p, text: p.text.length > MAX_PASSAGE ? p.text.slice(0, MAX_PASSAGE).replace(/\s+\S*$/, "") + " …" : p.text }));
}

// "This one answers it" clicks become scoreboard questions, in the same shape as evals/search-questions.json.
function addScoreboardQuestion(list, q, noteId) {
  const query = q.trim();
  const found = list.find(x => x.q === query);
  if (found) { if (!found.want.includes(noteId)) found.want.push(noteId); return list; }
  return [...list, { q: query, want: [noteId] }];
}

if (typeof module !== "undefined") module.exports = { looksLikeQuestion, passagesOf, answerFrom, addScoreboardQuestion };
