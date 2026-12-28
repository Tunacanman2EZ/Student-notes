// Notes Vault: TESTS
// Run from the project folder with:   node tests/run.js
// Every check prints nothing when it passes. Failures are listed at the end.
// These test the LOGIC layer only (js/core), the same way your API suites test routes.

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { findDates } = require("../js/core/dates.js");
const { splitClass, piecesMatch, removeFacebookJunk, findLink, cleanTitle, linkLabel } = require("../js/core/split.js");
const { readNotesFile, mergeNotes, makeBackup, sortNotes } = require("../js/core/merge.js");
const { parseQuery, makeSnippet, searchNotes } = require("../js/core/search.js");
const { looksLikeQuestion, passagesOf, answerFrom, addScoreboardQuestion } = require("../js/core/ask.js");
const { relatedNotes } = require("../js/core/related.js");
const { looksLikeLogin, cardInstruction, ANSWER_PROMPTS, deckCards, drillRound, cardLines, makeCard, makeCards, keyWord, grade, pickRound, quizCounts, addDays, typedMatches, hintFor, practiceLevel, practiceText, solutionCode, fillNextLine } = require("../js/core/quiz.js");
const { buildContribution } = require("../js/core/share.js");
const { refinePrompt, checkRefined, splitAnswer, chunkNotes, pasteWarnings, aiImportPrompt, parseAiImport } = require("../js/core/refine.js");
const { splitTopic, lessonLabel, isGradedReview, plainWords, studySummary, buildTree, progressOf } = require("../js/core/study.js");
const { backupStatus, backupMessage } = require("../js/core/backup.js");
const { noteBlocks, lineKind, splitTitle } = require("../js/core/layout.js");
const { tidyMath } = require("../js/core/tidy.js");
const { codeFromName, makeClassId, findClass, migrateToV2, renameClass, mergeClasses, classStatus } = require("../js/core/classes.js");

let passed = 0;
const failed = [];
function check(name, fn) {
  try { fn(); passed++; }
  catch (err) { failed.push(`${name}\n    ${err.message.split("\n")[0]}`); }
}

// A fixed "today" (Nov 26, 2026), so date guesses are the same every run.
const NOW = new Date(2026, 10, 26);

// ---------- choosing a deck: struggle cards, or the ones you keep missing ----------
{
  const cs = [1, 2, 3, 4, 5].map(i => ({ id: "c" + i, struggle: i <= 3 }));
  const st = { c1: { box: 4, due: "2026-12-30" }, c2: { box: 1, due: "2026-11-01", misses: 2 }, c5: { box: 0, due: "2026-11-01", misses: 3 } };
  check("deck: struggle cards only", () => assert.deepEqual(deckCards(cs, st, "struggle").map(c => c.id), ["c1", "c2", "c3"]));
  check("deck: the ones you keep missing", () => assert.deepEqual(deckCards(cs, st, "weak").map(c => c.id), ["c2", "c5"]));
  check("deck: all", () => assert.equal(deckCards(cs, st, "all").length, 5));
  check("drill: uses cards that aren't due yet too", () => {
    const r = drillRound(deckCards(cs, st, "struggle"), st, "2026-11-26", { random: () => 0.99 });
    assert.deepEqual(r.map(c => c.id).sort(), ["c1", "c2", "c3"]);
  });
  check("drill: due first, then new, then the rest", () => {
    const r = drillRound(cs.slice(0, 3), st, "2026-11-26", { size: 2, random: () => 0.99 });
    assert.deepEqual(r.map(c => c.id).sort(), ["c2", "c3"]);
  });
  check("drill: bad cards stay out", () => assert.equal(drillRound(cs, { c1: { bad: true } }, "2026-11-26").length, 4));
}


// ---------- the note layout: headings and boxed breakdown pieces ----------
{
  const note = [
    "IN PLAIN WORDS", "Multiply the tops and the bottoms.", "",
    "MATH BREAKDOWN (each piece, step by step)",
    "1. Fraction × fraction: tops × tops, bottoms × bottoms",
    "   Example: 1/3 × 1/6",
    "   Step 1: top 1 × 1 = 1",
    "   Step 2: bottom 3 × 6 = 18",
    "   Answer: 1/18",
    "   You got: 1/8, 2/9",
    "   Your slip: 1/9 (you added the bottoms)",
    "   Remember: times means multiply the bottoms too", "",
    "2. Normalize:",
    "   Rule: divide by the sum",
    "   [3, 1] → total 4 → 0.75 and 0.25", "",
    "KEY POINTS", "- 1. not an item outside a breakdown", "",
    "CODE", "```python", "STEPS = 1", "```",
  ].join("\n");
  const b = noteBlocks(note);
  check("layout: headings, text, items and code in order", () =>
    assert.deepEqual(b.map(x => x.type), ["heading", "text", "heading", "item", "item", "heading", "text", "heading", "code"]));
  check("layout: a breakdown item gets its title, rule and lines", () => {
    const it = b[3];
    assert.equal(it.number, 1); assert.equal(it.title, "Fraction × fraction"); assert.equal(it.rule, "tops × tops, bottoms × bottoms");
    assert.deepEqual(it.lines.map(l => l.kind), ["example", "step", "step", "answer", "got", "slip", "remember"]);
    assert.equal(it.lines[1].label, "Step 1"); assert.equal(it.lines[5].text, "1/9 (you added the bottoms)");
  });
  check("layout: a Rule: line fills the rule, a math line goes in the panel", () => {
    const it = b[4];
    assert.equal(it.title, "Normalize"); assert.equal(it.rule, "divide by the sum");
    assert.deepEqual(it.lines.map(l => l.kind), ["math"]);
  });
  check("layout: code inside a fence is never read as a heading", () => assert.equal(b[8].code, "STEPS = 1"));
  check("layout: numbered lines outside a breakdown stay plain text", () => assert.equal(b[6].text, "- 1. not an item outside a breakdown"));
  check("layout: nothing is dropped", () => {
    const words = note.replace(/```\w*/g, "").split(/\s+/).filter(Boolean);
    const shown = JSON.stringify(b).toLowerCase();
    for (const w of words) assert.ok(shown.includes(w.replace(/[\[\]]|[:.]$/g, "").toLowerCase()), w);
  });
  check("layout: a slip in the middle of a line is split out", () => {
    const it = noteBlocks("MATH BREAKDOWN\n1. Add\n   2 + 2 = 4. Your slip: 5").find(x => x.type === "item");
    assert.deepEqual(it.lines.map(l => [l.kind, l.text]), [["math", "2 + 2 = 4."], ["slip", "5"]]);
  });
  check("layout: a plain note is just text", () => assert.deepEqual(noteBlocks("hello\nworld"), [{ type: "text", text: "hello\nworld" }]));
  check("layout: a title with a colon keeps it when the item has its own Rule: line", () => {
    const it = noteBlocks("MATH BREAKDOWN\n1. Reading a vector: (x, y)\n   Rule: x first, then y").find(x => x.type === "item");
    assert.equal(it.title, "Reading a vector: (x, y)"); assert.equal(it.rule, "x first, then y"); assert.equal(it.lines.length, 0);
  });
  check("layout: line kinds", () => {
    assert.equal(lineKind("step 3: a").label, "Step 3");
    assert.equal(lineKind("you got: x").kind, "got");
    assert.equal(lineKind("just words").kind, "text");
  });
  check("layout: long first lines stay as the lead sentence", () =>
    assert.equal(splitTitle("bayes_score(ticket, category) takes the category as an argument, not the real answer in the ticket").lead.length > 0, true));
  check("refine prompt offers the math breakdown layout", () => assert.ok(refinePrompt([{ className: "MATH200", topic: "Fractions", title: "x", text: "1/2 × 1/4" }]).includes("MATH BREAKDOWN") && refinePrompt([{ className: "MATH200", topic: "Fractions", title: "x", text: "1/2 × 1/4" }]).includes("Step 1:")));
}

// ---------- make it nice (refine helper) ----------
{
  const one = { className: "BE101: Web", topic: "HTTP", title: "Status codes", text: "200 ok 404 missing" };
  const two = { className: "BE101: Web", topic: "HTTP", title: "Methods", text: "GET reads" };
  check("prompt holds the note and the layout", () => {
    const p = refinePrompt([one]);
    assert.ok(p.includes("200 ok 404 missing") && p.includes("IN PLAIN WORDS") && p.includes("KEY POINTS"));
    assert.ok(!p.includes("===== LESSON"));
  });
  check("prompt for a week numbers each lesson", () => {
    const p = refinePrompt([one, two]);
    assert.ok(p.includes("===== LESSON 1: Status codes") && p.includes("===== LESSON 2: Methods") && p.includes("same order"));
  });
  const good = "IN PLAIN WORDS\nA server answers with a number.\n\nKEY POINTS\n- 404 means not found.";
  check("a good answer passes", () => { const r = checkRefined(good); assert.ok(r.ok); assert.equal(r.text, good); });
  check("chatter before the notes is dropped", () => assert.equal(checkRefined("Sure! Here you go:\n\n" + good).text, good));
  check("markdown headings are made plain", () => {
    const r = checkRefined("## In plain words:\nA server answers.\n\n**KEY POINTS**\n- 404 means not found.");
    assert.ok(r.ok); assert.ok(r.text.startsWith("IN PLAIN WORDS\n") && r.text.includes("\nKEY POINTS\n"));
  });
  check("an answer wrapped in one code box is unwrapped", () => assert.equal(checkRefined("```markdown\n" + good + "\n```").text, good));
  check("code boxes inside are kept", () => {
    const t = good + "\n\nCODE\n```python\nprint(1)\n```";
    assert.equal(checkRefined(t).text, t);
  });
  check("no IN PLAIN WORDS fails", () => assert.ok(!checkRefined("Here are notes\n- a\n- b").ok));
  check("no key points fails", () => assert.ok(!checkRefined("IN PLAIN WORDS\nhello").ok));
  check("emails are hidden", () => { const r = checkRefined(good + "\n- ask bob@school.edu"); assert.equal(r.hidden, 1); assert.ok(r.text.includes("[hidden]")); });
  check("the instruction is strict about privacy", () => {
    const p = refinePrompt([one]);
    assert.ok(/PRIVACY RULES/.test(p) && /REFUSES/.test(p) && p.includes("<password>") && p.includes("YOU:"));
  });
  check("emails never reach the AI", () => {
    const p = refinePrompt([{ ...one, text: "ask bob@school.edu or 505-555-1234" }]);
    assert.ok(!p.includes("bob@school.edu") && !p.includes("555-1234") && p.includes("[hidden]"));
  });
  check("a password in the answer is refused, with its line", () => {
    const r = checkRefined(good + '\n\nCODE\n```python\nlogin("robert1", password="secret123")\n```');
    assert.ok(!r.ok && r.problem.includes("password") && r.problem.includes("secret123"));
  });
  check("a placeholder password is fine", () => assert.ok(checkRefined(good + '\n- body: {"password": "<password>"}').ok));
  check("a token is refused", () => assert.ok(!checkRefined(good + "\n- Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NSJ9.abcdefghij").ok));
  check("a public IP is refused, localhost is fine", () => {
    assert.ok(!checkRefined(good + "\n- ssh root@164.92.10.3").ok);
    assert.ok(checkRefined(good + "\n- curl http://127.0.0.1:5000/health").ok);
  });
  check("a school link is refused, public docs are fine", () => {
    assert.ok(!checkRefined(good + "\n- https://maestro.school/lesson/4").ok);
    assert.ok(!checkRefined(good + "\n- class call: https://zoom.us/j/123456").ok);
    assert.ok(checkRefined(good + "\n- https://flask.palletsprojects.com/").ok);
  });
  check("chat lines are refused", () => assert.ok(!checkRefined(good + "\nYOU: why 409?\nTutor: because...").ok));
  check("the tutor's opening is refused", () => assert.ok(!checkRefined(good + "\n- Welcome to your next lesson!").ok));
  check("a git commit id is not a secret", () => assert.ok(checkRefined(good + "\n- commit 548670a1b615313e030ca732968b3536e38401e4").ok));
  check("a big class is cut into pieces of 8", () => assert.deepEqual(chunkNotes([...Array(19).keys()]).map(c => c.length), [8, 8, 3]));
  check("paste warnings: a lesson chat", () => assert.ok(pasteWarnings({ text: "YOU: what is 409?\nTutor: a conflict" })[0].includes("lesson chat")));
  check("paste warnings: the tutor's opening", () => assert.ok(pasteWarnings({ text: "Welcome to your next lesson: Objects" })[0].includes("lesson chat")));
  check("paste warnings: a password", () => assert.ok(pasteWarnings({ text: 'login password = "hunter22"' })[0].includes("Sticky note")));
  check("paste warnings: an email", () => assert.ok(pasteWarnings({ text: "mail me at bob@school.edu" })[0].includes("email")));
  check("paste warnings: clean notes have none", () => assert.deepEqual(pasteWarnings({ text: "Loops repeat code.", title: "Loops" }), []));
  check("AI import: the instruction asks for CLASS and LESSON lines and the privacy rules", () => {
    const p = aiImportPrompt(); assert.ok(p.includes("CLASS:") && p.includes("===== LESSON 1:") && p.includes("PRIVACY RULES"));
  });
  {
    const answer = "Here you go!\n\n**CLASS: PY101: Introduction to Python**\n\n===== LESSON 1: Variables (2026-11-03) =====\nIN PLAIN WORDS\nA name for a value.\n\nKEY POINTS\n- x = 5\n\n## ===== LESSON 2: Loops =====\nIN PLAIN WORDS\nRepeat code.\n\nKEY IDEAS\n1. for";
    const r = parseAiImport(answer);
    check("AI import: reads the class", () => assert.equal(r.className, "PY101: Introduction to Python"));
    check("AI import: reads each lesson, title and date", () => {
      assert.equal(r.lessons.length, 2);
      assert.deepEqual([r.lessons[0].number, r.lessons[0].title, r.lessons[0].date], [1, "Variables", "2026-11-03"]);
      assert.deepEqual([r.lessons[1].title, r.lessons[1].date], ["Loops", ""]);
    });
    check("AI import: each lesson is checked and tidied", () => assert.ok(r.lessons.every(l => l.refined.startsWith("IN PLAIN WORDS") && !l.problem)));
  }
  check("AI import: a lesson with a password is refused", () => {
    const r = parseAiImport('CLASS: X\n===== LESSON 1: A =====\nIN PLAIN WORDS\na\n\nKEY POINTS\n- password = "hunter22"');
    assert.ok(r.lessons[0].problem.includes("password") && !r.lessons[0].refined);
  });
  check("AI import: one lesson with no LESSON line still works", () => {
    const r = parseAiImport("CLASS: X\n\nIN PLAIN WORDS\na\n\nKEY POINTS\n- b");
    assert.equal(r.lessons.length, 1); assert.ok(r.lessons[0].refined.startsWith("IN PLAIN WORDS"));
  });
  check("AI import: no notes at all is a problem", () => assert.ok(parseAiImport("hello").problem));
  check("a week's answer splits by lesson", () => {
    const parts = splitAnswer("Sure!\n===== LESSON 1 =====\nIN PLAIN WORDS\na\n\n**===== LESSON 2: Methods =====**\nIN PLAIN WORDS\nb", 2);
    assert.equal(parts[0], "IN PLAIN WORDS\na"); assert.ok(parts[1].startsWith("IN PLAIN WORDS\nb"));
  });
  check("a skipped lesson comes back empty", () => assert.deepEqual(splitAnswer("===== LESSON 2 =====\nx", 3), ["", "x", ""]));
  check("one lesson with no marks is the whole answer", () => assert.deepEqual(splitAnswer("hello", 1), ["hello"]));
}

// ---------- dates ----------
check("full date", () => assert.deepEqual(findDates("Due November 3, 2025", NOW), { start: "2025-11-03", end: null }));
check("ISO date", () => assert.deepEqual(findDates("on 2026-02-09", NOW), { start: "2026-02-09", end: null }));
check("slash date with year", () => assert.deepEqual(findDates("11/3/25", NOW), { start: "2025-11-03", end: null }));
check("slash range, no year", () => assert.deepEqual(findDates("10/27 - 11/03", NOW), { start: "2026-10-27", end: "2026-11-03" }));
check("range across new year", () => assert.deepEqual(findDates("12/22 - 1/05", NOW), { start: "2025-12-22", end: "2026-01-05" }));
check("month-name range", () => assert.deepEqual(findDates("Nov 24 - Dec 01", NOW), { start: "2026-11-24", end: "2026-12-01" }));
check("future date without a year means last year", () => assert.deepEqual(findDates("Dec 15", NOW), { start: "2025-12-15", end: null }));
check("no date", () => assert.equal(findDates("no dates here", NOW), null));

// ---------- splitting ----------
const sample = "BE999 Test\nSep 07 - Sep 14\nLesson 1: Hello\nfirst\nLesson 2\nSecond title\nmore\nLesson 2\nagain\nReview\nReview: the whole thing\n";
const pieces = splitClass(sample);
check("splits into lessons", () => assert.deepEqual(pieces.map(p => p.label), ["Lesson 1", "Lesson 2", "Lesson 2 (2)", "Review"]));
check("pieces rebuild the paste exactly", () => assert.equal(pieces.map(p => p.text).join(""), sample));
check("short intro joins Lesson 1", () => assert.ok(pieces[0].text.startsWith("BE999 Test\n")));
check("title after the colon", () => assert.equal(pieces[0].title, "Hello"));
check("title on the next line", () => assert.equal(pieces[1].title, "Second title"));
check("duplicate lesson sorts right after", () => assert.equal(pieces[2].order, 2.1));
check("'Review' then 'Review: x' is one note", () => assert.equal(pieces[3].title, "the whole thing"));
check("'Final thoughts' is a sentence, not a heading",
  () => assert.equal(splitClass("Lesson 1: A\nFinal thoughts on this\n").length, 1));
check("markdown heading", () => assert.equal(splitClass("## Lesson 3 — Loops\nx\n")[0].title, "Loops"));
check("piecesMatch catches a lost line", () => assert.equal(piecesMatch(sample, pieces.slice(1)), false));
check("Facebook 'See more' removed at the end only",
  () => assert.equal(removeFacebookJunk("see more here\nend… See more"), "see more here\nend"));
check("first link found", () => assert.equal(findLink("watch https://youtu.be/x now"), "https://youtu.be/x"));
check("maestro link opens the lesson", () => assert.equal(linkLabel("https://app.maestro.org/learn/a/b/c?rid=1").text, "Open lesson"));
check("youtube link is Watch", () => assert.equal(linkLabel("https://www.youtube.com/watch?v=x").text, "▶ Watch"));
check("youtu.be link is Watch", () => assert.equal(linkLabel("https://youtu.be/x").kind, "video"));
check("other link is Open link", () => assert.equal(linkLabel("https://docs.python.org/3/").text, "Open link"));
check("look-alike host is not maestro", () => assert.equal(linkLabel("https://notmaestro.org.evil.com/x").kind, "link"));
check("bad link is Open link", () => assert.equal(linkLabel("not a url").kind, "link"));
check("a link isn't a title", () => assert.equal(cleanTitle("https://x.com"), ""));

// Example data: every class file, glued back into one paste, must split back with nothing lost.
// The demo course in examples/ (made-up notes, safe to share). Point this at your own class files to test them too.
const classDir = path.join(__dirname, "..", "examples");
for (const file of fs.readdirSync(classDir).filter(f => f.endsWith(".json"))) {
  const notes = readNotesFile(fs.readFileSync(path.join(classDir, file), "utf8"));
  check(`${file}: every note has an original`, () => assert.ok(notes.every(n => typeof n.text === "string" && n.text.length)));
  const glued = notes.map(n => n.text).join("");
  check(`${file}: split loses nothing`, () => assert.ok(piecesMatch(glued, splitClass(glued))));
}

// ---------- merging (Load a file) ----------
const mine = () => [{ id: "a", className: "C", topic: "Lesson 1", text: "my words", refined: "", title: "", date: "2026-01-01", dateEnd: null }];
check("same note again: nothing added", () => {
  const list = mine();
  assert.deepEqual(mergeNotes(list, mine()), { added: 0, updated: 0, same: 1 });
  assert.equal(list.length, 1);
});
check("refined version and new dates are added", () => {
  const list = mine();
  const r = mergeNotes(list, [{ ...mine()[0], refined: "R", date: "2026-02-02" }]);
  assert.deepEqual(r, { added: 0, updated: 1, same: 0 });
  assert.equal(list[0].refined, "R");
  assert.equal(list[0].date, "2026-02-02");
});
check("a corrected label updates the note, no second copy", () => {
  const list = [{ ...mine()[0], sticky: "mine" }];
  const r = mergeNotes(list, [{ ...mine()[0], topic: "Unit 1 · Lesson 1" }]);
  assert.deepEqual(r, { added: 0, updated: 1, same: 0 });
  assert.equal(list[0].topic, "Unit 1 · Lesson 1");
  assert.equal(list[0].sticky, "mine");
});
check("a unit number is added even when the ids differ, and an older file never removes it", () => {
  const plain = { ...mine()[0], topic: "Python basics · Lesson 1" };
  const unit = { ...plain, id: "z", topic: "Unit 1: Python basics · Lesson 1" };
  const list = [plain];
  assert.deepEqual(mergeNotes(list, [unit]), { added: 0, updated: 1, same: 0 });
  assert.equal(list[0].topic, unit.topic);
  assert.equal(list[0].id, "a");
  assert.deepEqual(mergeNotes(list, [{ ...plain, topic: "Python basics · Lesson 1" }]), { added: 0, updated: 0, same: 1 });
  assert.equal(list[0].topic, unit.topic);
});
check("the same words under another label and id stay a separate note", () => {
  const list = mine();
  assert.equal(mergeNotes(list, [{ ...mine()[0], id: "b", topic: "Lesson 2" }]).added, 1);
  assert.equal(list[0].topic, "Lesson 1");
});
check("your original words never change", () => {
  const list = mine();
  mergeNotes(list, [{ ...mine()[0], text: "different words" }], i => `new${i}`);
  assert.equal(list[0].text, "my words");
  assert.equal(list.length, 2);
});
check("loading never deletes", () => {
  const list = mine();
  mergeNotes(list, []);
  assert.equal(list.length, 1);
});
check("a note without text is skipped", () => assert.equal(mergeNotes(mine(), [{ className: "C" }]).added, 0));
check("a file with no notes is refused", () => assert.throws(() => readNotesFile('{"hello": 1}')));
check("backup can be loaded back", () => assert.deepEqual(readNotesFile(makeBackup(mine())), mine()));
check("sorting: newest class first, then lesson order", () => {
  const s = sortNotes([
    { date: "2026-01-01", className: "A", order: 2 }, { date: "2026-03-01", className: "B", order: 1 },
    { date: "2026-01-01", className: "A", order: 1 }]);
  assert.deepEqual(s.map(n => n.className + n.order), ["B1", "A1", "A2"]);
});

// ---------- search ----------
const lib = [
  { id: "1", className: "BE104", topic: "Week 9 · Lesson 5", title: "401 versus 403", text: "auth notes", refined: "IN PLAIN WORDS\n401 = who are you" },
  { id: "2", className: "BE104", topic: "Week 8 · Lesson 4", title: "Hashing passwords", text: "scrypt is slow on purpose", refined: "" },
  { id: "3", className: "BE105", topic: "Unit 3 · Lesson 6", title: "gather", text: "Don’t forget await", refined: "results in input order" },
];
check("words in quotes stay together", () => assert.deepEqual(parseQuery('jwt "Status Code" 401'), ["jwt", "status code", "401"]));
check("empty search shows everything", () => assert.equal(searchNotes(lib, "  ").length, 3));
check("capital letters don't matter", () => assert.deepEqual(searchNotes(lib, "SCRYPT").map(r => r.note.id), ["2"]));
check("every word must match", () => assert.equal(searchNotes(lib, "scrypt gather").length, 0));
check("finds words in the title", () => assert.deepEqual(searchNotes(lib, "403").map(r => r.note.id), ["1"]));
check("class dropdown limits results", () => assert.deepEqual(searchNotes(lib, "", "BE105").map(r => r.note.id), ["3"]));
check("curly apostrophe matches a plain one", () => assert.equal(searchNotes(lib, "don't").length, 1));
check("found only in the original → open the Original tab", () => assert.equal(searchNotes(lib, "slow")[0].where, "original"));
check("found in refined → open the Refined tab", () => assert.equal(searchNotes(lib, "input order")[0].where, "refined"));
check("title matches rank first", () => {
  const two = [{ ...lib[1], id: "a", title: "x", text: "hashing" }, { ...lib[1], id: "b" }];
  assert.deepEqual(searchNotes(two, "hashing").map(r => r.note.id), ["b", "a"]);
});
check("a one-letter typo still finds the note, marked close", () => {
  const r = searchNotes(lib, "scrpyt");
  assert.deepEqual(r.map(x => x.note.id), ["2"]);
  assert.equal(r[0].close, true);
  assert.deepEqual(r[0].terms, ["scrypt"]);
});
check("small words in a question are skipped", () => assert.deepEqual(searchNotes(lib, "how is the scrypt").map(r => r.note.id), ["2"]));
check("plural finds singular", () => assert.deepEqual(searchNotes(lib, "results").map(r => r.note.id), ["3"]));
check("a close match never ranks above an exact one", () => {
  const two = [{ id: "e", className: "X", title: "hashes", text: "", refined: "" }, { id: "c", className: "X", title: "hash", text: "", refined: "" }];
  const r = searchNotes(two, "hashes");
  assert.deepEqual(r.map(x => [x.note.id, x.close]), [["e", false], ["c", true]]);
});
check("search sees an edited note", () => {
  const n = [{ id: "z", className: "X", title: "old", text: "", refined: "" }];
  assert.equal(searchNotes(n, "brandnew").length, 0);
  n[0].refined = "brandnew words";
  assert.equal(searchNotes(n, "brandnew").length, 1);
});
check("a question mark doesn't stick to the last word", () => assert.deepEqual(parseQuery("why the table?"), ["why", "the", "table"]));
check("ask: questions are spotted", () => {
  assert.ok(looksLikeQuestion("why did my migration drop the user table"));
  assert.ok(looksLikeQuestion("jwt token expiry?"));
  assert.ok(!looksLikeQuestion("jwt expiry"));
});
check("ask: passages keep their section and split list lines", () => {
  const p = passagesOf("IN PLAIN WORDS\nA short summary.\n\nCORRECTION\n1. First fix.\n2. Second fix.");
  assert.deepEqual(p.map(x => [x.section, x.text]), [["IN PLAIN WORDS", "A short summary."], ["CORRECTION", "1. First fix."], ["CORRECTION", "2. Second fix."]]);
});
check("ask: a code box stays one passage", () => assert.equal(passagesOf("```python\nx = 1\n\ny = 2\n```").length, 1));
check("ask: answer lines are copied word for word, with their lesson", () => {
  const notes = [{ id: "h", className: "X", title: "Hashing", text: "", refined: "IN PLAIN WORDS\nNever store a password, only a one-way hash.\n\nKEY POINTS\n- Cats are nice." }];
  const a = answerFrom(searchNotes(notes, "why hash passwords?"));
  assert.equal(a.length, 1);
  assert.equal(a[0].text, "Never store a password, only a one-way hash.");
  assert.equal(a[0].note.id, "h");
});
check("ask: a correction line beats a plain one", () => {
  const notes = [{ id: "c", className: "X", title: "t", text: "", refined: "IN PLAIN WORDS\nToken expiry is one hour.\n\nCORRECTION\n- Token expiry is really 60 seconds." }];
  assert.equal(answerFrom(searchNotes(notes, "what is token expiry?"))[0].section, "CORRECTION");
});
check("ask: marking an answer builds scoreboard questions without doubles", () => {
  let list = addScoreboardQuestion([], " why 405 ", "a");
  list = addScoreboardQuestion(list, "why 405", "a");
  list = addScoreboardQuestion(list, "why 405", "b");
  assert.deepEqual(list, [{ q: "why 405", want: ["a", "b"] }]);
});
// ---------- see also ----------
const relLib = [
  { id: "jwt1", className: "A: Auth", title: "Issuing a token", refined: "jwt token signed with a secret, exp claim, sub claim, payload" },
  { id: "jwt2", className: "B: Project", title: "Login and JWT", refined: "login returns a jwt token; exp claim and sub claim in the payload, signed" },
  { id: "jwt2-chat", className: "B: Project", title: "Login and JWT (chat)", refined: "login returns a jwt token; exp claim and sub claim in the payload, signed" },
  { id: "css", className: "C: Web", title: "Box model", refined: "margin padding border content width" },
  { id: "css2", className: "C: Web", title: "Layout", refined: "flexbox grid margin padding" },
  { id: "py", className: "D: Python", title: "Loops", refined: "for loop range accumulator" },
];
check("see also: finds the note on the same topic", () => assert.equal(relatedNotes(relLib, relLib[0])[0].note.id, "jwt2"));
check("see also: says which words connect them", () => assert.ok(relatedNotes(relLib, relLib[0])[0].words.includes("jwt")));
check("see also: never itself or its own chat twin", () => {
  const ids = relatedNotes(relLib, relLib[1]).map(r => r.note.id);
  assert.ok(!ids.includes("jwt2") && !ids.includes("jwt2-chat"));
});
check("see also: nothing in common, nothing shown", () => assert.deepEqual(relatedNotes(relLib, relLib[5]), []));
check("see also: a note not in the list gets nothing", () => assert.deepEqual(relatedNotes(relLib, { id: "x" }), []));
// ---------- sticky notes ----------
check("sticky: search finds words in your sticky note", () => {
  const n = [{ id: "s", className: "X", title: "Hashing", text: "a", refined: "b", sticky: "ask the teacher about pepper" }];
  assert.deepEqual(searchNotes(n, "pepper").map(r => r.note.id), ["s"]);
});
check("sticky: Ask shows your sticky note first", () => {
  const n = [{ id: "s", className: "X", title: "t", text: "", refined: "CORRECTION\n- token expiry is 60 seconds here.", sticky: "token expiry tripped me up: log in again before testing" }];
  const a = answerFrom(searchNotes(n, "why does token expiry fail?"));
  assert.equal(a[0].section, "MY STICKY NOTE");
});
check("sticky: loading a backup brings stickies back, a class file never removes them", () => {
  const mine = [{ id: "1", className: "X", topic: "L1", text: "t", sticky: "mine" }];
  mergeNotes(mine, [{ className: "X", topic: "L1", text: "t" }]);
  assert.equal(mine[0].sticky, "mine");
  mergeNotes(mine, [{ className: "X", topic: "L1", text: "t", sticky: "from backup", stickyOn: "2026-11-28" }]);
  assert.equal(mine[0].sticky, "from backup");
});
check("sticky: never goes into a share file (nor your flash cards)", () => {
  const notes = [{ id: "1", classId: "x", className: "X: Y", topic: "Week 1 · Lesson 1", title: "t", text: "lesson words", refined: "lesson words", sticky: "my secret sticky", cards: [{ id: "c", front: "secret front", back: "secret back" }] }];
  const file = buildContribution({ notes, cls: { id: "x", name: "X: Y" }, profile: { displayName: "A" }, pickedIds: ["1"], includeOriginals: true });
  assert.ok(!JSON.stringify(file).includes("my secret sticky") && !JSON.stringify(file).includes("secret front"));
});
// ---------- quiz ----------
const quizNote = { id: "q1", className: "X: Auth", title: "Token expiry", sticky: "Log in again before every test run",
  refined: "IN PLAIN WORDS\nExpiry limits how long a stolen token works. Short sentence.\n\nCODE\n```python\nx = 1\n```\n\nKEY POINTS\n- 401 = who are you?\n- ExpiredSignatureError must be caught before PyJWTError.\n\nCORRECTION\n1. The lifetime was 60 seconds in Production too." };
check("quiz: cards come from stickies, key points, corrections and plain words, not code", () => {
  const lines = cardLines(quizNote).map(l => l.section);
  assert.deepEqual(lines, ["MY STICKY NOTE", "IN PLAIN WORDS", "KEY POINTS", "KEY POINTS", "CORRECTION"]);
});
check("quiz: 'A = B' becomes a front and a back", () => {
  const c = makeCard(quizNote, { text: "401 = who are you?", section: "KEY POINTS" });
  assert.deepEqual([c.kind, c.front, c.back], ["pair", "401", "who are you?"]);
});
check("quiz: other lines hide the key word", () => {
  const c = makeCard(quizNote, { text: "ExpiredSignatureError must be caught before PyJWTError.", section: "KEY POINTS" });
  assert.equal(c.kind, "blank");
  assert.ok(c.front.includes("_____") && c.source.includes(c.back));
});
check("quiz: code words win, then acronyms, then numbers", () => {
  assert.equal(keyWord("check PRAGMA table_info(user) here"), "table_info(user)");
  assert.equal(keyWord("the JWT carries the user id"), "JWT");
  assert.equal(keyWord("a duplicate email answers 409 here"), "409");
});
check("quiz: a card keeps its id when the note changes elsewhere", () => {
  const a = makeCards([quizNote]).map(c => c.id);
  const b = makeCards([{ ...quizNote, refined: quizNote.refined + "\n\nKEY POINTS\n- A brand new point was added." }]).map(c => c.id);
  assert.ok(a.every(id => b.includes(id)));
});
check("quiz: knew it moves up a box, missed goes back to box 1 for tomorrow", () => {
  const card = { id: "c" };
  let st = grade({}, card, true, "2026-11-28");
  assert.deepEqual([st.c.box, st.c.due], [1, "2026-11-29"]);
  st = grade(st, card, true, "2026-11-29");
  assert.deepEqual([st.c.box, st.c.due], [2, "2026-12-02"]);
  st = grade(st, card, false, "2026-12-02");
  assert.deepEqual([st.c.box, st.c.due], [1, "2026-12-03"]);
});
check("quiz: hints are cues, never the whole answer", () => {
  assert.equal(hintFor({ back: "table_info(user)" }, 1), 'a code name: starts with "t", 16 characters');
  assert.equal(hintFor({ back: "409" }, 1), 'a number: starts with "4", 3 characters');
  assert.ok(hintFor({ back: "one user type, one resource, basic actions, no extra services" }, 1).startsWith("key words: resource"));
  assert.equal(hintFor({ back: "one user type, one resource, basic actions" }, 2), "one user type, …");
  assert.equal(hintFor({ back: "x y z", hint: "my own cue" }, 1), "my own cue");
});
check("struggles: they come first, carry their hint and why, and a class file updates them", () => {
  const n = { id: "s", title: "t", refined: "KEY POINTS\n- Expiry limits how long a stolen token works.", struggles: [{ id: "s1", front: "F?", back: "B", why: "W", hint: "H" }] };
  const cards = makeCards([n]);
  assert.ok(cards[0].struggle && cards[0].why === "W" && cards[0].hint === "H");
  const r = pickRound(cards.slice().reverse(), {}, "2026-11-28", { newCount: 1, random: () => 0.5 });
  assert.equal(r[0].front, "F?");
  const mine = [{ id: "1", className: "X", topic: "L1", text: "t", struggles: [{ id: "s1", front: "old", back: "b" }] }];
  mergeNotes(mine, [{ className: "X", topic: "L1", text: "t", struggles: [{ id: "s1", front: "new", back: "b" }] }]);
  assert.equal(mine[0].struggles[0].front, "new");
});
check("quiz: missed twice = a card you keep missing; a bad card is never picked", () => {
  let st = grade({}, { id: "c" }, false, "2026-11-28");
  st = grade(st, { id: "c" }, false, "2026-11-29");
  assert.equal(st.c.misses, 2);
  assert.equal(quizCounts([{ id: "c" }], st, "2026-11-30").weak, 1);
  assert.deepEqual(pickRound([{ id: "c" }], { c: { bad: true } }, "2026-11-30"), []);
});
check("quiz: knew it with a hint keeps the box and comes back tomorrow", () => {
  let st = grade({}, { id: "c" }, true, "2026-11-28");
  st = grade(st, { id: "c" }, true, "2026-11-29");
  st = grade(st, { id: "c" }, true, "2026-12-02", { hinted: true });
  assert.deepEqual([st.c.box, st.c.due], [2, "2026-12-03"]);
  assert.equal(grade({}, { id: "n" }, true, "2026-11-28", { hinted: true }).n.box, 1);
});
check("flash cards: your own cards join the deck, even past the per-lesson limit", () => {
  const n = { ...quizNote, cards: [{ id: "a1", front: "What is 409?", back: "Conflict" }] };
  const own = makeCards([n], 1).filter(c => c.own);
  assert.deepEqual(own.map(c => [c.kind, c.front, c.back, c.section]), [["pair", "What is 409?", "Conflict", "MY CARD"]]);
  assert.equal(makeCards([n], 1).length, 2);
});
check("flash cards: a welcome lesson's own cards still count", () =>
  assert.equal(makeCards([{ id: "w", title: "Welcome to X", refined: "KEY POINTS\n- something long enough here", cards: [{ id: "1", front: "f", back: "b" }] }]).length, 1));
check("flash cards: a backup brings cards back and never removes yours", () => {
  const mine = [{ id: "1", className: "X", topic: "L1", text: "t", cards: [{ id: "a", front: "f", back: "b" }] }];
  mergeNotes(mine, [{ className: "X", topic: "L1", text: "t" }]);
  assert.equal(mine[0].cards.length, 1);
  mergeNotes(mine, [{ className: "X", topic: "L1", text: "t", cards: [{ id: "a", front: "f", back: "b" }, { id: "z", front: "f2", back: "b2" }] }]);
  assert.deepEqual(mine[0].cards.map(c => c.id), ["a", "z"]);
});
check("quiz: a code line with a comment asks what it does (or prints)", () => {
  const n = { id: "k", title: "t", refined: "CODE\n```python\ndb.session.add(team)  # explanation - stage the new team\nprint(len([1, 2]))  # 2\n# just a comment line\n```" };
  const cards = makeCards([n]);
  assert.deepEqual(cards.map(c => [c.kind, c.ask, c.front, c.back]), [
    ["code", "What does this line do?", "db.session.add(team)", "stage the new team"],
    ["code", "What does this print?", "print(len([1, 2]))", "2"]]);
});
check("practice: a code card gets harder as its box goes up", () => {
  const card = { id: "f", template: "# make it\nx = ____\n# show it\nprint(x)", solution: "# make it\nx = 5\n# show it\nprint(x)" };
  assert.equal(practiceLevel(card, {}), 1);
  assert.equal(practiceText(card, 1), card.template);
  assert.equal(practiceText(card, 2), "# make it\n____\n# show it\nprint(x)");
  assert.equal(practiceText(card, 3), "# make it\n____\n# show it\n____");
  assert.equal(practiceText(card, 4), "");
  assert.equal(practiceLevel(card, { f: { box: 7 } }), 4);
  assert.equal(practiceLevel({ id: "p" }, {}), 0);
  assert.equal(solutionCode(card), "x = 5\nprint(x)");
});
check("HTML and CSS comments count as comments in templates", () => {
  const c = { template: "/* space inside */\npadding: ____;", solution: "/* space inside */\npadding: 20px;" };
  assert.equal(practiceText(c, 3), "/* space inside */\n____");
  assert.equal(solutionCode(c), "padding: 20px;");
  const h = { template: "<!-- the tab text -->\n<title>____</title>", solution: "<!-- the tab text -->\n<title>Hi</title>" };
  assert.equal(solutionCode(h), "<title>Hi</title>");
  assert.equal(solutionCode({ solution: "{/* one row each */}\n{rows.map(r => <li>{r}</li>)}" }), "{rows.map(r => <li>{r}</li>)}");
});
check("practice level 3 blanks only the line under each comment", () => {
  const c = { template: "def f():\n    # give back one\n    return ____\n    print(2)", solution: "def f():\n    # give back one\n    return 1\n    print(2)" };
  assert.equal(practiceText(c, 3), "def f():\n    # give back one\n    ____\n    print(2)");
  assert.equal(fillNextLine(practiceText(c, 3), c, 3), c.solution);
});
check("practice: a hint fills the next blank line, keeping your own lines", () => {
  const card = { id: "f", template: "", solution: "# a\n    x = 5\n# b\n    print(x)" };
  assert.equal(fillNextLine("# a\n    x = 5\n# b\n    ____", card, 3), "# a\n    x = 5\n# b\n    print(x)");
  assert.equal(fillNextLine("# a\n    ____\n# b\n    ____", card, 3), "# a\n    x = 5\n# b\n    ____");
  assert.equal(fillNextLine("", card, 4), "# a\n    x = 5\n");
});
check("practice: missing a code card goes back one level, not to the start", () => {
  const card = { id: "f", solution: "x" };
  let st = { f: { box: 3, due: "2026-11-28" } };
  st = grade(st, card, false, "2026-11-28");
  assert.equal(st.f.box, 2);
  st = grade({ f: { box: 0 } }, card, false, "2026-11-28");
  assert.equal(st.f.box, 0);
});
check("quiz: the date math crosses months and years", () => assert.equal(addDays("2026-12-25", 14), "2027-01-08"));
check("quiz: a round has due cards and new ones, never cards due later", () => {
  const cards = [{ id: "due" }, { id: "later" }, { id: "new1" }, { id: "new2" }];
  const st = { due: { box: 1, due: "2026-11-28" }, later: { box: 3, due: "2026-12-05" } };
  const r = pickRound(cards, st, "2026-11-28", { newCount: 1, random: () => 0.5 }).map(c => c.id).sort();
  assert.deepEqual(r, ["due", "new1"]);
  assert.deepEqual(quizCounts(cards, st, "2026-11-28"), { total: 4, due: 1, fresh: 2, learned: 1, weak: 0, struggles: 0 });
});
check("quiz: a typed answer matches when it has the key words", () => {
  assert.ok(typedMatches("it's a 401 Unauthorized", "401"));
  assert.ok(!typedMatches("403", "401"));
});
check("snippet shows the text around the match", () => assert.ok(makeSnippet("a ".repeat(200) + "TARGET word", ["target"]).includes("TARGET word")));
check("search never changes notes", () => {
  const before = JSON.stringify(lib);
  searchNotes(lib, "401 who");
  assert.equal(JSON.stringify(lib), before);
});
check("snippet skips section labels", () => assert.ok(!makeSnippet("IN PLAIN WORDS\nscrypt is slow", ["scrypt"]).includes("IN PLAIN")));
// Real data: searching your notes works on every class
const every = fs.readdirSync(classDir).filter(f => f.endsWith(".json"))
  .flatMap(f => readNotesFile(fs.readFileSync(path.join(classDir, f), "utf8")));
check("example notes: '401' is found in DEMO101", () => assert.ok(searchNotes(every, "401", "DEMO101: Building Web APIs").length >= 1));
check("example notes: nonsense finds nothing", () => assert.equal(searchNotes(every, "zzqqxx").length, 0));

// ---------- classes (data version 2) ----------
check("course code from a name", () => assert.equal(codeFromName("BE104: Securing Your API"), "BE104"));
check("no code in a name", () => assert.equal(codeFromName("Motivation Psychology"), ""));
check("ids never clash", () => assert.equal(makeClassId("BE104: other", new Set(["be104"])), "be104-2"));
check("id from a plain name", () => assert.equal(makeClassId("Cognitive Biases & Decision Making", new Set()), "cognitive-biases-decision-making"));
const v1 = [
  { id: "1", className: "BE104: Securing Your API", topic: "Week 7 · Lesson 1", text: "a", date: "2026-09-07", dateEnd: "2026-09-14" },
  { id: "2", className: "BE105: Scaling Flask APIs", topic: "Unit 1 · Lesson 1", text: "b", date: "2026-10-05", dateEnd: "2026-10-12" },
  { id: "3", className: "BE104: Securing Your API", topic: "Week 7 · Lesson 2", text: "c", date: "2026-09-07", dateEnd: "2026-09-14" },
];
const moved = migrateToV2(v1, "AAS in AI Software Engineering");
check("move to v2: one class per class name", () => assert.deepEqual(moved.classes.map(c => c.id), ["be104", "be105"]));
check("move to v2: every note points at its class", () => assert.deepEqual(moved.notes.map(n => n.classId), ["be104", "be105", "be104"]));
check("move to v2: words, ids and order unchanged", () => assert.deepEqual(moved.notes.map(n => [n.id, n.text]), v1.map(n => [n.id, n.text])));
check("move to v2: the old notes aren't touched", () => assert.equal(v1[0].classId, undefined));
check("move to v2: program filled in", () => assert.equal(moved.classes[0].program, "AAS in AI Software Engineering"));
check("rename: notes follow, old name kept", () => {
  const { notes, classes } = migrateToV2(v1);
  assert.ok(renameClass(classes, notes, "be104", "BE104: Authentication, Authorization, and Middleware"));
  assert.deepEqual(notes.filter(n => n.classId === "be104").map(n => n.className), Array(2).fill("BE104: Authentication, Authorization, and Middleware"));
  assert.deepEqual(classes[0].aliases, ["BE104: Securing Your API"]);
  assert.equal(findClass(classes, "be104: securing your api").id, "be104");
});
check("rename to another class's name is refused", () => {
  const { notes, classes } = migrateToV2(v1);
  assert.equal(renameClass(classes, notes, "be104", "BE105: Scaling Flask APIs"), false);
});
check("THE OLD PROBLEM: rename, then load the old class file again: no doubles", () => {
  const { notes, classes } = migrateToV2(v1);
  renameClass(classes, notes, "be104", "BE104: Real Name");
  const r = mergeNotes(notes, v1.map(n => ({ ...n, refined: "R" })), i => `x${i}`, classes);
  assert.deepEqual([r.added, r.updated], [0, 3]);
  assert.equal(notes.length, 3);
  assert.equal(classes.length, 2);
});
check("loading a brand-new class makes its record", () => {
  const { notes, classes } = migrateToV2(v1);
  mergeNotes(notes, [{ className: "SPCH100: Public Speaking", topic: "Week 5 · Lesson 1", text: "z", date: "2026-08-24" }], i => `n${i}`, classes);
  assert.equal(classes.length, 3);
  assert.equal(notes[3].classId, "spch100");
});
check("a backup's classes bring older names along", () => {
  const { classes } = migrateToV2(v1);
  mergeClasses(classes, [{ id: "be104", name: "BE104: Real Name", aliases: ["BE104: Securing Your API"], color: "#000" }]);
  assert.equal(classes.length, 2);
  assert.ok(findClass(classes, "BE104: Real Name"));
});
check("class status from dates", () => {
  assert.equal(classStatus(moved.notes, "be104", "2026-11-26"), "done");
  assert.equal(classStatus(moved.notes, "be105", "2026-10-07"), "current");
  assert.equal(classStatus(moved.notes, "be105", "2026-01-01"), "upcoming");
  assert.equal(classStatus(moved.notes, "be104", "2026-11-26", "current"), "current");   // what you picked wins
});
check("example notes: moving all 25 classes to v2 keeps every word", () => {
  const m = migrateToV2(every);
  assert.equal(m.classes.length, new Set(every.map(n => n.className)).size);
  assert.ok(m.notes.every((n, i) => n.text === every[i].text && n.classId));
});
check("backup v2 holds classes and profile", () => {
  const b = JSON.parse(makeBackup(moved.notes, moved.classes, { id: "u1", displayName: "T" }));
  assert.equal(b.version, 2);
  assert.equal(b.classes.length, 2);
  assert.equal(readNotesFile(makeBackup(moved.notes)).length, 3);
});

// ---------- study mode ----------
check("topic splits into week + lesson", () => assert.deepEqual(splitTopic("Week 9 · Lesson 2"), { group: "Week 9", item: "Lesson 2" }));
check("lesson label doesn't repeat itself", () => {
  assert.equal(lessonLabel("Review", "Review: API basics"), "Review: API basics");
  assert.equal(lessonLabel("Lesson 2", "Routes"), "Lesson 2: Routes");
  assert.equal(lessonLabel("Lesson 2", ""), "Lesson 2");
});
check("a class without weeks", () => assert.deepEqual(splitTopic("Lesson 3"), { group: "Lessons", item: "Lesson 3" }));
check("reviews and finals are spotted", () => {
  assert.ok(isGradedReview({ topic: "Week 9 · Review" }));
  assert.ok(isGradedReview({ topic: "Final" }));
  assert.ok(isGradedReview({ topic: "Lesson 13", title: "Weekly review stacks & queues" }));
  assert.ok(!isGradedReview({ topic: "Week 9 · Lesson 2", title: "Issuing a signed token" }));
});
check("lessons ABOUT reviewing are not reviews", () => {
  assert.ok(!isGradedReview({ topic: "Week 10 · Lesson 4", title: "Challenge: end-to-end security review of your API" }));
  assert.ok(!isGradedReview({ topic: "Unit 4 · Lesson 6", title: "Challenge: architecture review and recap" }));
  assert.ok(!isGradedReview({ topic: "Lesson 7", title: "Removing Items (Review of Lesson 6)" }));
});
check("real reviews, finals, quizzes and exams are still blocked", () => {
  assert.ok(isGradedReview({ topic: "Week 10 · Review", title: "Review: authentication, authorization, and middleware" }));
  assert.ok(isGradedReview({ topic: "Week 10 · Lesson 1", title: "What web security is: lesson chat and finals review" }));
  assert.ok(isGradedReview({ topic: "Week 3 · Lesson 9", title: "Unit review: routes" }));
  assert.ok(isGradedReview({ topic: "Lesson 12", title: "Practice quiz" }));
  assert.ok(isGradedReview({ topic: "Lesson 12", title: "Midterm exam prep" }));
  assert.ok(isGradedReview({ topic: "Week 4 · Lesson 1", title: "Final project" }));
  assert.ok(!isGradedReview({ topic: "Week 4 · Lesson 1", title: "Finalizing the schema" }));
});
check("plain-words summary is pulled out", () =>
  assert.equal(plainWords("IN PLAIN WORDS\nShort version.\nLine two.\n\n————— YOUR NOTES (tidied) —————\n\nlong"), "Short version.\nLine two."));
check("no summary → empty", () => assert.equal(plainWords("just notes"), ""));
check("summary stops before a heading like CORRECTION", () => assert.equal(plainWords("IN PLAIN WORDS\nA.\n\nCORRECTION\nB"), "A."));
const tree = buildTree(moved.notes, moved.classes);
check("tree: newest class first", () => assert.deepEqual(tree.map(t => t.cls.id), ["be105", "be104"]));
check("tree: weeks hold their lessons in order", () => {
  const w7 = tree[1].groups[0];
  assert.equal(w7.name, "Week 7");
  assert.deepEqual(w7.notes.map(n => n.id), ["1", "3"]);
});
check("progress counts reviewed lessons", () => assert.deepEqual(progressOf(moved.notes, { "1": "2026-11-26" }), { done: 1, total: 3 }));
check("example notes: every DEMO101 week is found, in order", () => {
  const m = migrateToV2(every);
  const demo = buildTree(m.notes, m.classes).find(t => t.cls.code === "DEMO101");
  assert.deepEqual(demo.groups.map(g => g.name), ["Week 1", "Week 2"]);
});
check("example notes: every note lands in exactly one group", () => {
  const m = migrateToV2(every);
  const count = buildTree(m.notes, m.classes).flatMap(t => t.groups).reduce((s, g) => s + g.notes.length, 0);
  assert.equal(count, every.length);
});
check("summary falls back to the GOAL line", () => assert.equal(studySummary({ refined: "GOAL: Learn loops.\n\nmore" }), "Learn loops."));
check("long summaries are cut, ending at a whole word", () => {
  const s = studySummary({ refined: "IN PLAIN WORDS\n" + "word ".repeat(200) });
  assert.ok(s.length <= 401 && s.endsWith("word…"));
});
check("example notes: EVERY note gets something to show on the Week page", () => assert.ok(every.every(n => studySummary(n).length > 0)));
check("example notes: most refined notes have a summary", () => {
  const refined = every.filter(n => n.refined);
  assert.ok(refined.filter(n => plainWords(n.refined)).length / refined.length > 0.5);
});

// ---------- backup reminders ----------
const NOW_ISO = "2026-11-26T20:00:00.000Z";
check("no notes: nothing to back up", () => assert.equal(backupStatus({ noteCount: 0, now: NOW_ISO }).level, "none"));
check("notes but never backed up: big reminder", () => assert.deepEqual(
  [backupStatus({ noteCount: 5, now: NOW_ISO }).level, backupStatus({ noteCount: 5, now: NOW_ISO }).banner], ["never", true]));
check("backup has everything: no reminder", () => assert.equal(
  backupStatus({ noteCount: 5, lastBackupOn: "2026-11-20T00:00:00Z", changedOn: "2026-11-19T00:00:00Z", now: NOW_ISO }).level, "ok"));
check("changed since a recent backup: small dot only", () => {
  const s = backupStatus({ noteCount: 5, lastBackupOn: "2026-11-24T00:00:00Z", changedOn: "2026-11-25T00:00:00Z", now: NOW_ISO });
  assert.deepEqual([s.level, s.banner, s.days], ["changed", false, 2]);
});
check("changed, and the backup is 7+ days old: big reminder", () => {
  const s = backupStatus({ noteCount: 5, lastBackupOn: "2026-11-14T00:00:00Z", changedOn: "2026-11-25T00:00:00Z", now: NOW_ISO });
  assert.deepEqual([s.level, s.banner, s.days], ["stale", true, 12]);
});
check("an old backup with NO changes since is still fine", () => assert.equal(
  backupStatus({ noteCount: 5, lastBackupOn: "2026-10-01T00:00:00Z", changedOn: "2026-09-30T00:00:00Z", now: NOW_ISO }).level, "ok"));
check("'Remind me tomorrow' hides the big reminder until then", () => {
  assert.equal(backupStatus({ noteCount: 5, now: NOW_ISO, snoozeUntil: "2026-11-27T20:00:00Z" }).banner, false);
  assert.equal(backupStatus({ noteCount: 5, now: NOW_ISO, snoozeUntil: "2026-11-25T20:00:00Z" }).banner, true);
});
check("messages are plain words", () => assert.ok(backupMessage({ level: "stale", days: 12 }).includes("12 days ago")));
check("a recent backup, then a whole class imported: big reminder right away", () => {
  const s = backupStatus({ noteCount: 45, notesAtBackup: 12, saves: 1, lastBackupOn: "2026-11-26T10:00:00Z", changedOn: "2026-11-26T12:00:00Z", now: NOW_ISO });
  assert.deepEqual([s.level, s.banner, s.added], ["many", true, 33]);
  assert.ok(backupMessage(s).includes("added 33 lessons"), backupMessage(s));
});
check("a recent backup, then many small saves: big reminder", () => {
  const s = backupStatus({ noteCount: 12, notesAtBackup: 12, saves: 25, lastBackupOn: "2026-11-26T10:00:00Z", changedOn: "2026-11-26T12:00:00Z", now: NOW_ISO });
  assert.deepEqual([s.level, s.banner], ["many", true]);
  assert.ok(backupMessage(s).includes("25 changes"), backupMessage(s));
});
check("a few changes since a recent backup: still just the dot", () => {
  const s = backupStatus({ noteCount: 15, notesAtBackup: 12, saves: 4, lastBackupOn: "2026-11-26T10:00:00Z", changedOn: "2026-11-26T12:00:00Z", now: NOW_ISO });
  assert.deepEqual([s.level, s.banner], ["changed", false]);
});
check("'Remind me tomorrow' also quiets the many-changes reminder", () =>
  assert.equal(backupStatus({ noteCount: 45, notesAtBackup: 12, lastBackupOn: "2026-11-26T10:00:00Z", changedOn: "2026-11-26T12:00:00Z", now: NOW_ISO, snoozeUntil: "2026-11-27T20:00:00Z" }).banner, false));
check("older backups without a lesson count still work", () =>
  assert.equal(backupStatus({ noteCount: 45, lastBackupOn: "2026-11-26T10:00:00Z", changedOn: "2026-11-26T12:00:00Z", now: NOW_ISO }).level, "changed"));

// ---------- sharing (in its own file) ----------
require("./share.test.js")(check);
require("./library.test.js")(check);

// ---- Step 2L: fresh scripts after every update ----
{
  const { stampVersion } = require("../tools/stamp-version.js");
  const html = require("fs").readFileSync(require("path").join(__dirname, "..", "index.html"), "utf8");
  const out = stampVersion(html, "abc1234");
  const links = (html.match(/<script[^>]*src="[^"]+\.js"|<link[^>]*href="[^"]+\.css"/g) || []).length;
  check("stamp: every script and style link gets the version", () => assert.equal((out.match(/\?v=abc1234/g) || []).length, links));
  check("stamp: the app has links to stamp", () => assert.ok(links >= 20));
  check("stamp: nothing else in the page changes", () => assert.equal(out.replace(/\?v=abc1234/g, ""), html));
  check("stamp: web addresses and already-stamped links are left alone", () => {
    const t = '<script src="https://x.com/a.js"></script><script src="js/b.js?v=old"></script><link rel="stylesheet" href="style.css">';
    assert.equal(stampVersion(t, "n"), '<script src="https://x.com/a.js"></script><script src="js/b.js?v=old"></script><link rel="stylesheet" href="style.css?v=n">');
  });
}

// ---- answer types: the line under a question says what form the answer takes ----
check("a checked card keeps its answer type", () => {
  const n = { id: "a1", className: "BE106: Backend project", topic: "x · Lesson 1", title: "T", text: "t", refined: "",
    struggles: [
      { id: "s1", type: "struggle", front: "Write the command that renames the branch.", back: "`git branch -M main`", answer: "code" },
      { id: "c1", type: "core", front: "Which status means conflict?", back: "409", answer: "short" },
      { id: "c2", type: "core", front: "Why hash passwords?", back: "So a leak can't log anyone in" },
      { id: "c3", type: "core", front: "Odd type?", back: "x", answer: "poem" }] };
  const cards = makeCards([n]);
  const by = id => cards.find(c => c.id === `a1#str-${id}`);
  assert.equal(by("s1").answer, "code");
  assert.equal(by("c1").answer, "short");
  assert.equal(by("c2").answer, "");     // no type: the old wording
  assert.equal(by("c3").answer, "");     // unknown types are ignored
});
check("the instruction names the source, then the answer form", () => {
  assert.equal(cardInstruction({ kind: "pair", front: "Write it.", struggle: true, answer: "code" }), "Common mistake · Write the command or code.");
  assert.equal(cardInstruction({ kind: "pair", front: "Which?", core: true, answer: "short" }), "Key idea · Give a short answer.");
  assert.equal(cardInstruction({ kind: "pair", front: "Why?", core: true, answer: "words" }), "Key idea · Explain in a sentence or two.");
  assert.equal(cardInstruction({ kind: "pair", front: "What is it?" }), "Answer the question.");
  assert.equal(cardInstruction({ kind: "pair", front: "venv" }), "What goes with this?");
  assert.equal(cardInstruction({ kind: "pair", front: "Q?", section: "CORRECTION" }), "Correction from the lesson · Answer the question.");
  assert.equal(cardInstruction({ kind: "pair", front: "Q?", section: "MY STICKY NOTE" }), "From your sticky note · Answer the question.");
  assert.equal(cardInstruction({ kind: "pair", front: "Q?", struggle: true, answer: "short" }, 3), "Common mistake · Give a short answer. · missed 3 times");
  assert.equal(cardInstruction({ kind: "blank", front: "The ____ runs first." }), "Fill in the blank.");
  assert.ok(!Object.values(ANSWER_PROMPTS).some(p => /struggle/i.test(p)));
});

// ---- Recording mode and logins in sticky notes ----
check("sticky lines with a login never become cards", () => {
  for (const l of ["User A: player@example.com / not-a-real-pass", "-Body '{\"password\":\"x\"}'", "token: abc123", "Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.e30.x", "API key 12345"])
    assert.ok(looksLikeLogin(l), l);
  for (const l of ["Hash passwords before saving them", "All tests pass now", "Tokens expire after 60 seconds", "PATCH changes only the fields sent"])
    assert.ok(!looksLikeLogin(l), l);
  const n = { id: "r1", className: "X", topic: "t", title: "T", text: "t", refined: "",
    sticky: "User A: player@example.com / not-a-real-pass\nRemember PATCH changes only the fields you send" };
  const lines = cardLines(n).filter(l => l.section === "MY STICKY NOTE").map(l => l.text);
  assert.deepEqual(lines, ["Remember PATCH changes only the fields you send"]);
});
check("Recording mode leaves sticky notes out of cards, search and answers", () => {
  const n = { id: "r2", className: "BE106: Backend project", topic: "Unit · Lesson 1", title: "Update endpoints",
    text: "PATCH changes a team.", refined: "IN PLAIN WORDS\nPATCH changes a team.",
    sticky: "Remember the zebra rule: PATCH changes only the fields you send" };
  assert.ok(cardLines(n).some(l => l.section === "MY STICKY NOTE"));
  assert.ok(!cardLines(n, { noSticky: true }).some(l => l.section === "MY STICKY NOTE"));
  assert.ok(makeCards([n]).some(c => c.section === "MY STICKY NOTE"));
  assert.ok(!makeCards([n], 10, 5, { noSticky: true }).some(c => c.section === "MY STICKY NOTE"));
  assert.ok(makeCards([n]).some(c => c.section === "MY STICKY NOTE"), "turning it off brings them back");
  assert.equal(searchNotes([n], "zebra").length, 1);
  assert.equal(searchNotes([n], "zebra", "", { noSticky: true }).length, 0);
  const res = searchNotes([n], "what does patch change");
  assert.ok(answerFrom(res).some(l => /zebra/.test(l.text || "")));
  assert.ok(!answerFrom(res, 3, 2, { noSticky: true }).some(l => /zebra/.test(l.text || "")));
});

// ---- Library lessons update in place (no second copy), keeping your sticky note ----
check("a newer Library version updates the lesson you already added", () => {
  const from = (on) => ({ id: "c1", displayName: "Front-pay", sharedOn: on });
  const mine = [{ id: "lib-be106-unit-3-lesson-4", className: "BE106: Backend project", topic: "Unit 3 · Lesson 4", title: "Read by ID",
    text: "Old shared notes", refined: "Old shared notes", fromLibrary: from("2026-11-27"), sticky: "my reminder", stickyOn: "2026-11-28" }];
  const newer = [{ id: "lib-be106-unit-3-lesson-4", className: "BE106: Backend project", topic: "Unit 3 · Lesson 4", title: "Read by ID and 404s",
    text: "New shared notes", refined: "New shared notes", fromLibrary: from("2026-11-29") }];
  const r = mergeNotes(mine, newer);
  assert.deepEqual(r, { added: 0, updated: 1, same: 0 });
  assert.equal(mine.length, 1);
  assert.equal(mine[0].refined, "New shared notes");
  assert.equal(mine[0].text, "New shared notes");
  assert.equal(mine[0].title, "Read by ID and 404s");
  assert.equal(mine[0].sticky, "my reminder");          // your sticky stays
  assert.equal(mine[0].id, "lib-be106-unit-3-lesson-4"); // same id: checkmarks and quiz progress stay
  assert.equal(mine[0].fromLibrary.sharedOn, "2026-11-29");
  assert.deepEqual(mergeNotes(mine, newer), { added: 0, updated: 0, same: 1 });   // adding again changes nothing
});
check("your own notes are never replaced by a Library lesson with the same topic", () => {
  const mine = [{ id: "n1", className: "BE106: Backend project", topic: "Unit 3 · Lesson 4", text: "My own words", refined: "" }];
  const lib = [{ id: "lib-be106-unit-3-lesson-4", className: "BE106: Backend project", topic: "Unit 3 · Lesson 4",
    text: "Shared notes", refined: "Shared notes", fromLibrary: { id: "c1", displayName: "x", sharedOn: "2026-11-29" } }];
  mergeNotes(mine, lib);
  assert.equal(mine[0].text, "My own words");
});

// ---- Ask my notes: flash cards answer questions, and sentences find more ----
check("a note's flash cards are searchable and can answer a question", () => {
  const n = { id: "k1", className: "PSYC100: General psychology", topic: "Motivation · Lesson 9", title: "Work stress",
    text: "Notes about the job demands-resources model.", refined: "IN PLAIN WORDS\nThe JD-R model looks at work.",
    struggles: [{ id: "c1", type: "core", front: "In the JD-R model, when does burnout develop?", back: "When job demands persistently outweigh job resources" }] };
  assert.equal(searchNotes([n], "burnout").length, 1, "found through its card");
  const lines = answerFrom(searchNotes([n], "when does burnout develop"));
  assert.ok(lines.length && lines[0].section === "FLASH CARD", JSON.stringify(lines));
  assert.ok(lines[0].text.includes("outweigh job resources"));
});
check("a sentence may miss one of two words; two keywords stay strict", () => {
  const n = { id: "k2", className: "X", topic: "t", title: "Burnout", text: "Burnout comes from demands.", refined: "" };
  assert.equal(searchNotes([n], "when does burnout happen").length, 1);
  assert.equal(searchNotes([n], "burnout gather").length, 0);
});
check("a question word later in the sentence still counts as a question", () => {
  assert.ok(looksLikeQuestion("my page has no styling what do i check"));
  assert.ok(!looksLikeQuestion("left join missing rows"));
});

// ---------- tidying math that was pasted one symbol per line ----------
{
  const tidy = (...lines) => tidyMath(lines.join("\n"));
  check("tidy: a broken-up fraction keeps its whole copy", () => assert.equal(tidy("That means", "1", "/", "4", "=", "3", "/", "12", "1/4=3/12", "So:"), "That means\n1/4=3/12\nSo:"));
  check("tidy: a missing = sign and empty lines don't matter", () => assert.equal(tidy("4", "×", "3", "", "", "12", "4×3=12"), "4×3=12"));
  check("tidy: words after the math are kept", () => assert.equal(tidy("5", "×", "100", "=", "500", "5×100=500 as a rough estimate"), "5×100=500 as a rough estimate"));
  check("tidy: several in a row", () => assert.equal(tidy("5", "×", "7", "5×7", "5", "×", "7", "=", "35", "5×7=35"), "5×7\n5×7=35"));
  check("tidy: powers come back when the math is true", () => assert.equal(tidy("3", "2", "+", "4", "2", "=", "25", "3", "2", "+4", "2", "=25"), "3²+4²=25"));
  check("tidy: a lost root sign comes back", () => assert.equal(tidy("25", "=", "5", "25", "\u200b", "=5 ✅"), "√25=5 ✅"));
  check("tidy: a power it can't be sure of stays as it was", () => { const t = "x\n2\n+\ny\n2\nx\n2\n+y\n2"; assert.equal(tidyMath(t), t); });
  check("tidy: top, bottom, bottom, top is a fraction", () => assert.equal(tidy("Write", "3", "4", "4", "3", "as a percent"), "Write\n3/4\nas a percent"));
  check("tidy: ordinary lists and short lines are left alone", () => { const t = "1\n2\n3\n4\n\nA.\n0 %\nB.\n5 %\n\n- milk\n- eggs\n12\n12 eggs"; assert.equal(tidyMath(t), t); });
  check("tidy: code is never touched", () => { const t = "```\n1\n+\n2\n1+2\n```"; assert.equal(tidyMath(t), t); });
  check("tidy: a different number is not the same math", () => { const t = "-\n5\n-50 coins"; assert.equal(tidyMath(t), t); });
  check("tidy: running it twice changes nothing more", () => { const once = tidy("8", "+", "12", "=", "20", "8+12=20"); assert.equal(tidyMath(once), once); });
  check("tidy: an empty note is fine", () => assert.equal(tidyMath(undefined), ""));
}

// ---------- result ----------
console.log(`${passed} passed, ${failed.length} failed`);
if (failed.length) { console.log("\nFAILED:\n  " + failed.join("\n  ")); process.exit(1); }
