# Notes Vault: the note layout (core/layout.js + ui/codebox.js), in a real browser.
#   python tests/browser_layout_test.py      (needs Python + Playwright)
# A refined note with a MATH BREAKDOWN: headings become headings, each numbered piece becomes a box
# with its rule, a math panel of steps, an amber "Your slip" and a blue "Remember". Code boxes still work,
# search still highlights words inside the boxes, and the Original tab still shows the exact text.
from playwright.sync_api import sync_playwright
import json, pathlib, tempfile
ROOT = pathlib.Path(__file__).resolve().parent.parent
URL = (ROOT / 'index.html').as_uri()
results = []
def ok(name, cond, detail=""):
    results.append(bool(cond)); print(("PASS " if cond else "FAIL ") + name + (f"  ({detail})" if detail else ""))

REFINED = "\n".join([
    "IN PLAIN WORDS", "Multiply the tops, multiply the bottoms.", "",
    "KEY IDEAS", "1. A fraction is a division.", "",
    "MATH BREAKDOWN (each piece, step by step)",
    "1. Fraction × fraction",
    "   Rule: tops × tops, bottoms × bottoms.",
    "   Example: 1/3 × 1/6",
    "   Step 1: top 1 × 1 = 1",
    "   Step 2: bottom 3 × 6 = 18",
    "   Answer: 1/18",
    "   Your slip: 1/9 (you added the bottoms)",
    "   You got: 1/8 and 2/9",
    "   Remember: times means the bottoms get multiplied too.", "",
    "2. Normalize: divide by the sum",
    "   [3, 1] → total 4 → 0.75 and 0.25", "",
    "CODE", "```python", "print(1 / 18)", "```", "",
    "KEY POINTS", "- Bottoms are multiplied, never added.",
])
note = {"id": "layout-1", "className": "MATH200: Fractions", "topic": "Unit 1 · Lesson 1", "title": "Multiplying fractions",
        "order": 1, "date": "2026-12-01", "dateEnd": "2026-12-08", "link": None, "addedOn": "2026-12-01T00:00:00Z",
        "text": "my lesson notes about fractions\nThat means\n1\n/\n4\n=\n3\n/\n12\n1/4=3/12", "refined": REFINED}
tmp = pathlib.Path(tempfile.mkdtemp()) / "layout.json"
tmp.write_text(json.dumps({"app": "notes-vault", "version": 1, "notes": [note]}))

with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={"width": 1100, "height": 1000})
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(URL); pg.wait_for_timeout(400)
    pg.set_input_files('#import-file', str(tmp)); pg.wait_for_timeout(500)
    pg.reload(); pg.wait_for_timeout(600)
    n = pg.locator('.note').first
    if 'open' not in (n.get_attribute('class') or ''): n.locator('.note-head').first.click(); pg.wait_for_timeout(300)
    ok("section names are headings", n.locator('.note-heading').all_inner_texts() == ["IN PLAIN WORDS", "KEY IDEAS", "MATH BREAKDOWN (each piece, step by step)", "CODE", "KEY POINTS"],
       n.locator('.note-heading').all_inner_texts())
    ok("each breakdown piece is a box", n.locator('.note-item').count() == 2)
    first = n.locator('.note-item').first
    ok("the box has its number, title and rule", first.locator('.item-num').inner_text() == "1" and first.locator('.item-title').inner_text() == "Fraction × fraction"
       and "bottoms × bottoms" in first.locator('.item-rule').inner_text())
    ok("the steps sit in one math panel, labeled", first.locator('.item-math').count() == 1
       and first.locator('.math-label').all_inner_texts() == ["Example", "Step 1", "Step 2", "Answer"], first.locator('.math-label').all_inner_texts())
    ok("the slip, the tag and the tip are drawn", "1/9" in first.locator('.item-slip').inner_text() and "1/8" in first.locator('.item-got').inner_text()
       and "multiplied" in first.locator('.item-tip').inner_text())
    second = n.locator('.note-item').nth(1)
    ok("a title with a colon splits into title and rule", second.locator('.item-title').inner_text() == "Normalize" and "divide by the sum" in second.locator('.item-rule').inner_text())
    ok("an unlabeled math line still goes in the panel", second.locator('.math-row').count() == 1)
    ok("numbered lines outside a breakdown stay plain", "1. A fraction is a division." in n.locator('.note-plain').all_inner_texts()[1])
    ok("code boxes still work", n.locator('.code-box code').inner_text() == "print(1 / 18)")
    pg.fill('#search', 'bottoms'); pg.wait_for_timeout(500)
    n = pg.locator('.note').first
    if 'open' not in (n.get_attribute('class') or ''): n.locator('.note-head').first.click(); pg.wait_for_timeout(300)
    ok("search highlights words inside the boxes", n.locator('.note-item mark').count() >= 2, n.locator('.note-item mark').count())
    n.locator('.tab', has_text="Original").click(); pg.wait_for_timeout(200)
    ok("the Original tab shows the exact text, no boxes", n.locator('.note-item').count() == 0 and "my lesson notes about fractions" in n.locator('.note-text').inner_text())
    shown = n.locator('.note-text').inner_text()
    ok("math pasted twice shows once", shown.count("1/4=3/12") == 1 and "\n/\n" not in shown, shown)
    saved = pg.evaluate("App.notes[0].text")
    ok("the note's own text still has every pasted line", saved == note["text"], saved)
    ok("no page errors", not errs, errs)
    b.close()

print(f"\n{sum(results)} passed, {len(results) - sum(results)} failed")
raise SystemExit(0 if all(results) else 1)
