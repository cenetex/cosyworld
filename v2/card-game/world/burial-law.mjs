import sea from "../sea-story.json" with { type: "json" };
import rite from "../polynices.json" with { type: "json" };
import { entityActive } from "../pack-registry.mjs";
import { humanAvatar } from "../human-cast.mjs";
import { openGateOnTalk } from "../gate-presence.mjs";
import { installKnowledge, witnessKnowledge } from "../knowledge.mjs";
import { nameOf } from "./catalog.mjs";
export { lawJudged, lawSeen } from "./law-state.mjs";

const KING = "greek-creon", PALACE = "greek-palace", SHOVEL = "greek-shovel";
const flags = (s) => s?.packs?.[rite.pack]?.flags || {};
const buried = (s) => flags(s)[rite.buried] === true;
const at = (s, id, place) => s.actors?.[id]?.place === place && entityActive(s, id) && !s.actors[id].fate;
const here = (s, place) => Object.keys(s.actors).filter((id) => at(s, id, place));
const turns = (s, record, within) => record === undefined || (Boolean(record) && typeof record === "object" &&
  Object.entries(record).every(([id, t]) => within.includes(id) && Number.isSafeInteger(t) && t >= 0 && t <= s.turn));

export function validBurialLaw(s) {
  const law = s.burialLaw;
  if (law === undefined) return true;
  return Boolean(law) && typeof law === "object" && buried(s) &&
    Object.keys(law).every((k) => ["by", "seen", "judged"].includes(k)) &&
    Array.isArray(law.by) && law.by.length > 0 && new Set(law.by).size === law.by.length &&
    law.by.every((id) => s.actors?.[id]) && turns(s, law.seen, law.by) && turns(s, law.judged, law.by);
}

function buriers(before) {
  const giver = before.items?.[SHOVEL]?.holder;
  return [giver, sea.antigone].filter((id, i, all) =>
    id && all.indexOf(id) === i && before.actors?.[id]?.place === rite.grave);
}

function scene(s, log, place, actorId, text, fact, also = []) {
  installKnowledge(s);
  const present = here(s, place);
  log(s, "World", text, { kind: "narration", actorId, locationId: place, cast: present,
    witnesses: [...new Set([...present, ...also])].sort(), consequence: true });
  witnessKnowledge(s, { ...s.log.at(-1), text: fact });
}

const kingKnows = (s, id) => Object.hasOwn(s.burialLaw.seen || {}, id) ||
  Object.keys(s.knowledge?.known?.[KING] || {}).some((fact) => {
    const source = s.knowledge.facts[fact]?.source;
    return source?.actorId === id && source.locationId === rite.grave;
  });

function sighting(s, log, id) {
  const name = nameOf(id), trust = (s.actors[KING].trust ??= {});
  (s.burialLaw.seen ??= {})[id] = s.turn;
  trust[id] = Math.max(1, trust[id] ?? 0);
  openGateOnTalk(s, sea.guard, id);
  scene(s, log, sea.gate, id, `The guard steps into ${name}'s way and sees fresh earth on ${name}'s hands. ` +
    `“Nobody goes out to the dead.” He sends a boy running to the palace, and stands aside to let ${name} in.`,
  `The guard saw fresh earth on ${name}'s hands at the gate, and sent word to the king.`, [KING]);
}

function judgement(s, log, id) {
  const name = nameOf(id), player = humanAvatar(id);
  (s.burialLaw.judged ??= {})[id] = s.turn;
  if (!player) {
    for (const item of Object.values(s.items)) if (item.holder === id) item.holder = PALACE;
    delete s.actors[id].heldItem;
  }
  const end = player
    ? `“You will not pass my gate again.” The guards walk ${name} out of the court.`
    : `“Take ${name} to the rock.” The guards lead ${name} out, and the doors close behind them.`;
  scene(s, log, PALACE, id, `Creon's guards bring ${name} before him. “You knew my order.” ` +
    `“Everyone in Thebes knew it,” says ${name}. “It was yours, not the gods'.” ` +
    `Creon looks at ${name} a long time, and the court is silent. ${end}`,
  player ? `Creon judged ${name} for the burial and barred ${name} from the gate.`
    : `Creon judged ${name} for the burial and sent ${name} to the rock.`);
}

export function settleBurialLaw(s, before, log) {
  if (!s.packs?.[rite.pack]) return;
  if (!s.burialLaw && buried(s) && !buried(before) && flags(s)["greek-writ-carried"] !== true) {
    const by = buriers(before);
    if (by.length) s.burialLaw = { by };
  }
  const law = s.burialLaw;
  if (!law) return;
  for (const id of law.by) {
    const who = s.actors[id];
    if (!Object.hasOwn(law.seen || {}, id) && who?.place === sea.gate && who.cameFrom === sea.field && at(s, sea.guard, sea.gate))
      sighting(s, log, id);
    if (!Object.hasOwn(law.judged || {}, id) && who?.place === PALACE && at(s, KING, PALACE) && kingKnows(s, id))
      judgement(s, log, id);
  }
}
