# Step 2Z: Suggest a fix (shared lessons)

## Why
A mistake in a shared lesson gets copied by everyone who adds that class. A fix that
comes back to the person who shared it gets fixed once, for everybody.

## How to use it
1. In the **Library**, click **Read** on a class and open a lesson.
2. Under each student's version there is a small **Suggest a fix** link.
3. It opens a new GitHub issue in a new tab, already filled in:
   - the title: `Fix: <class> · <lesson>`
   - the class, the lesson, who shared it, and the lesson's id
   - two blanks: **What's wrong:** and **What it should say:**
4. Fill in the blanks and press **Submit** on GitHub. Nothing is sent before that.

## Safety
GitHub issues are public. The issue text ends with a reminder: don't paste text from the
course's lessons, or anything personal (names, emails, logins). Same rule as shared notes.
The link only fills in a form. It sends nothing by itself, and it needs a GitHub account to submit.

## The lesson id
`lib-<class key>-<lesson>`, the same id **Add to my notes** gives the note. So a fix
request names the same lesson everywhere (one function, `libraryLessonId`, makes both).

## Tests
- `tests/library.test.js`: the address, the title, the body, the reminder, a lesson with no
  title, and a loop over every lesson in the real library (`contributions/`): each link is
  filled in right and under 8,000 characters (GitHub refuses very long addresses).
- `tests/browser_library_test.py`: the link is on the page, opens in a new tab, and is filled in.

## Files
- `js/core/library.js`: `libraryLessonId`, `suggestFixUrl`
- `js/ui/library.js`: the link under each version
- `style.css`: `.library-fix`
