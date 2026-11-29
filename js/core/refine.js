// Notes Vault: LOGIC LAYER, "Make it nice"
// The app has no server, so it can't call an AI itself. Instead it writes the instruction for you:
//   1. refinePrompt() puts your note(s) inside a ready-made instruction. You copy it into any AI.
//   2. You paste the AI's answer back. checkRefined() tidies it and checks it has the right parts,
//      so search, Ask my notes, the quiz and See also all work on it like on any refined note.
// Your original text is never changed: the answer is saved beside it, as the "Refined" tab.

const SECTION_NAMES = ["IN PLAIN WORDS", "KEY IDEAS", "CODE", "STEPS", "KEY POINTS", "CORRECTION"];
const MUST_HAVE = "IN PLAIN WORDS";
const ONE_OF = ["KEY POINTS", "KEY IDEAS"];   // at least one of these too

// The same checks sharing uses (core/share.js), so a note made nice can always be shared.
const Rules = typeof findSecrets === "function"
  ? { hidePersonalInfo, findSecrets, LIMITS }
  : require("./share.js");
const CHAT_LINE = /^\s*(?:YOU|ME|TUTOR|ASSISTANT|AI|USER)\s*:/im;   // "YOU: ..." lines from a lesson chat
const TUTOR_WORDS = /welcome to your next lesson\b|preparing your personalized lesson|getting your lesson ready/i;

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

const RULES = `PRIVACY RULES. These are strict. The app checks your answer and REFUSES it if one is broken:
1. No personal information. No names of real people: write "the tutor", "a classmate" or "I" instead.
   No emails, phone numbers, home addresses, usernames, student ids or grades.
2. No secrets, not even test ones. No passwords, API keys, secret keys, tokens, PINs or IP addresses.
   In code, use a placeholder: "<password>", "<your-secret-key>", os.environ["SECRET_KEY"].
3. No links to a school, a class, a meeting or a chat (Zoom, Meet, Teams, Discord, Canvas...).
   Links to public documentation are fine; localhost is fine.
4. No chat. Never write lines like "YOU:" or "Tutor:", and never copy the tutor's words.
   Write the ideas as notes, in your own words.
5. If my notes contain any of the above, leave it out. Do not mention that you left it out.

Other rules:
- Keep every fact from my notes. Add nothing new, except to fix a mistake (put that under CORRECTION).
- Plain words and short sentences.
- Code goes only inside \`\`\` boxes, with the language name after the first \`\`\`.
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
  // emails and phone numbers never even reach the AI
  const body = notes.map((n, i) => (many ? lessonLine(n, i) + "\n" : "") + Rules.hidePersonalInfo((n.text || "").trim()).text).join("\n\n");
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
  const refuse = problem => ({ ok: false, text, problem, hidden: 0 });
  const secret = Rules.findSecrets(text)[0];
  if (secret) return refuse(`The answer has ${secret.what}, which isn't allowed: "${secret.line}". Delete it (or use a placeholder like <password>), then save again. Need to keep it? Put it in a 📝 Sticky note: stickies are never shared.`);
  const chat = text.match(CHAT_LINE);
  if (chat) return refuse(`The answer has a chat line ("${chat[0].trim()} ..."). Notes can't contain the lesson chat. Delete those lines, then save again.`);
  if (TUTOR_WORDS.test(text)) return refuse("The answer has the tutor's own words. Ask the AI to write the ideas in its own words.");
  if (text.length > Rules.LIMITS.textChars) return refuse("The answer is too long for one lesson. Ask the AI to make it shorter.");
  const { text: clean, hidden } = Rules.hidePersonalInfo(text);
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

// A big class goes to the AI in pieces, so it doesn't run out of room and skip lessons.
const CHUNK = 8;
function chunkNotes(notes, size = CHUNK) {
  const out = [];
  for (let i = 0; i < notes.length; i += size) out.push(notes.slice(i, i + size));
  return out;
}

// What would stop a note being shared, said before it's even saved. [] when it's fine.
function pasteWarnings(note) {
  const out = [];
  const t = [note.text, note.title].join("\n");
  if (CHAT_LINE.test(t) || TUTOR_WORDS.test(t) || /\blesson chat\b/i.test(note.title || "")) out.push("looks like the lesson chat, so it can't be shared");
  const secret = Rules.findSecrets(note.text)[0];
  if (secret) out.push(`has ${secret.what}: move it to a 📝 Sticky note`);
  if (Rules.hidePersonalInfo(note.text).hidden) out.push("has an email or phone number (it's hidden when shared)");
  return out;
}

if (typeof module !== "undefined") module.exports = { chunkNotes, pasteWarnings, CHUNK, refinePrompt, checkRefined, splitAnswer, fixHeadings, SECTION_NAMES };
