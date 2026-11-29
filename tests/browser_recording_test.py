# Notes Vault: Recording mode (sticky notes hidden while you record your screen), in a real browser.
#   python tests/browser_recording_test.py      (needs Python + Playwright)
from playwright.sync_api import sync_playwright
import glob, pathlib
ROOT = pathlib.Path(__file__).resolve().parent.parent
URL = (ROOT / 'index.html').as_uri()
FILES = sorted(glob.glob(str(ROOT / 'examples' / '*.json')))
results = []
def ok(name, cond, detail=""):
    results.append(bool(cond)); print(("PASS " if cond else "FAIL ") + name + (f"  ({detail})" if detail else ""))
def wait(pg): pg.wait_for_timeout(400)
SECRET = "zebracode pass-for-testing-only"
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={"width": 1100, "height": 900})
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(URL); wait(pg)
    for f in FILES: pg.set_input_files('#import-file', f); pg.wait_for_timeout(250)
    pg.reload(); wait(pg)
    ok("Recording is off at first", pg.get_attribute('#recording-toggle', 'aria-pressed') == "false" and not pg.locator('#recording-badge').is_visible())
    # a sticky with a study line and a login line
    pg.fill('#search', '"Hashing passwords"'); wait(pg)
    card = pg.locator('.note.open').first
    card.locator('button:has-text("Sticky note")').click()
    card.locator('.sticky-input').fill(f"Remember the {SECRET} rule for hashing\nUser A: player@example.com / not-a-real-pass")
    card.locator('button:has-text("Save sticky")').click(); wait(pg)
    ok("with Recording off the sticky shows", SECRET in card.locator('.sticky-text').inner_text())
    # turn it on with the button
    pg.click('#recording-toggle'); wait(pg)
    card = pg.locator('.note').first
    ok("the button shows it's on", pg.get_attribute('#recording-toggle', 'aria-pressed') == "true")
    ok("the badge is on screen", pg.locator('#recording-badge').is_visible())
    shown = pg.evaluate("document.body.innerText")
    ok("no sticky text is visible anywhere on the page", SECRET not in shown and "player@example.com" not in shown)
    pg.fill('#search', 'zebracode'); wait(pg)
    ok("search can't find words that are only in a sticky", pg.locator('.note').count() == 0)
    pg.fill('#search', '"Hashing passwords"'); wait(pg)
    card = pg.locator('.note.open').first
    ok("the sticky box says it's hidden", "hidden (Recording mode)" in pg.evaluate("el => getComputedStyle(el, '::before').content", card.locator('.sticky').element_handle()))
    ok("the Sticky note button is hidden", not card.locator('.sticky-btn').is_visible())
    pg.evaluate("() => openQuiz(App.notes, 'All')"); wait(pg)
    ok("the quiz has no sticky cards", pg.evaluate("Quiz.all.every(c => c.section !== 'MY STICKY NOTE')"))
    pg.keyboard.press("Escape"); wait(pg)
    # it's remembered
    pg.reload(); wait(pg)
    ok("it stays on after a reload", pg.evaluate("App.recording") is True and pg.locator('#recording-badge').is_visible())
    ok("still nothing visible after the reload", SECRET not in pg.evaluate("document.body.innerText"))
    # Alt+R turns it off
    pg.keyboard.press("Alt+r"); wait(pg)
    ok("Alt+R turns it off", pg.evaluate("App.recording") is False and not pg.locator('#recording-badge').is_visible())
    pg.fill('#search', 'zebracode'); wait(pg)
    ok("off again: search finds the sticky", pg.locator('.note').count() >= 1)
    pg.evaluate("() => openQuiz(App.notes, 'All')"); wait(pg)
    sticky_cards = pg.evaluate("Quiz.all.filter(c => c.section === 'MY STICKY NOTE').map(c => c.source)")
    ok("off again: the study line can be a card", any("zebracode" in s for s in sticky_cards), sticky_cards)
    ok("the login line never becomes a card", not any("example.com" in s for s in sticky_cards), sticky_cards)
    pg.keyboard.press("Escape"); wait(pg)
    # the badge's own button
    pg.click('#recording-toggle'); wait(pg)
    pg.click('#recording-off'); wait(pg)
    ok("the badge's Turn off button works", pg.evaluate("App.recording") is False)
    ok("no page errors", not errs, errs[:2])
    b.close()
print(f"\n{sum(results)} of {len(results)} passed")
