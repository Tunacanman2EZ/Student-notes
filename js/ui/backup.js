// Notes Vault: SCREEN LAYER, the Backup box
// "Save backup" saves every note to a file. In Chrome and Edge you pick the file once and every
// save replaces it, so backups never pile up; other browsers download a new file each time.
// Backups are compressed (gzip, about 4x smaller). "Load a file" reads old and new backups alike,
// and merges a notes file in (a backup, or a class file). The merging rules live in core/merge.js.

function setUpBackup() {
  const msg = $("backup-message");
  showStorageInfo();

  $("export-btn").addEventListener("click", () => saveBackup(false));
  $("banner-backup").addEventListener("click", () => saveBackup(false));
  $("backup-choose").addEventListener("click", () => saveBackup(true));
  showBackupFile();
  $("banner-later").addEventListener("click", () => {
    const tomorrow = new Date(Date.now() + 86400000).toISOString();
    savePrefs({ backupSnoozeUntil: tomorrow });
    showBackupReminder();
  });

  $("import-file").addEventListener("change", async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const fileText = await readBackupFile(file);   // plain or compressed (.gz)
      const incoming = readNotesFile(fileText);
      const before = structuredClone({ notes: App.notes, classes: App.classes, progress: App.progress });   // a copy, in case saving fails
      mergeClasses(App.classes, readBackupClasses(fileText));   // a backup brings its class colors and older names
      const { added, updated, same } = mergeNotes(App.notes, incoming, undefined, App.classes, App.profile.program);
      // ...and its checkmarks (yours win if both have one); only for notes that are really here
      const ids = new Set(App.notes.map(n => n.id));
      for (const [id, on] of Object.entries(readBackupProgress(fileText))) if (ids.has(id) && !App.progress[id]) App.progress[id] = on;
      // ...and its quiz boxes (yours win if both have one)
      const quiz = { ...readBackupQuiz(fileText), ...App.quiz };
      if (!(await saveData({ notes: App.notes, classes: App.classes, progress: App.progress, quiz }))) {
        App.notes = before.notes; App.classes = before.classes; App.progress = before.progress;   // put things back, so the screen matches what's really saved
        showMessage(msg, "Could not save the loaded notes. Nothing changed." + (Store.lastError ? ` (Reason: ${Store.lastError})` : ""), "bad");
        e.target.value = "";
        return;
      }
      App.quiz = quiz;
      App.render();
      showMessage(msg, `Loaded: ${added} new, ${updated} updated, ${same} already here.`, "ok");
    } catch (err) {
      console.error(err);
      showMessage(msg, "That file couldn't be read as a notes file.", "bad");
    }
    e.target.value = "";
  });
}

// The small line under the Backup buttons: where your notes are kept and how much space they use.
function showStorageInfo() {
  const where = Store.kind === "IndexedDB" ? "this browser's database (IndexedDB)" : "this browser's small storage (localStorage)";
  const moved = Store.movedFromLocalStorage ? ` ${Store.movedFromLocalStorage} notes were moved over from the old storage.` : "";
  $("storage-info").textContent = `Your notes are kept in ${where}, ${notesSizeMB(App.notes)} MB.${moved} ${Store.warning}`.trim();
}

// Download every note, class, profile and checkmark to one file, and remember that you did.
// ---- the backup file ----
const canPickFile = () => typeof window.showSaveFilePicker === "function" && Store.kind === "IndexedDB";
const canCompress = () => typeof CompressionStream === "function";

// Every note, class, profile, checkmark and quiz box, compressed when the browser can.
async function backupBlob() {
  const text = makeBackup(App.notes, App.classes, App.profile, App.progress, App.quiz);
  if (!canCompress()) return new Blob([text], { type: "application/json" });
  const gz = new Blob([text]).stream().pipeThrough(new CompressionStream("gzip"));
  return new Blob([await new Response(gz).arrayBuffer()], { type: "application/gzip" });
}

// Read a file the user picked: a compressed backup (starts with the gzip bytes 1F 8B) or plain JSON.
async function readBackupFile(file) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes[0] === 0x1f && bytes[1] === 0x8b) {
    const plain = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
    return await new Response(plain).text();
  }
  return new TextDecoder().decode(bytes);
}

// Save a backup. Chrome/Edge: into the file you picked (pick it the first time, or when `choose`).
// Other browsers, or if you say no: a download.
async function saveBackup(choose) {
  const msg = $("backup-message");
  const ext = canCompress() ? ".json.gz" : ".json";
  const type = canCompress() ? "application/gzip" : "application/json";
  let handle = null;
  if (canPickFile()) {   // ask for the file and the permission first, while your click still counts
    try {
      handle = choose ? null : await loadBackupHandle();
      if (!handle) {
        handle = await window.showSaveFilePicker({ suggestedName: `notes-vault-backup${ext}`,
          types: [{ description: "Notes Vault backup", accept: { [type]: [ext] } }] });
        await saveBackupHandle(handle);
      }
      const allowed = (await handle.queryPermission({ mode: "readwrite" })) === "granted"
        || (await handle.requestPermission({ mode: "readwrite" })) === "granted";
      if (!allowed) handle = null;
    } catch (err) {
      if (err && err.name === "AbortError") { showMessage(msg, "No file picked, so nothing was saved.", "muted"); return; }   // you closed the picker
      console.error("Couldn't use a backup file, downloading instead:", err);
      handle = null;
    }
  }
  const blob = await backupBlob();
  let saved = false;
  if (handle) {
    try {
      const out = await handle.createWritable();
      await out.write(blob);
      await out.close();
      saved = true;
      await recordBackup(App.notes.length);
      showMessage(msg, `Saved ${App.notes.length} notes to ${handle.name}. Next time, Save backup replaces this same file.`, "ok");
    } catch (err) { console.error("Writing the backup file failed, downloading instead:", err); }
  }
  if (!saved) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `notes-vault-backup-${today()}-${App.notes.length}-notes${ext}`;
    a.click();
    URL.revokeObjectURL(a.href);
    await recordBackup(App.notes.length);
    showMessage(msg, `Your browser is downloading a backup of ${App.notes.length} notes. Check your Downloads folder that it's there `
      + `(if your browser asked where to save it and you cancelled, click Save backup again), then keep it somewhere safe and delete older backups.`, "ok");
  }
  showBackupFile();
  showBackupReminder();
}

// Under the button: which file Save backup goes to (Chrome/Edge), or that it downloads.
async function showBackupFile() {
  const where = $("backup-file");
  if (!canPickFile()) {
    where.textContent = "This browser downloads a new backup file each time: check your Downloads folder after saving. Chrome and Edge can update one file instead.";
    $("backup-choose").hidden = true;
    return;
  }
  const handle = await loadBackupHandle();
  where.textContent = handle ? `Saves to: ${handle.name} (replaced each time)` : "The first time, you pick where the backup goes. After that, it updates that same file.";
  $("backup-choose").hidden = !handle;
}

// The reminder: a banner at the top when it really matters, a small dot on the Backup button otherwise.
function showBackupReminder() {
  const status = backupStatus({
    lastBackupOn: Store.lastBackupOn, changedOn: Store.changedOn, noteCount: App.notes.length,
    now: new Date().toISOString(), snoozeUntil: loadPrefs().backupSnoozeUntil || null,
    notesAtBackup: Store.notesAtBackup, saves: Store.savesSinceBackup,
  });
  $("backup-banner").hidden = !status.banner;
  $("banner-text").textContent = backupMessage(status);
  $("backup-dot").hidden = !["never", "stale", "many", "changed"].includes(status.level);
  $("backup-status").textContent = backupMessage(status);
  $("backup-status").className = status.level === "ok" ? "ok" : "muted";
}
