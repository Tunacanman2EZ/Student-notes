// Notes Vault: SCREEN LAYER, "See also"
// Under an open note: the 3 notes most like it (other classes get a small push), each with the
// words they share, so you can see why it was picked. Click one to open it.

function openNoteAnywhere(target) {
  const find = () => [...document.querySelectorAll("#note-list .note")].find(c => c.dataset.id === target.id);
  let card = find();
  if (!card) {   // not in the list right now: search for its title so it shows up
    View.week = null; View.compare = null; View.className = "";
    View.query = (target.title || target.topic || "").replace(/"/g, "");
    $("search").value = View.query;
    $("class-filter").value = "";
    App.render();
    card = find();
  }
  if (!card) return;
  card.setOpen && card.setOpen(true);
  card.scrollIntoView({ behavior: "smooth", block: "start" });
}

function seeAlsoBox(note) {
  const rel = relatedNotes(App.notes, note);
  if (!rel.length) return null;
  const box = document.createElement("div");
  box.className = "see-also";
  const title = document.createElement("div");
  title.className = "see-also-title";
  title.textContent = "See also";
  box.append(title);
  for (const r of rel) {
    const b = document.createElement("button");
    b.className = "ghost small see-also-link";
    b.style.setProperty("--class-color", classColor(r.note));
    const name = document.createElement("span");
    name.textContent = `${r.note.className.split(":")[0]} › ${r.note.title || r.note.topic}`;
    const why = document.createElement("span");
    why.className = "see-also-why";
    why.textContent = r.words.join(" · ");
    b.append(name, why);
    b.title = `${r.note.className} › ${r.note.topic}`;
    b.addEventListener("click", () => openNoteAnywhere(r.note));
    box.append(b);
  }
  return box;
}
