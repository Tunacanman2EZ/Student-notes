// Notes Vault: SCREEN LAYER, "✨ Make it nice"
// A window with 3 steps: copy the ready-made instruction, paste the AI's answer, check and save.
// The logic (the instruction, the checks) lives in core/refine.js.

const Refine = { notes: [] };

function openRefine(notes, title) {
  Refine.notes = notes;
  $("refine-where").textContent = notes.length > 1 ? `${title} · ${notes.length} lessons not made nice yet` : title;
  $("refine-prompt").value = refinePrompt(notes);
  $("refine-answer").value = "";
  $("refine-message").textContent = "";
  $("refine-message").className = "";
  $("refine-copy").textContent = "📋 Copy";
  $("refine-many").hidden = notes.length < 2;
  $("refine-dialog").showModal();
}

async function copyPrompt() {
  const box = $("refine-prompt");
  try { await navigator.clipboard.writeText(box.value); }
  catch { box.select(); document.execCommand("copy"); }   // older browsers, or a page opened from a file
  $("refine-copy").textContent = "✓ Copied";
}

async function saveRefined() {
  const msg = $("refine-message");
  const answer = $("refine-answer").value;
  if (!answer.trim()) { msg.textContent = "Paste the AI's answer in the box first."; msg.className = "bad"; return; }
  const notes = Refine.notes;
  const parts = notes.length > 1 ? splitAnswer(answer, notes.length) : [answer];
  const saved = [], problems = [];
  let hidden = 0;
  parts.forEach((part, i) => {
    const label = notes.length > 1 ? `Lesson ${i + 1}` : "The answer";
    if (!part.trim()) { problems.push(`${label} is missing from the answer.`); return; }
    const r = checkRefined(part);
    if (!r.ok) { problems.push(notes.length > 1 ? `${label}: ${r.problem}` : r.problem); return; }
    saved.push([notes[i], r.text]);
    hidden += r.hidden;
  });
  if (!saved.length) { msg.textContent = problems.join(" "); msg.className = "bad"; return; }
  const before = saved.map(([n]) => n.refined);
  for (const [n, text] of saved) n.refined = text;
  if (!(await saveData({ notes: App.notes }))) {
    saved.forEach(([n], i) => { n.refined = before[i]; });
    msg.textContent = "Could not save. Nothing changed.";
    msg.className = "bad";
    return;
  }
  let say = notes.length > 1 ? `Saved ${saved.length} of ${notes.length} lessons.` : "Saved. The note now has a Refined tab, and its quiz cards are ready.";
  if (hidden) say += ` ${hidden} email${hidden > 1 ? "s or phone numbers were" : " or phone number was"} replaced with [hidden].`;
  if (problems.length) say += " " + problems.join(" ") + " Open ✨ Make it nice again for the rest.";
  msg.textContent = say;
  msg.className = problems.length ? "" : "good";
  Refine.notes = notes.filter(n => !n.refined);
  App.render();
}

// The button on a note, or on a Week page
function refineButton(notes, title, cls = "small ghost") {
  const b = document.createElement("button");
  b.className = cls + " refine-btn";
  b.textContent = "✨ Make it nice";
  b.title = "Turn your notes into tidy study notes with any AI";
  b.addEventListener("click", () => openRefine(notes, title));
  return b;
}

function setUpRefine() {
  $("refine-copy").addEventListener("click", copyPrompt);
  $("refine-save").addEventListener("click", saveRefined);
  $("refine-close").addEventListener("click", () => $("refine-dialog").close());
}
