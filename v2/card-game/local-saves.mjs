import { actionButton } from "./card-descriptor.mjs";
import { accountStorage as localStorage } from "./account-reset-storage.mjs";
export function createLocalBackups({
  slot,
  storage = localStorage,
  fetcher = globalThis.fetch,
  validate,
  onError = () => {},
  onSaved = () => {},
  chooseSave,
}) {
  const url = `/card-game/local/saves/${encodeURIComponent(slot)}`;
  const key = `${slot}.local-backup`;
  let revision = 0,
    pending = null,
    running = null,
    stopped = false;
  function remember() {
    try {
      storage.setItem(key, JSON.stringify({ revision, pending, stopped }));
    } catch {}
  }
  async function restore() {
    const response = await fetcher(url);
    if (!response.ok)
      throw new Error("The local save needs another try. Restart the app.");
    const saved = await response.json();
    let meta = null;
    try {
      meta = JSON.parse(storage.getItem(key) || "null");
    } catch {}
    revision = saved.revision;
    const browser = storage.getItem(slot);
    const local = !browser || (meta?.stopped && browser === saved.save)
      ? meta?.pending || browser : browser;
    if (saved.save) validate(saved.save);
    if (
      meta?.pending && !meta.stopped && (!browser || browser === meta.pending) &&
      meta.pending !== saved.save &&
      meta.revision === revision
    ) {
      validate(meta.pending);
      storage.setItem(slot, meta.pending);
      pending = meta.pending;
    } else if (saved.save && local && local !== saved.save) {
      if (!chooseSave) {
        stopped = true;
        onError("Another window saved this table. Choose a copy before continuing.", local);
        return false;
      }
      let readable = true;
      try { validate(local); } catch { readable = false; }
      const choice = await chooseSave({ local, disk: saved.save, readable });
      if (choice !== "disk" && !(choice === "local" && readable))
        throw new Error("Both saves have been kept.");
      const latest = await fetcher(url);
      if (!latest.ok) throw new Error("Close this window and try again. Both saves have been kept.");
      if ((await latest.json()).revision !== revision || storage.getItem(slot) !== browser) return restore();
      const keep = choice === "local" ? local : saved.save;
      storage.setItem(`${slot}.before-restore`, choice === "local" ? saved.save : local);
      storage.setItem(slot, keep);
      if (choice === "local") pending = keep;
    } else if (saved.save) {
      storage.setItem(slot, saved.save);
    } else if (local) {
      validate(local);
      if (!browser) storage.setItem(slot, local);
      pending = local;
    }
    remember();
    if (pending) await flush();
  }
  async function flush() {
    if (running) return running;
    if (stopped) return false;
    if (pending === null) return true;
    const task = (async () => {
      try {
        while (pending !== null) {
          const value = pending;
          const response = await fetcher(url, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ revision, save: value }),
          });
          if (response.status === 409) {
            stopped = true;
            try {
              storage.setItem(`${slot}.conflict`, pending);
            } catch {}
            remember();
            onError("Another window saved this table. Backups are paused.", pending);
            return false;
          }
          if (!response.ok)
            throw new Error(
              "The local backup needs another try. Your browser has this save.",
            );
          const saved = await response.json();
          revision = saved.revision;
          if (pending === value) pending = null;
          remember();
          onSaved();
        }
        return true;
      } catch (error) {
        onError(error.message);
        return false;
      }
    })();
    running = task;
    let ok;
    try {
      ok = await task;
    } finally {
      running = null;
    }
    if (ok && pending !== null && !stopped) return flush();
    return ok;
  }
  async function replace(value) {
    if (stopped) {
      const response = await fetcher(url);
      if (response.ok) {
        const saved = await response.json();
        revision = saved.revision;
        stopped = false;
      }
    }
    return queue(value);
  }
  function queue(value) {
    pending = value;
    remember();
    return flush();
  }
  return { restore, queue, flush, replace };
}

function exportSave(doc, slot, save, suffix = "") {
  const blob = new Blob([JSON.stringify({ format: "cosyworld.local-save.v1", slot, save })],
    { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = doc.createElement("a");
  link.href = url;
  link.download = `cosyworld-${slot}${suffix}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function saveLabel(source, text) {
  try {
    const { turn, revision } = JSON.parse(text);
    if (Number.isInteger(turn)) return `${source} · Turn ${turn}${Number.isInteger(revision) ? ` · Revision ${revision}` : ""}`;
  } catch {}
  return source;
}

export function localBackupUi(slot, warn, doc = document) {
  const status = doc.getElementById("local-save-status");
  return {
    onError(message, copy) {
      const words = copy ? "Backups paused. Reload to compare saves." : message;
      if (status.textContent !== words) warn(words);
      status.textContent = words;
    },
    onSaved() {
      status.textContent = "";
    },
    chooseSave({ local, disk, readable }) {
      return new Promise(resolve => {
        const section = doc.getElementById("local-settings");
        const parent = section.parentNode, next = section.nextSibling;
        const children = [...section.childNodes];
        const title = doc.getElementById("local-title");
        const heading = title.textContent;
        const inert = doc.body.inert;
        function choose(key) {
          doc.body.inert = inert;
          section.hidden = true;
          title.textContent = heading;
          section.replaceChildren(...children);
          parent.insertBefore(section, next);
          resolve(key);
        }
        title.textContent = "Choose a save";
        section.replaceChildren(title);
        for (const [key, source, save] of [["local", "This browser", local], ["disk", "Computer backup", disk]]) {
          const use = actionButton(saveLabel(source, save), 0);
          const download = actionButton("Export", 1);
          download.setAttribute("aria-label", `Export ${source.toLowerCase()}`);
          download.onclick = () => exportSave(doc, slot, save, `-${key}`);
          use.onclick = () => choose(key);
          section.append(key === "local" && !readable ? "Cannot open browser save" : use, download);
        }
        section.append("Find the other copy in Settings under Save backup.");
        doc.body.append(section);
        section.hidden = false;
        doc.body.inert = false;
      });
    },
  };
}

export function installBackupControls({
  slot,
  backups,
  getSave,
  validate,
  storage = localStorage,
  doc = document,
  reload = () => location.reload(),
}) {
  const section = doc.getElementById("local-settings");
  if (!section) return;
  section.hidden = false;
  const status = doc.getElementById("local-save-status");
  doc.getElementById("local-export").onclick = () => exportSave(doc, slot, getSave());
  let other;
  try { other = storage.getItem(`${slot}.before-restore`); } catch {}
  if (other) {
    const backup = doc.getElementById("local-export");
    backup.dataset.other = saveLabel("Other save", other);
    backup.addEventListener("export-other", () => exportSave(doc, slot, other, "-other"));
  }
  doc.getElementById("local-import").onchange = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      if (file.size > 2 * 1024 * 1024)
        throw new Error("Choose a CosyWorld save under 2 MiB.");
      const text = await file.text();
      const value = JSON.parse(text);
      const save =
        typeof value.save === "string" &&
        (value.format === "cosyworld.local-save.v1" ||
          Number.isInteger(value.revision))
          ? value.save
          : text;
      validate(save);
      const previous = storage.getItem(slot);
      if (previous) storage.setItem(`${slot}.bak`, previous);
      storage.setItem(slot, save);
      if (await (backups.replace ? backups.replace(save) : backups.queue(save)))
        reload();
      else
        status.textContent =
          "The backup needs another try. Keep this window open.";
    } catch (error) {
      status.textContent = error.message;
    }
    event.target.value = "";
  };
}
