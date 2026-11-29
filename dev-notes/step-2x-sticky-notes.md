# Step 2X: Sticky notes

## What it does
Open a note and click **📝 Sticky note**. Write in your own words: a reminder, a question for
class, what finally made it click. **Save sticky** (or Ctrl+Enter) keeps it.

- It shows in yellow at the top of the open note, with the date you wrote it.
- The closed card shows its first line, so you spot it while scrolling.
- **Search** finds words in stickies (they count more than lesson text, less than the title).
- **Ask my notes** shows your sticky first when it answers the question: your own words beat the lesson's.
- **Edit** or **Remove sticky** any time.

## Safety
- Stickies are saved with your notes and go in your backups.
- Loading a class file never removes a sticky. Loading a backup brings its stickies back.
- Stickies are **never shared**: a share file only carries the lesson notes (tested).

## Files
- `js/ui/sticky.js`: the yellow box, the editor and the card preview
- `js/core/search.js`, `js/core/ask.js`, `js/core/merge.js`: stickies in search, Ask and backups
