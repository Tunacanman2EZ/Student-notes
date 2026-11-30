// Notes Vault: LOGIC LAYER, search
// Finds notes in three tries, stopping at the first one that finds something:
//   1. Exact: every word you typed is in the note (any order). Capital letters don't matter.
//      Put words in quotes to find them together: "status code" finds that exact phrase.
//   2. Close: small words like "how", "the", "my" are skipped, and each word may match a
//      close form ("migrations" for "migration") or a one-letter typo ("migartion").
//   3. Most words: for a question with 3 or more real words, a note may miss one in three of them.
// Looks in the title, the topic ("Week 9 · Lesson 2"), your sticky note, the class name, the refined notes and your original.
// Ranking: a word counts more when it's rare across your notes, and more in the title or topic.
// Speed: each note is read once and remembered, so typing doesn't re-read thousands of words.
// Never changes a note: it only decides which ones to show.

// Lowercase, and turn curly quotes/apostrophes into plain ones, so "don’t" finds "don't".
function normalize(s) {
  return (s || "").toLowerCase().replace(/[‘’]/g, "'").replace(/[“”]/g, '"');
}

// 'jwt "status code" 401' → ["jwt", "status code", "401"]
function parseQuery(query) {
  const terms = [];
  const re = /"([^"]+)"|(\S+)/g;
  let m;
  while ((m = re.exec(normalize(query)))) {
    const t = m[1] ? m[1].trim() : m[2].replace(/[?!.,;:]+$/, "");   // "table?" → "table" (quoted words stay as typed)
    if (t) terms.push(t);
  }
  return terms;
}

// A short piece of text around the first match, on one line, for the result list.
function makeSnippet(text, terms, width = 150) {
  const flat = (text || "")
    .replace(/```\w*/g, " ")                                     // code fence marks
    .replace(/IN PLAIN WORDS|—+ YOUR NOTES \(tidied\) —+/g, " ")   // section labels in refined notes
    .replace(/\s+/g, " ").trim();
  const low = normalize(flat);
  let at = -1;
  for (const t of terms) {
    const i = low.indexOf(t);
    if (i !== -1 && (at === -1 || i < at)) at = i;
  }
  if (at === -1) return "";
  const start = Math.max(0, at - Math.floor(width / 3));
  const end = Math.min(flat.length, start + width);
  return (start > 0 ? "…" : "") + flat.slice(start, end).trim() + (end < flat.length ? "…" : "");
}

// How much a match counts in each part of a note.
const WEIGHTS = { title: 8, topic: 4, sticky: 3, cards: 2, className: 2, refined: 1, text: 1 };   // sticky = your sticky note, cards = its checked flash cards
const FIELDS = Object.keys(WEIGHTS);
const ENOUGH = 8;
const MISS_COST = 12;  // a close match missing one of your words ranks lower, but a strong title can still win   // fewer exact results than this → add close matches under them

// Words too common to help in a question ("how do I hash passwords" → "hash passwords").
const SMALL_WORDS = new Set(("a an the and or but of to in on at for from by with as is are was were be been " +
  "it its this that these those i me my we our you your he she they them do does did doing done " +
  "how what why when where which who whom can could should would will shall may might must " +
  "if then so than there here about into over just very got make between difference explain tell meaning " +
  "put use get happen happens need want thing things way").split(" "));

// ---------- remembering each note (speed) ----------
// A note's searchable text is built once and kept until the note changes.
const noteCache = new WeakMap();

function wordsOf(s) { return s.match(/[a-z0-9_]+(?:'[a-z]+)?/g) || []; }

// A note's flash cards as one searchable text: each card's question, answer and why.
const cardsTextCache = new WeakMap();   // rebuilt only when the note's card lists change
function cardsText(note) {
  const hit = cardsTextCache.get(note);
  if (hit && hit.s === note.struggles && hit.c === note.cards) return hit.text;
  const text = [...(note.struggles || []), ...(note.cards || [])]
    .filter(c => c && c.front && c.back).map(c => `${c.front}\n${c.back}\n${c.why || ""}`).join("\n");
  cardsTextCache.set(note, { s: note.struggles, c: note.cards, text });
  return text;
}

// noSticky (Recording mode): the sticky note is left out, so a search can't reveal it.
function indexNote(note, noSticky = false) {
  const raw = FIELDS.map(f => f === "sticky" && noSticky ? "" : f === "cards" ? cardsText(note) : note[f] || "");
  const hit = noteCache.get(note);
  if (hit && hit.raw.every((r, i) => r === raw[i])) return hit;
  const fields = {}, words = new Set();
  FIELDS.forEach((f, i) => {
    fields[f] = normalize(raw[i]);
    for (const w of wordsOf(fields[f])) words.add(w);
  });
  const entry = { raw, fields, all: FIELDS.map(f => fields[f]).join("\n"), words };
  noteCache.set(note, entry);
  return entry;
}

// Every word in a set of notes, with how many notes have it (for rarity and typo fixing).
const libraryCache = new WeakMap();   // notes array → { className → library }
function libraryOf(notes, className, entries) {
  let perClass = libraryCache.get(notes);
  if (!perClass) { perClass = new Map(); libraryCache.set(notes, perClass); }
  const hit = perClass.get(className);
  if (hit && hit.entries.length === entries.length && hit.entries.every((e, i) => e === entries[i])) return hit;
  const df = new Map(), post = new Map();   // word → how many notes have it, and which ones
  entries.forEach((e, i) => {
    for (const w of e.words) {
      df.set(w, (df.get(w) || 0) + 1);
      let set = post.get(w);
      if (!set) post.set(w, (set = []));
      set.push(i);
    }
  });
  const lib = { entries, df, post, vocab: [...df.keys()], memo: new Map() };
  perClass.set(className, lib);
  return lib;
}

// ---------- close forms and typos ----------
// "passwords" → "password", "hashing" → "hash", "tables" → "table"
function stem(w) {
  if (w.length > 5 && w.endsWith("ies")) return w.slice(0, -3) + "y";
  if (w.length > 5 && w.endsWith("ing")) return w.slice(0, -3);
  if (w.length > 4 && w.endsWith("ed")) return w.slice(0, -2);
  if (w.length > 4 && w.endsWith("es") && /(ss|sh|ch|x|z)es$/.test(w)) return w.slice(0, -2);
  if (w.length > 3 && w.endsWith("s") && !w.endsWith("ss")) return w.slice(0, -1);
  return w;
}

// Are a and b at most one edit apart (one letter added, removed, changed, or two letters swapped)?
function oneEditApart(a, b) {
  if (a === b) return true;
  const la = a.length, lb = b.length;
  if (Math.abs(la - lb) > 1) return false;
  if (la === lb) {
    const diff = [];
    for (let i = 0; i < la; i++) if (a[i] !== b[i]) { diff.push(i); if (diff.length > 2) return false; }
    if (diff.length === 1) return true;
    return diff.length === 2 && diff[1] === diff[0] + 1 && a[diff[0]] === b[diff[1]] && a[diff[1]] === b[diff[0]];
  }
  const [s, l] = la < lb ? [a, b] : [b, a];
  let i = 0, j = 0, skipped = false;
  while (i < s.length && j < l.length) {
    if (s[i] === l[j]) { i++; j++; continue; }
    if (skipped) return false;
    skipped = true; j++;
  }
  return true;
}

// The forms a word may match in a close search: itself, words with the same stem,
// and (for words of 5+ letters) words one typo away that are really in your notes.
function closeForms(term, lib) {
  const key = "f:" + term;
  if (lib.memo.has(key)) return lib.memo.get(key);
  const forms = closeFormsUncached(term, lib);
  lib.memo.set(key, forms);
  return forms;
}
function closeFormsUncached(term, lib) {
  if (/\s/.test(term) || !/^[a-z0-9_']+$/.test(term)) return [term];   // phrases and symbols stay exact
  const forms = new Set([term]);
  const st = stem(term);
  for (const w of lib.vocab) {
    if (w === term) continue;
    if (stem(w) === st) forms.add(w);
    else if (term.length >= 5 && !lib.df.has(term) && w[0] === term[0] && oneEditApart(w, term)) forms.add(w);
  }
  return [...forms];
}

// ---------- matching and ranking ----------
const WORDISH = /^[a-z0-9_]+$/;

// Which notes (by position) contain this text anywhere? A plain word is looked up in the
// word list (fast); anything with spaces or symbols is searched for in the text itself.
function notesContaining(t, lib) {
  const key = "c:" + t;
  if (lib.memo.has(key)) return lib.memo.get(key);
  const set = new Set();
  if (WORDISH.test(t)) {
    for (const w of lib.vocab) if (w.includes(t)) for (const i of lib.post.get(w)) set.add(i);
  } else {
    lib.entries.forEach((e, i) => { if (e.all.includes(t)) set.add(i); });
  }
  lib.memo.set(key, set);
  return set;
}

// Which notes have one of these forms as a whole word? (So "hash" doesn't match "hashtag".)
function notesWithForms(forms, lib) {
  if (forms.length === 1 && !WORDISH.test(forms[0].replace(/'/g, ""))) return notesContaining(forms[0], lib);
  const set = new Set();
  for (const f of forms) for (const i of lib.post.get(f) || []) set.add(i);
  return set;
}

function scoreNote(entry, found, lib) {
  const n = lib.entries.length;
  let score = 0;
  for (const f of found) {
    if (!f) continue;
    const df = lib.df.get(f) || 1;
    const rare = Math.log(1 + n / df);   // rare words count more than common ones
    for (const field of FIELDS) if (entry.fields[field].includes(f)) score += WEIGHTS[field] * rare;
  }
  return score;
}

function searchNotes(notes, query, className = "", opts = {}) {
  const terms = parseQuery(query);
  const inClass = notes.filter(n => !className || n.className === className);
  if (!terms.length) return inClass.map(note => ({ note, score: 0, snippet: "", where: null, terms: [], close: false }));

  const entries = inClass.map(n => indexNote(n, !!opts.noSticky));
  const lib = libraryOf(notes, className, entries);

  // The tries, built only when needed (the close forms take a moment to find).
  // Small words are skipped (the whole search uses them only if that's all you typed).
  const real = terms.filter(t => !SMALL_WORDS.has(t));
  const realTerms = real.length ? real : terms;
  let closeList = null;
  const close = () => (closeList ||= realTerms.map(t => closeForms(t, lib)));
  const tries = [
    () => ({ list: realTerms.map(t => [t]), exact: true, allowMiss: 0 }),
    () => ({ list: close(), exact: false, allowMiss: realTerms.length >= 3 ? Math.max(1, Math.floor(realTerms.length / 3)) : 0 }),
    // still too few, and it's a sentence ("when does burnout happen"), not two keywords?
    // then a note may miss one of the two words. "scrypt gather" stays strict.
    () => ({ list: close(), exact: false, allowMiss: realTerms.length === 2 && terms.length > realTerms.length ? 1 : 0 }),
  ];

  // Exact matches come first. If there are only a few, close matches are added under them.
  const out = [], seen = new Set();
  for (const [k, makeTry] of tries.entries()) {
    if (out.length >= ENOUGH) break;
    const attempt = makeTry();
    const sets = attempt.list.map(forms => attempt.exact ? notesContaining(forms[0], lib) : notesWithForms(forms, lib));
    const counts = new Map();
    for (const set of sets) for (const i of set) counts.set(i, (counts.get(i) || 0) + 1);
    const results = [];
    for (const [i, c] of counts) {
      if (seen.has(i) || sets.length - c > attempt.allowMiss) continue;
      const entry = entries[i];
      const used = [];
      attempt.list.forEach((forms, j) => {
        if (!sets[j].has(i)) return;
        const f = attempt.exact ? forms[0] : forms.find(f => entry.words.has(f) || entry.all.includes(f));
        if (f) used.push(f);
      });
      const inRefined = used.some(t => entry.fields.refined.includes(t));
      const inText = used.some(t => entry.fields.text.includes(t));
      const where = inRefined ? "refined" : inText ? "original" : null;
      results.push({ i, entry, used, where, score: scoreNote(entry, used, lib) - (sets.length - c) * MISS_COST });
    }
    results.sort((a, b) => b.score - a.score);
    for (const r of results) {
      seen.add(r.i);
      const note = inClass[r.i];
      const snippet = makeSnippet(r.where === "original" ? note.text : (note.refined || note.text), r.used);
      out.push({ note, score: r.score - k * 1e6, snippet, where: r.where, terms: r.used, close: k > 0 });
    }
  }
  return out;
}

if (typeof module !== "undefined") module.exports = { normalize, parseQuery, makeSnippet, searchNotes, stem, oneEditApart };
