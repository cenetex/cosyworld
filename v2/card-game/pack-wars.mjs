import { FACTION_GUARD_KEYS, factionProblems } from "./faction-schema.mjs";
const record = (v) => v && typeof v === "object" && !Array.isArray(v);
const owns = (o, key) => record(o) && typeof key === "string" && Object.hasOwn(o, key);
const idOk = (v) => typeof v === "string" && /^[a-z][a-z0-9-]{0,79}$/.test(v);
const textOk = (v, max) => typeof v === "string" && v.trim().length > 0 && v.length <= max;
const only = (o, keys) => record(o) && Object.keys(o).every((k) => keys.includes(k));

export const warBough = (war) => war.item;
export const warOffer = (war) => `${war.id}-offer`;
export const warPeace = (war) => `${war.id}-peace`;
export const sameWar = (war, factions) =>
  Array.isArray(factions) && factions.length === 2 && factions[0] !== factions[1] &&
  factions.every((id) => war.factions.includes(id));
export const declaredWar = (pack, factions) =>
  (pack.wars || []).find((war) => sameWar(war, factions));

const capital = (text) => text[0].toUpperCase() + text.slice(1);
const article = (name) => (/^[AEIOU]/u.test(name) ? `an ${name}` : `a ${name}`);

function warChoices(pack, war) {
  const [a, b] = war.factions.map((id) => pack.factions[id]);
  const offerer = pack.avatars[a.leader],
    receiver = pack.avatars[b.leader];
  const truce = pack.items[war.item],
    name = war.bough ?? truce.name,
    bough = warBough(war);
  const atWar = { kind: "at_war", factions: war.factions };
  const offer = {
    id: warOffer(war),
    subject: a.leader,
    at: offerer.place,
    on: "talk",
    humanOnly: true,
    text: `${offerer.name} puts ${article(name)} in your hands. “Carry it to ${receiver.name}. If ${b.name} take it, ${a.name} and ${b.name} are at peace.”`,
    fullHandsText: `${offerer.name} holds out ${article(name)}, but your hands are full.`,
    requires: [
      atWar,
      {
        kind: "any",
        conditions: [
          { kind: "holding", item: bough, actor: a.leader },
          { kind: "item_at", item: bough, place: offerer.place },
        ],
      },
    ],
    effects: [{ kind: "give_item", item: bough }],
  };
  const peace = {
    id: warPeace(war),
    subject: b.leader,
    at: receiver.place,
    on: "give",
    humanOnly: true,
    text: war.text ?? `${receiver.name} takes the ${name} and lays it down. ${capital(a.name)} and ${b.name} are at peace.`,
    requires: [atWar, { kind: "holding", item: bough, role: "actor" }],
    effects: [
      { kind: "make_peace", factions: war.factions },
      { kind: "place_item", item: bough, place: receiver.place },
      { kind: "trust", level: 2 },
    ],
  };
  return { choices: [offer, peace] };
}

export function expandWars(pack) {
  if (!Array.isArray(pack.wars) || !record(pack.factions)) return pack;
  const choices = [...(pack.choices || [])];
  const release = pack.release && { ...pack.release, choices: [...pack.release.choices] };
  for (const war of pack.wars) {
    const made = warChoices(pack, war);
    choices.push(...made.choices);
    release?.choices.push(...made.choices.map((c) => c.id));
  }
  return { ...pack, choices, ...(release && { release }) };
}

export function warConditionOk(pack, c) {
  return only(c, ["kind", "factions"]) && Boolean(declaredWar(pack, c.factions));
}
export const makePeaceOk = (pack, e) =>
  only(e, ["kind", "factions"]) && Boolean(declaredWar(pack, e.factions));

export function warProblems(pack) {
  const problems = [];
  const check = (ok, message) => ok || problems.push(`${pack.id}: ${message}`);
  if (pack.factions === undefined && pack.wars === undefined) return problems;
  const factions = pack.factions;
  const sides = Object.values(record(factions) ? factions : {});
  const members = sides.flatMap((f) => (Array.isArray(f?.members) ? f.members : []));
  check(
    record(factions) && sides.length >= 2 && sides.length <= 16 &&
      Object.entries(factions).every(([id, f]) =>
        idOk(id) && only(f, ["name", "leader", "members", "rivals", "shield", "shieldHome", "lands", ...FACTION_GUARD_KEYS]) && textOk(f.name, 40) &&
        Array.isArray(f.members) && f.members.length >= 1 && f.members.length <= 24 &&
        f.members.every((m) => owns(pack.avatars, m)) && f.members.includes(f.leader)) &&
      new Set(members).size === members.length,
    "factions need a name, a leader among their members, and residents in one faction each",
  );
  check(
    sides.every((f) => f?.rivals === undefined || (Array.isArray(f.rivals) && f.rivals.length === 2 &&
      f.rivals.flat().length && f.rivals.every((line) => [line].flat().length && [line].flat().every((id) => owns(pack.avatars, id))) &&
      new Set(f.rivals.flat()).size === f.rivals.flat().length)),
    "faction rivals are two lines of the pack's avatars, each named once",
  );
  const lands = sides.flatMap((f) => (Array.isArray(f?.lands) ? f.lands : []));
  check(
    sides.every((f) => f?.lands === undefined || (Array.isArray(f.lands) && f.lands.length >= 1 && f.lands.length <= 48 &&
      f.lands.every((place) => owns(pack.places, place)))) && new Set(lands).size === lands.length,
    "faction lands are the pack's own places, each ruled by one faction",
  );
  const wars = Array.isArray(pack.wars) ? pack.wars : [];
  check(
    Array.isArray(pack.wars) && wars.length >= 1 && wars.length <= 8 &&
      new Set(wars.map((w) => w?.id)).size === wars.length &&
      wars.every((war, i) =>
        only(war, ["id", "factions", "item", "bough", "text"]) && idOk(war.id) &&
        sameWar(war, war.factions) && war.factions.every((id) => owns(factions, id)) &&
        wars.findIndex((other) => sameWar(other, war.factions)) === i &&
        owns(pack.items, war.item) && pack.items[war.item].type === undefined &&
        textOk(pack.items[war.item].name, 80) &&
        (war.text === undefined || textOk(war.text, 400)) &&
        (war.bough === undefined || textOk(war.bough, 40)) &&
        [warOffer(war), warPeace(war)].every((id) => (pack.choices || []).some((c) => c.id === id))),
    "wars need an id, two factions, a truce item, and their compiled bough and choices",
  );
  return [...problems, ...factionProblems(pack)];
}
