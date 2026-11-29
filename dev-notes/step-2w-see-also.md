# Step 2W: See also (related notes)

## What it does
Open any note: under it, "See also" lists the 3 notes most like it, with the words they share
(like "jwt · payload · exp") so you can see why. Click one to open it. Other classes get a
small push, because those are the links you wouldn't find yourself.

## How it works (no AI, no server)
1. Each note gets a fingerprint: how often each word appears. The title counts three times.
2. Rare words count more. A word in only one note, or in half of all notes, is ignored.
3. Two fingerprints are compared (cosine similarity: how much they point the same way).
4. Worked out the first time you open a note, then remembered.

## Scoreboard
Checked in the private notes vault: 16 pairs we know should connect,
written before tuning. First run: **14 of 16** had the right lesson in the top 3, 201 ms for all 558
notes the first time.

The two misses: "Read by ID" and "Create and list endpoints" (BE106) link to each other and to
other Studio Cost Raid notes, because project words (team, raid_score) fill both. They're
still related, just not the BE102 lessons we expected.

## Honest limits
It matches words, not meaning. Two notes that say the same thing in different words won't link.
A note's See also doesn't update after you edit it until you reload the page.

## Files
- `js/core/related.js`: the fingerprints and the matching (tested in `tests/run.js`)
- `js/ui/related.js`: the See also list
