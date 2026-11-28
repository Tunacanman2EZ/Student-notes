// Notes Vault: the search scoreboard
// Runs a list of questions against a folder of notes, with the OLD search (tools/search_v1.js)
// and the NEW one (js/core/search.js), and prints how often the right note came up.
//   node tools/search_eval.js <notes folder> <questions.json>
// questions.json: [{ "q": "your question", "want": ["note-id", ...] }, ...]  (any one of "want" counts)
// Scores:
//   top 1 = the right note came FIRST
//   top 5 = the right note was in the first five
//   MRR   = average of 1/position of the first right note (1.0 is perfect, 0 = never found)
const fs = require("node:fs"), path = require("node:path");
const { readNotesFile } = require("../js/core/merge.js");
const NEW = require("../js/core/search.js");
const OLD = require("./search_v1.js");

const [dir, qfile] = process.argv.slice(2);
const notes = fs.readdirSync(dir).filter(f => f.endsWith(".json"))
  .flatMap(f => readNotesFile(fs.readFileSync(path.join(dir, f), "utf8")));
const questions = JSON.parse(fs.readFileSync(qfile, "utf8"));

function score(search, label) {
  let top1 = 0, top5 = 0, rr = 0;
  const rows = [];
  const t0 = Date.now();
  for (const { q, want } of questions) {
    const ids = search(notes, q).map(r => r.note.id);
    const pos = ids.findIndex(id => want.includes(id));
    if (pos === 0) top1++;
    if (pos >= 0 && pos < 5) top5++;
    if (pos >= 0) rr += 1 / (pos + 1);
    rows.push({ q, pos: pos < 0 ? "-" : pos + 1, found: ids.length });
  }
  const ms = (Date.now() - t0) / questions.length;
  return { label, top1, top5, mrr: rr / questions.length, ms, rows };
}

const runs = [score(OLD.searchNotes, "old"), score(NEW.searchNotes, "new")];
console.log(`${notes.length} notes, ${questions.length} questions\n`);
console.log("question".padEnd(45), "old".padStart(10), "new".padStart(10), "  (position of the right note / notes found)");
questions.forEach((_, i) => {
  const [o, n] = runs.map(r => r.rows[i]);
  console.log(o.q.slice(0, 44).padEnd(45), `${o.pos}/${o.found}`.padStart(10), `${n.pos}/${n.found}`.padStart(10));
});
console.log("");
for (const r of runs) {
  console.log(`${r.label}: top 1 ${r.top1}/${questions.length}, top 5 ${r.top5}/${questions.length}, MRR ${r.mrr.toFixed(2)}, ${r.ms.toFixed(1)} ms a search`);
}
