import { applyPackChoice, itemCopies, packBurialChoice, packOn, packPeople, packPlaces, packThings } from "../pack-registry.mjs";
import { restingPlace } from "./resting-place.mjs";
import { usedUp, useUpForGood } from "../item-use.mjs";
import { consume } from "../pack-items.mjs";
import { restForGood } from "./for-good.mjs";
import { hasSpace, itemPlace, rootHolder } from "./items.mjs";
import { bindSoul } from "./astrology.mjs";
import { layCurse } from "./fate-cards.mjs";
import { king, officePlace, officesOf } from "./office.mjs";
import { burialPlace } from "./prophecy.mjs";
import { humanAvatarIds } from "../human-cast.mjs";

// The rite for the dead is three plays, in order, by anyone living at the body:
// Anoint (oil, used up), Shroud (linen, used up), Bury (shovel, kept).
export const RITES = ["anoint", "shroud", "bury"];
const GREEK = {
  anoint: { spent: [["greek-oil-flask"]], kept: [] },
  shroud: { spent: [["greek-shelter-blanket"]], kept: [] },
  bury: { spent: [], kept: [["greek-shovel"]] },
};
const FALLBACK = { anoint: [["oil"]], shroud: [["cloth"]], bury: [] };
const RITE = {
  spent: [...GREEK.anoint.spent, ...GREEK.shroud.spent],
  kept: GREEK.bury.kept,
};

const RITE_ITEMS = new Set([...RITE.spent, ...RITE.kept].flat().flatMap(itemCopies));

const presentAt = (s, place, kinds) =>
  kinds
    .flatMap(itemCopies)
    .find((id) => s.items[id] && !usedUp(s, id) && itemPlace(s, id) === place) ?? null;

const hasGreekRite = (s) =>
  [...RITE_ITEMS].some(
    (id) =>
      Boolean(s.items?.[id]) &&
      (!packThings[id] || (Boolean(s.packs?.[packThings[id].packId]) && packOn(s, packThings[id].packId))),
  );

// Which rites the shade's body has had so far.
export const ritesDone = (s, id) => {
  const done = s.actors[id]?.fate?.rites;
  return Array.isArray(done) ? done : [];
};
export const nextRite = (s, id) =>
  s.actors[id]?.fate?.state === "shade" ? RITES[ritesDone(s, id).length] ?? "bury" : null;

// The things one rite needs at the place, or null while one is missing.
export function riteStepAt(s, place, rite, shade = null) {
  if (!hasGreekRite(s)) {
    const needed = (FALLBACK[rite] ?? []).filter((kinds) => kinds.some((id) => Boolean(s.items?.[id])));
    const kept = needed.map((kinds) => presentAt(s, place, kinds));
    return kept.every(Boolean) ? { spent: [], kept } : null;
  }
  if (playerHome(place, shade)) return homeRiteAt(s, place, rite);
  const step = GREEK[rite];
  if (!step) return null;
  const spent = step.spent.map((kinds) => presentAt(s, place, kinds));
  const kept = step.kept.map((kinds) => presentAt(s, place, kinds));
  return [...spent, ...kept].every(Boolean) ? { spent, kept } : null;
}

// A body that lies at a home outside Greece (a player's attic) can be
// anointed with the Greek olive oil or the hub's own Oil flask, which is kept,
// and shrouded in any linen; it needs no shovel. The Black cloth stays
// Polynices's.
const playerHome = (place, shade) =>
  humanAvatarIds.includes(shade) && packPlaces[place]?.packId !== packThings[RITE.spent[0][0]]?.packId;
const HOME_NEEDS = { anoint: [...GREEK.anoint.spent, ["oil"]], shroud: GREEK.shroud.spent, bury: [] };
function homeRiteAt(s, place, rite) {
  if (rite === "bury") return { spent: [], kept: [] };
  if (rite === "anoint") {
    const greek = presentAt(s, place, GREEK.anoint.spent[0]);
    if (greek) return { spent: [greek], kept: [] };
    const oil = presentAt(s, place, ["oil"]);
    return oil ? { spent: [], kept: [oil] } : null;
  }
  const linen = rite === "shroud" && presentAt(s, place, GREEK.shroud.spent[0]);
  return linen ? { spent: [linen], kept: [] } : null;
}

// The things a rite could use, for those who would bring them.
export function riteNeeds(s, place, rite, shade = null) {
  if (!hasGreekRite(s)) return (FALLBACK[rite] ?? []).flat();
  if (playerHome(place, shade)) return (HOME_NEEDS[rite] ?? []).flat();
  return [...(GREEK[rite]?.spent ?? []), ...(GREEK[rite]?.kept ?? [])].flat();
}

// Every rite at once: kept for callers that ask whether a whole burial could happen here.
export function riteAt(s, place) {
  const steps = RITES.map((rite) => riteStepAt(s, place, rite));
  return steps.every(Boolean)
    ? { spent: steps.flatMap((x) => x.spent), kept: steps.flatMap((x) => x.kept) }
    : null;
}

const RITE_WORDS = { anoint: "anoints", shroud: "shrouds", bury: "buries" };

export const shadesAt = (s, place) =>
  Object.keys(s.actors)
    .filter((id) => s.actors[id].fate?.state === "shade" && burialPlace(s, id) === place)
    .sort();

export const buryOffers = (s, actor, offer, nameOf) => {
  const here = s.actors[actor].place;
  return shadesAt(s, here).flatMap((shade) => {
    if (shade === actor) return [];
    const named = packPeople[shade]?.burialPlace;
    const choice = named && packBurialChoice(s, actor, shade);
    const rite = named ? "bury" : nextRite(s, shade);
    if (named ? !choice : !riteStepAt(s, here, rite, shade)) return [];
    const action = offer("bury", actor, null, shade, `${nameOf(actor)} ${RITE_WORDS[rite]} ${nameOf(shade)}.`, named ? [shade] : []);
    if (choice) return [{ ...action, ...choice }];
    return [rite === "bury" ? action : { ...action, rite }];
  });
};

export function hearShades(s, ...ids) {
  for (const id of ids) if (s.actors[id]?.fate?.state === "shade") s.actors[id].fate.heard = true;
}

export function buryShade(s, action) {
  if (action.choiceId) return applyPackChoice(s, action, { mode: "bury", turn: s.turn - 1 });
  const id = action.target;
  const home = burialPlace(s, id);
  const rite = nextRite(s, id);
  if ((action.rite ?? "bury") !== rite) return false;
  const step = home && riteStepAt(s, home, rite, id);
  if (!step || s.actors[id].fate?.state !== "shade") return false;
  for (const item of step.spent)
    if (packThings[item]?.home || packThings[item]?.locked) consume(s, item);
    else useUpForGood(s, item, restForGood(item));
  const fate = s.actors[id].fate;
  fate.rites = [...ritesDone(s, id), rite];
  if (rite !== "bury") return true;
  for (const item of Object.values(s.items || {}))
    if (item.holder === id) item.holder = home;
  if (s.actors[id].heldItem !== undefined) s.actors[id].heldItem = null;
  bindSoul(s, id);
  Object.assign(fate, { state: "grave", place: home, buriedAt: s.turn });
  s.actors[id].place = restingPlace(s, id, home);
  return true;
}

export function burialWithheld(s) {
  const holders = new Set();
  for (const item of RITE_ITEMS)
    if (s.items[item]) holders.add(rootHolder(s, item));
  for (const id of Object.keys(s.actors)) {
    if (!holders.has(id) || !king(s, id)) continue;
    const places = new Set(officesOf(s, id).map(officePlace));
    const shade = Object.keys(s.actors)
      .sort()
      .find(
        (other) =>
          other !== id &&
          s.actors[other].fate?.state === "shade" &&
          (places.has(burialPlace(s, other)) || places.has(s.actors[other].place)),
      );
    if (shade) layCurse(s, id, shade);
  }
}

// A dead player's hand: their own card and one card for each rite, marked done
// as the living perform it. The cards show; the dead cannot play them.
// The Greek thing each rite uses, for its card art.
const riteThing = (rite) => [...GREEK[rite].spent, ...GREEK[rite].kept][0][0];
const RITE_NAMES = { anoint: "Anoint", shroud: "Shroud", bury: "Bury" };
export const riteCardIds = (s, id) =>
  s.actors?.[id]?.fate?.state === "shade" && !packPeople[id]?.burialPlace
    ? RITES.map((rite) => `rite:${id}:${rite}`) : [];
export function riteCardOf(s, card) {
  if (typeof card !== "string" || !card.startsWith("rite:")) return null;
  const [, id, rite] = card.split(":");
  if (!RITES.includes(rite) || !s?.actors?.[id]?.fate) return null;
  const done = s.actors[id].fate.state === "grave" || ritesDone(s, id).includes(rite);
  return { id, rite, done, name: RITE_NAMES[rite], thing: riteThing(rite) };
}
export function riteCardText(s, card, nameOf) {
  const c = riteCardOf(s, card);
  if (!c) return null;
  if (c.done) return { anoint: "Your body has been anointed.", shroud: "Your body has been shrouded.", bury: "You have been buried." }[c.rite];
  const need = { anoint: "with oil", shroud: "in linen", bury: "with a shovel" }[c.rite];
  const verb = { anoint: "anoint", shroud: "shroud", bury: "bury" }[c.rite];
  return `Someone living must ${verb} your body ${need} at ${nameOf(burialPlace(s, c.id))}.`;
}

// Where a shade waits unburied, the living are asked to help: a resident who
// can reach the body takes up bringing the next rite's thing there. Pack
// burials keep their own rites.
export function burialErrand(s, actor, reachable) {
  const me = s.actors[actor];
  const near = (place) => place === me.place || reachable.includes(place);
  for (const shade of Object.keys(s.actors).sort()) {
    if (shade === actor || s.actors[shade].fate?.state !== "shade" || packPeople[shade]?.burialPlace) continue;
    const body = burialPlace(s, shade);
    const rite = nextRite(s, shade);
    if (!body || !near(body) || riteStepAt(s, body, rite, shade)) continue;
    const item = riteNeeds(s, body, rite, shade)
      .flatMap(itemCopies)
      .filter((id) => s.items[id] && !usedUp(s, id))
      .find((id) => {
        const holder = rootHolder(s, id), at = itemPlace(s, id);
        return holder === actor || (!s.actors[holder] && at && at !== body && near(at) && hasSpace(s, actor, id));
      });
    if (item)
      return { kind: "item", target: item, since: s.turn, refusals: 0, story: true, step: { verb: "bring", at: body } };
  }
  return null;
}
