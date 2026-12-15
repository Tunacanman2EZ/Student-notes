# Step 3A: Library matching (classmates who type things differently)

## Why
The library stacks shared notes: the same lesson from five classmates is one lesson with five
versions. But it only stacked when everything was typed exactly the same. A classmate who named
the class "be101 intro", or numbered lessons by unit instead of week, got separate copies.

## What changed
1. **Same class, however the code is typed.** "BE101", "be101 intro", "BE-101 Intro",
   "BE 101: Intro" and "Intro to Backend (BE101)" all join the BE101 class.
   - Letters must be all capitals or all small, so "Week 10 notes" isn't mistaken for a code.
   - This only changes how the library matches classes. Your own class names and ids don't change.
2. **Same lesson by title.** If the topics don't match ("Week 1 · Lesson 2" vs "Unit 1 · Lesson 2"),
   the lesson title decides. Titles come from the course itself.
   - A title only counts when it's used once on both sides, so repeated titles like "Review" or
     "Project" never pull different lessons together.
   - Topic still comes first: everything that matched before matches the same way.

## Where it applies
- Building the library (the website).
- Combining the website library with share files you loaded.
- "Add to my notes": a lesson you already have under another topic isn't added twice.
- Compare: a classmate's version lands on your row for that lesson, not a new row.

## Checked
- Your real library comes out exactly the same: 17 classes, 484 lessons, same keys, nothing merged.
- 15 new tests (291 in all). Breaking either fix on purpose makes tests fail.
- Browser tests: Library 14/14, Compare 31/31, Share 26/26.

## Files
- `js/core/classes.js`: `looseCourseCode`
- `js/core/library.js`: `lessonTitleKey`, `titleCounts`, `findSameLesson`; used by `buildLibrary`,
  `combineLibraryClasses`, `libraryNotesToAdd`
- `js/core/compare.js`: `sameCourse`, `compareRows`
- `tests/library.test.js`: the "match:" tests
