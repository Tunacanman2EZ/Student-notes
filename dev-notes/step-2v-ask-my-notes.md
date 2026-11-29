# Step 2V: Ask my notes

## What it does
Type a question in the search box ("why did my migration drop the user table?"). A box above
the results shows up to 3 lines from your notes that answer it, each with the lesson it came
from. Click the lesson to open that note.

- **It never writes an answer.** Every line is copied word for word from a note, so nothing
  can be made up. (An AI that writes answers in its own words is a later step.)
- Lines from a CORRECTION part rank higher, then KEY POINTS, then IN PLAIN WORDS, because those
  were checked. Correction lines have a green edge.
- A line must have at least 2 of your words (or all of them, if you typed one word).
- A question is 3+ words that end in "?" or start with how, why, what, when, where, which, who,
  can, does, do, is, are, should, could, would or will.

## The scoreboard grows as you use it
- "✓ This answers it" on a line, or "✓ This note answers my question" on a result card, saves
  the question and that note in this browser.
- "Scoreboard (N) ⬇" downloads them as search-questions.json, the same shape as
  `evals/search-questions.json`. Add them there, then run `node tools/search_eval.js` to see
  whether search finds the right note. Every real question makes the scoreboard more honest.

## Honest limits
Search matches words, not meaning. "how do I stop users seeing other people's rows" misses a
note that says "owner check", because no words match. Marking the right note on those misses
is how we find out how often it happens.

## Files
- `js/core/ask.js`: picks the lines (tested in `tests/run.js`)
- `js/ui/ask.js`: draws the box and the buttons
