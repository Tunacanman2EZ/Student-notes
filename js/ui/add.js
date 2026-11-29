// Notes Vault: SCREEN LAYER, the paste box ("Add notes")
// Paste → "Check it" shows a preview of how it splits → "Save all".
// The splitting itself is done by core/split.js; this file only handles the buttons.

const Add = { mode: "own" };   // "own": my own notes, "ai": notes an AI made (class, titles, dates included)

function setUpAddBox() {
  const textBox = $("note-text"), classBox = $("note-class"), topicBox = $("note-topic");
  const dateBox = $("note-date"), dateHint = $("date-hint"), message = $("message");
  const preview = $("preview"), previewTitle = $("preview-title"), previewList = $("preview-list");
  // light up the step you're on: 0 Paste, 1 Check, 2 Make it nice
  const step = n => document.querySelectorAll(".add-steps li").forEach((li, i) => li.classList.toggle("on", i === n));
  textBox.addEventListener("focus", () => { if ($("add-next").hidden) step(0); });

  dateBox.value = today();
  let dateRangeEnd = null;   // end of a range like 10/27 - 11/03
  let pending = [];          // notes waiting in the preview

  // As you paste, look for a date in the text and fill in the date box
  textBox.addEventListener("input", () => {
    const found = findDates(textBox.value);
    if (found) {
      dateBox.value = found.start;
      dateRangeEnd = found.end;
      dateHint.textContent = found.end ? `Found date range, ends ${found.end}` : "Date found in your note";
    } else {
      dateRangeEnd = null;
      dateHint.textContent = "";
    }
  });

  // "Check it": build the notes and show the preview (nothing is saved yet)
  // "My own notes" or "Notes from an AI" (the AI fills in the class, titles and dates, so the boxes hide)
  const setMode = mode => {
    const ai = mode === "ai";
    $("add-mode-own").className = ai ? "ghost small" : "small";
    $("add-mode-ai").className = ai ? "small" : "ghost small";
    $("add-mode-own").setAttribute("aria-checked", String(!ai));
    $("add-mode-ai").setAttribute("aria-checked", String(ai));
    $("ai-help").hidden = !ai;
    $("add-boxes").hidden = ai;
    $("add-what").hidden = ai;
    $("note-text-label").textContent = ai ? "2. Paste the AI's whole answer" : "1. Paste your notes: one lesson, or a whole class";
    textBox.placeholder = ai ? "CLASS: PY101: Introduction to Python\n===== LESSON 1: Variables (2026-11-03) =====\nIN PLAIN WORDS\n..."
      : "Paste your notes here.\n\nA whole class? Start each lesson with a line like \"Lesson 1: Variables\" and it gets split into one note per lesson.";
    $("check-btn").textContent = ai ? "3. Check it" : "2. Check it";
    Add.mode = mode;
    savePrefs({ addMode: mode });
  };
  $("add-mode-own").addEventListener("click", () => setMode("own"));
  $("add-mode-ai").addEventListener("click", () => setMode("ai"));
  $("ai-copy").addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(aiImportPrompt()); $("ai-copy").textContent = "✓ Copied"; }
    catch { showMessage(message, "Couldn't copy. Use the ✨ Make it nice window instead.", "bad"); }
  });
  setMode(loadPrefs().addMode === "ai" ? "ai" : "own");

  // Notes from an AI: read the class, lessons, titles and dates from the answer. Every lesson is privacy-checked.
  const fromAi = text => {
    const r = parseAiImport(text);
    if (r.problem) { showMessage(message, r.problem, "bad"); return null; }
    const className = r.className || classBox.value.trim();
    if (!className) {
      $("add-boxes").hidden = false;
      showMessage(message, "The answer has no CLASS: line. Type the class name in the Class box, then Check again.", "bad");
      return null;
    }
    const undated = r.lessons.filter(l => !l.date).length;
    return {
      className, undated,
      notes: r.lessons.map((l, i) => ({
        id: `${Date.now()}-${i}`, className, topic: `Lesson ${l.number}`, title: l.title, order: l.number,
        date: l.date || today(), dateEnd: null, link: "",
        text: l.refined || l.raw, refined: l.refined, problem: l.problem,
        addedOn: new Date().toISOString(),
      })),
    };
  };

  $("check-btn").addEventListener("click", () => {
    const text = removeFacebookJunk(textBox.value);
    if (!text.trim()) { showMessage(message, "Paste something first.", "bad"); return; }
    if (Add.mode === "ai") {
      const got = fromAi(text);
      if (!got) return;
      pending = got.notes;
      showPreview(`Found ${pending.length} lesson${pending.length === 1 ? "" : "s"} in "${got.className}"`,
        got.undated ? ` ${got.undated} had no date, so today's date is used.` : "");
      return;
    }

    const className = classBox.value.trim() || "Unsorted";
    const date = dateBox.value || today();
    const pieces = splitClass(text);
    const isClass = pieces.length > 1 || (pieces[0] && pieces[0].label !== "Intro");

    pending = (isClass ? pieces : [{ label: topicBox.value.trim() || "General", order: 0, text }])
      .map((p, i) => ({
        id: `${Date.now()}-${i}`,
        className,
        topic: p.label,
        title: p.title || "",
        order: p.order,
        date,
        dateEnd: dateRangeEnd,
        link: findLink(p.text),
        text: p.text,          // your words, untouched
        refined: "",
        addedOn: new Date().toISOString()
      }));

    // Safety check: the pieces must add back up to exactly what you pasted
    if (isClass && !piecesMatch(text, pieces)) {
      showMessage(message, "Something went wrong splitting this. Nothing was saved.", "bad");
      return;
    }

    showPreview(isClass ? `Found ${pending.length} notes in "${className}"` : `1 note in "${className}"`, "");
  });

  // The list of notes about to be saved, with a ⚠ on anything that stops sharing.
  // A lesson the AI got wrong (a password, a chat line...) can't be saved until it's fixed.
  function showPreview(title, extra) {
    previewTitle.textContent = title;
    previewList.innerHTML = "";
    const warnsOf = n => n.problem ? [n.problem] : pasteWarnings(n);
    for (const n of pending) {
      const li = document.createElement("li");
      const firstLine = (n.refined || n.text).split("\n").map(s => s.trim()).find(s => s && !s.match(HEADING) && !/^[A-Z ]+$/.test(s) && !s.startsWith("http")) || "";
      li.innerHTML = `<strong></strong> ${n.link ? "▶ video" : ""}<div class="first-line"></div>`;
      li.querySelector("strong").textContent = (n.title ? `${n.topic} · ${n.title}` : n.topic) + (n.refined ? "  ✨" : "");
      li.querySelector(".first-line").textContent = firstLine.slice(0, 90);
      const warns = warnsOf(n);
      if (warns.length) {
        const w = document.createElement("div");
        w.className = n.problem ? "warn bad" : "warn";
        w.textContent = "⚠ " + warns.join("; ");
        li.append(w);
      }
      previewList.append(li);
    }
    const blocked = pending.filter(n => n.problem).length;
    const flagged = pending.filter(n => warnsOf(n).length).length;
    $("preview-warn").hidden = !flagged;
    $("preview-warn").textContent = blocked
      ? `⚠ ${blocked} lesson${blocked === 1 ? "" : "s"} broke a rule (see below). Fix ${blocked === 1 ? "it" : "them"} in the box, or ask the AI again, then Check again.`
      : flagged
        ? `⚠ ${flagged} of ${pending.length} ${flagged === 1 ? "note has" : "notes have"} something that stops sharing (see below). You can still save ${flagged === 1 ? "it" : "them"} for yourself, or fix the paste first.`
        : "";
    $("add-next").hidden = true;
    step(1);
    $("save-all-btn").textContent = `Save all ${pending.length}`;
    $("save-all-btn").disabled = blocked > 0;
    preview.hidden = false;
    showMessage(message, (blocked ? "Nothing can be saved yet." : "Check the list, then save.") + extra, blocked ? "bad" : "ok");
  }

  $("cancel-btn").addEventListener("click", () => {
    pending = [];
    step(0);
    preview.hidden = true;
    showMessage(message, "Nothing saved.", "");
  });

  $("save-all-btn").addEventListener("click", async () => {
    const before = App.notes.length;
    const classesBefore = structuredClone(App.classes);
    for (const n of pending) delete n.problem;
    attachClasses(pending, App.classes, App.profile.program);   // point the new notes at their class (making it if new)
    App.notes.push(...pending);
    if (await saveData({ notes: App.notes, classes: App.classes })) {
      showMessage(message, `Saved ${pending.length} note${pending.length === 1 ? "" : "s"}!`, "ok");
      const rough = pending.filter(n => !n.refined);
      if (rough.length) showMakeNice(rough, pending[0].className);
      else {   // from an AI: already nice
        $("add-next").hidden = true;
        document.querySelectorAll(".add-steps li").forEach((li, i) => li.classList.toggle("on", i === 3));
        showMessage(message, `Saved ${pending.length} note${pending.length === 1 ? "" : "s"}, already made nice ✨. Open Share if you want to give them to other students.`, "ok");
      }
      textBox.value = ""; topicBox.value = ""; dateHint.textContent = "";
      dateBox.value = today(); dateRangeEnd = null;
      pending = []; preview.hidden = true;
      App.render();
    } else {
      App.notes.length = before;   // undo, so the screen matches what's really saved
      App.classes = classesBefore;
      showMessage(message, "Could not save. Your browser storage may be full or blocked.", "bad");
    }
  });
}

// After saving: one "✨ Make it nice" button per 8 lessons, so each AI paste stays small.
function showMakeNice(saved, className) {
  const box = $("add-next-buttons");
  box.innerHTML = "";
  const chunks = chunkNotes(saved);
  chunks.forEach((chunk, k) => {
    const from = k * CHUNK + 1, to = from + chunk.length - 1;
    const label = saved.length === 1 ? "✨ Make it nice" : chunks.length === 1 ? `✨ Make all ${saved.length} nice` : `✨ Lessons ${from}–${to}`;
    const b = button(label, k === 0 ? "" : "ghost", () => {
      const rough = chunk.filter(n => !n.refined);
      if (!rough.length) { b.textContent = "✓ Done"; b.disabled = true; return; }
      openRefine(rough, className.split(":")[0]);
    });
    box.append(b);
  });
  $("add-next").hidden = false;
  document.querySelectorAll(".add-steps li").forEach((li, i) => li.classList.toggle("on", i === 2));
  // when a chunk is made nice, its button turns into ✓ Done
  if (showMakeNice.onClose) $("refine-dialog").removeEventListener("close", showMakeNice.onClose);
  showMakeNice.onClose = () => {
    [...box.children].forEach((b, k) => { if (chunks[k].every(n => n.refined)) { b.textContent = "✓ Done"; b.disabled = true; } });
  };
  $("refine-dialog").addEventListener("close", showMakeNice.onClose);
}
