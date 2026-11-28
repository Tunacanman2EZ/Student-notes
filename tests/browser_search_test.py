# Notes Vault Search 2, in a real browser: typos, word forms, the section tag, jumping to the match.
#   python tests/browser_search_test.py      (needs Python + Playwright, like the other browser tests)
from playwright.sync_api import sync_playwright
import glob, pathlib
ROOT = pathlib.Path(__file__).resolve().parent.parent
URL = (ROOT / 'index.html').as_uri()
FILES = sorted(glob.glob(str(ROOT / 'examples' / '*.json')))
results = []
def ok(name, cond, detail=""):
    results.append(bool(cond)); print(("PASS " if cond else "FAIL ") + name + (f"  ({detail})" if detail else ""))
def wait(pg): pg.wait_for_timeout(350)
def titles(pg): return pg.locator('.note-title').all_inner_texts()
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={"width": 1100, "height": 700})
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(URL); wait(pg)
    for f in FILES: pg.set_input_files('#import-file', f); pg.wait_for_timeout(250)
    pg.reload(); wait(pg)

    pg.fill('#search', 'statsu'); wait(pg)
    ok("a one-letter slip still finds the note", titles(pg)[:1] == ["Routes and status codes"], titles(pg))
    ok("the real word is highlighted, not the typo", 'status' in [m.lower() for m in pg.locator('.note-head mark').all_inner_texts()])

    pg.fill('#search', 'why does the status code matter'); wait(pg)
    ok("a whole question works", titles(pg)[:1] == ["Routes and status codes"], titles(pg))
    ok("the section that matched is named", pg.locator('.snippet-section').first.inner_text() == "In plain words")

    pg.fill('#search', 'requests'); wait(pg)
    marks = [m.lower() for m in pg.locator('.note-head mark').all_inner_texts()]
    ok("other forms of the word light up too", 'request' in marks, marks)

    pg.fill('#search', 'zzqqxx'); wait(pg)
    ok("nonsense still finds nothing", pg.locator('.note').count() == 0)

    # open a result by clicking: the first highlight scrolls into view
    pg.fill('#search', 'notes'); wait(pg)
    pg.locator('.note .note-head').first.click(); wait(pg)
    in_view = pg.evaluate("""() => { const m = document.querySelector('.note.open .note-text mark');
        if (!m) return false; const r = m.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }""")
    ok("opening a result jumps to the highlight", in_view)

    ok("no page errors", not errs, errs)
    b.close()
print(f"\n{sum(results)} of {len(results)} passed")
