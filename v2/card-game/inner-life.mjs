import { currentActor, nameOf, profiles, humanAvatar } from "./rules.mjs";
import { witnessedBy } from "./memory.mjs";
import { groundedInner, unfoundBlur } from "./speech-knowledge.mjs";

// Screen older saved thoughts.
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


export function placeMemories(world, actor = currentActor(world), known = () => true) {
  const places = new Map();
  for (const r of witnessedBy(world, actor).sort((x, y) => y.seq - x.seq)) {
    if (!known(r.place) || !profiles[r.place]) continue;
    if (!places.has(r.place)) places.set(r.place, { id: r.place, name: nameOf(r.place), lines: [] });
    places.get(r.place).lines.push({
      text: r.text.replace(/^World: /u, ""),
      mentions: r.mentions.filter((id) =>
        id !== actor && known(id) && ["avatar", "item"].includes(profiles[id]?.kind)),
    });
  }
  return [...places.values()];
}

export function innerLifeChain(world, actor = currentActor(world), read = (text) => text, known = () => true) {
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
    dreams: shown(newestFirst(inner.dreams)).slice(0, 4),
    description: read(avatar?.text || ""),
    persona: shown([inner.persona])[0] || "",
    memories: placeMemories(world, actor, known).map((place) => ({
      id: place.id,
      name: read(place.name),
      lines: place.lines.map((line) => ({
        text: read(blur(line.text)),
        marks: [...new Set(line.mentions.map((id) => read(nameOf(id))))],
      })),
    })),
  };
}

function lifeSection(chain, label) {
  const section = document.createElement("section");
  section.className = "inner-life";
  section.setAttribute("aria-label", `${chain.name}'s ${label}`);
  const add = (tag, text, className) => {
    const node = document.createElement(tag);
    node.textContent = text;
    if (className) node.className = className;
    section.append(node);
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
  for (const line of chain.dreams) add("p", line);
  if (!chain.dreams.length) add("p", "None yet.", "sheet-note");
  return section;
}

const escaped = (text) => text.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
function markedLine(line) {
  const p = document.createElement("p");
  const marks = line.marks.filter(Boolean).sort((a, b) => b.length - a.length);
  if (!marks.length) {
    p.textContent = line.text;
    return p;
  }
  const pattern = new RegExp(`(${marks.map(escaped).join("|")})`, "u");
  for (const [index, part] of line.text.split(pattern).entries()) {
    if (!part) continue;
    if (index % 2) {
      const mark = document.createElement("strong");
      mark.textContent = part;
      p.append(mark);
    } else p.append(part);
  }
  return p;
}

export function memoriesSection(chain) {
  const { section, add } = lifeSection(chain, "memories");
  add("h3", "Memories");
  for (const place of chain.memories) {
    add("h4", place.name, "memory-place");
    for (const line of place.lines) section.append(markedLine(line));
  }
  if (!chain.memories.length) add("p", "None yet.", "sheet-note");
  return section;
}
