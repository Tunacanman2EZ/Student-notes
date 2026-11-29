// Notes Vault: SCREEN LAYER, your own flash cards
// On an open note: "🃏 Flash cards" lists the cards you wrote for this lesson and lets you add,
// edit or remove them. A card is a front (a question or a term) and a back (the answer).
// Your cards join the quiz (they're the "MY CARD" ones) and the flip-through.
// Saved with your notes and in backups. Never shared.

function newCardId() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

function cardsBox(note) {
  const box = document.createElement("div");
  box.className = "cards-box";
  box.hidden = true;

  async function save(before) {
    if (await saveData({ notes: App.notes })) return true;
    note.cards = before;
    alert("Could not save the card. Nothing changed.");
    return false;
  }

  function draw(editId = null) {
    box.innerHTML = "";
    const title = document.createElement("div");
    title.className = "see-also-title";
    const n = (note.cards || []).length;
    title.textContent = n ? `My flash cards (${n})` : "My flash cards";
    box.append(title);
    for (const c of note.cards || []) {
      if (c.id === editId) { box.append(form(c)); continue; }
      const row = document.createElement("div");
      row.className = "card-row";
      const f = document.createElement("div"); f.className = "card-front"; f.textContent = c.front;
      const b = document.createElement("div"); b.className = "card-back"; b.textContent = c.back;
      const tools = document.createElement("div"); tools.className = "card-tools";
      const edit = document.createElement("button"); edit.className = "ghost small"; edit.textContent = "Edit";
      edit.addEventListener("click", () => draw(c.id));
      const del = document.createElement("button"); del.className = "ghost small delete"; del.textContent = "Remove";
      del.addEventListener("click", async () => {
        const before = note.cards;
        note.cards = note.cards.filter(x => x.id !== c.id);
        if (!note.cards.length) delete note.cards;
        await save(before);
        draw();
      });
      tools.append(edit, del);
      row.append(f, b, tools);
      box.append(row);
    }
    if (editId === null) box.append(form(null));
  }

  // The front/back boxes, for a new card (card = null) or to edit one.
  function form(card) {
    const wrap = document.createElement("div");
    wrap.className = "card-form";
    const front = document.createElement("textarea");
    front.rows = 2; front.placeholder = "Front: a question or a term (e.g. What does 409 mean?)";
    front.value = card ? card.front : "";
    const back = document.createElement("textarea");
    back.rows = 2; back.placeholder = "Back: the answer, in your own words";
    back.value = card ? card.back : "";
    const tools = document.createElement("div"); tools.className = "card-tools";
    const ok = document.createElement("button"); ok.className = "small"; ok.textContent = card ? "Save card" : "Add card";
    tools.append(ok);
    if (card) {
      const cancel = document.createElement("button"); cancel.className = "ghost small"; cancel.textContent = "Cancel";
      cancel.addEventListener("click", () => draw());
      tools.append(cancel);
    }
    const msg = document.createElement("span"); msg.className = "muted";
    tools.append(msg);
    async function submit() {
      const f = front.value.trim(), b = back.value.trim();
      if (!f || !b) { msg.textContent = "A card needs a front and a back."; return; }
      const before = note.cards ? note.cards.map(x => ({ ...x })) : undefined;
      if (card) note.cards = note.cards.map(x => x.id === card.id ? { ...x, front: f, back: b } : x);
      else note.cards = [...(note.cards || []), { id: newCardId(), front: f, back: b, on: localDay() }];
      if (await save(before)) draw();
    }
    ok.addEventListener("click", submit);
    for (const t of [front, back]) t.addEventListener("keydown", e => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) submit(); });
    wrap.append(front, back, tools);
    setTimeout(() => (card ? front : front).focus(), 0);
    return wrap;
  }

  box.toggle = () => { box.hidden = !box.hidden; if (!box.hidden) draw(); };
  return box;
}
