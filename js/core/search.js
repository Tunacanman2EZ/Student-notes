// Notes Vault: LOGIC LAYER, search (Search 2)
// Type words or a whole question. The notes that answer it best come first.
//
// How a note gets its score, in plain words:
// 1. Your words are cut down to their root (a "stem"): migrate, migration, migrated → "migrat".
//    So any form of a word finds the others.
// 2. Little words (the, how, why, did...) are skipped when there are real words to look for.
// 3. A slip of one letter in a longer word is forgiven: "migartion" finds "migration".
//    A word's start also finds longer words: "auth" finds "authorization" (counted less).
// 4. Each word is scored with BM25, the classic search formula:
//    - a RARE word (like "405") counts much more than a common one (like "route")
//    - more matches in a note count more, but with diminishing returns
//    - a match in the title counts most, then the topic, the class name, the notes
// 5. Short searches (1 or 2 words) need every word. Longer questions need most of them (60%).
//    Notes with more of your words get a bonus, so "all of them" ranks first.
// Quotes keep words together: "status code" must appear exactly like that.
// The result says which SECTION of the note matched best (KEY IDEAS, CORRECTION...),
// so the list can show it and the note can open there.
// Search never changes a note. It only decides which ones to show, and in what order.

// Lowercase, and turn curly quotes/apostrophes into plain ones, so "don’t" finds "don't".
function normalize(s) {
  return (s || "").toLowerCase().replace(/[‘’]/g, "'").replace(/[“”]/g, '"');
}

// 'jwt "Status Code" 401' → ["jwt", "status code", "401"]
function parseQuery(query) {
  const terms = [];
  const re = /"([^"]+)"|(\S+)/g;
  let m;
  while ((m = re.exec(normalize(query)))) {
    const t = (m[1] || m[2]).trim();
    if (t) terms.push(t);
  }
  return terms;
}

// Text → words. Letters, numbers and _ (so "user_id" and "back_populates" stay whole).
// Apostrophes vanish ("don't" → "dont"), and anything else splits words ("read-by-id" → read, by, id).
function searchWords(s) {
  return normalize(s).replace(/'/g, "").match(/[a-z0-9_]+/g) || [];
}

// Cut a word to its root. Simple rules, the same for your notes and your search,
// so both sides always end up with the same root.
function stemWord(w) {
  if (w.length <= 3 || /\d/.test(w) || w.includes("_")) return w;   // short words, numbers and code stay as they are
  let s = w;
  const rules = [
    [/izations?$/, "ize"], [/ations?$/, "ate"], [/ments?$/, ""], [/ings?$/, ""], [/edly$/, ""],
    [/ied$/, "y"], [/ies$/, "y"], [/sses$/, "ss"], [/ed$/, ""],
    [/([^su])s$/, "$1"],   // plural s, but not "ss", "us" or "is" endings (class, status, analysis)
  ];
  for (const [re, to] of rules) {
    const next = s.replace(re, to);
    if (next !== s && next.length >= 3) { s = next; break; }
  }
  if (s.length > 3) s = s.replace(/e$/, "");   // migrate / migration / migrated all → "migrat"
  if (s.length > 3) s = s.replace(/([b-df-hj-np-tv-z])\1$/, "$1");   // "running" → "runn" → "run"
  return s;
}

// Little words that say nothing about the topic.
const SEARCH_STOP = new Set(("a an the and or but of to in on at by for with from as is are was were be been it its this that these " +
  "those i me my we you your he she they them do does did done how what why when where which who can could should would " +
  "will just so if not no yes about into than then there here get got have has had").split(" "));

// Section headings in refined notes: a line in capitals, like "KEY IDEAS" or "CORRECTION".
const SECTION_HEADING = /^[A-Z][A-Z0-9 ()'&/·:-]{2,40}$/;

// Split a note into the pieces search can point to.
// Refined notes split at their headings. The original is one piece.
function noteSections(note) {
  const out = [];
  if (note.refined) {
    let current = { label: "Refined", where: "refined", text: "" };
    for (const line of note.refined.split("\n")) {
      if (SECTION_HEADING.test(line.trim()) && !/^—/.test(line.trim())) {
        if (current.text.trim()) out.push(current);
        current = { label: line.trim(), where: "refined", text: "" };
      } else current.text += line + "\n";
    }
    if (current.text.trim()) out.push(current);
  }
  if (note.text) out.push({ label: "Original", where: "original", text: note.text });
  return out;
}

// How much a match counts in each place.
const SEARCH_WEIGHTS = { title: 8, topic: 4, className: 2, body: 1 };

// Count each root word in a piece of text.
function countStems(text) {
  const counts = new Map();
  for (const w of searchWords(text)) {
    const s = stemWord(w);
    counts.set(s, (counts.get(s) || 0) + 1);
  }
  return counts;
}

// Each note is turned into word counts once, then remembered.
// If the note's text changes, it is counted again.
const searchCache = new WeakMap();
const searchVocab = new Map();   // every word seen in any note → its root (for typo forgiveness)
function searchIndexOf(note) {
  const key = [note.title, note.topic, note.className, (note.refined || "").length, (note.text || "").length].join("|");
  const hit = searchCache.get(note);
  if (hit && hit.key === key) return hit;
  const secs = noteSections(note).map(s => ({ ...s, counts: countStems(s.text), flat: normalize(s.text) }));
  const fields = {
    title: countStems(note.title), topic: countStems(note.topic), className: countStems(note.className),
  };
  const body = new Map();
  let length = 0;
  for (const s of secs) for (const [k, v] of s.counts) { body.set(k, (body.get(k) || 0) + v); length += v; }
  const forms = new Map();   // root → the words that really appear with it (for highlighting)
  for (const w of searchWords([note.title, note.topic, note.className, note.refined, note.text].join(" "))) {
    const st = stemWord(w);
    if (!forms.has(st)) forms.set(st, new Set());
    forms.get(st).add(w);
    if (w.length >= 4 && !searchVocab.has(w)) searchVocab.set(w, st);
  }
  const entry = { key, secs, fields, body, length, forms, flat: normalize([note.title, note.topic, note.className, note.refined, note.text].join("\n")) };
  searchCache.set(note, entry);
  return entry;
}

// Are two words one slip apart? (one letter added, missing, changed, or two swapped)
function oneSlip(a, b) {
  if (Math.abs(a.length - b.length) > 1 || a === b) return false;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  if (a.length === b.length) {
    if (a.slice(i + 1) === b.slice(i + 1)) return true;                                       // one changed
    return a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2);       // two swapped
  }
  const [long, short] = a.length > b.length ? [a, b] : [b, a];
  return long.slice(i + 1) === short.slice(i);                                                 // one added or missing
}

// One word you typed → the roots it should find, each with how much it counts.
// Its own root counts fully. Typo fixes and longer words that start with it count less.
function expandWord(word, knownStems) {
  const own = stemWord(word);
  const out = new Map([[own, 1]]);
  if (/\d/.test(word) || word.length < 4) return out;
  const typo = !knownStems.has(own) && word.length >= 5;
  for (const [w, s] of searchVocab) {
    if (out.has(s)) continue;
    if (typo && oneSlip(word, w)) out.set(s, 0.8);                                   // "migartion" → migration
    else if (w.length > own.length && w.startsWith(own) && s !== own) out.set(s, 0.5); // "logs" → log → login
  }
  return out;
}

// Facts about all the notes being searched, worked out once and remembered:
// every root that exists, and in how many notes each root appears (for "how rare is it").
let searchCorpusMemo = { sig: "", known: null, df: null };
function searchCorpus(idx) {
  let sig = idx.length + ":" + searchVocab.size;
  let total = 0;
  for (const e of idx) total += e.length + e.key.length;
  sig += ":" + total;
  if (searchCorpusMemo.sig === sig && searchCorpusMemo.idx === idx.length) return searchCorpusMemo;
  const df = new Map();
  for (const e of idx) {
    const here = new Set(e.body.keys());
    for (const f of Object.values(e.fields)) for (const k of f.keys()) here.add(k);
    for (const k of here) df.set(k, (df.get(k) || 0) + 1);
  }
  searchCorpusMemo = { sig, idx: idx.length, known: new Set(df.keys()), df };
  return searchCorpusMemo;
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

// The words, as they really appear in a note, that have one of these roots (for highlighting).
function formsOf(entry, stems, counts = null) {
  const found = new Set();
  for (const st of stems) if (!counts || counts.has(st)) for (const w of entry.forms.get(st) || []) found.add(w);
  return found;
}

const BM25_K1 = 1.2, BM25_B = 0.75;   // the usual BM25 settings

function searchNotes(notes, query, className = "") {
  const inClass = notes.filter(n => !className || n.className === className);
  const all = parseQuery(query);
  if (!all.length) return inClass.map(note => ({ note, score: 0, snippet: "", where: null, section: null, matched: [] }));

  const phrases = all.filter(t => /\s/.test(t));                     // "status code": must appear exactly
  let single = all.filter(t => !/\s/.test(t)).flatMap(searchWords);
  const meaningful = single.filter(w => !SEARCH_STOP.has(w));
  if (meaningful.length) single = meaningful;                         // skip little words, unless that's all you typed
  single = [...new Set(single)];

  const idx = inClass.map(searchIndexOf);
  const { known, df } = searchCorpus(idx);
  const groups = single.map(w => expandWord(w, known));                  // one group of roots per word you typed

  // How rare is each root? Rare roots count more (the "IDF" part of BM25).
  const N = idx.length;
  const idf = s => { const d = df.get(s) || 0; return Math.log(1 + (N - d + 0.5) / (d + 0.5)); };
  const avgLen = idx.reduce((a, e) => a + e.length, 0) / Math.max(1, N) || 1;
  const need = groups.length <= 2 ? groups.length : Math.ceil(groups.length * 0.6);

  const results = [];
  idx.forEach((e, i) => {
    const note = inClass[i];
    if (!phrases.every(p => e.flat.includes(p))) return;

    let score = 0, covered = 0;
    const hitStems = new Set();
    for (const g of groups) {
      let best = 0, bestStem = null;
      for (const [s, weight] of g) {
        let tf = (e.body.get(s) || 0) * SEARCH_WEIGHTS.body;
        for (const f of ["title", "topic", "className"]) tf += (e.fields[f].get(s) || 0) * SEARCH_WEIGHTS[f];
        if (!tf) continue;
        const part = weight * idf(s) * (tf * (BM25_K1 + 1)) / (tf + BM25_K1 * (1 - BM25_B + BM25_B * e.length / avgLen));
        if (part > best) { best = part; bestStem = s; }
      }
      if (bestStem) { covered++; score += best; hitStems.add(bestStem); }
    }
    if (covered < need) return;
    if (groups.length && !covered && !phrases.length) return;
    score *= 1 + covered / Math.max(1, groups.length);                 // more of your words → bonus
    score += phrases.length * 2;

    // Which section answers best? The one holding the most of your words (rare ones count more).
    let bestSec = null, bestSecScore = -1;
    for (const s of e.secs) {
      let v = 0;
      for (const st of hitStems) if (s.counts.has(st)) v += idf(st);
      for (const p of phrases) if (s.flat.includes(p)) v += 3;
      if (s.where === "original") v *= 0.5;   // the whole chat holds every word somewhere, so the refined parts win unless they miss most of your words
      if (v > bestSecScore) { bestSecScore = v; bestSec = s; }
    }
    const matched = [...new Set([...phrases, ...formsOf(e, hitStems)])];
    const secMatched = bestSec ? [...phrases, ...formsOf(e, hitStems, bestSec.counts)] : matched;
    const where = bestSec && bestSecScore > 0 ? bestSec.where : null;
    const snippet = bestSec && bestSecScore > 0 ? makeSnippet(bestSec.text, secMatched) : "";
    const section = bestSec && bestSecScore > 0 && bestSec.label !== "Refined" ? bestSec.label : null;
    results.push({ note, score, snippet, where, section, matched });
  });
  return results.sort((a, b) => b.score - a.score);
}

if (typeof module !== "undefined") module.exports = { normalize, parseQuery, words: searchWords, stem: stemWord, sections: noteSections, makeSnippet, searchNotes, oneSlip };
