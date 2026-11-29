# Notes Vault: Help, Privacy, the welcome tour and ✨ Make it nice, in a real browser.
#   python tests/browser_help_test.py      (needs Python + Playwright)
from playwright.sync_api import sync_playwright
import pathlib
ROOT = pathlib.Path(__file__).resolve().parent.parent
URL = (ROOT / 'index.html').as_uri()
results = []
def ok(name, cond, detail=""):
    results.append(bool(cond)); print(("PASS " if cond else "FAIL ") + name + (f"  ({detail})" if detail else ""))
def wait(pg, ms=400): pg.wait_for_timeout(ms)

PASTE = """Lesson 1: Status codes
200 means ok. 404 means the thing is missing. ask me at bob@school.edu

Lesson 2: Methods
GET reads data. POST makes new data."""

GOOD = """Sure! Here are your notes.

## In plain words:
A server answers every request with a number that says how it went.

**KEY POINTS**
- 200 means it worked.
- 404 means not found. Questions: bob@school.edu"""

with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={"width": 1200, "height": 900})
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(URL); wait(pg)

    # ---- first visit: the welcome and the tour ----
    ok("first visit shows the welcome", pg.locator('#welcome-banner').is_visible())
    pg.click('#welcome-tour'); wait(pg, 200)
    ok("the tour starts at step 1", pg.inner_text('#tour-step') == "Step 1 of 6" and pg.locator('#tour-bubble').is_visible())
    ok("it points at Add notes", pg.locator('[data-panel="add-panel"]').evaluate("e => e.classList.contains('tour-spot')"))
    ok("the welcome goes away", not pg.locator('#welcome-banner').is_visible())
    for _ in range(5): pg.click('#tour-next'); wait(pg, 80)
    ok("the last step is Backup", "Step 6 of 6" in pg.inner_text('#tour-step') and pg.inner_text('#tour-next') == "Done ✓")
    pg.click('#tour-back'); wait(pg, 80)
    ok("Back goes back", "Step 5 of 6" in pg.inner_text('#tour-step'))
    pg.keyboard.press("Escape"); wait(pg, 80)
    ok("Esc ends the tour and removes the ring", not pg.locator('#tour-bubble').is_visible() and pg.locator('.tour-spot').count() == 0)
    pg.reload(); wait(pg)
    ok("the welcome doesn't come back", not pg.locator('#welcome-banner').is_visible())

    # ---- Help and Privacy ----
    pg.click('#help-open'); wait(pg, 150)
    ok("Help opens", pg.locator('#help-dialog').is_visible() and "Level 1" in pg.inner_text('#help-dialog'))
    pg.click('#help-privacy'); wait(pg, 150)
    ok("its Privacy link opens Privacy", pg.locator('#privacy-dialog').is_visible() and not pg.locator('#help-dialog').is_visible())
    ok("Privacy has the delete video", pg.locator('#privacy-dialog video').get_attribute('src') == "media/how-to-delete-data.mp4")
    ok("the video file is there", (ROOT / 'media' / 'how-to-delete-data.mp4').exists())
    pg.locator('#privacy-dialog .dialog-close').click(); wait(pg, 100)
    ok("✕ closes it", not pg.locator('#privacy-dialog').is_visible())
    pg.click('#help-open'); pg.click('#help-tour'); wait(pg, 200)
    ok("Help can replay the tour", pg.locator('#tour-bubble').is_visible() and not pg.locator('#help-dialog').is_visible())
    pg.click('#tour-end'); wait(pg, 80)

    # ---- ✨ Make it nice on one note ----
    pg.click('[data-panel="add-panel"]')
    pg.fill('#note-text', PASTE); pg.fill('#note-class', "BE999: Test class")
    pg.click('#check-btn'); wait(pg, 200); pg.click('#save-all-btn'); wait(pg)
    pg.fill('#search', '"Status codes"'); wait(pg)
    card = pg.locator('.note.open').first
    ok("a rough note has the button", card.locator('.refine-btn').is_visible())
    card.locator('.refine-btn').click(); wait(pg, 150)
    prompt = pg.input_value('#refine-prompt')
    ok("the instruction holds the note", "404 means the thing is missing" in prompt and "IN PLAIN WORDS" in prompt)
    pg.fill('#refine-answer', "Here you go: 200 ok"); pg.click('#refine-save'); wait(pg, 200)
    ok("a bad answer is refused", "no \"IN PLAIN WORDS\"" in pg.inner_text('#refine-message'))
    pg.fill('#refine-answer', GOOD); pg.click('#refine-save'); wait(pg)
    msg = pg.inner_text('#refine-message')
    ok("a good answer saves", msg.startswith("Saved.") and "1 email" in msg, msg)
    pg.click('#refine-close'); wait(pg, 150)
    pg.reload(); wait(pg)
    pg.fill('#search', '"Status codes"'); wait(pg)
    card = pg.locator('.note.open').first
    card.locator(".tab:has-text(\"Refined\")").click(); wait(pg, 100)
    body = card.locator(".note-text").inner_text()
    ok("the note now shows the refined version", body.startswith("IN PLAIN WORDS") and "[hidden]" in body and "Sure!" not in body)
    ok("the button is gone", card.locator('.refine-btn').count() == 0)
    ok("the original is kept", card.locator('.tab:has-text("Original")').count() == 1)

    # ---- on a Week page: several lessons at once ----
    pg.fill('#search', ''); wait(pg)
    pg.evaluate("() => { const n = App.notes.find(x => x.title === 'Status codes'); n.refined = ''; }")
    pg.locator('.side-class:has-text("BE999") .side-name').first.click(); wait(pg, 200)
    pg.locator('.side-class:has-text("BE999") .side-week:not(.side-quiz):not(.side-compare)').first.click(); wait(pg)
    wk = pg.locator('#week-view .refine-btn')
    ok("the Week page has the button", wk.is_visible())
    wk.click(); wait(pg, 150)
    prompt = pg.input_value('#refine-prompt')
    ok("the week's instruction numbers each lesson", "===== LESSON 1:" in prompt and "===== LESSON 2:" in prompt)
    pg.fill('#refine-answer', "===== LESSON 2 =====\nIN PLAIN WORDS\nGET reads, POST makes.\n\nKEY POINTS\n- POST makes new data.")
    pg.click('#refine-save'); wait(pg)
    msg = pg.inner_text('#refine-message')
    ok("a missing lesson is reported, the rest saved", "Saved 1 of 2" in msg and "Lesson 1 is missing" in msg, msg)

    pg.screenshot(path='/tmp/help_test.png')
    ok("no page errors", not errs, errs[:2])
    b.close()
print(f"\n{sum(results)} of {len(results)} passed")
