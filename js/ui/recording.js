// Notes Vault: SCREEN LAYER, Recording mode
// Recording or sharing your screen? Turn this on (🙈 Recording at the top, or Alt+R) and your
// sticky notes are hidden everywhere: on lessons and their closed cards, in search, in Ask my notes
// and in the quiz. A badge stays on screen while it's on. The choice is remembered.

function setUpRecording() {
  applyRecording(!!loadPrefs().recording, false);
  $("recording-toggle").addEventListener("click", () => setRecording(!App.recording));
  $("recording-off").addEventListener("click", () => setRecording(false));
  document.addEventListener("keydown", e => {
    if (e.altKey && !e.ctrlKey && !e.metaKey && (e.key === "r" || e.key === "R" || e.code === "KeyR")) {
      e.preventDefault();
      setRecording(!App.recording);
    }
  });
}

// Turn Recording mode on or off, remember it, and redraw what depends on it.
function setRecording(on) {
  savePrefs({ recording: on });
  applyRecording(on, true);
}

function applyRecording(on, redraw) {
  App.recording = on;
  document.body.classList.toggle("recording", on);   // CSS hides every sticky on screen at once
  const btn = $("recording-toggle");
  btn.setAttribute("aria-pressed", String(on));
  btn.textContent = on ? "🙈 Recording: on" : "🙈 Recording";
  $("recording-badge").hidden = !on;
  if (!redraw) return;
  if (typeof View !== "undefined" && View.query) App.render();   // search results and the answer box
  else if (typeof renderSidebar === "function") renderSidebar();    // quiz counts in the sidebar
  if ($("quiz-dialog").open && Quiz.notes) openQuiz(Quiz.notes, Quiz.title);   // rebuild the round
}
