import { imageUrl } from "./images.mjs";

const TABLE = "assets/listener/reading-table.webp";
const CABINET = "assets/listener/listener.webp";
const OFFERING = "assets/listener/listener-offering.webp";
const BACK = "assets/arcana/tarot-back.png";
const SCARF_CUT_MS = 180;

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function painting(className, source, size) {
  const img = element("img", className);
  img.src = imageUrl(source, size);
  img.alt = "";
  img.draggable = false;
  return img;
}

export function createListenerReadingTable({ mount, onDeal, onVerse }) {
  const body = mount.ownerDocument.body;
  const scene = element("div", "listener-reading-scene");
  const cabinet = painting("listener-reading-cabinet", CABINET);
  const offering = painting("listener-reading-cabinet listener-reading-offering", OFFERING);
  const surface = painting("listener-reading-surface", TABLE);
  const fan = element("div", "listener-reading-fan");
  fan.setAttribute("role", "group");
  fan.setAttribute("aria-label", "Cards from the last reading");
  const hint = element("p", "listener-reading-hint");
  scene.append(cabinet, offering, surface, fan, hint);
  mount.append(scene);

  const dialog = element("dialog", "listener-reading-dialog");
  dialog.setAttribute("aria-label", "The Listener’s last reading");
  const spread = element("div", "listener-reading-spread");
  const panel = element("footer", "listener-reading-panel");
  const words = element("div", "listener-reading-words");
  words.setAttribute("aria-live", "polite");
  const name = element("h2");
  const line = element("p");
  const question = element("p", "listener-reading-question");
  words.append(name, line, question);
  const next = element("button", "listener-reading-next");
  next.type = "button";
  panel.append(words, next);
  dialog.append(spread, panel);
  body.append(dialog);

  const reduced = globalThis.matchMedia("(prefers-reduced-motion: reduce)");
  let key = null;
  let cards = [];
  let index = -1;
  let cut = null;

  function clearCut() {
    clearTimeout(cut);
    cut = null;
  }

  function makeCard(entry) {
    const figure = element("figure", "listener-reading-card");
    const img = painting("", BACK, "card");
    img.alt = "Face-down card";
    figure.append(img);
    return { entry, figure, img };
  }

  function reveal(at) {
    index = at;
    for (const [position, card] of cards.entries())
      card.figure.toggleAttribute("data-active", position === at);
    const { entry, figure, img } = cards[at];
    figure.setAttribute("data-revealed", "");
    img.src = imageUrl(entry.art, "card");
    img.toggleAttribute("data-reversed", entry.reversed === true);
    img.alt = entry.name;
    name.textContent = entry.name;
    line.textContent = entry.line;
    const last = at === cards.length - 1;
    question.hidden = !last || !question.textContent;
    next.textContent = last ? "Deal the next dream" : "Continue";
    onVerse?.(entry.id);
  }

  function finish() {
    clearCut();
    const start = cards.map(({ img }) => img.getBoundingClientRect());
    if (dialog.open) dialog.close();
    fan.replaceChildren(...cards.map(({ img }) => img.cloneNode()));
    body.dataset.listenerReadingTable = "choice";
    if (!reduced.matches) {
      Array.from(fan.children).forEach((img, i) => {
        const end = img.getBoundingClientRect();
        const x = start[i].x + start[i].width / 2 - end.x - end.width / 2;
        const y = start[i].y + start[i].height / 2 - end.y - end.height / 2;
        if (end.width > 0) img.animate([
          { translate: `${x}px ${y}px`, scale: String(start[i].width / end.width) },
          { translate: "0 0", scale: "1" },
        ], { duration: 420, easing: "cubic-bezier(.25,.7,.25,1)" });
      });
    }
    onDeal?.();
    mount.ownerDocument.querySelector("#hand button.card:not(:disabled)")?.focus({ preventScroll: true });
  }

  next.addEventListener("click", () => {
    if (cut !== null) return;
    const current = cards[index];
    const following = cards[index + 1];
    if (!following) return finish();
    if (current.entry.id === "arcanum-13" && following.entry.id === "arcanum-12") {
      current.figure.setAttribute("data-scarf-cut", "");
      if (!reduced.matches) {
        cut = setTimeout(() => {
          cut = null;
          reveal(index + 1);
        }, SCARF_CUT_MS);
        return;
      }
    }
    reveal(index + 1);
  });

  spread.addEventListener("click", (event) => {
    if (cards[index + 1]?.figure.contains(event.target)) next.click();
  });
  dialog.addEventListener("keydown", (event) => {
    if (event.key !== "Tab") return;
    event.preventDefault();
    next.focus();
  });

  dialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    finish();
  });

  function clear() {
    clearCut();
    if (dialog.open) dialog.close();
    spread.replaceChildren();
    fan.replaceChildren();
    delete body.dataset.listenerReadingTable;
    cards = [];
    key = null;
  }

  return {
    show({ key: reading, history = [], question: prompt = "", choiceHint = "" }) {
      hint.textContent = choiceHint;
      hint.hidden = !choiceHint;
      if (key === reading) return;
      clear();
      key = reading;
      cards = history.slice(0, 3).map(makeCard);
      if (!cards.length) {
        body.dataset.listenerReadingTable = "choice";
        return;
      }
      question.textContent = prompt;
      spread.replaceChildren(...cards.map(({ figure }) => figure));
      body.dataset.listenerReadingTable = "history";
      dialog.showModal();
      reveal(0);
      next.focus();
    },
    clear,
  };
}
