// Notes Vault: LOGIC LAYER, the shared library
// Turns the share files in contributions/ into one tidy library:
//   class → lesson → versions (one per classmate)
// The same lesson from five classmates is ONE lesson with five versions, not five copies.
// Same lesson = same topic, or (when classmates number weeks and units differently) same title.
// Same class = same course code, however it was typed ("be101 intro", "BE-101", "(BE101)").
// If one classmate shares the same lesson again, their newest version replaces the old one.
// Files that fail the safety check (core/share.js) are left out.

// A class's key in the library: its code ("demo101"), or its name made safe ("study-skills").
function libraryClassKey(cls) {
  const base = (looseCourseCode(cls) || cls.name || "class").toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  return base.slice(0, 50) || "class";
}

// A lesson title made comparable: capitals, spaces and punctuation don't matter.
function lessonTitleKey(title) {
  return (title || "").toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, " ").trim();
}

// How many times each title appears in a list of lessons or notes.
function titleCounts(list) {
  const counts = new Map();
  for (const x of list) { const k = lessonTitleKey(x.title); if (k) counts.set(k, (counts.get(k) || 0) + 1); }
  return counts;
}

// The lesson already in the library that l belongs to: same topic first; if no topic matches,
// the one lesson with the same title (14 Dec), so "Week 1 · Lesson 2" and "Unit 1 · Lesson 2"
// stack when they're the same lesson. A title only counts when it's used once on both sides,
// so repeated titles ("Review", "Project") never pull different lessons together.
function findSameLesson(lessons, l, incomingTitles) {
  const byTopic = lessons.find(x => x.topic === l.topic);
  if (byTopic) return byTopic;
  const k = lessonTitleKey(l.title);
  if (!k || incomingTitles.get(k) !== 1) return null;
  const sameTitle = lessons.filter(x => lessonTitleKey(x.title) === k);
  return sameTitle.length === 1 ? sameTitle[0] : null;
}

function buildLibrary(contributions) {
  const classes = {};   // key → { key, code, name, lessons: { topic → lesson } }
  const skipped = [];
  for (const c of contributions) {
    const problems = validateContribution(c.file);
    if (problems.length) { skipped.push({ name: c.name, problems }); continue; }
    const f = c.file;
    const key = libraryClassKey(f.class);
    const cls = classes[key] || (classes[key] = { key, code: looseCourseCode(f.class) || f.class.code || "", name: f.class.name, lessons: {} });
    const incomingTitles = titleCounts(f.lessons);
    for (const l of f.lessons) {
      const lesson = findSameLesson(Object.values(cls.lessons), l, incomingTitles) || (cls.lessons[l.topic] = {
        topic: l.topic, group: l.group, item: l.item, title: l.title, order: l.order,
        date: l.date || "", dateEnd: l.dateEnd || null, versions: [] });
      if (!lesson.title && l.title) lesson.title = l.title;
      const version = {
        contributor: f.contributor, program: f.program || "", sharedOn: f.createdOn,
        title: l.title, refined: l.refined, original: l.original || "",
      };
      const same = lesson.versions.findIndex(v => v.contributor.id === f.contributor.id);
      if (same === -1) lesson.versions.push(version);
      else if (version.sharedOn >= lesson.versions[same].sharedOn) lesson.versions[same] = version;   // newest wins
    }
  }
  // Tidy order: lessons by course order; versions by name, so the list never jumps around
  const out = {};
  for (const [key, cls] of Object.entries(classes)) {
    const lessons = Object.values(cls.lessons).sort((a, b) => (a.order || 0) - (b.order || 0));
    for (const l of lessons) l.versions.sort((a, b) => a.contributor.displayName.localeCompare(b.contributor.displayName));
    out[key] = { key, code: cls.code, name: cls.name, lessons };
  }
  const index = Object.values(out).map(c => ({
    key: c.key, code: c.code, name: c.name, lessons: c.lessons.length,
    contributors: new Set(c.lessons.flatMap(l => l.versions.map(v => v.contributor.id))).size,
    file: `library/${c.key}.json`,
  })).sort((a, b) => a.name.localeCompare(b.name));
  return { index: { app: "notes-vault", kind: "library", builtOn: new Date().toISOString(), classes: index }, classes: out, skipped };
}

// Put two library versions of the same class together (the website's library + files you loaded):
// lessons are matched by topic (or title), versions by classmate, and the newest version of each classmate wins.
function combineLibraryClasses(...list) {
  const parts = list.filter(Boolean);
  if (!parts.length) return null;
  const lessons = new Map();
  for (const c of parts) {
    const incomingTitles = titleCounts(c.lessons);
    for (const l of c.lessons) {
      const into = findSameLesson([...lessons.values()], l, incomingTitles) || { ...l, versions: [] };
      if (!into.title && l.title) into.title = l.title;
      for (const v of l.versions) {
        const i = into.versions.findIndex(x => x.contributor.id === v.contributor.id);
        if (i === -1) into.versions.push(v);
        else if (v.sharedOn >= into.versions[i].sharedOn) into.versions[i] = v;
      }
      lessons.set(into.topic, into);
    }
  }
  const all = [...lessons.values()].sort((a, b) => (a.order || 0) - (b.order || 0));
  for (const l of all) l.versions.sort((a, b) => a.contributor.displayName.localeCompare(b.contributor.displayName));
  return { key: parts[0].key, code: parts[0].code, name: parts[0].name, lessons: all };
}

if (typeof validateContribution === "undefined" && typeof require !== "undefined") {
  var { validateContribution } = require("./share.js");
}
if (typeof looseCourseCode === "undefined" && typeof require !== "undefined") {
  var { looseCourseCode } = require("./classes.js");
}

// The newest version of a lesson (when several classmates shared it).
function newestVersion(lesson) {
  return lesson.versions.reduce((a, b) => ((b.sharedOn || "") > (a.sharedOn || "") ? b : a));
}

// A library lesson's id: fixed per class + lesson, so it names the same lesson everywhere
// (the note "Add to my notes" makes, and a "Suggest a fix" issue).
function libraryLessonId(libClass, lesson) {
  const slug = (lesson.topic || "").toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
  return `lib-${libClass.key}-${slug}`;
}

// "Suggest a fix" (13 Dec): a link that opens a new GitHub issue already filled in with the class,
// the lesson and whose version it is, so a mistake in a shared note gets fixed once instead of
// copied by everyone who reads it. Nothing is sent until the reader presses Submit on GitHub.
// GitHub issues are public, so the text asks for no lesson material and nothing personal
// (the same rule as shared notes).
const LIBRARY_ISSUES_URL = "https://github.com/Tunacanman2EZ/student-notes/issues/new";
const SUGGEST_FIX_REMINDER = "Please don't paste text from the course's lessons, or anything personal (names, emails, logins). GitHub issues are public.";

function suggestFixUrl(libClass, lesson, version) {
  const label = `${lesson.topic}${lesson.title ? " · " + lesson.title : ""}`;
  const title = `Fix: ${libClass.name} · ${label}`;
  const body = [
    `Class: ${libClass.name}`,
    `Lesson: ${label}`,
    `Shared by: ${version.contributor.displayName}`,
    `Lesson id: ${libraryLessonId(libClass, lesson)}`,
    "",
    "What's wrong:",
    "",
    "",
    "What it should say:",
    "",
    "",
    SUGGEST_FIX_REMINDER,
  ].join("\n");
  return `${LIBRARY_ISSUES_URL}?title=${encodeURIComponent(title)}&body=${encodeURIComponent(body)}`;
}

// "Add to my notes": turn a library class into notes for your own app.
// One note per lesson, from the newest version. Each note remembers who shared it (fromLibrary),
// so the Share page never shares someone else's notes as yours.
// The id is fixed per class + lesson, so adding the same class again updates instead of copying.
function libraryClassToNotes(libClass, now = new Date().toISOString()) {
  return libClass.lessons.filter(l => l.versions.length).map(l => {
    const v = newestVersion(l);
    return {
      id: libraryLessonId(libClass, l),
      className: libClass.name, topic: l.topic, title: v.title || l.title || "", order: l.order || 0,
      date: l.date || "", dateEnd: l.dateEnd || null,
      text: v.original || v.refined, refined: v.refined, addedOn: now,
      fromLibrary: { id: v.contributor.id, displayName: v.contributor.displayName, sharedOn: v.sharedOn || "" },
    };
  });
}

// If you already have the class, only add what you're missing: lessons you have no notes for,
// plus updates to library notes you added before. Your own notes are never doubled up.
// myClassNotes: your notes for this class.
// A lesson you filed under another topic still counts when its title matches (once on each side).
function libraryNotesToAdd(libNotes, myClassNotes) {
  const own = myClassNotes.filter(n => !n.fromLibrary);
  const ownTopics = new Set(own.map(n => n.topic));
  const ownTitles = titleCounts(own), libTitles = titleCounts(libNotes);
  const haveTitle = n => { const k = lessonTitleKey(n.title); return !!k && ownTitles.get(k) === 1 && libTitles.get(k) === 1; };
  return libNotes.filter(n => !ownTopics.has(n.topic) && !haveTitle(n));
}

if (typeof module !== "undefined") module.exports = { libraryClassKey, lessonTitleKey, titleCounts, findSameLesson, buildLibrary, combineLibraryClasses, newestVersion, libraryLessonId, suggestFixUrl, SUGGEST_FIX_REMINDER, libraryClassToNotes, libraryNotesToAdd };
