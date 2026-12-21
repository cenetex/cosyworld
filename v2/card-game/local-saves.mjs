import { accountStorage as localStorage } from "./account-reset-storage.mjs";
export function createLocalBackups({
  slot,
  storage = localStorage,
  fetcher = globalThis.fetch,
  validate,
  onError = () => {},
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
    let meta = null;
    try {
      meta = JSON.parse(storage.getItem(key) || "null");
    } catch {}
    const response = await fetcher(url);
    if (!response.ok)
      throw new Error("The local save needs another try. Restart the app.");
    const saved = await response.json();
    revision = saved.revision;
    const browser = storage.getItem(slot);
    const local = meta?.stopped && (!browser || browser === saved.save)
      ? meta.pending || storage.getItem(`${slot}.conflict`) || browser
      : browser;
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
    } else if (browser) {
      validate(browser);
      pending = browser;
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
        }
        return true;
      } catch (error) {
        onError(error.message);
        return false;
      }
    })();
    running = task;
    const ok = await task;
    running = null;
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

export function localBackupUi(slot, doc = document, reload = () => location.reload()) {
  function panel(title, words) {
    const dialog = doc.createElement("dialog");
    dialog.setAttribute("aria-label", title);
    const add = (tag, text, click) => {
      const node = doc.createElement(tag);
      node.textContent = text;
      if (click) node.onclick = click;
      if (tag === "button") node.style.margin = "0 6px 6px 0";
      dialog.append(node);
      return node;
    };
    add("h2", title);
    add("p", words);
    dialog.oncancel = event => event.preventDefault();
    doc.body.append(dialog);
    return { dialog, add };
  }
  return {
    onError(message, copy) {
      const status = doc.getElementById("local-save-status");
      if (status) status.textContent = message;
      if (!copy) return;
      const { dialog, add } = panel("Two saves found", message);
      add("p", saveLabel("This window", copy));
      add("button", "Export this save", () => exportSave(doc, slot, copy, "-window"));
      add("button", "Reload to compare saves", reload);
      dialog.showModal();
    },
    chooseSave({ local, disk, readable }) {
      return new Promise(resolve => {
        const { dialog, add } = panel("Choose a save",
          "These copies differ. Export either one before choosing which to continue. The other copy stays in Local game until the next recovery.");
        function choose(key) {
          dialog.close();
          dialog.remove();
          resolve(key);
        }
        for (const [key, title, save] of [["local", "This browser", local], ["disk", "Computer backup", disk]]) {
          add("h3", saveLabel(title, save));
          add("button", `Export ${title.toLowerCase()}`, () => exportSave(doc, slot, save, `-${key}`));
          if (key === "local" && !readable) add("p", "This copy cannot be opened in this version.");
          else add("button", key === "local" ? "Use browser save" : "Use computer backup", () => choose(key));
        }
        dialog.showModal();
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
    const recover = doc.createElement("button");
    recover.textContent = saveLabel("Export other save", other);
    recover.onclick = () => exportSave(doc, slot, other, "-other");
    section.append(recover);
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
