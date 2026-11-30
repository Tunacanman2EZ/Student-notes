# Notes Vault: picking a deck in the quiz (all, struggle cards, ones you keep missing), in a real browser.
#   python tests/browser_decks_test.py      (needs Python + Playwright)
from playwright.sync_api import sync_playwright
import glob, pathlib
ROOT = pathlib.Path(__file__).resolve().parent.parent
URL = (ROOT / 'index.html').as_uri()
FILES = sorted(glob.glob(str(ROOT / 'examples' / '*.json')))
results = []
def ok(name, cond, detail=""):
    results.append(bool(cond)); print(("PASS " if cond else "FAIL ") + name + (f"  ({detail})" if detail else ""))
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={"width": 1100, "height": 900})
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(URL); pg.wait_for_timeout(400)
    for f in FILES: pg.set_input_files('#import-file', f); pg.wait_for_timeout(250)
    # give two lessons 3 struggle cards between them, then save
    pg.evaluate("""async () => {
      const ns = App.notes.filter(n => n.className.startsWith("DEMO101")).slice(0, 2);
      ns[0].struggles = [{ id: "s1", type: "struggle", front: "Which status for a duplicate email?", back: "409", answer: "short" },
                         { id: "s2", type: "struggle", front: "Write the method that changes one field.", back: "PATCH", answer: "code" }];
      ns[1].struggles = [{ id: "s1", type: "struggle", front: "Does /health prove the database works?", back: "No" }];
      await saveData({ notes: App.notes }); }""")
    pg.reload(); pg.wait_for_timeout(700)
    demo = "() => openQuiz(App.notes.filter(n => n.className.startsWith('DEMO101')), 'DEMO101')"
    pg.evaluate(demo); pg.wait_for_timeout(200)
    btns = pg.locator('#quiz-picker button').all_inner_texts()
    ok("the picker offers All and Struggle cards", len(btns) == 2 and btns[1] == "⚡ Struggle cards (3)", btns)
    ok("All is picked at first", pg.locator('#quiz-picker button[aria-pressed=true]').inner_text().startswith("All cards"))
    pg.click('#quiz-picker button:has-text("Struggle")'); pg.wait_for_timeout(150)
    ok("the round is only struggle cards", pg.evaluate("Quiz.round.length === 3 && Quiz.round.every(c => c.struggle)"))
    ok("it says you can practice any time", pg.inner_text('#quiz-stats').startswith("Practice any time"))
    lines = []
    for _ in range(3):
        lines.append(pg.inner_text('#quiz-body .muted') if pg.locator('#quiz-body .muted').count() else pg.evaluate("document.querySelector('.quiz-question').nextElementSibling.textContent"))
        pg.click('button:has-text("Show answer")'); pg.wait_for_timeout(60); pg.click('button:has-text("Knew it")'); pg.wait_for_timeout(60)
    ok("each card says what form the answer takes", "Common mistake · Write the command or code." in lines and "Common mistake · Give a short answer." in lines, lines)
    ok("a card with no answer type keeps the plain wording", "Common mistake · Answer the question." in lines, lines)
    ok("the old informal label is gone", not any("real struggle" in l for l in lines), lines)
    pg.click('button:has-text("Another round")'); pg.wait_for_timeout(150)
    pg.click('#mode-flip'); pg.wait_for_timeout(100)
    ok("Flip cards use the same deck", "Card 1 of 3" in pg.inner_text('.quiz-where') and "your card" not in pg.inner_text('.quiz-where'))
    pg.click('#mode-quiz'); pg.wait_for_timeout(100)
    for _ in range(3):
        pg.click('button:has-text("Show answer")'); pg.wait_for_timeout(60); pg.click('button:has-text("Knew it")'); pg.wait_for_timeout(60)
    ok("after the round you can go again", pg.locator('button:has-text("Another round")').is_visible())
    pg.keyboard.press("Escape"); pg.reload(); pg.wait_for_timeout(600)
    pg.evaluate(demo); pg.wait_for_timeout(150)
    ok("the pick is remembered", pg.evaluate("Quiz.deck") == "struggle")
    pg.evaluate("() => { const c = Quiz.all.find(x => !x.struggle); App.quiz[c.id] = { box: 0, due: '2000-01-01', misses: 2 }; openQuiz(Quiz.notes, 'DEMO101'); }")
    pg.wait_for_timeout(150)
    pg.click('#quiz-picker button:has-text("keep missing")'); pg.wait_for_timeout(150)
    ok("'Ones I keep missing' has the missed card", pg.evaluate("Quiz.round.length") == 1)
    pg.click('#quiz-picker button:has-text("All cards")'); pg.wait_for_timeout(150)
    ok("All brings the normal round back", pg.evaluate("Quiz.deck") == "all" and not pg.inner_text('#quiz-stats').startswith("Practice"))
    pg.evaluate("() => openQuiz(App.notes.filter(n => n.className.startsWith('Study')), 'Study')"); pg.wait_for_timeout(150)
    ok("a class with nothing to pick hides the picker", not pg.locator('#quiz-picker').is_visible())
    # a flipped card with a long reason and a long example line: nothing runs off the dialog
    long_why = "A 403 confirms the resource exists, which lets a client discover valid ids by probing. Returning 404 for both cases reveals nothing."
    long_ex = "team = Team.query.filter_by(id=team_id, user_id=g.user_id).first()\nif team is None:                       # missing or owned by someone else\n    return 404"
    pg.evaluate("""([why, ex]) => { const n = App.notes.find(n => n.className.startsWith("DEMO101"));
      n.struggles = [{ id: "w1", type: "struggle", front: "Another user's team: which status?", back: "404 Not Found", why, example: ex, answer: "short" }];
      openQuiz([n], 'DEMO101'); }""", [long_why, long_ex]); pg.wait_for_timeout(150)
    pg.click('#mode-flip'); pg.wait_for_timeout(100)
    pg.click('.flip-card'); pg.wait_for_timeout(100)
    ok("the reason sits in its own box below the card", pg.locator('#quiz-body > .quiz-why').count() == 1 and pg.locator('.flip-card .quiz-why').count() == 0)
    ok("the example sits below the card too", pg.locator('#quiz-body > .quiz-example').count() == 1 and pg.locator('.flip-card .quiz-example').count() == 0)
    ok("the reason wraps inside the dialog", pg.evaluate("(() => { const d = document.getElementById('quiz-dialog'); return d.scrollWidth <= d.clientWidth + 1; })()"))
    ok("example code keeps its lines (a long one scrolls)", pg.evaluate("(() => { const pre = document.querySelector('.quiz-example pre'); return getComputedStyle(pre).whiteSpace === 'pre' && pre.getClientRects().length === 1 && pre.offsetHeight < 90; })()"))
    pg.screenshot(path='/tmp/flip_fixed.png')
    pg.click('#mode-quiz'); pg.wait_for_timeout(100)
    ok("no page errors", not errs, errs[:2])
    b.close()
print(f"\n{sum(results)} of {len(results)} passed")
