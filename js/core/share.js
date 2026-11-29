// Notes Vault: LOGIC LAYER, sharing lessons to the library (a "contribution")
// You pick lessons; this builds the file you upload to the library as a pull request.
// The SAME rules run twice: here in the app, and again on GitHub when the pull request
// arrives (tools/check-contributions.js), so nothing unsafe can slip in either way.
//
// The rules:
//   1. Reviews, finals, quizzes and exams are NEVER shared (school rules). No setting turns this off.
//   2. Notes you locked (private) are never shared.
//   3. Emails and phone numbers are replaced with [hidden].
//   4. Only your display name and random id go with it. Never your real name or email.
//   5. Your refined notes are shared; your originals only if you tick the box.
//   6. Lesson chats (the full lesson as it happened) are NEVER shared, not even a cleaned-up version:
//      the lesson belongs to the school.
//      What you CAN share: your end-of-lesson notes and notes you wrote yourself.
//   7. Notes you added from the library are someone else's: never shared again as yours.

const CONTRIBUTION_VERSION = 1;
const LIMITS = { lessons: 200, textChars: 60000, nameChars: 40 };

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g;
const PHONE = /(?<![\w-])(?:\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}(?![\w-])/g;

// Addresses made for examples (they can never belong to a real person) are fine to share,
// like player1@example.com in a code sample.
const EXAMPLE_EMAIL = /@(?:[\w-]+\.)*(?:example\.(?:com|org|net)|test|invalid|localhost)$/i;

// Replace emails and phone numbers. Returns the cleaned text and how many were hidden.
function hidePersonalInfo(text) {
  let hidden = 0;
  const clean = (text || "").replace(EMAIL, m => { if (EXAMPLE_EMAIL.test(m)) return m; hidden++; return "[hidden]"; })
                           .replace(PHONE, () => { hidden++; return "[hidden]"; });
  return { text: clean, hidden };
}

function hasPersonalInfo(text) {
  return hidePersonalInfo(text).hidden > 0;
}

// Secrets: passwords (even test ones), keys, tokens, PINs, public IP addresses, and links into
// your school, class meetings or chats. Returns [{ what, line }] for every one found, so the screen can show it.
// Placeholders are fine: "<your-password>", os.environ["SECRET_KEY"], [hidden].
const SECRET_RULES = [
  ["a password, key or token", /\b\w*(?:password|passwd|pwd|secret|api[_-]?key|token|pin)\w*["']?\s*[:=]\s*(["'])(?!<|\[hidden\]|your|change[-_ ]?me|example|fake|dummy|placeholder|paste|x{3,}|\.{3}|\*+["'])[^"'\n]{4,}\1/i],
  ["a token (eyJ...)", /\beyJ[\w-]{10,}\.[\w-]{10,}\.[\w-]{5,}/],
  ["a long secret key", /\b(?:(?![A-Fa-f0-9]{40}\b)[A-Fa-f0-9]{32,}|(?:sk|pk|ghp|gho|github_pat|xox[bp])[-_][A-Za-z0-9_]{16,})\b/],
  ["a debugger PIN", /\bpin\b[^\n\d]{0,20}\d{3}-\d{3}-\d{3}\b/i],
  // public IPs only: localhost, private networks and the documentation ranges are fine
  ["an IP address", /\b(?!127\.|0\.0\.0\.0\b|10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.|192\.0\.2\.|198\.51\.100\.|203\.0\.113\.)(?:25[0-5]|2[0-4]\d|1?\d?\d)(?:\.(?:25[0-5]|2[0-4]\d|1?\d?\d)){3}\b/],
  // links into your school, your class meetings or chats (public docs and sites are fine)
  ["a school or meeting link", /\bhttps?:\/\/[^\s)"']*(?:maestro|zoom\.us|meet\.google|teams\.microsoft|teams\.live|discord\.gg\/(?!\.\.\.)\w|discord\.com\/invite|instructure|canvas|blackboard|moodle|d2l|brightspace)/i],
];
function findSecrets(text) {
  const found = [];
  for (const line of (text || "").split("\n")) {
    for (const [what, re] of SECRET_RULES) if (re.test(line)) { found.push({ what, line: line.trim().slice(0, 120) }); break; }
  }
  return found;
}

// Lines you wrote to a tutor, kept in chat notes as "YOU: ..."
function hasOwnChat(note) {
  return /^YOU:/m.test(note.refined || "") || /^YOU:/m.test(note.text || "") || /^YOU:/m.test(note.original || "");
}

// The tutor's own opening lines. A pasted lesson always starts with one of them,
// and nobody writes them in their own end-of-lesson notes.
const TUTOR_OPENING = /welcome to your next lesson\b|preparing your personalized lesson|getting your lesson ready/i;

function hasTutorOpening(note) {
  return [note.text, note.original, note.refined].some(t => TUTOR_OPENING.test(t || ""));
}

// A lesson chat: the whole lesson as it happened, not your notes from the end of it.
// Spotted by its title ("...lesson chat"), by "YOU:" lines (your side of the chat),
// or by the tutor's opening lines. If ANY part of the note is a lesson chat, the whole
// note stays private, because its cleaned-up version was made from the lesson.
function isLessonChat(note) {
  return /\blesson chat\b/i.test(note.title || "") || hasOwnChat(note) || hasTutorOpening(note);
}

// Can this note be shared at all, and should it start ticked?
//   { allowed: false, reason }            → shown greyed out with the reason
//   { allowed: true, ticked: true|false, warning } → you decide
function shareCheck(note) {
  if (isGradedReview(note)) return { allowed: false, reason: "Reviews and finals are never shared" };
  if (note.private) return { allowed: false, reason: "You locked this note" };
  if (note.fromLibrary) return { allowed: false, reason: `From the library (${note.fromLibrary.displayName || "a classmate"}): only share your own notes` };
  if (!(note.refined || note.text || "").trim()) return { allowed: false, reason: "Empty" };
  if (isLessonChat(note)) return { allowed: false, reason: "Lesson chats are never shared" };
  const secret = findSecrets(note.refined || note.text)[0];
  if (secret) return { allowed: false, reason: `Has ${secret.what}: move it to a 📝 Sticky note (never shared), then share` };
  return { allowed: true, ticked: true, warning: "" };
}

// Build the contribution file for one class.
// pickedIds: the note ids you ticked. Anything not allowed is dropped even if it was ticked.
function buildContribution({ notes, cls, profile, pickedIds, includeOriginals = false, now = new Date().toISOString() }) {
  const picked = new Set(pickedIds);
  const lessons = [];
  const report = { shared: 0, blocked: 0, notPicked: 0, hidden: 0 };
  for (const n of notes.filter(x => x.classId === cls.id).sort((a, b) => (a.order || 0) - (b.order || 0))) {
    const check = shareCheck(n);
    if (!check.allowed) { report.blocked++; continue; }
    if (!picked.has(n.id)) { report.notPicked++; continue; }
    const refined = hidePersonalInfo(n.refined || "");
    // an original with a password, key or school link stays home; the refined notes still go
    const safeOriginal = includeOriginals && !findSecrets(n.text).length;
    if (includeOriginals && !safeOriginal) report.originalsKept = (report.originalsKept || 0) + 1;
    const original = safeOriginal ? hidePersonalInfo(n.text || "") : { text: "", hidden: 0 };
    report.hidden += refined.hidden + original.hidden;
    const { group, item } = splitTopic(n.topic);
    lessons.push({
      group, item, title: n.title || "", topic: n.topic, order: n.order || 0,
      date: n.date || "", dateEnd: n.dateEnd || null,
      refined: refined.text || (safeOriginal ? "" : hidePersonalInfo(n.text || "").text),
      original: original.text,
    });
    report.shared++;
  }
  const file = {
    app: "notes-vault", kind: "contribution", version: CONTRIBUTION_VERSION, createdOn: now,
    contributor: { id: profile.id, displayName: (profile.displayName || "Anonymous").slice(0, LIMITS.nameChars) },
    program: profile.program || "",
    class: { code: cls.code || "", name: cls.name },
    lessons,
  };
  return { file, report };
}

// A safe file name: display name, a piece of the random id, the class, the date.
function contributionFileName(file) {
  const slug = s => (s || "").toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 30);
  return `${slug(file.contributor.displayName) || "student"}-${slug(file.contributor.id).slice(0, 6)}-${slug(file.class.code || file.class.name)}-${file.createdOn.slice(0, 10)}.json`;
}

// The check GitHub runs on every pull request (and the app's own tests). Returns a list of problems.
function validateContribution(file) {
  const problems = [];
  const isStr = v => typeof v === "string";
  if (!file || file.app !== "notes-vault" || file.kind !== "contribution") return ["Not a Notes Vault contribution file"];
  if (file.version !== CONTRIBUTION_VERSION) problems.push(`Unknown version ${file.version}`);
  if (!file.contributor || !isStr(file.contributor.id) || !file.contributor.id) problems.push("Missing contributor id");
  if (!file.contributor || !isStr(file.contributor.displayName) || file.contributor.displayName.length > LIMITS.nameChars) problems.push("Bad display name");
  if (file.contributor && hasPersonalInfo(file.contributor.displayName)) problems.push("Display name contains an email or phone number");
  if (!file.class || !isStr(file.class.name) || !file.class.name.trim()) problems.push("Missing class name");
  if (!Array.isArray(file.lessons) || !file.lessons.length) problems.push("No lessons");
  else if (file.lessons.length > LIMITS.lessons) problems.push(`Too many lessons (${file.lessons.length})`);
  const seen = new Set();
  (file.lessons || []).forEach((l, i) => {
    const where = `Lesson ${i + 1} (${l && l.topic})`;
    if (!l || !isStr(l.topic) || !isStr(l.refined) || !isStr(l.original || "")) { problems.push(`${where}: missing fields`); return; }
    if (isGradedReview(l)) problems.push(`${where}: reviews and finals can't be shared`);
    if (isLessonChat(l)) problems.push(`${where}: lesson chats can't be shared (only end-of-lesson notes and your own notes)`);
    if (hasPersonalInfo(l.refined) || hasPersonalInfo(l.original) || hasPersonalInfo(l.title)) problems.push(`${where}: contains an email or phone number`);
    const secret = findSecrets(l.refined)[0] || findSecrets(l.original)[0] || findSecrets(l.title)[0];
    if (secret) problems.push(`${where}: contains ${secret.what}`);
    if ((l.refined.length + (l.original || "").length) > LIMITS.textChars) problems.push(`${where}: too long`);
    if (seen.has(l.topic)) problems.push(`${where}: the same lesson twice`);
    seen.add(l.topic);
  });
  return problems;
}

// In Node (tests, the GitHub check), share.js needs the study helpers. In the browser they're already loaded.
if (typeof isGradedReview === "undefined" && typeof require !== "undefined") {
  var { isGradedReview, splitTopic } = require("./study.js");
}

if (typeof module !== "undefined") module.exports = {
  CONTRIBUTION_VERSION, LIMITS, hidePersonalInfo, hasPersonalInfo, findSecrets, hasOwnChat, hasTutorOpening, isLessonChat, shareCheck,
  buildContribution, contributionFileName, validateContribution };
