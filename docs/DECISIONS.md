# Notes Vault: why we built it this way

Every big choice in this app, and every real problem we fixed, written down with the **why**.
Code shows *what* the app does. This file remembers *why*, so anyone (including future me)
can understand a choice before changing it.

**How to add an entry:** copy the template, give it the next number, and add it in the same
pull request as the code it explains. If a later decision replaces an old one, don't delete the
old one: mark it "Replaced by D-0xx", so the history stays.

```
## D-0xx: <the decision in a few words>
**Date:** YYYY-MM-DD · **Status:** In use | Replaced by D-0yy
**Problem:** what was wrong or missing
**Options:** what we could have done
**Chose:** what we did
**Why:** the reasons, including what we gave up
**Checked:** how we know it works (tests, numbers)
```

The second half of this file, **Problems fixed**, is a log of bugs: what we saw, the real cause,
and the fix.

---

# Decisions

## D-001: A plain web page with no server
**Date:** 2026-11 · **Status:** In use
**Problem:** Students need somewhere to keep and search their notes, for free.
**Options:** a website with a server and accounts, a desktop app, or a plain web page.
**Chose:** a plain web page (HTML, CSS and JavaScript). Open `index.html`, or the GitHub Pages
link. No framework, no server, no account.
**Why:** It costs nothing to run, notes never leave your computer, and there's nothing to install.
A beginner can read all of it. We gave up syncing between devices: backup files do that job instead.
**Checked:** It runs by double-clicking the file, and on GitHub Pages on a phone.

## D-002: Your words are never changed
**Date:** 2026-11 · **Status:** In use
**Problem:** Cleaned-up notes are handy, but cleaning can lose or bend what you actually wrote.
**Options:** replace the original with the clean version, or keep both.
**Chose:** every note keeps `text` (exactly what you pasted, never edited) and `refined`
(the cleaned-up version) side by side, with Refined and Original tabs.
**Why:** The original is the evidence. If the refined version is ever wrong, the truth is still there.
Pasted text is shown with `textContent`, so code in a note can never change the page.
**Checked:** The splitter's test puts the pieces back together and checks they match the paste
letter for letter.

## D-003: Three layers: data, logic, screen
**Date:** 2026-11 (Step 2A) · **Status:** In use
**Problem:** One 520-line `app.js` did everything, so every change risked breaking something else.
**Options:** keep one file, use a framework, or split it by job.
**Chose:** `js/data/` (the only code that saves or loads), `js/core/` (logic, no screen code),
`js/ui/` (drawing and buttons). It's the same idea as routes → services → data in BE105.
**Why:** A bug in dates is in `dates.js`. Logic can be tested without a browser. When storage
had to change (D-004), only one file changed.
**Checked:** The old and new app loaded the same 565 notes and showed exactly the same page.

## D-004: IndexedDB instead of localStorage
**Date:** 2026-11 (Step 2B) · **Status:** In use
**Problem:** localStorage holds about 5 MB. 25 classes already used 3.4 MB. A test at about
14 MB failed with `QuotaExceededError` ("storage full").
**Options:** squeeze the notes smaller, store them online, or use the browser's real database.
**Chose:** IndexedDB. All notes are saved as one record, in one all-or-nothing transaction.
**Why:** It holds hundreds of MB and still lives only in your browser. All-or-nothing means a
failed save can never leave you with half your notes. If IndexedDB is missing, the app falls back
to localStorage, so nothing breaks.
**Checked:** A browser test moves notes over, reloads, and checks every note survived.

## D-005: Remind people to back up
**Date:** 2026-11 (Step 2G) · **Status:** In use
**Problem:** Notes live in one browser. Clear its data and they're gone. A backup only helps if
people actually make one.
**Chose:** a banner when you've never backed up, or when the last backup is a week old and things
have changed, plus a small dot on the Backup button.
**Why:** It's quiet when you're safe, and loud only when you'd really lose something. The
"changed" date is saved in the same transaction as the change, so it can't get out of step.
**Checked:** Each row of the reminder table is a test.

## D-006: Sharing works like a pull request
**Date:** 2026-11 (Step 2I) · **Status:** In use
**Problem:** Classmates want to share notes, but school rules and privacy have to be protected.
**Options:** a server that accepts uploads, or GitHub pull requests.
**Chose:** the app makes a share file, you upload it to `contributions/` on GitHub, a check runs,
and the owner merges it.
**Why:** It needs no server, every share is reviewed, and there's a public history. The **same
rules code** (`js/core/share.js`) runs in the app *and* on GitHub, so a hand-edited file can't
sneak anything in. We gave up instant sharing: it waits for a merge.
**Checked:** Share tests, and the GitHub check on every pull request.

## D-007: Lesson material is never shared
**Date:** 2026-11 (Steps 2M, 2S) · **Status:** In use
**Problem:** The lessons belong to the school. Only end-of-lesson notes and notes you wrote
yourself may be shared.
**Chose:** reviews, finals, quizzes, exams and lesson chats are always blocked. A lesson chat is
spotted by its title, by "YOU:" lines, or by the tutor's opening lines ("Welcome to your next
lesson…"). No setting turns this off. Notes that came from the Library can't be re-shared as yours.
**Why:** It's the school's rule, and a mistake can't be undone once it's public. So the check has
to be strict, in both places.
**Checked:** On the real 556-note backup, 61 notes were blocked as lesson chats and 6 as reviews,
and none of the 489 shareable notes contains a tutor opening.

## D-008: The Library only adds what you're missing
**Date:** 2026-11 (Step 2T) · **Status:** In use
**Problem:** A new visitor had no notes, so Compare had nothing to compare.
**Chose:** a Library page. "Add to my notes" copies a class in. If you already have the class, it
only adds lessons you have no notes for.
**Why:** Your own notes must never be doubled or replaced by someone else's.
**Checked:** With all 556 notes loaded, "Add lessons I'm missing" for BE104 added nothing.

## D-009: Link buttons read the real web address
**Date:** 2026-11 (Step 2R) · **Status:** In use
**Problem:** Every link said "▶ Watch", but most were lesson pages.
**Chose:** the button text comes from the link's real host name: "Open lesson", "▶ Watch" or
"Open link".
**Why:** Reading the real host means a look-alike address such as `notmaestro.org.evil.com`
isn't trusted as Maestro.
**Checked:** 6 link tests. 170 "Open lesson" and 19 "▶ Watch" buttons in the real notes.

## D-010: Search 2: questions, word forms, typos and sections
**Date:** 2026-11-28 · **Status:** In use
**Problem:** The old search needed **every** word to appear. "curl doesnt work in powershell"
found nothing, "migartion" found nothing, "migrate" didn't find "migration", and "test" matched
inside "latest".
**Options:**
- keep "every word must match"
- BM25 keyword ranking (the classic search formula)
- AI "meaning" search (embeddings)
- both together
**Chose:** BM25 first, with:
- words cut to their root (migrate, migration, migrated → "migrat")
- little words (the, how, why) skipped in a question
- one-letter typos forgiven in words of 5+ letters
- a word's start finding longer words, counted at half
- 1–2 word searches still need every word; longer questions need 60% of them
- each result naming the section that matched (KEY IDEAS, CORRECTION…), with the note opening there

Meaning search is left for later, *if* the scoreboard shows it's needed.
**Why:**
- BM25 is free, runs in the browser, and is easy to explain.
- Rare words like "405" count much more than common ones.
- Measuring first tells us whether AI search is worth its size (about 23 MB) and complexity.
- We gave up some recall: "my token died" still won't find "TOKEN_EXPIRED". That's what meaning search would add.

**Checked:** a scoreboard (`tools/search_eval.js`) with 20 real questions on 558 real notes:

| | right note first | right note in top 5 | MRR (1.0 = perfect) |
|---|---|---|---|
| old search | 15 of 20 | 17 of 20 | 0.79 |
| Search 2 | 16 of 20 | **20 of 20** | **0.88** |

A search takes about 25 ms once the notes are counted. Counting all the notes takes about 1.5 s,
so the app does it quietly after the page loads. Also checked: 174 logic tests and 9 browser
tests (a new `browser_search_test.py`), all passing.
**Honest limit:** the 20 questions were written by the person who built the search. Questions
written by someone else (3C) will be the fairer test.

---

# Problems fixed

| # | What we saw | The real cause | The fix |
|---|---|---|---|
| P-01 | Saving would soon fail ("storage full") | localStorage holds about 5 MB, and notes were at 3.4 MB | Move to IndexedDB (D-004) |
| P-02 | Card titles never lit up when searching | The highlighter skipped every button, and titles are buttons | Skip only real buttons like Copy |
| P-03 | A search test "failed" | The test's word ("douse") was also in a refined note, so the app was right | Pick a word that only appears in the original |
| P-04 | The "Open lesson" button was too tall | The CSS class `lesson` was already used by the Week page | Rename it to `is-lesson` (D-009) |
| P-05 | "Add to my notes" doubled your own notes | The Library added every lesson, even ones you had | Only add lessons you're missing (D-008) |
| P-06 | GitHub's share check failed on an app update | The check treats any change in `contributions/` as a share, and a share may only hold share files | Put the `contributions/README.md` change in its own pull request |
| P-07 | Search 2 broke every page in the browser ("HEADING has already been declared") | Plain `<script>` files share one set of names, and `split.js` already had a `HEADING` | Give the search's names unique prefixes (`SECTION_HEADING`, `searchCache`…). Caught by the browser tests before anyone saw it |
| P-08 | After Search 2, the "plain words" browser test found nothing | The test was searching for the section label IN PLAIN WORDS, which Search 2 ignores on purpose | Test with a real word ("review") |
| P-09 | Search 2's first result showed a snippet from the long lesson chat, not the refined notes | The whole original holds every word somewhere, so it always won | The original counts half when picking which section to show |
| P-10 | Search 2 first took 220 ms a search | Every search re-counted how many notes each word appears in | Count once, remember it, and re-count only when notes change |
