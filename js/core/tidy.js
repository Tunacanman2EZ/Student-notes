// Notes Vault: LOGIC LAYER, tidying math that was copied from a lesson page
// Copying math from a web page pastes it twice: first one symbol per line, then the whole thing.
//     1
//     /
//     4
//     1/4            <- the same math again, on one line
// tidyMath() drops the broken-up copy and keeps the whole one. It is used only to SHOW a note:
// the saved text never changes (loading a file matches notes by their exact text).
// Powers, roots and fractions lose their shape when copied (3² becomes "3", "2"), so they are put
// back only when it's certain what they were. Anything uncertain is left exactly as it was.

const INVISIBLE = /[\u200b-\u200f\u2060-\u2064\ufeff]/g;
const SYMBOL = /[^\p{L}\p{N}.,:;!?'"\s]/u;      // an operator, a bracket, a bar...
const SUPER = { 0: "⁰", 1: "¹", 2: "²", 3: "³", 4: "⁴", 5: "⁵", 6: "⁶", 7: "⁷", 8: "⁸", 9: "⁹" };
const MAX_LINES = 160;

const bare = line => line.replace(INVISIBLE, "").trim();
const packed = line => bare(line).replace(/\s+/g, "").replace(/−/g, "-").replace(/\\/g, "");
// "=" is left out of the comparison: some pages drop it from one of the two copies
const key = line => packed(line).replace(/=/g, "");

// The value of plain arithmetic with ², √ and brackets, or null if it holds anything else.
function valueOf(text) {
  const s = text.replace(/\s/g, "").replace(/−/g, "-").replace(/×|·|⋅/g, "*").replace(/÷/g, "/");
  let i = 0;
  const number = () => { const m = /^\d+(?:\.\d+)?/.exec(s.slice(i)); if (!m) return null; i += m[0].length; return Number(m[0]); };
  function atom() {
    let v;
    if (s[i] === "√") { i++; v = atom(); return v === null ? null : Math.sqrt(v); }
    if (s[i] === "-") { i++; v = atom(); return v === null ? null : -v; }
    if (s[i] === "(") { i++; v = sum(); if (v === null || s[i] !== ")") return null; i++; }
    else v = number();
    if (v === null) return null;
    let power = "";
    while (i < s.length && Object.values(SUPER).includes(s[i])) power += Object.values(SUPER).indexOf(s[i++]);
    return power ? v ** Number(power) : v;
  }
  function chain(next, ops) {
    let v = next();
    while (v !== null && ops.includes(s[i]) && i < s.length) {
      const op = s[i++], w = next();
      if (w === null) return null;
      v = op === "+" ? v + w : op === "-" ? v - w : op === "*" ? v * w : v / w;
    }
    return v;
  }
  function product() { return chain(atom, "*/"); }
  function sum() { return chain(product, "+-"); }
  const v = sum();
  return i === s.length ? v : null;
}

// true when "3²+4²=25" really is equal all the way along
function addsUp(text) {
  const values = text.split("=").map(valueOf);
  return values.length > 1 && values.every(v => v !== null && Math.abs(v - values[0]) < 1e-9);
}

// The whole copy can itself be split, at a power or a root: ["3", "2", "+4", "2", "=25"].
// Puts it back on one line, or gives null when it isn't certain.
function rejoin(chunks) {
  const last = chunks[chunks.length - 1];
  const lead = /^[\d.()+\-−×·⋅÷/=√\s]*/.exec(last)[0].replace(/[.\s]+$/, "");   // the math at the start of the last line
  const parts = [...chunks.slice(0, -1), lead];
  let line = parts[0];
  for (const part of parts.slice(1)) {
    const isPower = /^\d$/.test(part) && /[\d)]$/.test(line);
    line += isPower ? SUPER[part] : part;
  }
  if (addsUp(line)) return line + last.slice(lead.length);
  // a root sign is lost completely: "25" then "=5" was √25=5
  if (parts.length === 2 && /^\d+$/.test(parts[0]) && addsUp("√" + parts[0] + parts[1])) return "√" + parts[0] + last;
  return null;
}

// Looks for broken-up math starting at line i. Gives { end, lines } or null.
function brokenMathAt(lines, i) {
  let small = "", count = 0, symbol = false;
  for (let k = i; k < lines.length && k - i < MAX_LINES; k++) {
    const t = bare(lines[k]);
    if (!t) continue;
    if (count >= 2 && small.length >= 2 && symbol) {
      // does everything so far come again from here, on fewer lines?
      let again = "", rows = [], m = k, gap = 0;
      for (; m < lines.length && rows.length < count; m++) {
        const u = bare(lines[m]);
        if (!u) { if (rows.length && ++gap > 3) break; continue; }   // a root leaves a few empty lines behind
        gap = 0;
        const next = again + key(u);
        rows.push(u);
        if (next.startsWith(small)) {
          const cutsNumber = /\d$/.test(small) && /^\d/.test(next.slice(small.length));
          if (cutsNumber || rows.length >= count) break;
          const line = rows.length === 1 ? u : rejoin(rows);
          if (line !== null) return { end: m + 1, lines: [line] };
          break;
        }
        if (!small.startsWith(next)) break;
        again = next;
      }
    }
    if (t.length > 14 || /\s/.test(t)) return null;   // a normal line of writing: not broken-up math
    small += key(t);
    count++;
    if (SYMBOL.test(t)) symbol = true;
  }
  return null;
}

// A fraction pastes as top, bottom, bottom, top: 3 4 4 3 was 3/4.
// Only small ones below 1 count, so four numbers that happen to mirror (a score, a table) stay put.
function brokenFractionAt(lines, i) {
  const four = [];
  let k = i;
  for (; k < lines.length && four.length < 4 && k - i < 12; k++) {
    const t = bare(lines[k]);
    if (!t) continue;
    if (!/^\d+$/.test(t)) return null;
    four.push(t);
  }
  const [a, b, c, d] = four;
  if (four.length < 4 || a !== d || b !== c || Number(a) >= Number(b) || Number(b) > 100) return null;
  return { end: k, lines: [`${a}/${b}`] };
}

function tidyMath(text) {
  const lines = String(text || "").split("\n");
  const out = [];
  let inCode = false;
  for (let i = 0; i < lines.length;) {
    if (lines[i].trim().startsWith("```")) inCode = !inCode;
    const found = !inCode && bare(lines[i]) ? brokenMathAt(lines, i) || brokenFractionAt(lines, i) : null;
    if (found) { out.push(...found.lines); i = found.end; }
    else out.push(lines[i++]);
  }
  return out.join("\n");
}

if (typeof module !== "undefined") module.exports = { tidyMath };
