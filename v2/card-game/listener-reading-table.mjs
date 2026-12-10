import { imageUrl } from "./images.mjs";
import { mediaUrl } from "./media.mjs";

const TABLE = "assets/listener/reading-table.webp";
const BACK = "assets/arcana/tarot-back.png";

function element(tag, className) {
  const node = document.createElement(tag);
  node.className = className;
  return node;
}

export function createListenerReadingTable({ mount, onDeal, onScore, onChime, onPrepare }) {
  const doc = mount.ownerDocument;
  const body = doc.body;
  const surface = element("img", "listener-reading-surface");
  surface.src = mediaUrl(TABLE);
  surface.alt = "";
  mount.insertBefore(surface, mount.querySelector(".dream-backdrop"));

  const dialog = element("dialog", "listener-reading-dialog");
  dialog.setAttribute("aria-label", "The Listener reads your last cards");
  const spread = element("button", "listener-reading-spread");
  spread.type = "button";
  spread.setAttribute("aria-label", "Turn the next card");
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
  let score = null, musicTimer, requested = false, fastDeal = false;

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
    if (!doc.hidden && index >= 0 && !requested && dialog.open) queueMusic(0);
    if (!step) return;
    if (doc.hidden) {
      clearTimeout(timer);
      remaining = Math.max(0, due - performance.now());
    } else schedule(audioDelay || remaining, step);
  });

  function makeCard(entry) {
    const figure = element("span", "listener-reading-card");
    const img = document.createElement("img");
    img.src = imageUrl(BACK, "card");
    img.alt = "Face-down card";
    img.draggable = false;
    figure.append(img);
    const face = new Image();
    face.src = imageUrl(entry.art, "card");
    return { entry, figure, img, face };
  }

  function deal() {
    schedule(0, null);
    if (dialog.open) dialog.close();
    spread.replaceChildren();
    body.dataset.listenerReadingTable = "choice";
    if (!fastDeal) {
      clearTimeout(musicTimer);
      onDeal?.();
    }
    const reading = key;
    queueMicrotask(() => {
      if (key === reading) doc.querySelector("#hand button.card:not(:disabled)")?.focus({ preventScroll: true });
    });
  }

  function gather() {
    spread.setAttribute("data-gather", "");
    schedule(reduced.matches ? 100 : 350, deal);
  }

  function waitForNext() {
    const last = index === cards.length - 1;
    if (last && fastDeal) return schedule(650, gather);
    const next = last ? gather : () => flip(false);
    if (!score) return schedule(2200, next);
    const cue = score.cues[index + 1] ?? score.end;
    schedule(() => score.until(cue), next);
  }

  function queueMusic(delay) {
    if (requested) return;
    clearTimeout(musicTimer);
    const reading = key;
    musicTimer = setTimeout(() => {
      if (key !== reading || doc.hidden) return;
      requested = true;
      onScore?.(cards.map(({ entry }) => entry.id), timing => {
        if (key !== reading) return;
        score = timing;
        if (dialog.open && !fastDeal && cards[index]?.figure.hasAttribute("data-revealed")) waitForNext();
      });
    }, delay);
  }

  function reveal(card) {
    if (card.figure.hasAttribute("data-revealed")) return;
    const { entry, img, figure, face } = card;
    img.src = face.src;
    img.alt = entry.name;
    img.toggleAttribute("data-reversed", entry.reversed);
    figure.setAttribute("data-revealed", "");
    words.textContent = [entry.name + ".", entry.line, card === cards.at(-1) && question].filter(Boolean).join(" ");
  }

  function flip(manual) {
    const next = cards[index + 1];
    if (!next || !dialog.open) return;
    const previous = cards[index];
    if (previous) {
      reveal(previous);
      previous.figure.removeAttribute("data-turning");
      previous.figure.removeAttribute("data-active");
    }
    const cut = previous?.entry.id === "arcanum-13" && next.entry.reversed;
    if (cut) previous.figure.setAttribute("data-scarf-cut", "");
    index++;
    next.figure.removeAttribute("data-next");
    cards[index + 1]?.figure.setAttribute("data-next", "");
    next.figure.setAttribute("data-active", "");
    if (manual || previous) onChime?.(next.entry.tier);
    fastDeal = manual && index === cards.length - 1;
    spread.setAttribute("aria-disabled", String(index === cards.length - 1));
    queueMusic(manual ? 420 : 155);
    const turn = () => {
      next.figure.setAttribute("data-turning", "");
      schedule(reduced.matches ? 0 : 155, () => {
        reveal(next);
        waitForNext();
      });
    };
    if (cut && !manual) schedule(reduced.matches ? 100 : 280, turn);
    else turn();
  }

  spread.addEventListener("click", () => flip(true));
  dialog.addEventListener("cancel", event => {
    event.preventDefault();
    fastDeal = false;
    deal();
  });

  function clear() {
    clearTimeout(musicTimer);
    requested = false;
    fastDeal = false;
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
      onPrepare?.();
      cards[0].figure.setAttribute("data-next", "");
      spread.setAttribute("aria-disabled", "false");
      spread.replaceChildren(...cards.map(({ figure }) => figure));
      body.dataset.listenerReadingTable = "history";
      dialog.showModal();
      spread.focus({ preventScroll: true });
      question = prompt;
      schedule(650, () => flip(false));
    },
    clear,
  };
}
