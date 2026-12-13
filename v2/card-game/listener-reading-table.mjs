import { imageUrl } from "./images.mjs";
import { mediaUrl } from "./media.mjs";

const TABLE = "assets/listener/reading-table.webp";
const BACK = "assets/arcana/tarot-back.png";

function element(tag, className) {
  const node = document.createElement(tag);
  node.className = className;
  return node;
}

export function createListenerReadingTable({ mount, onSkip, onShuffle, onScore, onChime, onPrepare, onDismiss }) {
  const doc = mount.ownerDocument;
  const body = doc.body;
  const choicePrompt = doc.getElementById("listener-choice-prompt");
  const surface = element("img", "listener-reading-surface");
  surface.src = mediaUrl(TABLE);
  surface.alt = "";
  mount.insertBefore(surface, mount.querySelector(".dream-backdrop"));

  const dialog = element("dialog", "listener-reading-dialog");
  dialog.setAttribute("closedby", "closerequest");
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
  let choices = true;
  let index = -1;
  let question = "";
  let timer, due, remaining, step, audioDelay;
  let score = null, musicTimer, requested = false, discardQueued = false;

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
    if (!choices) {
      clear();
      onDismiss?.();
      return;
    }
    schedule(0, null);
    if (dialog.open) dialog.close();
    spread.replaceChildren();
    body.dataset.listenerReadingTable = "choice";
    choicePrompt.textContent = "Pick a card.";
    const hand = doc.querySelector("#hand");
    if (hand) hand.inert = false;
    const reading = key;
    queueMicrotask(() => {
      if (key === reading) doc.querySelector("#hand button.card:not(:disabled)")?.focus({ preventScroll: true });
    });
  }

  function discard() {
    if (!dialog.open || spread.hasAttribute("data-gather")) return;
    const last = cards.at(-1);
    if (!last?.figure.hasAttribute("data-revealed")) {
      discardQueued = true;
      return;
    }
    spread.setAttribute("data-gather", "");
    spread.setAttribute("aria-disabled", "true");
    onShuffle?.();
    schedule(reduced.matches ? 80 : 410, () => {
      if (!choices) return deal();
      dialog.close();
      const hand = doc.querySelector("#hand");
      if (hand) hand.inert = true;
      body.dataset.listenerReadingTable = "dealing";
      schedule(reduced.matches ? 80 : 560, deal);
    });
  }

  function waitForNext() {
    if (index === cards.length - 1) {
      spread.setAttribute("aria-label", choices ? "Discard the reading and shuffle the dream cards" : "Close the reflection");
      spread.setAttribute("data-complete", "");
      return discardQueued ? schedule(reduced.matches ? 0 : 250, discard) : schedule(0, null);
    }
    if (!score) return schedule(2200, () => flip(false));
    schedule(() => score.until(score.cues[index + 1]), () => flip(false));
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
        if (dialog.open && !spread.hasAttribute("data-gather") && cards[index]?.figure.hasAttribute("data-revealed")) waitForNext();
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
    const cut = previous?.entry.id === "arcanum-13" && next.entry.id === "arcanum-12" && next.entry.reversed;
    if (cut) previous.figure.setAttribute("data-scarf-cut", "");
    index++;
    next.figure.removeAttribute("data-next");
    cards[index + 1]?.figure.setAttribute("data-next", "");
    next.figure.setAttribute("data-active", "");
    if (manual || previous) onChime?.(next.entry.tier);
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

  spread.addEventListener("click", () => index === cards.length - 1 ? discard() : flip(true));
  spread.addEventListener("keydown", event => {
    if (event.repeat && ["Enter", " "].includes(event.key)) event.preventDefault();
  });
  dialog.addEventListener("click", event => {
    if (event.target === dialog && index === cards.length - 1) discard();
  });
  dialog.addEventListener("cancel", event => {
    event.preventDefault();
    clearTimeout(musicTimer);
    if (choices) onSkip?.();
    deal();
  });

  function clear() {
    clearTimeout(musicTimer);
    requested = false;
    discardQueued = false;
    const hand = doc.querySelector("#hand");
    if (hand) hand.inert = false;
    schedule(0, null);
    if (dialog.open) dialog.close();
    spread.replaceChildren();
    spread.removeAttribute("data-gather");
    spread.removeAttribute("data-complete");
    words.textContent = "";
    choicePrompt.textContent = "";
    delete body.dataset.listenerReadingTable;
    cards = [];
    index = -1;
    key = null;
    score = null;
  }

  return {
    show({ key: reading, history = [], question: prompt, choices: dealChoices = true }) {
      if (key === reading) return;
      clear();
      key = reading;
      choices = dealChoices;
      cards = history.slice(-3).map(makeCard);
      if (!cards.length) return deal();
      onPrepare?.();
      cards[0].figure.setAttribute("data-next", "");
      spread.setAttribute("aria-label", "Turn the next card");
      spread.setAttribute("aria-disabled", "false");
      spread.replaceChildren(...cards.map(({ figure }) => figure));
      body.dataset.listenerReadingTable = "history";
      dialog.show();
      spread.focus({ preventScroll: true });
      question = prompt;
      schedule(650, () => flip(false));
    },
    clear,
  };
}
