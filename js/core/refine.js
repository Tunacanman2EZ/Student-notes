// Notes Vault: LOGIC LAYER, "Make it nice"
// The app has no server, so it can't call an AI itself. Instead it writes the instruction for you:
//   1. refinePrompt() puts your note(s) inside a ready-made instruction. You copy it into any AI.
//   2. You paste the AI's answer back. checkRefined() tidies it and checks it has the right parts,
//      so search, Ask my notes, the quiz and See also all work on it like on any refined note.
// Your original text is never changed: the answer is saved beside it, as the "Refined" tab.

const SECTION_NAMES = ["IN PLAIN WORDS", "KEY IDEAS", "CODE", "STEPS", "KEY POINTS", "CORRECTION"];
const MUST_HAVE = "IN PLAIN WORDS";
const ONE_OF = ["KEY POINTS", "KEY IDEAS"];   // at least one of these too

const hideInfo = typeof hidePersonalInfo === "function" ? hidePersonalInfo : require("./share.js").hidePersonalInfo;

const LAYOUT = `Use exactly this layout. Each heading is in capitals, on its own line, with nothing else on that line:

IN PLAIN WORDS
2 or 3 sentences a complete beginner understands. Explain any jargon.

KEY IDEAS
1. One idea or term per line, numbered.

CODE   (only if the notes have code)
\`\`\`python
the code, with a short # comment on the important lines
\`\`\`

STEPS   (only if the notes describe steps to follow)
1. One step per line, numbered.

KEY POINTS
- Short facts worth remembering for a test.

CORRECTION   (only if something in my notes is wrong)
- What my notes said, what is actually right, and why.`;

const RULES = `Rules:
- Keep every fact from my notes. Add nothing new, except to fix a mistake (put that under CORRECTION).
- Plain words and short sentences. Write it in your own words.
- Code goes only inside \`\`\` boxes, with the language name after the first \`\`\`.
- Leave out passwords, keys, tokens, emails, phone numbers, people's names and links.
- Reply with the notes only: no greeting and no comments before or after.`;

// One lesson's heading line inside the prompt
function lessonLine(note, i) {
  const name = note.title || note.topic || "Lesson";
  return `===== LESSON ${i + 1}: ${name} (${note.className}${note.topic && note.topic !== name ? " › " + note.topic : ""}) =====`;
}

// The full instruction to copy into an AI, for one note or several (a week).
function refinePrompt(notes) {
  const many = notes.length > 1;
  const head = many
    ? `Turn each of my ${notes.length} class notes below into clear study notes.`
    : "Turn my class notes below into clear study notes.";
  const order = many
    ? `\n\nDo every lesson, in the same order. Start each one with its own line, exactly like this:\n===== LESSON 1 =====\nthen its notes in the layout above.`
    : "";
  const body = notes.map((n, i) => (many ? lessonLine(n, i) + "\n" : "") + (n.text || "").trim()).join("\n\n");
  return `${head}\n\n${LAYOUT}\n\n${RULES}${order}\n\nMY NOTES\n\n${body}\n`;
}

// "## In plain words:", "**KEY POINTS**" and the like become the plain heading "KEY POINTS".
function fixHeadings(text) {
  return text.split("\n").map(line => {
    const bare = line.replace(/^[\s#*_>]+|[\s*_:]+$/g, "").toUpperCase();
    return SECTION_NAMES.includes(bare) ? bare : line;
  }).join("\n");
}

// Tidy one pasted answer and check it. Returns { ok, text, problem, hidden }.
function checkRefined(raw) {
  let text = (raw || "").replace(/\r\n/g, "\n").trim();
  // the whole answer wrapped in one ``` box? unwrap it
  const wrapped = text.match(/^```[\w-]*\n([\s\S]*)\n```$/);
  if (wrapped && /IN PLAIN WORDS/i.test(wrapped[1])) text = wrapped[1].trim();
  text = fixHeadings(text);
  const start = text.search(new RegExp(`^${MUST_HAVE}$`, "m"));
  if (start === -1) return { ok: false, text, problem: `The answer has no "${MUST_HAVE}" heading. Copy the AI's whole answer, or ask it to use the layout.`, hidden: 0 };
  text = text.slice(start).trim();   // drop "Sure! Here are your notes:" before it
  if (!ONE_OF.some(h => new RegExp(`^${h}$`, "m").test(text))) {
    return { ok: false, text, problem: `The answer needs a "KEY POINTS" or "KEY IDEAS" heading.`, hidden: 0 };
  }
  const { text: clean, hidden } = hideInfo(text);
  return { ok: true, text: clean, problem: "", hidden };
}

// An answer for several lessons, cut back into one piece per lesson (by the ===== LESSON n ===== lines).
// Returns an array as long as the lessons; a lesson the AI skipped gets "".
function splitAnswer(raw, count) {
  const out = new Array(count).fill("");
  const marks = [...(raw || "").replace(/\r\n/g, "\n").matchAll(/^[#*\s]*=+\s*LESSON\s+(\d+)\b[^\n]*$/gim)];
  if (!marks.length) { if (count === 1) out[0] = raw || ""; return out; }
  marks.forEach((m, k) => {
    const n = Number(m[1]) - 1;
    const end = k + 1 < marks.length ? marks[k + 1].index : raw.length;
    if (n >= 0 && n < count && !out[n]) out[n] = raw.slice(m.index + m[0].length, end).trim();
  });
  return out;
}

if (typeof module !== "undefined") module.exports = { refinePrompt, checkRefined, splitAnswer, fixHeadings, SECTION_NAMES };
