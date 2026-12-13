import { arcanaCards, currentActor, nameOf, profiles, humanAvatar, witnessedBy, witnessedDialogue } from "./rules.mjs";
import { signedMemoryLine } from "./signed-words.mjs";
import { placeEvidence } from "./place-evidence.mjs";
import { groundedInner, unfoundBlur } from "./speech-knowledge.mjs";
import { glimpseCompanion, paintGlimpse } from "./glimpse-card.mjs";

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
  const note = (key, r, text, mentions, encounter) => {
    const line = lines.get(key) ?? { count: 0 };
    lines.set(key, { count: line.count + 1, seq: r.seq, text, mentions, ...(encounter && { encounter }) });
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
      if (kindOf(actor) !== "avatar" || kindOf(other) !== "avatar") continue;
      const encounter = `${name(actor)} talks with ${name(other)}.`;
      if (text.startsWith(`${name(actor)} has a conversation with ${name(other)}.`))
        note(`talk|${actor}|${other}`, r, encounter, [actor, other]);
      else note(`${encounter} ${text}`, r, text, r.mentions, encounter);
    } else note(text, r, text, r.mentions);
  }
  for (const [key, { net, ...last }] of held) {
    if (!net) continue;
    const { r, text } = last[Math.sign(net)];
    lines.set(key, { count: 1, seq: r.seq, text, mentions: r.mentions });
  }
  return [...lines.values()]
    .sort((x, y) => y.seq - x.seq)
    .map(({ count, text, ...record }) => ({ ...record, text: counted(text, count) }));
}

export function placeMemories(world, actor = currentActor(world), known = () => true) {
  const byPlace = Map.groupBy(
    witnessedBy(world, actor).filter((r) => known(r.place) && profiles[r.place]),
    (r) => r.place,
  );
  const kindOf = (id) => profiles[id]?.kind;
  const shown = (id) => id !== actor && known(id) && ["avatar", "item"].includes(kindOf(id));
  const speech = Map.groupBy(
    witnessedDialogue(world, actor).filter((r) => known(r.place) && profiles[r.place] &&
      (r.actorId === actor || known(r.actorId))),
    (r) => r.place,
  );
  const places = [...new Set([...byPlace.keys(), ...speech.keys()])].map((id) => {
    const records = byPlace.get(id) ?? [];
    const lines = summarizePlace(records, { nameOf, kindOf });
    const dialogue = speech.get(id) ?? [];
    return {
      id,
      name: nameOf(id),
      seq: Math.max(lines[0]?.seq ?? records.at(-1)?.seq ?? 0, ...dialogue.map((r) => r.seq)),
      lines: lines.map(({ text, mentions, encounter }) => ({
        text, mentions: mentions.filter(shown), ...(encounter && { encounter }),
      })),
      ...(dialogue.length && { dialogue }),
    };
  });
  const passed = (p) => !p.lines.length && !p.dialogue;
  return places.sort((a, b) => Number(passed(a)) - Number(passed(b)) || b.seq - a.seq)
    .map(({ seq, ...place }) => place);
}

function visibleUtterance(line, read) {
  const visible = read(line.text, line);
  if (!visible) return [];
  const { actorId, turn, seq, generated } = line;
  if (visible === line.text) return [{ actorId, turn, seq, text: visible, generated }];
  const sentences = line.text.match(/[^.!?…]+(?:[.!?…]+[”"’']*|$)/gu) ?? [];
  const text = /\b(?:someone|something|a place)\b/iu.test(visible)
    ? visible
    : sentences.map((part) => part.trim()).filter((part) => part && visible.includes(part))
      .sort((a, b) => b.length - a.length)[0];
  return text ? [{ actorId, turn, seq, text, generated, source: line.text }] : [];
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
    dreams: (inner.dreams ?? []).slice().reverse().map(({ card, text, locked }) => ({
      card,
      locked,
      text: text === arcanaCards[card]?.dream ? read(text) : shown([text])[0] || "",
    })).filter(({ card, text }) => card || text).slice(0, 4),
    description: read(avatar?.text || ""),
    persona: shown([inner.persona])[0] || "",
    memories: placeMemories(world, actor, known).map((place) => ({
      id: place.id,
      name: read(place.name),
      evidence: placeEvidence(world, actor, place.id, { journal: true, read: (text) => read(blur(text)) }).join("\n"),
      ...(place.dialogue && { dialogue: place.dialogue.flatMap((line) => visibleUtterance(line, read)) }),
      lines: place.lines.map((line) => ({
        text: read(blur(line.text)),
        ...(line.encounter && { encounter: read(blur(line.encounter)) }),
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
const MEMORIES_PER_OPEN = 16;
const MEMORY_TIMEOUT = 610_000;
const BODY_BYTES = 64 * 1024;

function memoryEvidence(lines) {
  const evidence = [];
  let length = 0;
  for (const line of lines) {
    const text = line.text.replace(/([!?]?) \(\d+ times\)\.$/u, (_, end) => end || ".").trim();
    if (!text || text.length > 650 || /[\u0000-\u001f\u007f]/u.test(text)) continue;
    const entries = line.encounter ? [text, line.encounter] : [text];
    const size = entries.reduce((sum, value) => sum + value.length + 1, 0);
    if (length + size > 1200 || evidence.length + entries.length > 8) continue;
    evidence.push(...entries);
    length += size;
    if (evidence.length === 8) break;
  }
  return evidence.reverse().join("\n");
}

function memoryDialogue(lines, sharedWorld) {
  const dialogue = [];
  let length = 0;
  for (const line of [...lines].sort((a, b) => b.seq - a.seq)) {
    const { actorId, turn, text } = line;
    if (!text || text.length > 600 || length + text.length > 2400) continue;
    const signed = sharedWorld ? undefined : signedMemoryLine({ actorId, turn, text: line.source ?? text });
    if (line.generated && !sharedWorld && !signed) continue;
    const source = sharedWorld ? undefined : line.source;
    dialogue.push({ actorId, turn, text, ...(signed && { signed }), ...(source && { source }) });
    length += text.length;
    if (dialogue.length === 8) break;
  }
  return dialogue.reverse();
}

async function requestMemoryProse(actor, places, signal, world) {
  const response = await fetch("/card-game/memory-summaries", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ actor, places, world }),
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
  async function fetchBatch(actor, places, active, sharedWorld) {
    const signal = AbortSignal.any([active.signal, AbortSignal.timeout(MEMORY_TIMEOUT)]);
    try {
      const summaries = await request(actor, places, signal, sharedWorld);
      if (controller !== active || signal.aborted) return;
      if (!Array.isArray(summaries)) {
        paused = true;
        return;
      }
      for (const place of places) {
        const { id } = place;
        const text = summaries.find((summary) => summary?.id === id)?.text;
        if (memoryProseFits(text)) cache.set(id, { key: JSON.stringify(place), text: text.trim() });
      }
    } catch {
      if (controller === active) paused = true;
    } finally {
      if (controller === active) {
        for (const place of places) attempted.set(place.id, JSON.stringify(place));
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
    show(worldKey, actor, places, read = (text) => text, sharedWorld) {
      const nextScope = JSON.stringify([worldKey, actor]);
      if (nextScope !== scope) {
        close();
        cache.clear();
        scope = nextScope;
      }
      const pending = [];
      const encoder = new TextEncoder();
      let bytes = encoder.encode(JSON.stringify({ actor, world: sharedWorld, places: [] })).length;
      const paragraphs = places.map(({ id, name, lines, dialogue = [], evidence = memoryEvidence(lines) }) => {
        const heard = memoryDialogue(dialogue, sharedWorld);
        const place = { id, evidence, ...(heard.length && { dialogue: heard }) };
        const key = JSON.stringify(place);
        const saved = cache.get(id);
        const marks = [...new Set([...lines.flatMap((line) => line.marks),
          ...heard.filter((line) => line.actorId !== actor).map((line) => read(nameOf(line.actorId)))])];
        if (saved?.key === key) return { id, name, marks, text: read(saved.text), state: "ready" };
        if (!evidence && !lines.length && !dialogue.length) return { id, name, marks, text: "", state: "passed" };
        const canRequest = (evidence || heard.length) && !paused && attempted.get(id) !== key &&
          (attempted.has(id) || attempted.size + pending.length < MEMORIES_PER_OPEN);
        if (canRequest && pending.length < MEMORY_BATCH) {
          const size = encoder.encode(key).length + 1;
          if (bytes + size <= BODY_BYTES) {
            pending.push(place);
            bytes += size;
          } else if (!pending.length) return { id, name, marks, text: "", state: "unavailable" };
        }
        return { id, name, marks, text: "", state: canRequest ? "pending" : "unavailable" };
      });
      if (!controller && pending.length) {
        controller = new AbortController();
        void fetchBatch(actor, pending, controller, sharedWorld);
      }
      return paragraphs;
    },
  };
}

export function memoriesSection(chain, paragraphs, retry) {
  const { section, add } = lifeSection(chain, "memories");
  add("h3", "Memories");
  const passed = paragraphs.filter((place) => place.state === "passed").map((place) => place.name);
  const missing = paragraphs.some((place) => place.state === "unavailable");
  for (const place of paragraphs.filter((place) => place.state !== "passed")) {
    add("h4", place.name, "memory-place");
    if (place.text) section.append(markedLine(place));
    else if (place.state === "pending") add("p", "Remembering…", "sheet-note");
  }
  if (missing) add("p", "Some memories couldn’t be loaded.", "sheet-note");
  if (retry && missing) {
    const button = add("button", "Retry recollections");
    button.type = "button";
    button.onclick = retry;
  }
  if (passed.length || !paragraphs.length)
    add("p", passed.length ? `I passed through ${new Intl.ListFormat("en").format(passed)}.` : "None yet.", "sheet-note");
  return section;
}
