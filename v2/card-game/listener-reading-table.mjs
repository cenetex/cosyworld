import { imageUrl } from "./images.mjs";
import { mediaUrl } from "./media.mjs";

const TABLE = "assets/listener/reading-table.webp";
const BACK = "assets/arcana/tarot-back.png";

function element(tag, className) {
  const node = document.createElement(tag);
  node.className = className;
  return node;
}

export function createListenerReadingTable({ mount, onDeal, onScore, onChime }) {
  const doc = mount.ownerDocument;
  const body = doc.body;
  const surface = element("img", "listener-reading-surface");
  surface.src = mediaUrl(TABLE);
  surface.alt = "";
  mount.insertBefore(surface, mount.querySelector(".dream-backdrop"));

  const dialog = element("dialog", "listener-reading-dialog");
  dialog.setAttribute("aria-label", "The Listener reads your last cards");
  const spread = element("div", "listener-reading-spread");
  spread.tabIndex = -1;
  const words = element("p", "sr-only");
  words.setAttribute("role", "status");
  dialog.append(spread, words);
  body.append(dialog);

  const reduced = globalThis.matchMedia("(prefers-reduced-motion: reduce)");
  let key = null;
  let cards = [];
  let index = -1;
  let question = "";
  let timer, due, remaining, step, audioDelay;
  let score = null, scoreIndex = 0;

  function schedule(delay, action) {
    clearTimeout(timer);
    step = action;
    audioDelay = typeof delay === "function" ? delay : null;
    remaining = Math.max(0, audioDelay ? audioDelay() : delay);
    if (!action || doc.hidden) return;
    due = performance.now() + remaining;
    timer = setTimeout(() => {
      if (audioDelay && audioDelay() > 8) return schedule(audioDelay, action);
      step = null;
      action();
    }, remaining);
  }

  doc.addEventListener("visibilitychange", () => {
    if (!step) return;
    if (doc.hidden) {
      clearTimeout(timer);
      remaining = Math.max(0, due - performance.now());
    } else schedule(audioDelay || remaining, step);
  });

  function makeCard(entry) {
    const figure = element("figure", "listener-reading-card");
    const img = document.createElement("img");
    img.src = imageUrl(BACK, "card");
    img.alt = "Face-down card";
    img.draggable = false;
    figure.append(img);
    return { entry, figure, img };
  }

  function deal() {
    schedule(0, null);
    if (dialog.open) dialog.close();
    spread.replaceChildren();
    body.dataset.listenerReadingTable = "choice";
    onDeal?.();
    const reading = key;
    queueMicrotask(() => {
      if (key === reading) doc.querySelector("#hand button.card:not(:disabled)")?.focus({ preventScroll: true });
    });
  }

  function advance() {
    const current = cards[index];
    current.figure.removeAttribute("data-turning");
    const following = cards[index + 1];
    if (!following) {
      spread.setAttribute("data-gather", "");
      schedule(reduced.matches ? 100 : 350, deal);
      return;
    }
    const cut = current.entry.id === "arcanum-13" && following.entry.reversed;
    if (cut) current.figure.setAttribute("data-scarf-cut", "");
    const cutMs = cut ? (reduced.matches ? 100 : 280) : 0;
    const chimeMs = onChime?.(following.entry.tier) || 0;
    schedule(score ? cutMs : Math.max(cutMs, chimeMs), () => turn(index + 1));
  }

  function turn(at) {
    index = at;
    const card = cards[at];
    const { entry, img, figure } = card;
    for (const other of cards) other.figure.toggleAttribute("data-active", other === card);
    figure.setAttribute("data-turning", "");
    const face = new Image();
    face.src = imageUrl(entry.art, "card");
    schedule(reduced.matches ? 0 : 155, () => {
      img.src = face.src;
      img.alt = entry.name;
      img.toggleAttribute("data-reversed", entry.reversed);
      figure.setAttribute("data-revealed", "");
      words.textContent = [entry.name + ".", entry.line, at === cards.length - 1 && question].filter(Boolean).join(" ");
      const waitForBeat = () => {
        const cue = score.cues[at - scoreIndex + 1] ?? score.end;
        schedule(() => score.until(cue), advance);
      };
      if (score) return waitForBeat();
      schedule(2200, advance);
      onScore?.(cards.slice(at).map(({ entry }) => entry.id), (timing) => {
        if (!dialog.open || cards[index] !== card || !figure.hasAttribute("data-turning")) return;
        score = timing;
        scoreIndex = at;
        waitForBeat();
      });
    });
  }

  dialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    deal();
  });

  function clear() {
    schedule(0, null);
    if (dialog.open) dialog.close();
    spread.replaceChildren();
    spread.removeAttribute("data-gather");
    words.textContent = "";
    delete body.dataset.listenerReadingTable;
    cards = [];
    index = -1;
    key = null;
    score = null;
  }

  return {
    show({ key: reading, history = [], question: prompt }) {
      if (key === reading) return;
      clear();
      key = reading;
      cards = history.slice(-3).map(makeCard);
      if (!cards.length) return deal();
      spread.replaceChildren(...cards.map(({ figure }) => figure));
      body.dataset.listenerReadingTable = "history";
      dialog.showModal();
      spread.focus({ preventScroll: true });
      question = prompt;
      schedule(reduced.matches ? 0 : 380, () => turn(0));
    },
    clear,
  };
}
