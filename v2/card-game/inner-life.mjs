import { arcanaCards, currentActor, nameOf, humanAvatar } from "./rules.mjs";
import { groundedInner, unfoundBlur } from "./speech-knowledge.mjs";
import { glimpseCompanion, paintGlimpse } from "./glimpse-card.mjs";
import { imageUrl } from "./images.mjs";
import { minorTitle, suitHeading } from "./quest-card.mjs";
import { romanLevel } from "./rarity.mjs";

const ASSISTANT_TALK = [
  "as an ai",
  "language model",
  "here to help",
  "how can i assist",
  "prompt",
  "the user",
  "roleplay",
  "role-play",
  "in character",
  "it seems",
  "it appears",
  "it looks like you",
  "sounds like you",
  "you're outlining",
  "you're describing",
  "you've described",
  "let's break",
  "let's dive",
  "let's continue",
  "scenario",
  "narrative",
  "the scene",
  "this scene",
  "your character",
  "what do you do?",
];

export const inCharacter = (text) => {
  const lower = String(text || "").toLowerCase();
  return lower.trim() !== "" && !ASSISTANT_TALK.some((p) => lower.includes(p));
};

const newestFirst = (moments) =>
  (moments || [])
    .slice()
    .reverse()
    .map((m) => m.text);

export function innerLifeChain(world, actor = currentActor(world), read = (text) => text) {
  const name = nameOf(actor);
  const avatar = humanAvatar(actor);
  const memory = world.memories[actor] || {};
  const inner = memory.innerLife || {};
  const { blur } = unfoundBlur(world, actor);
  const shown = (lines) =>
    lines
      .filter((t) => inCharacter(t) && groundedInner(world, actor, t))
      .map(blur)
      .map(read);
  return {
    name,
    im: read(avatar?.title ? `I'm ${name}. ${avatar.title}.` : `I'm ${name}.`),
    becoming: shown([...newestFirst(inner.thoughts), inner.persona]).slice(
      0,
      1,
    ),
    dreams: (inner.dreams ?? []).slice().reverse().map(({ card, text, locked }) => ({
      card,
      locked,
      text: text === arcanaCards[card]?.dream ? read(text) : shown([text])[0] || "",
    })).filter(({ card, text }) => card || text).slice(0, 4),
    description: read(avatar?.text || ""),
    persona: shown([inner.persona])[0] || "",
  };
}

function lifeSection(chain, label) {
  const section = document.createElement("section");
  section.className = "inner-life";
  section.setAttribute("aria-label", `${chain.name}'s ${label}`);
  const add = (tag, text, className, parent = section) => {
    const node = document.createElement(tag);
    node.textContent = text;
    if (className) node.className = className;
    parent.append(node);
    return node;
  };
  return { section, add };
}

export function personaSection(chain) {
  if (!chain.description && !chain.persona) return null;
  const { section, add } = lifeSection(chain, "persona");
  suitHeading(add("h3", "Persona"), "Expression");
  if (chain.description) add("p", chain.description);
  if (chain.persona && chain.persona !== chain.description)
    add("p", chain.persona, "inner-life-persona");
  return section;
}

export function innerLifeSection(chain) {
  const { section, add } = lifeSection(chain, "dreams");
  suitHeading(add("h3", "Dreams"), "Expression");
  for (const { card, text, locked } of chain.dreams) {
    if (!card) {
      add("p", text);
      continue;
    }
    const row = add("div", "");
    row.dataset.dreamEntry = "";
    paintGlimpse(row, glimpseCompanion({ kind: "arcanum", id: card, locked }), { nameOf });
    if (text) add("p", text, "", row);
  }
  if (!chain.dreams.length) add("p", "None yet.", "sheet-note");
  return section;
}

export function accomplishmentMemories(sheet) {
  const cards = new Map();
  const eventKey = seq => `${sheet.actor}:journal:${seq}`;
  const association = ({ turn, placeId }, source) =>
    placeId && source ? JSON.stringify([turn, placeId, source]) : null;
  const journal = new Map();
  function add(key, entry, level) {
    const { placeId: id, place: name, itemId, text, turn, minor } = entry;
    const card = cards.get(key) ?? { key, id, name, text, turn };
    if (level !== undefined) card.level = level;
    if (itemId) card.itemId ??= itemId;
    if (minor) card.minor ??= minor;
    cards.set(key, card);
  }
  for (const memory of sheet.journal) {
    const key = eventKey(memory.seq ?? JSON.stringify(memory));
    for (const id of [memory.sourceId, ...(memory.helps ?? [])]) {
      const match = association(memory, id);
      if (match && !journal.has(match)) journal.set(match, key);
    }
    add(key, memory, memory.level);
  }
  for (const arc of sheet.completed) {
    for (const entry of arc.entries) {
      const key = entry.seq ? eventKey(entry.seq) : journal.get(association(entry, entry.sourceId)) ?? entry.eventId ??
        `${sheet.actor}:receipt:${JSON.stringify(entry)}`;
      add(key, entry, arc.level);
    }
  }
  return [...cards.values()].reverse().sort((a, b) => b.turn - a.turn);
}

export function memoriesSection(chain, memories, { selected, art, itemArt }) {
  const { section, add } = lifeSection(chain, "memories");
  section.className = "sheet-section sheet-memories";
  const heading = add("div", "", "sheet-heading");
  suitHeading(add("h3", "Memories", "", heading), "Experience");
  const total = memories.length;
  if (!total) {
    add("p", "No postcards yet.", "sheet-note");
    return section;
  }
  const count = add("span", "", "sheet-count", heading);
  const card = add("article", "", "postcard");
  card.setAttribute("aria-live", "polite");
  card.setAttribute("aria-atomic", "true");
  let index = Math.max(0, memories.findIndex(memory => memory.key === selected));
  function picture(parent, source, className, size) {
    if (!source) return;
    const img = add("img", "", className, parent);
    img.alt = "";
    img.onerror = () => {
      const frame = img.parentElement;
      img.remove();
      if (frame && !frame.childElementCount) frame.remove();
    };
    img.src = imageUrl(source, size);
  }
  function show(next) {
    index = (next + total) % total;
    const { key, id, name, itemId, text, minor, turn, level } = memories[index];
    card.dataset.postcard = key;
    count.textContent = total === 1 ? "1 postcard" : `${index + 1} / ${total}`;
    card.replaceChildren();
    const landscape = id && art(id), item = itemId && itemArt(itemId);
    if (landscape || item) {
      const frame = add("figure", "", "postcard-art", card);
      picture(frame, landscape, "postcard-place", "phone");
      picture(frame, item, "postcard-item", "card");
    }
    const letter = add("div", "", "", card);
    const date = [level && `Level ${romanLevel(level)}`, turn != null && `Turn ${turn}`].filter(Boolean).join(" · ");
    add("span", date, "postcard-date", letter);
    if (name) add("h4", name, "memory-place", letter);
    add("p", text, "", letter);
    if (minor) letter.append(minorTitle(minor));
    if (card.isConnected) section.scrollIntoView({ block: "nearest" });
  }
  if (total > 1) {
    card.tabIndex = 0;
    for (const step of [-1, 1]) {
      const button = add("button", step < 0 ? "←" : "→", "", heading);
      button.type = "button";
      button.setAttribute("aria-label", step < 0 ? "Previous postcard" : "Next postcard");
      button.onclick = () => show(index + step);
    }
    section.onkeydown = event => {
      const next = { ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: total - 1 }[event.key];
      if (next === undefined || event.altKey || event.metaKey || event.ctrlKey) return;
      event.preventDefault();
      show(next);
    };
  }
  show(index);
  return section;
}
