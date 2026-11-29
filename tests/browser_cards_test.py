# Notes Vault step 3A: your own flash cards and flip-through, in a real browser.
#   python tests/browser_cards_test.py      (needs Python + Playwright)
from playwright.sync_api import sync_playwright
import glob, pathlib
ROOT = pathlib.Path(__file__).resolve().parent.parent
URL = (ROOT / 'index.html').as_uri()
FILES = sorted(glob.glob(str(ROOT / 'examples' / '*.json')))
results = []
def ok(name, cond, detail=""):
    results.append(bool(cond)); print(("PASS " if cond else "FAIL ") + name + (f"  ({detail})" if detail else ""))
def wait(pg, ms=350): pg.wait_for_timeout(ms)
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={"width": 1100, "height": 900})
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(URL); wait(pg)
    for f in FILES: pg.set_input_files('#import-file', f); wait(pg, 250)
    pg.reload(); wait(pg)
    pg.fill('#search', '"Hashing passwords"'); wait(pg)
    card = pg.locator('.note.open').first
    card.locator('button:has-text("Flash cards")').click(); wait(pg)
    ok("Flash cards opens the card box", card.locator('.cards-box').is_visible())
    card.locator('.card-form textarea').first.fill("Why hash, not encrypt?")
    card.locator('.card-form textarea').nth(1).fill("A hash can't be turned back into the password.")
    card.locator('button:has-text("Add card")').click(); wait(pg)
    ok("the card is listed", card.locator('.card-row').count() == 1 and "Why hash" in card.locator('.card-front').inner_text())
    card.locator('.card-form textarea').first.fill("only a front")
    card.locator('button:has-text("Add card")').click(); wait(pg)
    ok("a card needs both sides", card.locator('.card-row').count() == 1 and "front and a back" in card.locator('.cards-box').inner_text())
    card.locator('.card-row button:has-text("Edit")').click(); wait(pg)
    card.locator('.card-form textarea').nth(1).fill("Hashing is one-way: you can only check a guess.")
    card.locator('button:has-text("Save card")').click(); wait(pg)
    ok("Edit changes it", "one-way" in card.locator('.card-back').inner_text())
    pg.reload(); wait(pg)
    pg.fill('#search', '"Hashing passwords"'); wait(pg)
    ok("it's saved (the button shows the count after a reload)", pg.locator('.note.open button:has-text("Flash cards (1)")').count() == 1)
    pg.fill('#search', ''); wait(pg)
    pg.locator('#sidebar-tree summary').first.click(); wait(pg)
    pg.locator('#sidebar-tree button:has-text("Quiz")').first.click(); wait(pg)
    pg.click('#mode-flip'); wait(pg)
    ok("Flip cards mode shows a card and counts yours", pg.locator('.flip-card').count() == 1 and "1 written by you" in pg.inner_text('#quiz-stats'), pg.inner_text('#quiz-stats'))
    front = pg.inner_text('.flip-card')
    pg.keyboard.press(' '); wait(pg)
    ok("Space flips it", pg.inner_text('.flip-card') != front and pg.locator('.flip-card.flipped').count() == 1)
    pg.keyboard.press('ArrowRight'); wait(pg)
    ok("→ moves to the next card, front side up", pg.inner_text('.quiz-where').startswith("Card 2 of") and pg.locator('.flip-card.flipped').count() == 0)
    seen = False
    for _ in range(400):
        if "your card" in pg.inner_text('.quiz-where'): seen = True; break
        pg.keyboard.press('ArrowRight'); wait(pg, 40)
    ok("your own card is in the deck", seen)
    pg.screenshot(path='/tmp/flip.png')
    pg.click('#mode-quiz'); wait(pg)
    ok("back to Quiz mode", pg.locator('.flip-card').count() == 0 and pg.locator('.quiz-front').count() >= 1)
    pg.keyboard.press('Escape'); wait(pg)
    pg.fill('#search', '"Hashing passwords"'); wait(pg)
    c = pg.locator('.note.open').first
    c.locator('button:has-text("Flash cards")').click(); wait(pg)
    c.locator('.card-row button:has-text("Remove")').click(); wait(pg)
    ok("Remove deletes it", c.locator('.card-row').count() == 0)
    ok("no page errors", not errs, errs[:2])
    b.close()
print(f"\n{sum(results)} of {len(results)} passed")
