# Notes Vault: saving backups to ONE file (Chrome/Edge), compressed backups, and the
# "a lot changed" reminder, in a real browser. The file picker is replaced by a stand-in
# that records what would be written, because a test can't click a real system dialog.
#   python tests/browser_backupfile_test.py      (needs Python + Playwright)
from playwright.sync_api import sync_playwright
import os, sys, glob, json, pathlib, tempfile
ROOT = pathlib.Path(__file__).resolve().parent.parent
URL = (ROOT / 'index.html').as_uri()
FILES = sorted(glob.glob(str(ROOT / 'examples' / '*.json')))
ALL = [n for f in FILES for n in json.load(open(f))['notes']]
results = []
# WebKit reports its own refusal to fetch library/index.json from a file:// page as a page error,
# even though the app catches it (on the real https site the fetch works). Not an app error.
IGNORED = lambda m: "access control checks" in m and "library/" in m
BROWSER = os.environ.get("NV_BROWSER", "chromium")   # chromium, firefox or webkit (the engine Safari uses)
def ok(name, cond, detail=""):
    results.append(bool(cond)); print(("PASS " if cond else "FAIL ") + name + (f"  ({detail})" if detail else ""))
def settle(pg, ms=450): pg.wait_for_timeout(ms)
FAKE_PICKER = """() => {
  window.__picks = 0; window.__writes = 0; window.__last = null; window.__h = null; window.__cancel = false;
  const handle = { name: "notes-vault-backup.json.gz",
    queryPermission: async () => "granted", requestPermission: async () => "granted",
    createWritable: async () => ({ write: async b => { window.__last = b; }, close: async () => { window.__writes++; } }) };
  window.showSaveFilePicker = async () => {
    window.__picks++;
    if (window.__cancel) { window.__cancel = false; throw new DOMException("closed", "AbortError"); }
    return handle; };
  saveBackupHandle = async h => { window.__h = h; return true; };   // a stand-in handle can't go in the database
  loadBackupHandle = async () => window.__h;
}"""
NEW_CLASS = {"app": "notes-vault", "version": 1, "notes": [
    {"className": "ZZ300: Imported Class", "topic": f"Week 1 · Lesson {i}", "title": f"Lesson {i}",
     "text": f"Lesson {i} notes about topic number {i}.", "date": "2026-11-20"} for i in range(1, 13)]}
with sync_playwright() as p:
    b = getattr(p, BROWSER).launch(); ctx = b.new_context(accept_downloads=True, viewport={"width": 1200, "height": 900}); pg = ctx.new_page()
    errs = []; pg.on('pageerror', lambda e: None if IGNORED(str(e)) else errs.append(str(e)))
    downloads = []; pg.on('download', lambda d: downloads.append(d))
    pg.goto(URL); settle(pg)
    for f in FILES: pg.set_input_files('#import-file', f); pg.wait_for_timeout(200)
    pg.evaluate(FAKE_PICKER); settle(pg, 200)
    ok("never backed up: the banner shows", pg.locator('#backup-banner').is_visible())
    pg.click('#banner-backup'); settle(pg, 700)
    ok("the first save asks where to put the file", pg.evaluate("window.__picks") == 1)
    ok("…and writes it, with no download", pg.evaluate("window.__writes") == 1 and not downloads, f"{len(downloads)} downloads")
    ok("the banner is gone", not pg.locator('#backup-banner').is_visible())
    pg.click('[data-panel=backup-panel]'); settle(pg, 200)
    ok("the panel says which file it saves to", "notes-vault-backup.json.gz" in pg.inner_text('#backup-file'), pg.inner_text('#backup-file'))
    ok("the message names the file", "Saved" in pg.inner_text('#backup-message') and "notes-vault-backup.json.gz" in pg.inner_text('#backup-message'))
    n = pg.evaluate("""() => new Response(window.__last.stream().pipeThrough(new DecompressionStream("gzip"))).text().then(t => JSON.parse(t).notes.length)""")
    ok("the saved file is compressed and holds every note", n == len(ALL), f"{n} notes")
    pg.click('#export-btn'); settle(pg, 700)
    ok("the second save replaces the same file without asking again", pg.evaluate("window.__picks") == 1 and pg.evaluate("window.__writes") == 2)
    # a whole class imported right after a backup
    path = pathlib.Path(tempfile.gettempdir()) / 'nv-new-class.json'; path.write_text(json.dumps(NEW_CLASS))
    pg.set_input_files('#import-file', str(path)); settle(pg, 700)
    ok("a class imported after a backup brings the big reminder back", pg.locator('#backup-banner').is_visible()
       and "added 12 lessons" in pg.inner_text('#banner-text'), pg.inner_text('#banner-text'))
    # cancel the picker from the banner: nothing is saved, and the warning must NOT clear
    counts = "[Store.notesAtBackup, Store.savesSinceBackup, Store.lastBackupOn]"
    before = pg.evaluate(counts)
    pg.evaluate("window.__h = null; window.__cancel = true"); pg.click('#banner-backup'); settle(pg, 600)
    ok("cancelling the picker keeps the warning", pg.locator('#backup-banner').is_visible() and "added 12 lessons" in pg.inner_text('#banner-text'))
    ok("…and the change counts and last backup date are untouched", pg.evaluate(counts) == before, f"{before} -> {pg.evaluate(counts)}")
    ok("…and nothing was written", pg.evaluate("window.__writes") == 2)
    pg.evaluate("window.__h = { name: 'notes-vault-backup.json.gz', queryPermission: async () => 'granted', requestPermission: async () => 'granted', createWritable: async () => ({ write: async b => { window.__last = b; }, close: async () => { window.__writes++; } }) }")
    pg.click('#banner-backup'); settle(pg, 700)
    ok("saving again clears it", not pg.locator('#backup-banner').is_visible() and pg.evaluate("window.__writes") == 3)
    picks = pg.evaluate("window.__picks")
    pg.click('#backup-choose'); settle(pg, 700)
    ok("'Use a different file' asks again", pg.evaluate("window.__picks") == picks + 1)
    pg.evaluate("window.__cancel = true"); pg.click('#backup-choose'); settle(pg, 500)
    ok("closing the picker saves nothing and says so", "No file picked" in pg.inner_text('#backup-message') and pg.evaluate("window.__writes") == 4)
    # restore the compressed file into a brand-new browser
    gz = pathlib.Path(tempfile.gettempdir()) / 'nv-backup.json.gz'
    data = pg.evaluate("""() => window.__last.arrayBuffer().then(b => Array.from(new Uint8Array(b)))""")
    gz.write_bytes(bytes(data))
    ctx2 = b.new_context(); pg2 = ctx2.new_page(); pg2.goto(URL); settle(pg2)
    pg2.set_input_files('#import-file', str(gz)); settle(pg2, 1500)
    ok("a compressed backup loads in a fresh browser", pg2.locator('.note').count() == len(ALL) + 12, pg2.locator('.note').count())
    ok("no page errors", not errs, errs[:2])
    b.close()
print(f"\n{sum(results)} of {len(results)} passed ({BROWSER})")
sys.exit(0 if all(results) else 1)
