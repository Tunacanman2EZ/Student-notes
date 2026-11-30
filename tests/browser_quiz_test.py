# Notes Vault step 2Y: the quiz (flash cards), in a real browser.
#   python tests/browser_quiz_test.py      (needs Python + Playwright)
from playwright.sync_api import sync_playwright
import glob, gzip, pathlib
ROOT = pathlib.Path(__file__).resolve().parent.parent
URL = (ROOT / 'index.html').as_uri()
FILES = sorted(glob.glob(str(ROOT / 'examples' / '*.json')))
results = []
def ok(name, cond, detail=""):
    results.append(bool(cond)); print(("PASS " if cond else "FAIL ") + name + (f"  ({detail})" if detail else ""))
def wait(pg, ms=350): pg.wait_for_timeout(ms)
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={"width": 1100, "height": 900})
    pg.add_init_script("delete window.showSaveFilePicker")   # backups download in this test
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(URL); wait(pg)
    for f in FILES: pg.set_input_files('#import-file', f); wait(pg, 250)
    pg.reload(); wait(pg)
    pg.locator('#sidebar-tree summary').first.click(); wait(pg)
    quiz = pg.locator('#sidebar-tree button:has-text("Quiz")').first
    ok("each class has a Quiz button", quiz.is_visible())
    quiz.click(); wait(pg)
    dlg = pg.locator('#quiz-dialog')
    ok("the quiz opens over the page", dlg.is_visible())
    ok("it says how many cards there are", "new" in pg.inner_text('#quiz-stats'), pg.inner_text('#quiz-stats'))
    total = int(pg.inner_text('.quiz-where').split(" of ")[1].split()[0])
    first_stats = pg.inner_text('#quiz-stats')
    ok("a round has cards", total >= 1, total)
    ok("the answer starts hidden", pg.locator('.quiz-back').count() == 0)
    pg.keyboard.press('h'); wait(pg)
    ok("H shows hint 1", pg.locator('.quiz-hint').count() == 1 and pg.inner_text('.quiz-hint').startswith("Hint 1:"))
    pg.click('.quiz-hint-btn'); wait(pg)
    ok("Another hint shows hint 2, then no more hint button", pg.locator('.quiz-hint').count() == 2 and pg.locator('.quiz-hint-btn').count() == 0)
    pg.fill('#quiz-typed', 'my guess'); pg.press('#quiz-typed', 'Enter'); wait(pg)
    ok("Enter in the answer box shows the answer", pg.locator('.quiz-back').count() == 1)
    ok("your typed answer gets a note", pg.locator('.quiz-verdict').count() == 1)
    pg.keyboard.press('1'); wait(pg)
    ok("1 = missed it: the missed card is added to the end of the round", pg.inner_text('.quiz-where').startswith(f"Card 2 of {total + 1}"), pg.inner_text('.quiz-where'))
    for _ in range(total + 3):
        if pg.locator('.quiz-where').count() == 0: break
        pg.keyboard.press(' '); wait(pg, 150)
        pg.keyboard.press('2'); wait(pg, 200)
    ok("the round ends with a score", "known the first time" in pg.inner_text('#quiz-body'), pg.inner_text('#quiz-body')[:80])
    ok("hints are counted apart from first-time answers", "with a hint" not in pg.inner_text('#quiz-body'))
    ok("missed cards are listed to look at again", pg.locator('#quiz-body li').count() == 1)
    pg.screenshot(path='/tmp/quiz_done.png')
    stats = pg.inner_text('#quiz-stats')
    pg.reload(); wait(pg)
    pg.locator('#sidebar-tree summary').first.click(); wait(pg)
    pg.locator('#sidebar-tree button:has-text("Quiz")').first.click(); wait(pg)
    fresh = lambda t: int(t.split(" · ")[2].split()[0])
    ok("progress is saved: after a reload, the cards you did aren't new any more", fresh(pg.inner_text('#quiz-stats')) == fresh(first_stats) - total, pg.inner_text('#quiz-stats'))
    pg.keyboard.press('Escape'); wait(pg)
    ok("Esc closes it", not dlg.is_visible())
    with pg.expect_download() as d: pg.click('#banner-backup')
    ok("backups carry your quiz boxes", '"quiz": {' in gzip.open(d.value.path()).read().decode())
    ok("no page errors", not errs, errs[:2])
    b.close()
print(f"\n{sum(results)} of {len(results)} passed")
