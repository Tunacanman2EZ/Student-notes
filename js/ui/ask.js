// Notes Vault: SCREEN LAYER, "Ask my notes"
// When the search is a question, a box above the results shows the best lines from your notes,
// each with the lesson it came from (click it to open that note).
// "✓ This answers it" saves the question as a scoreboard question, so you can see later
// whether search finds the right note. Download them with "Scoreboard".

const SCOREBOARD_KEY = "notes-vault-scoreboard";

function loadScoreboard() {
  try { return JSON.parse(localStorage.getItem(SCOREBOARD_KEY) || "[]"); } catch { return []; }
}
function saveScoreboard(list) {
  try { localStorage.setItem(SCOREBOARD_KEY, JSON.stringify(list)); return true; } catch { return false; }
}

// Open one note's card in the list and scroll to it.
function showNoteInList(id) {
  const card = [...document.querySelectorAll("#note-list .note")].find(c => c.dataset.id === id);
  if (!card) return;
  card.setOpen && card.setOpen(true);
  card.scrollIntoView({ behavior: "smooth", block: "start" });
}

function markAnswered(btn, query, id) {
  const list = addScoreboardQuestion(loadScoreboard(), query, id);
  btn.textContent = saveScoreboard(list) ? "✓ Saved" : "Couldn't save";
  btn.disabled = true;
  renderScoreboardButton();
}

function renderScoreboardButton() {
  const btn = $("scoreboard-download");
  if (!btn) return;
  const n = loadScoreboard().length;
  btn.hidden = n === 0;
  btn.textContent = `Scoreboard (${n}) ⬇`;
}

function downloadScoreboard() {
  const blob = new Blob([JSON.stringify(loadScoreboard(), null, 2) + "\n"], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "search-questions.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// Draw the answer box (or hide it), and add "This answers it" to each result card.
function renderAsk(query, results) {
  const box = $("ask-box");
  const body = $("ask-lines");
  body.innerHTML = "";
  const isQuestion = looksLikeQuestion(query);
  if (!isQuestion || !results.length) { box.hidden = true; return; }

  const lines = answerFrom(results, undefined, undefined, { noSticky: App.recording });
  box.hidden = false;
  if (!lines.length) {
    const p = document.createElement("p");
    p.className = "muted";
    p.textContent = "No line in your notes answers this directly. The closest notes are below.";
    body.append(p);
  }
  const terms = [...new Set(results.slice(0, 6).flatMap(r => r.terms || []))];
  for (const line of lines) {
    const item = document.createElement("div");
    item.className = "ask-line" + (/^CORRECTIONS?/.test(line.section) ? " is-fix" : "");
    const text = document.createElement("div");
    text.className = "ask-text";
    text.textContent = line.text;
    highlightTerms(text, terms);
    const foot = document.createElement("div");
    foot.className = "ask-foot";
    const from = document.createElement("button");
    from.className = "ghost small";
    from.textContent = `${line.note.className} › ${line.note.title || line.note.topic}` + (line.section ? ` · ${line.section.toLowerCase()}` : "");
    from.title = "Open this note";
    from.addEventListener("click", () => showNoteInList(line.note.id));
    const yes = document.createElement("button");
    yes.className = "ghost small";
    yes.textContent = "✓ This answers it";
    yes.addEventListener("click", () => markAnswered(yes, query, line.note.id));
    foot.append(from, yes);
    item.append(text, foot);
    body.append(item);
  }

  // On every result card too, for when the right note isn't in the box.
  for (const card of document.querySelectorAll("#note-list .note")) {
    const bar = document.createElement("div");
    bar.className = "ask-card-bar";
    const yes = document.createElement("button");
    yes.className = "ghost small";
    yes.textContent = "✓ This note answers my question";
    yes.addEventListener("click", () => markAnswered(yes, query, card.dataset.id));
    bar.append(yes);
    card.append(bar);
  }
}

function setUpAsk() {
  $("scoreboard-download").addEventListener("click", downloadScoreboard);
  renderScoreboardButton();
}
