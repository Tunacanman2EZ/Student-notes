# Notes Vault step 2W: "See also" under an open note, in a real browser.
#   python tests/browser_related_test.py      (needs Python + Playwright)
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
    pg.fill('#search', '"Tokens and 401 vs 403"'); wait(pg)
    card = pg.locator('.note.open').first
    ok("an open note has a See also list", card.locator('.see-also').count() == 1)
    links = card.locator('.see-also-link')
    ok("it lists 1 to 3 notes", 1 <= links.count() <= 3, links.count())
    ok("each shows the words that connect them", all(t.strip() for t in card.locator('.see-also-why').all_inner_texts()))
    first = links.first.inner_text().split("\n")[0]
    links.first.click(); wait(pg)
    ok("clicking one opens that note", pg.locator('.note.open').count() >= 1 and first.split(" › ")[1] in pg.inner_text('.note.open .note-title >> nth=0'), first)
    ok("a closed note has no See also yet (built when opened)", pg.locator('.note:not(.open) .see-also').count() == 0)
    pg.screenshot(path='/tmp/related.png')
    ok("no page errors", not errs, errs[:2])
    b.close()
print(f"\n{sum(results)} of {len(results)} passed")
