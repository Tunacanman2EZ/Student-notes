# Step 2U: Search 2 (smarter, faster)

## What changed
- **Small words are skipped.** "how do i hash passwords" searches for "hash passwords".
- **Close matches.** When there are fewer than 5 exact results, notes with close forms are
  added under them: plurals and -ing/-ed forms ("passwords" finds "password"), and one-letter
  typos ("migartion" finds "migration"). The count line says how many are close matches.
- **Most words.** A question with 3 or more real words may miss one of them in a close match.
- **Better ranking.** A rare word counts more than a common one. Title and topic still count most.
- **Faster.** Each note is read once and remembered. Words are looked up in a word list
  instead of reading every note again on each key press.
- Highlights show the word that was really found (the fixed typo, not your typo).

## Scoreboard (run in the private notes vault: 558 notes, 20 questions)
| | Right note in top 3 | In top 10 | Time for all 20, typing again |
|---|---|---|---|
| Old search | 17 | 17 | 486 ms |
| Search 2 | 19 | 20 | 57 ms |

The old search found nothing for "curl doesnt work in powershell" and "migartion".
Honest limit: these 20 questions were written before Search 2, but it was tuned while
watching them. New questions are the real test: add them to the file as you find misses.

## Why exact results always come first
A close match is a guess. Your exact words are never pushed down by a guess.
