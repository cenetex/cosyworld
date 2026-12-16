import { arcanaCards, currentActor, nameOf, humanAvatar } from "./rules.mjs";
import { groundedInner, unfoundBlur } from "./speech-knowledge.mjs";
import { glimpseCompanion, paintGlimpse } from "./glimpse-card.mjs";
import { imageUrl } from "./images.mjs";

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
  add("h3", "Persona");
  if (chain.description) add("p", chain.description);
  if (chain.persona && chain.persona !== chain.description)
    add("p", chain.persona, "inner-life-persona");
  return section;
}

export function innerLifeSection(chain) {
  const { section, add } = lifeSection(chain, "dreams");
  add("h3", "Dreams");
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
  const identity = ({ turn, placeId, sourceId, minor, text }) =>
    JSON.stringify([turn, placeId, sourceId, minor?.title ?? text]);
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
    const key = `${sheet.actor}:journal:${memory.seq ?? identity(memory)}`;
    journal.set(identity(memory), key);
    add(key, memory, memory.level);
  }
  for (const arc of sheet.completed) {
    for (const entry of arc.entries) {
      const key = journal.get(identity(entry)) ?? entry.eventId ?? identity(entry);
      add(key, entry, arc.level);
    }
  }
  return [...cards.values()].reverse().sort((a, b) => b.turn - a.turn);
}

export function memoriesSection(chain, paragraphs, { selected, art, retry }) {
  const { section, add } = lifeSection(chain, "memories");
  section.className = "sheet-section sheet-memories";
  const heading = add("div", "", "sheet-heading");
  add("h3", "Memories", "", heading);
  const total = paragraphs.length;
  if (!total) {
    add("p", "No postcards yet.", "sheet-note");
    return section;
  }
  const places = paragraphs.map(place => ({ ...place, picture: art(place.id) }));
  const count = add("span", "", "sheet-count", heading);
  const strip = total > 1 && add("div", "", "postcard-strip");
  const card = add("article", "", "postcard");
  card.tabIndex = -1;
  card.setAttribute("aria-live", "polite");
  card.setAttribute("aria-atomic", "true");
  let index = Math.max(0, places.findIndex(place => place.id === selected));
  const picture = (parent, place, size) => {
    if (!place.picture) return;
    const img = add("img", "", "", parent);
    img.alt = "";
    img.loading = "lazy";
    img.src = imageUrl(place.picture, size);
  };
  function show(next, focus = false) {
    if (strip) {
      const old = strip.children[index];
      old.setAttribute("aria-pressed", "false");
      old.tabIndex = -1;
    }
    index = (next + total) % total;
    const place = places[index];
    count.textContent = total === 1 ? "1 postcard" : `${index + 1} / ${total}`;
    if (strip) {
      const current = strip.children[index];
      current.setAttribute("aria-pressed", "true");
      current.tabIndex = 0;
      if (focus) current.focus({ preventScroll: true });
      if (card.isConnected) current.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
    write(place);
    if (card.isConnected) section.scrollIntoView({ block: "nearest" });
  }
  function write(place) {
    card.dataset.postcard = place.id;
    card.replaceChildren();
    picture(card, place, "phone");
    const letter = add("div", "", "", card);
    add("h4", place.name, "memory-place", letter);
    if (place.text) letter.append(markedLine(place));
    else if (place.state === "passed") add("p", `I passed through ${place.name}.`, "", letter);
    else if (place.state === "pending") add("p", "Remembering…", "", letter);
    else {
      add("p", "This recollection couldn’t be loaded.", "", letter);
      const button = add("button", "Try again", "", letter);
      button.type = "button";
      button.onclick = retry;
    }
  }
  if (strip) {
    strip.setAttribute("role", "toolbar");
    strip.setAttribute("aria-label", "Postcards by location");
    for (const step of [-1, 1]) {
      const button = add("button", step < 0 ? "←" : "→", "", heading);
      button.type = "button";
      button.setAttribute("aria-label", step < 0 ? "Previous postcard" : "Next postcard");
      button.onclick = () => show(index + step);
    }
    for (const [i, place] of places.entries()) {
      const button = add("button", "", "", strip);
      button.type = "button";
      button.tabIndex = -1;
      button.setAttribute("aria-pressed", "false");
      picture(button, place, "card");
      add("span", place.name, "", button);
      button.onclick = () => show(i);
    }
    strip.onkeydown = event => {
      const next = { ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: total - 1 }[event.key];
      if (next === undefined || event.altKey || event.metaKey || event.ctrlKey) return;
      event.preventDefault();
      show(next, true);
    };
  }
  show(index);
  return section;
}
