# Notes Vault step 2X: sticky notes, in a real browser.
#   python tests/browser_sticky_test.py      (needs Python + Playwright)
from playwright.sync_api import sync_playwright
import glob, pathlib
ROOT = pathlib.Path(__file__).resolve().parent.parent
URL = (ROOT / 'index.html').as_uri()
FILES = sorted(glob.glob(str(ROOT / 'examples' / '*.json')))
results = []
def ok(name, cond, detail=""):
    results.append(bool(cond)); print(("PASS " if cond else "FAIL ") + name + (f"  ({detail})" if detail else ""))
def wait(pg): pg.wait_for_timeout(400)
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={"width": 1100, "height": 900})
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(URL); wait(pg)
    for f in FILES: pg.set_input_files('#import-file', f); pg.wait_for_timeout(250)
    pg.reload(); wait(pg)
    pg.fill('#search', '"Hashing passwords"'); wait(pg)
    card = pg.locator('.note.open').first
    ok("no sticky box until you add one", not card.locator('.sticky').is_visible())
    card.locator('button:has-text("Sticky note")').click()
    ok("the button opens a sticky editor", card.locator('.sticky-input').is_visible())
    card.locator('.sticky-input').fill("Ask in class: why pbkdf2 and not bcrypt?\nSecond line")
    card.locator('button:has-text("Save sticky")').click(); wait(pg)
    ok("the sticky shows in yellow", "why pbkdf2" in card.locator('.sticky-text').inner_text())
    ok("the closed card shows its first line", "📝 Ask in class: why pbkdf2" in card.locator('.sticky-preview').inner_text())
    pg.reload(); wait(pg)
    pg.fill('#search', 'bcrypt'); wait(pg)
    ok("it's saved and search finds it", pg.locator('.note').count() >= 1 and "why pbkdf2" in pg.inner_text('.note >> nth=0'))
    pg.fill('#search', '"Hashing passwords"'); wait(pg)
    card = pg.locator('.note.open').first
    card.locator('.sticky button:has-text("Edit")').click()
    card.locator('button:has-text("Remove sticky")').click(); wait(pg)
    ok("Remove takes it away", not card.locator('.sticky').is_visible() and card.locator('.sticky-preview').count() == 0)
    pg.reload(); wait(pg)
    pg.fill('#search', 'bcrypt'); wait(pg)
    ok("and it stays gone after a reload", pg.locator('.note').count() == 0)
    pg.fill('#search', '"Hashing passwords"'); wait(pg)
    card = pg.locator('.note.open').first
    card.locator('button:has-text("Sticky note")').click()
    card.locator('.sticky-input').fill("Remember: hashing is one-way.")
    card.locator('.sticky-input').press("Control+Enter"); wait(pg)
    ok("Ctrl+Enter saves", "one-way" in card.locator('.sticky-text').inner_text())
    pg.screenshot(path='/tmp/sticky.png')
    ok("no page errors", not errs, errs[:2])
    b.close()
print(f"\n{sum(results)} of {len(results)} passed")
