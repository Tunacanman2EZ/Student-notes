// Notes Vault: LOGIC LAYER, "See also" (related notes)
// Each note gets a fingerprint: its words, where rare words count more than common ones
// (a word in almost every note, like "lesson", counts for almost nothing).
// Two notes are related when their fingerprints overlap a lot. No AI and no server:
// it's plain counting, done in your browser, and remembered so it stays fast.

const relSearch = typeof normalize === "function" ? { normalize, stem } : require("./search.js");

// Words that say nothing about the topic, on top of the rare-word weighting.
const REL_SKIP = new Set(("the and for are but not you your with this that from have has had was were will can " +
  "what when where which who why how its it's they them their then than there here into out about just also " +
  "one two use used using like make made get got need needs more most some any each every only very should " +
  "would could does did done doing lesson lessons week unit notes note plain words key points ideas steps code " +
  "correction example examples first next last new").split(" "));

const MAX_CHARS = 20000;   // a very long lesson chat: its first part is enough to know the topic

function fingerprintWords(note) {
  // Refined notes are tidier; the title and topic count three times, because they name the subject.
  const body = (note.refined || note.text || "").slice(0, MAX_CHARS);
  const head = `${note.title || ""} ${note.title || ""} ${note.title || ""}`;
  const words = relSearch.normalize(head + "\n" + body).match(/[a-z][a-z0-9_]{2,}|\d{3}/g) || [];
  const counts = new Map(), forms = new Map();
  for (const w of words) {
    if (REL_SKIP.has(w)) continue;
    const s = relSearch.stem(w);
    counts.set(s, (counts.get(s) || 0) + 1);
    if (!forms.has(s) || w.length < forms.get(s).length) forms.set(s, w);   // show the plainest form
  }
  counts.forms = forms;
  return counts;
}

// The fingerprints of a whole set of notes, worked out once per set.
const relCache = new WeakMap();
function relIndex(notes) {
  const hit = relCache.get(notes);
  if (hit && hit.size === notes.length) return hit;
  const raw = notes.map(fingerprintWords);
  const df = new Map();
  for (const c of raw) for (const w of c.keys()) df.set(w, (df.get(w) || 0) + 1);
  const n = notes.length;
  const vecs = raw.map(c => {
    const v = new Map();
    let len = 0;
    for (const [w, k] of c) {
      const d = df.get(w);
      if (d < 2 || d > n * 0.5) continue;   // in one note only, or in half of all notes: no help
      const x = (1 + Math.log(k)) * Math.log(n / d);
      v.set(w, x);
      len += x * x;
    }
    len = Math.sqrt(len) || 1;
    for (const [w, x] of v) v.set(w, x / len);
    return v;
  });
  const forms = new Map();
  for (const c of raw) for (const [s, w] of c.forms) if (!forms.has(s) || w.length < forms.get(s).length) forms.set(s, w);
  const idx = { size: n, vecs, forms, pos: new Map(notes.map((note, i) => [note, i])) };
  relCache.set(notes, idx);
  return idx;
}

// The same lesson twice (a note and its "-chat" twin, or the same title in the same class) isn't "see also".
function sameLesson(a, b) {
  const base = id => String(id || "").replace(/-chat$/, "");
  return base(a.id) === base(b.id) || (a.className === b.className && a.title && a.title === b.title);
}

// Up to `count` related notes: [{ note, score, words }]. Other classes get a small push,
// because a link to another class is the one you wouldn't find yourself.
function relatedNotes(notes, note, count = 3) {
  const idx = relIndex(notes);
  const i = idx.pos.get(note);
  if (i === undefined) return [];
  const mine = idx.vecs[i];
  const out = [];
  idx.vecs.forEach((v, j) => {
    if (j === i || sameLesson(note, notes[j])) return;
    let s = 0;
    const shared = [];
    const [small, big] = mine.size < v.size ? [mine, v] : [v, mine];
    for (const [w, x] of small) {
      const y = big.get(w);
      if (y) { s += x * y; shared.push([w, x * y]); }
    }
    if (!s) return;
    if (notes[j].className !== note.className) s *= 1.15;
    out.push({ note: notes[j], score: s, shared });
  });
  return out
    .sort((a, b) => b.score - a.score)
    .slice(0, count)
    .filter(r => r.score >= 0.08)
    .map(r => ({ note: r.note, score: r.score, words: r.shared.sort((a, b) => b[1] - a[1]).slice(0, 3).map(x => idx.forms.get(x[0]) || x[0]) }));
}

if (typeof module !== "undefined") module.exports = { relatedNotes, fingerprintWords };
