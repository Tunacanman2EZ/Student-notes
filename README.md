# Notes Vault

A free study app for students: keep your end-of-lesson notes, find anything fast, and study week by week.
Your notes stay in your own browser.
Built by Tunacan (idea, design, testing). Code written with Claude as an AI pair programmer.

**Your notes stay on your computer.** Nothing is uploaded unless you choose to share. The app runs in your
browser, and your notes are saved in your browser's own database.

## Use it
New here? Click **❓ Help** at the top, or take the 1-minute tour. **🔒 Privacy** says exactly what is and isn't shared.

Open the app's page (or download this repo and double-click `index.html`), then:
1. **Library**: start with notes other students shared. Read any lesson, or click **Add to my notes**
   to copy a whole class into your app. (If you already have the class, only the lessons you're missing come in.)
   Spot a mistake in a shared lesson? Click **Suggest a fix** under it: it opens a GitHub issue already filled in
   with the class, the lesson and who shared it. Nothing is sent until you press Submit there.
2. **＋ Add notes**: paste a whole class. It's split into one note per lesson automatically.
   Or use **Backup → Load a file** to load a notes file.
   Rough notes? Open one and click **✨ Make it nice**: copy the ready-made instruction into any AI, paste
   its answer back, and the note gets a tidy Refined version (your original never changes). A Week page does
   every lesson that week at once.
   Math is laid out step by step: in a **MATH BREAKDOWN** section, each numbered piece gets its own box,
   with its rule, a panel of worked steps (`Example:`, `Step 1:`, `Answer:`), your slip in amber and a tip in blue.
   Want to try it first? Load the files in `examples/`, a small made-up course.
3. **Search** at the top (press **/**), or pick a class from the dropdown. Typos and plurals still find
   close matches. **Ask a question** ("why do I get a 405?") and the best lines from your notes show above
   the results, each with its lesson. Every line is copied from a note, never made up.
   Open a note to see **See also**: the 3 most related lessons, from any class.
   Click **📝 Sticky note** to add your own words to any lesson. Stickies are never shared.
4. **🧠 Quiz** (in the sidebar, or on a Week page): flash cards made from your own notes. Cards you
   know come back days later; cards you miss come back tomorrow. Stuck? Ask for a hint. Write your own cards
   with **🃏 Flash cards** on any note, and look through them all with **Flip cards**. Never shared.
5. **Study a week:** in the sidebar, open a class and click a week. Each lesson shows its short summary,
   and you tick it off when you've studied it.
6. **Open a lesson:** a note with a link shows a button. **Open lesson** goes to the lesson on your school's site,
   **▶ Watch** opens a video, and **Open link** opens anything else.
7. **Back up** whenever the amber dot shows. Your notes only live in your browser.
8. **Share** notes with other students: open **Share**, pick a class, tick lessons, download the share file,
   and upload it to [`contributions/`](contributions/) (GitHub makes a pull request for you).
9. **Compare** with classmates: open a class and click **⇄ Compare**. See lessons classmates have that you don't,
   and any lesson side by side with a classmate's version, with **What's new to you** (only the lines you don't have).
   It uses the shared library on the website, or a share file a classmate sends you.

## Your notes, your rules
- Your original words are never changed. Cleaned-up ("refined") versions sit beside them.
- **Never shared:** pasted lessons (a lesson belongs to your school), reviews, finals, quizzes, exams,
  and notes you lock. Share only your end-of-lesson notes and notes you wrote yourself.
- Emails and phone numbers are replaced with [hidden] before anything is shared.
- Notes you add from the Library keep the name of who shared them, and are never shared again as yours.
- Your profile has a random id. Your real name and email are never needed.

## How it's built
Plain HTML, CSS and JavaScript, with no server and no installs, in 3 layers:
- `js/data/`: the only place notes are saved (IndexedDB, with checked data migrations)
- `js/core/`: logic with no screen code (splitting, dates, search, classes, study mode, backups, sharing rules, note layout, tidying pasted math)
- `js/ui/`: the screen
- `tools/check-contributions.js` + `.github/workflows/check-contributions.yml`: the safety check on every shared file
- `tools/build-library.js` + `.github/workflows/pages.yml`: publishes the app and builds the library (class → lesson → versions)

`dev-notes/` explains every step in plain words.

## Tests
- `node tests/run.js`: the logic checks
- `python tests/browser_*_test.py`: real-browser checks (needs `pip install playwright` and `playwright install chromium`)

The tests use the made-up course in `examples/`.
