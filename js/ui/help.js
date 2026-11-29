// Notes Vault: SCREEN LAYER, Help, Privacy, the first-visit welcome and the tour
// Help and Privacy are plain windows written in index.html; this file opens and closes them.
// The tour is a bubble that points at the real buttons, one at a time.

// Each step: what to point at (the first one found on the page), and what to say.
const TOUR = [
  { at: ['[data-panel="add-panel"]'],
    say: "Start here. Paste one note or a whole class: lines like \"Lesson 1:\" split it into one note per lesson." },
  { at: ['[data-panel="library-panel"]'],
    say: "Or start with notes other students shared. Read them, or add a whole class to your notes." },
  { at: ["#note-list .note", "#notes-card"],
    say: "Your notes. Open one to read it. ✨ Make it nice turns rough notes into tidy study notes with any AI, and 📝 Sticky note adds your own words." },
  { at: ["#search"],
    say: "Search anything (press /). Typos still match, and you can ask a question like \"why do I get a 405?\"." },
  { at: [".side-class", "#sidebar"],
    say: "Your classes. Open one and click a week to study it, or 🧠 Quiz to train with flash cards. Cards you miss come back sooner." },
  { at: ['[data-panel="backup-panel"]'],
    say: "Your notes live only in this browser. Download a backup when the amber dot shows, and keep the file safe." },
];

const Tour = { i: 0, spot: null };

function tourTarget(step) {
  for (const sel of step.at) {
    const el = document.querySelector(sel);
    if (el && el.offsetParent !== null) return el;   // found and visible
  }
  return document.body;
}

function showTourStep() {
  if (Tour.spot) Tour.spot.classList.remove("tour-spot");
  const step = TOUR[Tour.i];
  const el = tourTarget(step);
  el.scrollIntoView({ block: "center", behavior: "instant" });
  if (el !== document.body) { el.classList.add("tour-spot"); Tour.spot = el; } else Tour.spot = null;
  $("tour-step").textContent = `Step ${Tour.i + 1} of ${TOUR.length}`;
  $("tour-text").textContent = step.say;
  $("tour-back").disabled = Tour.i === 0;
  $("tour-next").textContent = Tour.i === TOUR.length - 1 ? "Done ✓" : "Next →";
  const bubble = $("tour-bubble");
  bubble.hidden = false;
  // below the thing if there's room, else above it; kept on screen
  const r = el.getBoundingClientRect(), b = bubble.getBoundingClientRect();
  const room = window.innerHeight - r.bottom;
  const top = room > b.height + 16 ? r.bottom + 12 : Math.max(8, r.top - b.height - 12);
  const left = Math.min(Math.max(8, r.left), window.innerWidth - b.width - 8);
  bubble.style.top = `${el === document.body ? 80 : top}px`;
  bubble.style.left = `${left}px`;
  $("tour-next").focus();
}

function startTour() {
  for (const d of document.querySelectorAll("dialog[open]")) d.close();
  hideWelcome();
  Tour.i = 0;
  showTourStep();
}

function endTour() {
  if (Tour.spot) Tour.spot.classList.remove("tour-spot");
  Tour.spot = null;
  $("tour-bubble").hidden = true;
  savePrefs({ welcomeDone: true });
}

function hideWelcome() {
  $("welcome-banner").hidden = true;
  savePrefs({ welcomeDone: true });
}

function setUpHelp() {
  $("help-open").addEventListener("click", () => $("help-dialog").showModal());
  $("privacy-open").addEventListener("click", () => $("privacy-dialog").showModal());
  $("help-privacy").addEventListener("click", e => { e.preventDefault(); $("help-dialog").close(); $("privacy-dialog").showModal(); });
  $("help-tour").addEventListener("click", startTour);
  for (const b of document.querySelectorAll(".dialog-close")) b.addEventListener("click", () => b.closest("dialog").close());
  // the privacy video stops when its window closes
  $("privacy-dialog").addEventListener("close", () => $("privacy-dialog").querySelector("video").pause());

  $("welcome-tour").addEventListener("click", startTour);
  $("welcome-skip").addEventListener("click", hideWelcome);
  if (!loadPrefs().welcomeDone) $("welcome-banner").hidden = false;

  $("tour-next").addEventListener("click", () => { if (Tour.i < TOUR.length - 1) { Tour.i++; showTourStep(); } else endTour(); });
  $("tour-back").addEventListener("click", () => { if (Tour.i > 0) { Tour.i--; showTourStep(); } });
  $("tour-end").addEventListener("click", endTour);
  document.addEventListener("keydown", e => { if (e.key === "Escape" && !$("tour-bubble").hidden) endTour(); });
  window.addEventListener("resize", () => { if (!$("tour-bubble").hidden) showTourStep(); });
}
