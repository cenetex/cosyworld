import { currentActor, nameOf, profiles, humanAvatar, witnessedBy } from "./rules.mjs";
import { groundedInner, unfoundBlur } from "./speech-knowledge.mjs";
import { glimpseCompanion, paintGlimpse } from "./glimpse-card.mjs";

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
  const note = (key, r, text, mentions) => {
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
    } else if (r.verb === "talk") {
      if (kindOf(actor) === "avatar" && kindOf(other) === "avatar")
        note(`talk|${actor}|${other}`, r, `${name(actor)} talks with ${name(other)}.`, [actor, other]);
    } else note(text, r, text, r.mentions);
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
    dreams: (inner.dreams ?? []).slice().reverse().map(({ card, text }) => ({
      card,
      text: shown([text])[0] || "",
    })).filter(({ card, text }) => card || text).slice(0, 4),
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
  for (const { card, text } of chain.dreams) {
    if (!card) {
      add("p", text);
      continue;
    }
    const row = add("div", "");
    row.dataset.dreamEntry = "";
    paintGlimpse(row, glimpseCompanion({ kind: "arcanum", id: card }), { nameOf });
    if (text) add("p", text, "", row);
  }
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

const MEMORY_BATCH = 8;
const MEMORY_CACHE = 64;
// The narrator bounds its own model call (up to ten minutes for a local model).
const MEMORY_TIMEOUT = 610_000;

function memoryEvidence(lines) {
  const evidence = [];
  let length = 0;
  for (const line of lines) {
    const text = line.text.replace(/([!?]?) \(\d+ times\)\.$/u, (_, end) => end || ".").trim();
    if (!text || text.length > 400 || /[\u0000-\u001f\u007f]/u.test(text)) continue;
    if (length + text.length > 600) continue;
    evidence.push(text);
    length += text.length + 1;
    if (evidence.length === 8) break;
  }
  return evidence.reverse().join("\n");
}

async function requestMemoryProse(actor, places, signal) {
  const response = await fetch("/card-game/memory-summaries", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ actor, places }),
    signal,
  });
  if (!response.ok) throw new Error("Memory prose unavailable");
  const { summaries } = await response.json();
  return summaries;
}

function memoryProseFits(text) {
  return typeof text === "string" && text.length <= 400 &&
    !/[\u0000-\u001f\u007f]/u.test(text) && !/^\s*(?:[-*]|\d+[.)])\s/u.test(text) &&
    /\b(I|me|my|mine|myself)\b/iu.test(text) && inCharacter(text);
}

function rememberParagraph(cache, id, record) {
  cache.delete(id);
  cache.set(id, record);
  if (cache.size > MEMORY_CACHE) cache.delete(cache.keys().next().value);
}

export function createMemoryProse(update, request = requestMemoryProse) {
  const cache = new Map();
  const attempted = new Map();
  let scope, controller, paused = false, rendered = "";
  function close() {
    controller?.abort();
    controller = null;
    attempted.clear();
    paused = false;
    rendered = "";
  }
  async function fetchBatch(actor, places, active) {
    const signal = AbortSignal.any([active.signal, AbortSignal.timeout(MEMORY_TIMEOUT)]);
    try {
      const summaries = await request(actor, places, signal);
      if (controller !== active || signal.aborted) return;
      if (!Array.isArray(summaries)) {
        paused = true;
        return;
      }
      for (const place of places) {
        const { id } = place;
        const text = summaries.find((summary) => summary?.id === id)?.text;
        if (memoryProseFits(text)) rememberParagraph(cache, id, { key: JSON.stringify(place), text: text.trim() });
      }
    } catch {
      if (controller === active) paused = true;
    } finally {
      if (controller === active) {
        for (const place of places) rememberParagraph(attempted, place.id, JSON.stringify(place));
        controller = null;
        update();
      }
    }
  }
  return {
    close,
    changed(key) {
      if (key === rendered) return false;
      rendered = key;
      return true;
    },
    show(worldKey, actor, places, read = (text) => text) {
      const nextScope = JSON.stringify([worldKey, actor]);
      if (nextScope !== scope) {
        close();
        cache.clear();
        scope = nextScope;
      }
      const pending = [];
      let eligible = 0;
      const paragraphs = places.map(({ id, name, lines }) => {
        const evidence = memoryEvidence(lines);
        const place = { id, evidence };
        const key = JSON.stringify(place);
        const saved = cache.get(id);
        const marks = [...new Set(lines.flatMap((line) => line.marks))];
        if (saved?.key === key) return { id, name, marks, text: read(saved.text), state: "ready" };
        if (!lines.length) return { id, name, marks, text: "", state: "passed" };
        const canRequest = evidence && eligible++ < MEMORY_CACHE && !paused && attempted.get(id) !== key;
        if (canRequest && pending.length < MEMORY_BATCH) pending.push(place);
        return { id, name, marks, text: "", state: canRequest ? "pending" : "unavailable" };
      });
      if (!controller && pending.length) {
        controller = new AbortController();
        void fetchBatch(actor, pending, controller);
      }
      return paragraphs;
    },
  };
}

export function memoriesSection(chain, paragraphs) {
  const { section, add } = lifeSection(chain, "memories");
  add("h3", "Memories");
  const passed = paragraphs.filter((place) => place.state === "passed").map((place) => place.name);
  for (const place of paragraphs.filter((place) => place.state !== "passed")) {
    add("h4", place.name, "memory-place");
    if (place.text) section.append(markedLine(place));
    else add("p", place.state === "pending" ? "Remembering…" : "Recollection unavailable.", "sheet-note");
  }
  if (passed.length || !paragraphs.length)
    add("p", passed.length ? `I passed through ${new Intl.ListFormat("en").format(passed)}.` : "None yet.", "sheet-note");
  return section;
}
