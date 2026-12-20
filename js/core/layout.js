// Notes Vault: LOGIC LAYER, how a refined note is laid out on screen
// A refined note is plain text. noteBlocks() reads it into blocks that the screen layer draws:
//   heading  a section name in capitals on its own line (KEY IDEAS, MATH BREAKDOWN (...), ...)
//   code     a ``` fenced box
//   text     plain text, kept exactly as written
//   item     one numbered piece of a BREAKDOWN section, drawn as its own box. Its lines are sorted
//            by the word they start with:
//              Rule:                         the rule, under the title
//              Example: / Step 1: / Answer: / Check:   rows of the worked-math panel
//              You got:                      a green tag
//              Your slip:                    an amber box
//              Remember:                     a blue tip box
//            A line with numbers and = → × ÷ but no label also goes in the math panel.
// Nothing is ever dropped: a line the reader doesn't know stays as plain text.

const HEADING_LINE = /^[A-Z][A-Z0-9 '&/,-]{2,}[A-Z](?: \([^()\n]{1,80}\))?$/;
const ITEM_START = /^(\d{1,2})\.\s+(\S.*)$/;
const LABELED = /^(rule|example|step \d{1,2}|answer|check|you got|your slip|remember)\s*:\s*(.*)$/i;
const MATHY = /\d[^\n]*(=|→|×|÷)|(=|→|×|÷)[^\n]*\d/;
const FENCE = /```(\w*)\n([\s\S]*?)```\n?/g;

const KIND = { "rule": "rule", "example": "example", "answer": "answer", "check": "check",
               "you got": "got", "your slip": "slip", "remember": "remember" };

// One line inside an item -> { kind, label, text }
function lineKind(line) {
  const m = line.match(LABELED);
  if (m) {
    const word = m[1].toLowerCase().replace(/\s+/g, " ");
    const kind = word.startsWith("step") ? "step" : KIND[word];
    const label = word.startsWith("step") ? "Step " + word.split(" ")[1] : m[1][0].toUpperCase() + m[1].slice(1).toLowerCase();
    return { kind, label, text: m[2] };
  }
  if (MATHY.test(line)) return { kind: "math", label: "", text: line };
  return { kind: "text", label: "", text: line };
}

// "Fraction × fraction: tops × tops" -> title + rule. A long first line stays as the lead sentence.
function splitTitle(first) {
  if (/:\s*$/.test(first)) return { title: first.replace(/:\s*$/, ""), rule: "", lead: "" };
  const m = first.match(/^([^:()]{2,40}?):\s+(\S.*)$/);
  if (m) return { title: m[1], rule: m[2], lead: "" };
  if (first.length <= 70) return { title: first, rule: "", lead: "" };
  return { title: "", rule: "", lead: first };
}

// A line that says "... Your slip: ..." in the middle is two lines: the part before, and the slip.
function splitSlips(line) {
  const at = line.search(/\s(?=Your slip:)/);
  return at > 0 ? [line.slice(0, at).trim(), line.slice(at + 1).trim()] : [line];
}

function makeItem(number, first, rest) {
  // with its own Rule: line, the first line is all title (a colon in it doesn't start a rule)
  const hasRuleLine = rest.some(r => /^\s*rule\s*:/i.test(r));
  const { title, rule, lead } = hasRuleLine && first.trim().length <= 70
    ? { title: first.trim().replace(/:\s*$/, ""), rule: "", lead: "" }
    : splitTitle(first.trim());
  const lines = [];
  if (lead) lines.push(...splitSlips(lead).map(lineKind));
  for (const raw of rest) for (const part of splitSlips(raw.trim())) lines.push(lineKind(part));
  // a Rule: line fills the rule slot if the title didn't have one
  let theRule = rule;
  const ruleAt = lines.findIndex(l => l.kind === "rule");
  if (!theRule && ruleAt !== -1) theRule = lines.splice(ruleAt, 1)[0].text;
  return { type: "item", number: Number(number), title, rule: theRule, lines };
}

// Text outside fences -> blocks, given whether we're inside a BREAKDOWN section.
function textBlocks(text, state, out) {
  const lines = text.split("\n");
  let plain = [];
  const flushPlain = () => {
    const joined = plain.join("\n").replace(/^\n+|\n+$/g, "");
    if (joined.trim()) out.push({ type: "text", text: joined });
    plain = [];
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (HEADING_LINE.test(line.trim()) && line === line.trimStart()) {
      flushPlain();
      const heading = line.trim();
      state.breakdown = /BREAKDOWN/.test(heading);
      out.push({ type: "heading", text: heading });
      continue;
    }
    const start = state.breakdown && line.match(ITEM_START);
    if (start) {
      flushPlain();
      const rest = [];
      while (i + 1 < lines.length && /^\s+\S/.test(lines[i + 1])) rest.push(lines[++i]);
      out.push(makeItem(start[1], start[2], rest));
      continue;
    }
    plain.push(line);
  }
  flushPlain();
}

function noteBlocks(text) {
  const src = (text || "").replace(/\r\n/g, "\n");
  const out = [];
  const state = { breakdown: false };
  let last = 0, m;
  FENCE.lastIndex = 0;
  while ((m = FENCE.exec(src))) {
    if (m.index > last) textBlocks(src.slice(last, m.index), state, out);
    out.push({ type: "code", lang: m[1], code: m[2].replace(/\n$/, "") });
    last = FENCE.lastIndex;
  }
  if (last < src.length) textBlocks(src.slice(last), state, out);
  return out;
}

if (typeof module !== "undefined") module.exports = { noteBlocks, lineKind, splitTitle };
