# Step 3A: Search 2

**Why:** Search needed every word you typed, so a question or a typo found nothing.
The full reasoning is in `docs/DECISIONS.md`, D-010.

## What you see
- Type a whole question: "why did my migration drop the user table". The notes with most of your
  words come first.
- Any form of a word works: migrate, migration, migrated.
- One wrong letter is forgiven: "migartion" finds "migration".
- Each result shows a small tag with the part of the note that matched: "Correction", "Key points",
  "Code"… Click it, and the note opens scrolled to the highlight in that part.
- Highlights show the real words that matched (search "migrate" and "migrations" lights up too),
  and only whole words ("id" no longer lights up the middle of "valid").
- Quotes still mean "exactly this": `"status code"`. The class dropdown still narrows it.

## How it works (js/core/search.js)
1. **Words → roots.** `stemWord` cuts endings with simple rules. The same rules run on your notes
   and your search, so both sides always meet.
2. **Little words are skipped** (the, how, why, did…) when there are real words to look for.
3. **Typos:** a word of 5+ letters that isn't in any note is matched to words one slip away
   (one letter added, missing, changed, or two swapped). Those count 0.8.
4. **Word starts:** "auth" also finds "authorization", counted 0.5.
5. **BM25** gives each word a score:
   - rare words count more (how many notes have it)
   - more matches count more, but each extra one adds less
   - long notes don't win just for being long
   - a match in the title counts 8×, the topic 4×, the class name 2×, the note 1×
6. **How many words must match:** 1–2 words → all of them. 3 or more → 60%. Notes with more of
   your words get a bonus.
7. **Sections:** refined notes are split at their capital headings (KEY IDEAS, CORRECTION…). The
   section holding most of your (rare) words is the one the snippet and the jump use. The whole
   original counts half here, because a long chat holds every word somewhere.
8. **Speed:** each note is counted once and remembered. The app counts them all quietly
   after loading (about 1.5 s for 558 notes), and then a search takes about 25 ms.

## The scoreboard (tools/search_eval.js)
`node tools/search_eval.js <folder of notes> <questions.json>` runs every question with the old
search (`tools/search_v1.js`, kept only for this) and the new one, and prints where the right
note landed. On your 558 notes with 20 questions:
- old: right note first 15/20, in the top 5 17/20
- new: right note first 16/20, in the top 5 **20/20**

Your question list lives with your private notes (`evals/search-questions.json` in notes-vault),
because it names your lessons.

## Checked
- `node tests/run.js`: 174 passed (11 new search tests).
- New `tests/browser_search_test.py`: 8 checks (typo, question, section tag, word forms, nonsense,
  jump to highlight, no page errors).
- All 8 other browser tests pass. `browser_ui_test.py` now searches "review" instead of
  "plain words" (that was only ever matching the IN PLAIN WORDS label).
- With the real 558 notes in the browser: no page errors, and both screenshots look right.

## Files
- `js/core/search.js` (rewritten), `js/ui/list.js` (section tag, jump, warm-up),
  `js/ui/highlight.js` (whole words), `style.css` (the tag)
- New: `tools/search_eval.js`, `tools/search_v1.js`, `tests/browser_search_test.py`,
  `docs/DECISIONS.md`
