// Notes Vault: SCREEN LAYER, the quiz (flash cards from your own notes)
// Opens over the page. One card at a time:
//   1. Read the front. Try to answer: say it, or type it in the box (typing makes you commit).
//   2. Stuck? "Hint" (H) shows the answer's shape, then its first half. Then "Show answer" (Space).
//      A card you get with a hint comes back tomorrow, so you also get it once without help.
//   3. "Missed it" (1) or "Knew it" (2). Missed cards come back at the end of this round.
// Your boxes and due dates are saved in this browser and in your backups, never shared.

const Quiz = { cards: [], round: [], i: 0, shown: false, title: "", right: 0, missed: [], retry: new Set() };

function quizToday() { return localDay(); }   // localDay is in sticky.js: your own clock, not UTC

// Start a round for a set of notes (a whole class, or one week).
function openQuiz(notes, title) {
  Quiz.notes = notes;
  Quiz.all = makeCards(notes);
  Quiz.title = title;
  const saved = loadPrefs().quizDeck;
  Quiz.deck = DECKS.includes(saved) && deckCards(Quiz.all, App.quiz, saved).length ? saved : "all";
  applyDeck();
  const dlg = $("quiz-dialog");
  if (!dlg.open) dlg.showModal();
  setMode(Quiz.mode || "quiz");
}

// Use the picked deck: all cards (the ones due today), struggle cards or the ones you keep missing (any time).
function applyDeck() {
  Quiz.cards = deckCards(Quiz.all, App.quiz, Quiz.deck);
  Quiz.round = Quiz.deck === "all" ? pickRound(Quiz.cards, App.quiz, quizToday()) : drillRound(Quiz.cards, App.quiz, quizToday());
  Quiz.i = 0; Quiz.shown = false; Quiz.right = 0; Quiz.withHint = 0; Quiz.hints = 0; Quiz.typed = ""; Quiz.started = false; Quiz.missed = []; Quiz.retry = new Set();
  Flip.i = 0; Flip.flipped = false; Flip.order = null;
}

// The row of deck buttons under the title. Hidden when there's nothing to pick but "All cards".
function drawPicker() {
  const row = $("quiz-picker");
  row.innerHTML = "";
  const live = Quiz.all.filter(c => !(App.quiz[c.id] && App.quiz[c.id].bad));
  const options = [
    ["all", `All cards (${live.length})`],
    ["struggle", `⚡ Struggle cards (${deckCards(live, App.quiz, "struggle").length})`],
    ["weak", `🔁 Ones I keep missing (${deckCards(live, App.quiz, "weak").length})`],
  ].filter(([d]) => d === "all" || deckCards(live, App.quiz, d).length || d === Quiz.deck);
  row.hidden = options.length < 2;
  for (const [d, label] of options) {
    const b = button(label, d === Quiz.deck ? "small" : "ghost small", () => {
      Quiz.deck = d;
      savePrefs({ quizDeck: d });
      applyDeck();
      drawQuiz();
    });
    b.setAttribute("aria-pressed", String(d === Quiz.deck));
    row.append(b);
  }
}

function noteById(id) { return App.notes.find(n => n.id === id); }

function setMode(mode) {
  Quiz.mode = mode;
  $("mode-quiz").className = mode === "quiz" ? "small" : "ghost small";
  $("mode-flip").className = mode === "flip" ? "small" : "ghost small";
  $("mode-quiz").setAttribute("aria-pressed", String(mode === "quiz"));
  $("mode-flip").setAttribute("aria-pressed", String(mode === "flip"));
  $("quiz-keys").textContent = mode === "flip"
    ? "Keys: Space or click flips the card · ← → move · Esc closes. Flip cards are for looking over: nothing is scored."
    : "Keys: H hint · Space shows the answer (Ctrl+Enter in a template, Tab = next ____) · 1 missed it · 2 knew it · Esc closes";
  drawQuiz();
}

// ---------- flip cards: look through every card, no scoring ----------
const Flip = { i: 0, flipped: false, order: null };

function drawFlip(body) {
  const deck = (Flip.order || Quiz.cards).filter(c => !(App.quiz[c.id] && App.quiz[c.id].bad));
  if (!deck.length) { body.append(para("No cards yet. Add your own with 🃏 Flash cards on any note.")); return; }
  Flip.i = Math.max(0, Math.min(Flip.i, deck.length - 1));
  const card = deck[Flip.i];
  const note = noteById(card.noteId);
  const where = document.createElement("div");
  where.className = "quiz-where";
  where.textContent = `Card ${Flip.i + 1} of ${deck.length}` + (note ? `  ·  ${note.className.split(":")[0]} › ${note.title || note.topic}` : "") + (card.section === "MY CARD" ? "  ·  your card" : "");
  const face = document.createElement("button");
  face.className = "flip-card" + (Flip.flipped ? " flipped" : "");
  face.setAttribute("aria-label", Flip.flipped ? "Answer side. Click to see the question." : "Question side. Click to see the answer.");
  const side = document.createElement("div");
  side.className = Flip.flipped ? "quiz-back" : "quiz-front";
  side.textContent = Flip.flipped ? card.back : card.front;
  if (!Flip.flipped && card.kind === "code") side.classList.add("quiz-code");
  const tip = document.createElement("div");
  tip.className = "muted";
  tip.textContent = Flip.flipped ? (card.why ? "Why it matters: " + card.why : card.kind === "blank" ? card.source : "Answer") : (card.kind === "code" ? `${card.ask} Click to flip` : "Click to flip");
  face.append(side, tip);
  if (Flip.flipped && card.example) face.append(exampleBox(card.example));
  face.addEventListener("click", () => { Flip.flipped = !Flip.flipped; drawQuiz(); });
  const buttons = document.createElement("div");
  buttons.className = "quiz-buttons";
  const prev = button("← Back", "ghost", () => { Flip.i--; Flip.flipped = false; drawQuiz(); });
  prev.disabled = Flip.i === 0;
  const next = button("Next →", "", () => { Flip.i++; Flip.flipped = false; drawQuiz(); });
  next.disabled = Flip.i >= deck.length - 1;
  const shuffle = button(Flip.order ? "In order" : "Shuffle", "ghost", () => {
    Flip.order = Flip.order ? null : pickRound(Quiz.cards, {}, quizToday(), { size: Quiz.cards.length, newCount: Quiz.cards.length });
    Flip.i = 0; Flip.flipped = false; drawQuiz();
  });
  buttons.append(prev, next, shuffle);
  if (note) buttons.append(button("Open the note", "ghost", () => { $("quiz-dialog").close(); openNoteAnywhere(note); }));
  body.append(where, face, buttons);
  body.focus();
}

function drawQuiz() {
  const body = $("quiz-body");
  body.innerHTML = "";
  $("quiz-title").textContent = Quiz.title;
  drawPicker();
  if (Quiz.mode === "flip") {
    const c = Quiz.cards.filter(x => x.section === "MY CARD").length;
    $("quiz-stats").textContent = `${Quiz.cards.length} cards` + (c ? ` · ${c} written by you` : "");
    drawFlip(body);
    return;
  }
  const counts = quizCounts(Quiz.cards, App.quiz, quizToday());
  $("quiz-stats").textContent = (Quiz.deck !== "all" ? "Practice any time · " : "") + `${counts.learned} of ${counts.total} cards learned · ${counts.due} due · ${counts.fresh} new`
    + (counts.struggles ? ` · ${counts.struggles} struggle cards` : "") + (counts.weak ? ` · ${counts.weak} you keep missing` : "");

  if (!Quiz.cards.length) {
    body.append(para("No cards yet. Cards come from the KEY POINTS, CORRECTION and IN PLAIN WORDS parts of refined notes, and from your sticky notes."));
    return;
  }
  if (Quiz.i >= Quiz.round.length) { drawDone(body, counts); return; }

  const card = Quiz.round[Quiz.i];
  const note = noteById(card.noteId);
  const where = document.createElement("div");
  where.className = "quiz-where";
  where.textContent = `Card ${Quiz.i + 1} of ${Quiz.round.length}` + (note ? `  ·  ${note.className.split(":")[0]} › ${note.title || note.topic}` : "");
  const front = document.createElement("div");
  front.className = "quiz-front quiz-question";
  const asks = /\?\s*$/.test(card.front);   // already a question: no arrow
  withCode(front, card.kind === "pair" && !asks ? `${card.front} → ?` : card.front);
  if (card.kind === "code") front.classList.add("quiz-code");
  const hint = document.createElement("div");
  hint.className = "muted";
  hint.textContent = card.kind === "pair" ? (asks ? "Answer the question." : "What goes with this?") : card.kind === "code" ? card.ask : "Fill in the blank.";
  if (/^CORRECTION/.test(card.section)) hint.textContent += " (from a correction: the lesson got this wrong at first)";
  if (card.struggle) hint.textContent += " (a real struggle from your lessons)";
  if (card.core) hint.textContent += " (a key idea from this lesson, checked)";
  const st = App.quiz[card.id];
  if (st && (st.misses || 0) >= 2) hint.textContent += ` · you've missed this ${st.misses} times`;
  if (card.section === "MY STICKY NOTE") hint.textContent += " (from your sticky note)";
  body.append(where, front, hint);

  const typed = document.createElement("textarea");
  typed.id = "quiz-typed";
  typed.rows = 2;
  typed.placeholder = "Type your answer (optional), then press Show answer";
  typed.value = Quiz.typed || "";
  const level = practiceLevel(card, App.quiz);
  if (level) {   // a code card: the help fades as you learn it (levels 1–4)
    const say = ["", "Level 1 of 4: fill in the ____ blank.", "Level 2 of 4: write the missing line under its comment.",
      "Level 3 of 4: write the code for each comment.", "Level 4 of 4: write it all from memory."][level];
    hint.textContent = say + (card.struggle ? " (a real struggle from your lessons)" : "");
    if (!Quiz.typed && !Quiz.started) typed.value = practiceText(card, level);
    Quiz.started = true;
    typed.rows = Math.min(14, Math.max(4, (card.solution || card.template).split("\n").length + 1));
    typed.classList.add("quiz-template");
    typed.spellcheck = false;
  }
  body.append(typed);

  const buttons = document.createElement("div");
  buttons.className = "quiz-buttons";
  if (Quiz.hints && level <= 1) {   // hints asked for so far on this card
    for (let h = 1; h <= Quiz.hints; h++) {
      const line = document.createElement("div");
      line.className = "quiz-hint";
      line.textContent = `Hint ${h}: ${hintFor(card, h)}`;
      body.insertBefore(line, typed);
    }
  }
  if (!Quiz.shown) {
    const show = button("Show answer", "", () => { Quiz.shown = true; Quiz.typed = typed.value; drawQuiz(); });
    show.title = "Space";
    buttons.append(show);
    if (level >= 2) {
      const hint = button("💡 Fill the next line", "ghost quiz-hint-btn", () => { Quiz.typed = fillNextLine(typed.value, card, level); Quiz.hints++; drawQuiz(); });
      hint.title = "H";
      buttons.append(hint);
    } else if (Quiz.hints < HINT_LEVELS) {
      const hint = button(Quiz.hints ? "Another hint" : "💡 Hint", "ghost quiz-hint-btn", () => { Quiz.typed = typed.value; Quiz.hints++; drawQuiz(); });
      hint.title = "H";
      buttons.append(hint);
    }
    body.append(buttons);
    typed.addEventListener("keydown", e => {
      if (e.key === "Enter" && (e.ctrlKey || (!level && !e.shiftKey))) { e.preventDefault(); show.click(); }
      if (e.key === "Tab" && level) {   // Tab jumps to the next ____ blank
        e.preventDefault();
        const at = typed.value.indexOf("____", typed.selectionEnd);
        const i = at === -1 ? typed.value.indexOf("____") : at;
        if (i !== -1) typed.setSelectionRange(i, i + 4);
      }
    });
    if (level) setTimeout(() => { typed.focus(); const i = typed.value.indexOf("____"); if (i !== -1) typed.setSelectionRange(i, i + 4); }, 0);
    $("quiz-body").focus();   // so Space shows the answer; click the box to type instead
    return;
  }
  typed.value = Quiz.typed || "";
  typed.disabled = true;
  const back = document.createElement("div");
  back.className = "quiz-back";
  withCode(back, card.back);
  const full = document.createElement("div");
  full.className = "quiz-source";
  full.textContent = card.source;
  body.append(back);
  if (practiceLevel(card, App.quiz) && card.solution) body.append(exampleBox(card.solution, "Full code"));
  else if (card.example) body.append(exampleBox(card.example));
  if (card.why) {
    const why = document.createElement("div");
    why.className = "quiz-why";
    why.textContent = "Why it matters: " + card.why;
    body.append(why);
  }
  if (card.kind === "blank" || (card.back !== card.source && !card.own)) body.append(full);
  if ((Quiz.typed || "").trim()) {
    const verdict = document.createElement("div");
    const blanks = level && Quiz.typed.includes("____");
    // a filled template is checked against the example's code (its comments left out)
    const target = level && card.solution ? solutionCode(card) : card.back;
    const match = !blanks && typedMatches(Quiz.typed, target);
    verdict.className = "quiz-verdict " + (match ? "good" : "");
    verdict.textContent = blanks ? "Some ____ blanks were still empty. Compare with the example below, then be honest." : match ? "Your answer has the key words. Did you mean the same thing?" : "Compare your answer with the card. Close enough is fine; be honest.";
    body.append(verdict);
  }
  buttons.append(
    button("✗ Missed it", "quiz-miss", () => answer(false)),
    button("✓ Knew it", "quiz-knew", () => answer(true)));
  if (note) {
    const open = button("Open the note", "ghost", () => { $("quiz-dialog").close(); openNoteAnywhere(note); });
    buttons.append(open);
  }
  if (!card.own) buttons.append(button("👎 Bad card", "ghost quiz-bad", () => dropCard(card)));
  body.append(buttons);
  $("quiz-body").focus();   // not on a button, so Space can't press "Knew it" by accident
}

// A card that's dumb, wrong or unimportant: never shown again (it stays in your notes).
async function dropCard(card) {
  const before = App.quiz;
  App.quiz = { ...App.quiz, [card.id]: { ...(App.quiz[card.id] || {}), bad: true } };
  if (!(await saveData({ quiz: App.quiz }))) { App.quiz = before; alert("Could not save."); return; }
  Quiz.round = Quiz.round.filter((c, j) => j < Quiz.i || c.id !== card.id);   // this card, and any repeat later in the round
  Quiz.shown = false; Quiz.typed = ""; Quiz.hints = 0; Quiz.started = false;
  drawQuiz();
}

async function answer(knewIt) {
  const card = Quiz.round[Quiz.i];
  const before = App.quiz;
  // A card missed earlier this round only moves on once you know it; it isn't graded twice.
  if (!Quiz.retry.has(card.id)) App.quiz = grade(App.quiz, card, knewIt, quizToday(), { hinted: Quiz.hints > 0 });
  if (!(await saveData({ quiz: App.quiz }))) { App.quiz = before; alert("Could not save your answer."); return; }
  if (knewIt) { if (!Quiz.retry.has(card.id) && !Quiz.hints) Quiz.right++; else if (!Quiz.retry.has(card.id)) Quiz.withHint++; }
  else {
    if (!Quiz.retry.has(card.id)) Quiz.missed.push(card);
    Quiz.retry.add(card.id);
    Quiz.round.push(card);   // seen again at the end of this round
  }
  Quiz.i++; Quiz.shown = false; Quiz.typed = ""; Quiz.hints = 0; Quiz.started = false;
  drawQuiz();
}

function drawDone(body, counts) {
  const graded = Quiz.right + Quiz.withHint + Quiz.missed.length;
  if (!graded) {
    body.append(para(counts.due || counts.fresh ? "Nothing in this round." : "All caught up! Nothing is due here today. Come back tomorrow, or study another class."));
  } else {
    const h = document.createElement("div");
    h.className = "quiz-front";
    h.textContent = `${Quiz.right} of ${graded} known the first time`;
    body.append(h);
    if (Quiz.withHint) body.append(para(`${Quiz.withHint} more with a hint (they come back tomorrow, to try without one).`));
    if (Quiz.missed.length) {
      body.append(para("Worth another look (they come back tomorrow):"));
      const list = document.createElement("ul");
      for (const c of Quiz.missed) { const li = document.createElement("li"); li.textContent = c.source; list.append(li); }
      body.append(list);
    }
  }
  const buttons = document.createElement("div");
  buttons.className = "quiz-buttons";
  if (Quiz.deck !== "all" && Quiz.cards.length) buttons.append(button("Another round", "", () => { applyDeck(); drawQuiz(); }));
  else if (counts.due || counts.fresh) buttons.append(button("Next round", "", () => openQuiz(Quiz.notes, Quiz.title)));
  else if (deckCards(Quiz.all, App.quiz, "struggle").length) {   // caught up: offer to drill the struggles anyway
    buttons.append(button("⚡ Practice struggle cards anyway", "", () => { Quiz.deck = "struggle"; savePrefs({ quizDeck: "struggle" }); applyDeck(); drawQuiz(); }));
  }
  buttons.append(button("Close", "ghost", () => $("quiz-dialog").close()));
  body.append(buttons);
}

// Card text with `backticks` shown as code. Built from text nodes, so nothing in a note can become HTML.
function withCode(el, text) {
  el.textContent = "";
  (text || "").split(/(`[^`]+`)/).forEach(part => {
    if (/^`[^`]+`$/.test(part)) { const c = document.createElement("code"); c.textContent = part.slice(1, -1); el.append(c); }
    else if (part) el.append(document.createTextNode(part));
  });
}

// A short code example, with a comment on each line saying what it does.
function exampleBox(code, title = "Example") {
  const box = document.createElement("div");
  box.className = "quiz-example";
  const label = document.createElement("div");
  label.className = "quiz-example-label";
  label.textContent = title;
  const pre = document.createElement("pre");
  pre.textContent = code;
  box.append(label, pre);
  return box;
}

function para(text) { const p = document.createElement("p"); p.textContent = text; return p; }
function button(text, cls, onClick) {
  const b = document.createElement("button");
  b.className = (cls ? cls + " " : "") + "small";
  b.textContent = text;
  b.addEventListener("click", onClick);
  return b;
}

// A quiz button for a class (sidebar) or a week (Week page).
function quizButton(notes, title, cls = "side-week side-quiz") {
  const b = document.createElement("button");
  b.className = cls;
  const label = document.createElement("span");
  label.textContent = "🧠 Quiz";
  b.append(label);
  const due = quizCounts(makeCards(notes), App.quiz, quizToday()).due;
  if (due) { const c = document.createElement("span"); c.className = "side-count quiz-due"; c.textContent = `${due} due`; b.append(c); }
  b.addEventListener("click", () => openQuiz(notes, title));
  return b;
}

function setUpQuiz() {
  const dlg = $("quiz-dialog");
  $("quiz-close").addEventListener("click", () => dlg.close());
  $("mode-quiz").addEventListener("click", () => setMode("quiz"));
  $("mode-flip").addEventListener("click", () => setMode("flip"));
  dlg.addEventListener("close", () => App.render());   // update the "due" counts
  document.addEventListener("keydown", e => {   // on the page, because redrawing a card moves the focus
    if (!dlg.open) return;
    if (e.target.tagName === "TEXTAREA" && !e.target.disabled) return;   // typing an answer
    if (Quiz.mode === "flip") {
      if (e.key === " " || e.key === "Enter") { if (e.target.tagName === "BUTTON" && !e.target.classList.contains("flip-card")) return; e.preventDefault(); Flip.flipped = !Flip.flipped; drawQuiz(); }
      const deck = (Flip.order || Quiz.cards).filter(c => !(App.quiz[c.id] && App.quiz[c.id].bad));
      if (e.key === "ArrowRight" && Flip.i < deck.length - 1) { Flip.i++; Flip.flipped = false; drawQuiz(); }
      if (e.key === "ArrowLeft" && Flip.i > 0) { Flip.i--; Flip.flipped = false; drawQuiz(); }
      return;
    }
    const buttons = [...dlg.querySelectorAll(".quiz-buttons button")];
    if (e.key === " " && !/^(BUTTON|A)$/.test(e.target.tagName)) { e.preventDefault(); const s = buttons.find(b => b.textContent === "Show answer"); if (s) s.click(); }
    if (e.key === "1") { const b = dlg.querySelector(".quiz-miss"); if (b) b.click(); }
    if (e.key === "2") { const b = dlg.querySelector(".quiz-knew"); if (b) b.click(); }
    if (e.key === "h" || e.key === "H") { const b = dlg.querySelector(".quiz-hint-btn"); if (b) b.click(); }
  });
}
