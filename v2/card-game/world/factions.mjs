import compiled from "../packs.json" with { type: "json" };
import { declaredWar, sameWar } from "../pack-wars.mjs";
import { becameOf, wasOf } from "../pack-registry.mjs";

const PACKS = compiled.packs.filter((pack) => Array.isArray(pack.wars));
const WARS = PACKS.flatMap((pack) =>
  pack.wars.map((war) => ({
    id: war.id,
    pack: pack.id,
    factions: war.factions,
    sides: war.factions.map((id) => new Set(pack.factions[id].members)),
  })),
);

export const peaceKeys = (pack) => (Array.isArray(pack.wars) ? ["peace"] : []);
export const newPeace = (pack) => (Array.isArray(pack.wars) ? { peace: [] } : {});
const ended = (s, war) => Boolean(s.packs?.[war.pack]?.peace?.includes(war.id));

export function atWar(s, packId, factions) {
  const pack = PACKS.find((p) => p.id === packId),
    war = pack && declaredWar(pack, factions);
  return Boolean(war) && !s.packs?.[packId]?.peace?.includes(war.id);
}

export function makePeace(s, packId, factions) {
  const pack = PACKS.find((p) => p.id === packId),
    war = pack && declaredWar(pack, factions),
    state = s.packs?.[packId];
  if (war && Array.isArray(state?.peace) && !state.peace.includes(war.id))
    state.peace = [...state.peace, war.id].sort();
}

export const hostile = (s, a, b) =>
  a !== b &&
  WARS.some(
    (war) =>
      !ended(s, war) &&
      [[0, 1], [1, 0]].some(([x, y]) =>
        wasOf(s, a).some((id) => war.sides[x].has(id)) && wasOf(s, b).some((id) => war.sides[y].has(id))),
  );

export function* warOpponents(s, faction) {
  for (const war of WARS) {
    const side = war.factions.indexOf(faction);
    if (side !== -1 && !ended(s, war)) for (const id of war.sides[1 - side]) yield becameOf(s, id);
  }
}

export const peaceFrom = (pack, receipts = {}) =>
  (pack.wars || [])
    .filter((war) =>
      (pack.choices || []).some(
        (c) =>
          Object.hasOwn(receipts, c.id) &&
          c.effects.some((e) => e.kind === "make_peace" && sameWar(war, e.factions)),
      ),
    )
    .map((war) => war.id)
    .sort();

export function validPeace(pack, state) {
  if (!Array.isArray(pack.wars)) return !Object.hasOwn(state, "peace");
  return (
    Array.isArray(state.peace) &&
    state.peace.join() === peaceFrom(pack, state.receipts).join()
  );
}

export function settlePeace(s) {
  for (const pack of PACKS) {
    const state = s.packs?.[pack.id];
    if (state?.receipts) state.peace = peaceFrom(pack, state.receipts);
  }
}
