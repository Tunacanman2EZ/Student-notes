# Notes Vault step 2V: "Ask my notes", in a real browser.
#   python tests/browser_ask_test.py      (needs Python + Playwright)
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
    pg.fill('#search', 'hashing'); wait(pg)
    ok("a plain search shows no answer box", not pg.locator('#ask-box').is_visible())
    pg.fill('#search', 'what is the difference between 401 and 403?'); wait(pg)
    ok("a question shows the answer box", pg.locator('#ask-box').is_visible())
    lines = pg.locator('.ask-line')
    ok("it has answer lines", lines.count() >= 1, lines.count())
    ok("the first line comes from the 401 vs 403 lesson", "401 vs 403" in pg.inner_text('.ask-foot button >> nth=0'))
    pg.locator('.ask-foot button >> nth=0').click(); wait(pg)
    ok("clicking the lesson opens that note", pg.locator('.note.open').count() >= 1)
    ok("no scoreboard button before marking", not pg.locator('#scoreboard-download').is_visible())
    pg.locator('.ask-foot button:has-text("This answers it") >> nth=0').click(); wait(pg)
    ok("marking it shows the scoreboard button", pg.locator('#scoreboard-download').is_visible() and "(1)" in pg.inner_text('#scoreboard-download'))
    ok("each result card can be marked too", pg.locator('.ask-card-bar').count() == pg.locator('.note').count())
    with pg.expect_download() as d: pg.click('#scoreboard-download')
    saved = open(d.value.path()).read()
    ok("the download holds the question", "difference between 401 and 403" in saved, saved[:80])
    pg.screenshot(path='/tmp/ask.png')
    pg.fill('#search', ''); wait(pg)
    ok("clearing the search hides the box", not pg.locator('#ask-box').is_visible())
    ok("no page errors", not errs, errs[:2])
    b.close()
print(f"\n{sum(results)} of {len(results)} passed")
