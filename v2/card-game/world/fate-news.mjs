import { entityActive, packDefinitions, packPeople } from "../pack-registry.mjs";
import { controlledByHuman, humanPresent } from "../human-cast.mjs";
import { recordFate } from "../knowledge.mjs";
import { nameOf } from "./catalog.mjs";

const living = (s, id) => Boolean(s.actors[id]) && entityActive(s, id) && !s.actors[id].fate && !s.actors[id].sleeping &&
  (!controlledByHuman(s, id) || humanPresent(s, id));
const present = (s, place) => Object.keys(s.actors).filter((id) => s.actors[id].place === place && living(s, id));
const inside = (id) => nameOf(id).replace(/^The\b/u, "the");
const names = ([first, ...rest]) => [nameOf(first), ...rest.map(inside)].join(" and ");

const buries = (entry, dead) => entry.choiceId
  ? packDefinitions.find((pack) => pack.id === entry.packId)?.choices
    ?.find((choice) => choice.id === entry.choiceId)?.effects
    ?.some((effect) => effect.kind === "bury" && effect.actor === dead)
  : entry.verb === "bury" && entry.targetId === dead;

function tell(s, log, place, subject, text, fate, { told = null, also = [] } = {}) {
  const witnesses = [...new Set([...present(s, place), subject, ...also])].sort();
  log(s, "World", text, { kind: "narration", actorId: subject, locationId: place, witnesses });
  recordFate(s, s.log.at(-1), { text, fate, witnesses, told });
}

export function settleFateNews(s, before, log) {
  for (const [id, actor] of Object.entries(s.actors)) {
    const prior = before.actors?.[id];
    if (!prior) continue;
    const { doom, fate } = actor;
    if (doom && !prior.doom && !prior.fate) {
      const seer = packPeople[doom.by]?.prophesies && s.actors[doom.by] ? doom.by : null;
      tell(s, log, actor.place, id, `The Death Curse fell on ${inside(id)}.`,
        { kind: "doomed", subject: id, seer }, { also: seer ? [seer] : [] });
    }
    if (fate && !prior.fate) {
      const by = doom && s.actors[doom.by] && doom.by !== id ? ` laid by ${inside(doom.by)}` : "";
      tell(s, log, fate.place ?? actor.place, id,
        doom ? `${nameOf(id)} died of the Death Curse${by}.` : `${nameOf(id)} died and became a shade.`,
        { kind: "died", subject: id, seer: null }, { told: fate.mourner ?? null });
    }
    if (fate?.state === "grave" && prior.fate?.state !== "grave") {
      const entry = s.log.findLast((e) => e.turn === s.turn && !e.generated && s.actors[e.actorId] && buries(e, id));
      if (!entry) continue;
      const party = entry.verb === "give" && entry.targetId !== id && s.actors[entry.targetId]
        ? [entry.actorId, entry.targetId] : [entry.actorId];
      recordFate(s, entry, {
        text: `${names(party)} buried ${inside(id)}.`,
        fate: { kind: "buried", subject: id, seer: null },
        witnesses: [...new Set([...(entry.witnesses ?? entry.cast ?? []), ...party, id])]
          .filter((other) => other === id || living(s, other)).sort(),
      });
    }
  }
}
