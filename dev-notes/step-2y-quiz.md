# Step 2Y: Quiz: flash cards from your own notes

## Why it works
- **Retrieval practice:** pulling an answer out of memory makes it stick far better than rereading.
- **Spaced repetition:** each card comes back just before you'd forget it, so time goes where it's needed.
- **Interleaving:** a round mixes lessons, like a real test does.
- **Generation:** typing your answer first makes you commit before you see it.

## How to use it
1. In the sidebar, open a class and click **🧠 Quiz** (the whole class), or on a Week page click **🧠 Quiz** (that week).
   The button shows how many cards are due.
2. Read the card. Say or type your answer.
3. Stuck? **💡 Hint** (H) shows the answer's shape ("p······· (8 letters)"); **Another hint** shows its first half.
   Then **Show answer** (Space, or Enter in the box).
4. Be honest: **✗ Missed it** (1) or **✓ Knew it** (2). Missed cards come back at the end of the round.
5. At the end: your score, and the cards worth another look.

## Where cards come from (never invented)
Your sticky notes, and the KEY POINTS, CORRECTION, IN PLAIN WORDS and KEY IDEAS parts of refined notes.
Course welcome lessons are skipped. Up to 10 text cards and 5 code cards per lesson.
- "A → B", "A: B", "A = B" lines: front A, back B.
- A code line with a comment on it (`db.session.add(team)  # stage the new team`):
  "What does this line do?", or "What does this print?" for print and console.log lines.
- Other lines: fill in the blank. The hidden word is chosen in this order: code
  (`table_info(user)`), an acronym (JWT), a number (409), a word from the lesson title, then the longest word.

## The schedule (Leitner boxes)
Knew it: the card moves up a box and comes back in 1, 3, 7, 14, then 30 days.
Missed it: back to box 1, tomorrow. Knew it with a hint: stays in its box and comes back tomorrow, so you
also get it once without help (a hint helps you learn, but doesn't prove you know it yet). A round is the due cards first, then up to 10 new ones, 20 at most.
A card counts as "learned" from box 3 (you knew it 3 times in a row, days apart).

## Safety
Your boxes are saved in this browser and in your backups. Loading a backup adds its boxes
(yours win). They are never shared.

## Files
- `js/core/quiz.js`: cards, the schedule, rounds (tested in `tests/run.js`)
- `js/ui/quiz.js`: the quiz window and its keys

## Your own flash cards
On any open note, **🃏 Flash cards** lets you write cards: a front (a question or a term) and a
back (the answer, in your own words). Add, edit or remove them there. Your cards always join the
quiz (marked "your card"), even past the 6-per-lesson limit. They're saved with your notes and
backups, and never shared.

## Flip cards
In the quiz window, **Flip cards** shows every card for that class or week, front first. Click or
press Space to flip, ← → to move, **Shuffle** to mix them. Nothing is scored: it's for looking
over. Use **Quiz** when you want the spacing to work for you.

## How many cards
Across all 17 classes in the vault (558 lessons): **5,233 cards** (2,703 fill-in-the-blank,
1,820 question-and-answer pairs, 710 code cards), plus any you write yourself.
A round has the due cards plus up to 10 new ones, so the pile never buries you: press
**Next round** for more.

## Struggle cards first, and only cards that matter
- **Struggle cards:** written from real mistakes in your lessons (yours or the tutor's), each with a
  hint and a "Why it matters" line. They live in the class file (`struggles` on each note) and come
  first in every round. BE106 has 48. Loading a newer class file updates them.
- **Order of new cards:** struggles, then your own cards and stickies, then CORRECTION lines, then
  code, then key points, then the rest.
- **Cards you keep missing:** missed twice or more = flagged, shown first when due, and the card says
  how many times.
- **👎 Bad card:** hides a dumb or wrong card for good (the note itself doesn't change).
- **Quality rules** (from SuperMemo's "20 rules of formulating knowledge": one specific fact per card,
  enough context, no long lists): blanks never hide an everyday word or cut a word in half, fronts
  must be specific, long list answers and lines about your own project are dropped, and the same
  line in two lessons makes one card. Every card names the real lesson it came from.
- **Hints are cues:** a struggle card's own hint; for one word, what kind it is and its first letter;
  for longer answers, the key words. Hint 2 shows the first third of the answer.
