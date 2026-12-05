import { currentActor, nameOf, profiles, humanAvatar, witnessedBy } from "./rules.mjs";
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


const HANDLING = { take: [1, "takes"], drop: [-1, "puts"] };
const counted = (text, n) => (n > 1 ? text.replace(/\.?$/u, ` (${n} times).`) : text);

export function summarizePlace(records, { nameOf: name, kindOf }) {
  const lines = new Map();
  const record = (key, r, text, mentions) => {
    const line = lines.get(key) ?? { count: 0 };
    lines.set(key, { count: line.count + 1, seq: r.seq, text, mentions });
  };
  const held = new Map();
  for (const r of [...records].sort((x, y) => x.seq - y.seq)) {
    const text = r.text.replace(/^World: /u, "");
    const [actor, other] = r.mentions;
    const [shift, word] = HANDLING[r.verb] ?? [];
    if (r.verb === "move") continue;
    if (shift && kindOf(other) === "item" && text.startsWith(`${name(actor)} ${word} `)) {
      const key = `${actor}|${other}`;
      const tally = held.get(key) ?? { net: 0 };
      held.set(key, { ...tally, net: tally.net + shift, [shift]: { r, text } });
    } else if (r.verb === "talk" && other)
      record(`talk|${actor}|${other}`, r, `${name(actor)} talks with ${name(other)}.`, [actor, other]);
    else record(text, r, text, r.mentions);
  }
  for (const [key, { net, ...last }] of held) {
    if (!net) continue;
    const { r, text } = last[Math.sign(net)];
    lines.set(key, { count: 1, seq: r.seq, text, mentions: r.mentions });
  }
  return [...lines.values()]
    .sort((x, y) => y.seq - x.seq)
    .map(({ count, seq, text, mentions }) => ({ seq, text: counted(text, count), mentions }));
}

export function placeMemories(world, actor = currentActor(world), known = () => true) {
  const byPlace = Map.groupBy(
    witnessedBy(world, actor).filter((r) => known(r.place) && profiles[r.place]),
    (r) => r.place,
  );
  const kindOf = (id) => profiles[id]?.kind;
  const shown = (id) => id !== actor && known(id) && ["avatar", "item"].includes(kindOf(id));
  const places = [...byPlace].map(([id, records]) => {
    const lines = summarizePlace(records, { nameOf, kindOf });
    return {
      id,
      name: nameOf(id),
      seq: lines[0]?.seq ?? Math.max(...records.map((r) => r.seq)),
      lines: lines.map(({ text, mentions }) => ({ text, mentions: mentions.filter(shown) })),
    };
  });
  const order = (x, y) => y.seq - x.seq;
  return [
    ...places.filter((p) => p.lines.length).sort(order),
    ...places.filter((p) => !p.lines.length).sort(order),
  ].map(({ id, name, lines }) => ({ id, name, lines }));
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
  const passed = chain.memories.filter((place) => !place.lines.length).map((place) => place.name);
  for (const place of chain.memories.filter((p) => p.lines.length)) {
    add("h4", place.name, "memory-place");
    for (const line of place.lines) section.append(markedLine(line));
  }
  const note = !chain.memories.length
    ? "None yet."
    : passed.length
      ? `Passed through: ${passed.join(", ")}.`
      : "";
  if (note) add("p", note, "sheet-note");
  return section;
}
