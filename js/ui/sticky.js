// Notes Vault: SCREEN LAYER, sticky notes
// A yellow sticky note on any lesson, in your own words: a reminder, a question for class,
// what finally made it click. It sits at the top of the open note and shows on the closed card.
// Stickies are saved with your notes and in backups, found by search and by Ask my notes,
// and NEVER shared (sharing only sends the lesson notes).

// Today as YYYY-MM-DD on your own clock (toISOString would give tomorrow's date late at night).
function localDay(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

// The yellow box inside an open note. `onChange` redraws the closed card's preview.
function stickyBox(note, onChange) {
  const box = document.createElement("div");
  box.className = "sticky";

  function view() {
    box.innerHTML = "";
    box.hidden = !note.sticky;
    if (!note.sticky) return;
    const text = document.createElement("div");
    text.className = "sticky-text";
    text.textContent = note.sticky;
    const foot = document.createElement("div");
    foot.className = "sticky-foot";
    const when = document.createElement("span");
    when.textContent = note.stickyOn ? `Sticky note · ${note.stickyOn}` : "Sticky note";
    const edit = document.createElement("button");
    edit.className = "ghost small";
    edit.textContent = "Edit";
    edit.addEventListener("click", editor);
    foot.append(when, edit);
    box.append(text, foot);
  }

  function editor() {
    if (App.recording) return;   // Recording mode: never open a sticky on screen
    box.hidden = false;
    box.innerHTML = "";
    const area = document.createElement("textarea");
    area.className = "sticky-input";
    area.rows = 4;
    area.placeholder = "Your own words: a reminder, a question for class, what made it click…";
    area.value = note.sticky || "";
    const foot = document.createElement("div");
    foot.className = "sticky-foot";
    const save = document.createElement("button");
    save.className = "small";
    save.textContent = "Save sticky";
    const cancel = document.createElement("button");
    cancel.className = "ghost small";
    cancel.textContent = "Cancel";
    foot.append(save, cancel);
    if (note.sticky) {
      const del = document.createElement("button");
      del.className = "ghost small delete";
      del.textContent = "Remove sticky";
      del.addEventListener("click", () => store(""));
      foot.append(del);
    }
    save.addEventListener("click", () => store(area.value.trim()));
    cancel.addEventListener("click", view);
    area.addEventListener("keydown", e => {
      if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) store(area.value.trim());   // Ctrl+Enter saves
      if (e.key === "Escape") view();
    });
    box.append(area, foot);
    area.focus();
  }

  async function store(text) {
    const before = { sticky: note.sticky, stickyOn: note.stickyOn };
    if (text) { note.sticky = text; note.stickyOn = localDay(); }
    else { delete note.sticky; delete note.stickyOn; }
    if (!(await saveData({ notes: App.notes }))) {
      Object.assign(note, before);
      alert("Could not save the sticky note. Nothing changed.");
    }
    view();
    onChange && onChange();
  }

  view();
  box.openEditor = editor;
  return box;
}

// The small yellow line on a closed card.
function stickyPreview(note) {
  if (!note.sticky) return null;
  const p = document.createElement("div");
  p.className = "sticky-preview";
  p.textContent = "📝 " + note.sticky.split("\n")[0];
  return p;
}
