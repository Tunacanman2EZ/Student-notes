// Notes Vault: SCREEN LAYER, code boxes and the note layout
// In refined notes, code is written between ``` fences, like:
//   ```python
//   stack.append("A")
//   ```
// Those parts become a dark code box with a Copy button.
// Section names in capitals (KEY IDEAS, MATH BREAKDOWN ...) become headings, and each numbered piece
// of a BREAKDOWN section becomes its own box: the rule, the worked steps, your slip and a tip.
// core/layout.js decides what each part is; this file only draws it.
// Text is added with createTextNode / textContent (never innerHTML), so a note can't break the page.

function withCodeBoxes(text) {
  const frag = document.createDocumentFragment();
  for (const block of noteBlocks(text)) {
    if (block.type === "code") frag.append(codeBox(block.code, block.lang));
    else if (block.type === "heading") frag.append(noteHeading(block.text));
    else if (block.type === "item") frag.append(noteItem(block));
    else frag.append(el("div", "note-plain", block.text));
  }
  return frag;
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function noteHeading(text) {
  const h = el("div", "note-heading", text);
  h.setAttribute("role", "heading");
  h.setAttribute("aria-level", "4");
  return h;
}

// One numbered piece: number + title, the rule, then its lines in order.
// Rows of worked math that sit next to each other share one panel.
function noteItem(item) {
  const box = el("div", "note-item");
  const head = el("div", "item-head");
  head.append(el("span", "item-num", String(item.number)));
  if (item.title) head.append(el("span", "item-title", item.title));
  box.append(head);
  if (item.rule) {
    const rule = el("div", "item-rule");
    rule.append(el("span", "item-rule-label", "Rule: "), document.createTextNode(item.rule));
    box.append(rule);
  }
  let panel = null;
  for (const line of item.lines) {
    if (["example", "step", "answer", "check", "math"].includes(line.kind)) {
      if (!panel || line.kind === "example") { panel = el("div", "item-math"); box.append(panel); }
      const row = el("div", "math-row is-" + line.kind);
      if (line.label) row.append(el("span", "math-label", line.label));
      row.append(el("span", "math-text", line.text));
      panel.append(row);
      continue;
    }
    panel = null;
    if (line.kind === "got") box.append(el("div", "item-got", "✓ You got: " + line.text));
    else if (line.kind === "slip" || line.kind === "remember") {
      const note = el("div", line.kind === "slip" ? "item-slip" : "item-tip");
      note.append(el("strong", "", line.label + ": "), document.createTextNode(line.text));
      box.append(note);
    } else box.append(el("div", "item-text", line.text));
  }
  return box;
}

function codeBox(code, lang) {
  const box = document.createElement("div");
  box.className = "code-box";

  const head = document.createElement("div");
  head.className = "code-head";
  const name = document.createElement("span");
  name.textContent = lang || "code";
  const copy = document.createElement("button");
  copy.className = "copy-btn";
  copy.textContent = "Copy";
  copy.addEventListener("click", () => copyText(code, copy));
  head.append(name, copy);

  const pre = document.createElement("pre");
  const codeEl = document.createElement("code");
  codeEl.textContent = code;
  pre.append(codeEl);

  box.append(head, pre);
  return box;
}

// Copy to clipboard. If the browser blocks the modern way, use the old way.
async function copyText(text, btn) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = document.createElement("textarea");
    ta.value = text;
    document.body.append(ta);
    ta.select();
    document.execCommand("copy");
    ta.remove();
  }
  btn.textContent = "Copied!";
  setTimeout(() => (btn.textContent = "Copy"), 1500);
}
