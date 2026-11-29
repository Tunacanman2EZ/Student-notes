# Notes Vault: the Add notes steps (paste → check, with warnings → save → ✨ make them nice), in a real browser.
#   python tests/browser_add_test.py      (needs Python + Playwright)
from playwright.sync_api import sync_playwright
import pathlib
ROOT = pathlib.Path(__file__).resolve().parent.parent
URL = (ROOT / 'index.html').as_uri()
results = []
def ok(name, cond, detail=""):
    results.append(bool(cond)); print(("PASS " if cond else "FAIL ") + name + (f"  ({detail})" if detail else ""))
def wait(pg, ms=300): pg.wait_for_timeout(ms)

lessons = []
for i in range(1, 11):
    body = f"Notes about topic {i}."
    if i == 2: body += "\nYOU: why does this fail?"
    if i == 3: body += '\nlogin with password = "hunter22"'
    lessons.append(f"Lesson {i}: Topic {i}\n{body}")
PASTE = "\n\n".join(lessons)

with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={"width": 1100, "height": 1000})
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(URL); wait(pg)
    pg.click('[data-panel="add-panel"]')
    ok("no Facebook in the box", "Facebook" not in (pg.get_attribute('#note-text', 'placeholder') or ""))
    ok("it says what to paste and what not to", "end-of-lesson notes" in pg.inner_text('.add-what') and "lesson chat" in pg.inner_text('.add-what'))
    ok("step 1 is lit", pg.inner_text('.add-steps li.on').startswith("Paste") or "Paste" in pg.inner_text('.add-steps li.on'))
    pg.fill('#note-text', PASTE); pg.fill('#note-class', "BE998: Flow test")
    pg.click('#check-btn'); wait(pg)
    ok("the preview finds 10 lessons", "Found 10 notes" in pg.inner_text('#preview-title'))
    ok("step 2 is lit", "Check" in pg.inner_text('.add-steps li.on'))
    warn = pg.inner_text('#preview-warn')
    ok("the summary counts 2 problem notes", warn.startswith("⚠ 2 of 10"), warn)
    items = pg.locator('#preview-list li').all_inner_texts()
    ok("the chat lesson is flagged", "lesson chat" in items[1], items[1])
    ok("the password lesson is flagged", "Sticky note" in items[2], items[2])
    ok("clean lessons aren't", "⚠" not in items[0])
    pg.click('#save-all-btn'); wait(pg)
    ok("after saving, step 3 shows", pg.locator('#add-next').is_visible() and "Make it nice" in pg.inner_text('.add-steps li.on'))
    btns = pg.locator('#add-next-buttons button').all_inner_texts()
    ok("10 lessons make 2 buttons of up to 8", btns == ["✨ Lessons 1–8", "✨ Lessons 9–10"], btns)
    pg.click('#add-next-buttons button >> nth=1'); wait(pg)
    prompt = pg.input_value('#refine-prompt')
    ok("the second button sends lessons 9 and 10", "Notes about topic 9." in prompt and "Notes about topic 10." in prompt and "topic 8." not in prompt)
    pg.fill('#refine-answer', "===== LESSON 1 =====\nIN PLAIN WORDS\nNine.\n\nKEY POINTS\n- 9\n\n===== LESSON 2 =====\nIN PLAIN WORDS\nTen.\n\nKEY POINTS\n- 10")
    pg.click('#refine-save'); wait(pg); pg.click('#refine-close'); wait(pg)
    ok("that button turns into ✓ Done", pg.locator('#add-next-buttons button >> nth=1').inner_text() == "✓ Done")
    ok("the first is still there to do", pg.locator('#add-next-buttons button >> nth=0').inner_text() == "✨ Lessons 1–8")
    pg.locator('#add-panel').screenshot(path='/tmp/add_flow.png')
    ok("no page errors", not errs, errs[:2])
    b.close()
print(f"\n{sum(results)} of {len(results)} passed")
