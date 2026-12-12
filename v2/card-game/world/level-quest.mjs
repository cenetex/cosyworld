import { currentActor, controlledByHuman, humanAvatar, humanAvatarIds } from "../human-cast.mjs";
import { LEVEL_CAP, maddened } from "../level-tiers.mjs";
import { entityActive } from "../pack-registry.mjs";
import { runHash } from "../pack-rules.mjs";
import { CONNECT_TARGET, closeQuest, earnSeal, lostOf, newWant, questMet, questTerms, validQuest, sameQuest } from "../want.mjs";
import { questFor } from "../talk-quest.mjs";
import { arcanaLevel, questThreshold, recordQuestCompletion } from "./arcana-record.mjs";
import { sourceOffers, walkTargets } from "./assist-offers.mjs";
import { nameOf, places, sanctuaries, things } from "./catalog.mjs";
import { rootHolder } from "./items.mjs";
import { routeBetween } from "./routing.mjs";
import { offerId } from "./offers.mjs";

function destination(s, actor, level) {
  const start = s.actors[actor].place;
  const first = walkTargets(s, actor);
  if (!first.length) return start;

  // Explore reciprocal walks with the traveler’s own lamp, guide and pack rules.
  const traveler = { ...s.actors[actor] };
  const projected = { ...s, actors: { ...s.actors, [actor]: traveler } };
  const ways = new Map([[start, first]]);
  function walks(place) {
    if (!ways.has(place)) {
      traveler.place = place;
      ways.set(place, walkTargets(projected, actor));
    }
    return ways.get(place);
  }
  const seen = new Set([start]);
  let choices = [start];
  for (let distance = 0; distance < Math.ceil(level / 3); distance++) {
    const next = [];
    for (const here of choices)
      for (const to of walks(here)) {
        if (seen.has(to) || !walks(to).includes(here)) continue;
        seen.add(to);
        next.push(to);
      }
    if (!next.length) break;
    choices = next;
  }
  if (choices[0] === start) choices = first;
  choices.sort();
  return choices[runHash(s, `level-quest:${actor}:${level}`) % choices.length];
}

function restTarget(s, actor) {
  const here = s.actors[actor].place;
  if (sanctuaries.includes(here)) return here;
  let nearest;
  for (const place of sanctuaries) {
    if (!entityActive(s, place)) continue;
    const route = routeBetween(s, here, place, actor);
    if (route && (!nearest || route.length < nearest.length)) nearest = route;
  }
  return nearest?.at(-1) ?? here;
}

// Older tarot saves carry their progress as calls until the first completion.
function sealsOf(a, completed) {
  const count = a.arcana?.questCount;
  return count === undefined ? Math.min(completed, a.arcana?.calls ?? 0) :
    Math.max(0, count - questThreshold(completed));
}

// Older saves name the outbound stop. The issuer is always the return goal.
function activeAssist(assist) {
  if (assist?.kind !== "route" || assist.want.target === assist.source) return assist ?? null;
  return { ...assist, want: { ...assist.want, target: assist.source } };
}

export function levelQuest(s, actor = currentActor(s)) {
  const a = s.actors[actor];
  if (!a || !humanAvatar(actor) || !(actor === currentActor(s) || controlledByHuman(s, actor))) return null;
  const required = arcanaLevel(s, actor);
  if (required >= LEVEL_CAP) return null;
  const level = required + 1;
  const seals = sealsOf(a, required);
  const saved = a.levelQuest?.level === level ? a.levelQuest : null;
  const target = required ? saved?.target ?? destination(s, actor, level) : null;
  const root = target ? newWant("place", target, saved?.since ?? 0) : newWant("connect", CONNECT_TARGET, 0);
  return {
    level, required, seals, locked: seals < required, atGoal: a.place === target, root, assist: activeAssist(saved?.assist),
    ...(saved?.arrived ? { arrived: true } : {}),
    ...(a.arcana?.spread?.some(slot => slot.choice && slot.dream && slot.tierLevel) ? { pendingTarot: true } : {}),
    ...(saved?.pendingRest ? { pendingRest: true, camp: !sanctuaries.includes(target) } : {}),
  };
}

export function assistOffers(s, actor = currentActor(s)) {
  const quest = levelQuest(s, actor), a = s.actors[actor];
  if (!quest?.locked || quest.assist || quest.pendingTarot || maddened(a)) return [];
  const seen = new Set();
  const offers = sourceOffers(s, actor).filter(({ source, want }) => {
    if (seen.has(source) || a.levelQuest?.earned.includes(questTerms(want))) return false;
    seen.add(source);
    return true;
  });
  const requests = offers.filter(o => o.kind !== "route");
  return requests.length ? requests : offers;
}

export const assistOffer = (s, actor, source) =>
  assistOffers(s, actor).find(o => o.source === source) ?? null;

function remember(s, actor, quest) {
  const a = s.actors[actor];
  if (a.levelQuest?.level !== quest.level) {
    a.levelQuest = { level: quest.level, since: s.turn, target: quest.root.target, earned: [] };
  }
  return a.levelQuest;
}

export function changeAssist(s, actor, action, log) {
  const quest = levelQuest(s, actor);
  const record = remember(s, actor, quest);
  if (quest.atGoal) record.arrived = true;
  if (action.kind === "unassist") delete record.assist;
  else record.assist = assistOffer(s, actor, action.target);
  log(s, "World", action.text, { kind: "action", verb: action.kind, actorId: actor, witnesses: [actor] });
}

function stillOpen(s, assist) {
  const { kind, source, want } = assist;
  if (kind === "route") return entityActive(s, source);
  if (!entityActive(s, source) || lostOf(s, want)) return false;
  if (kind === "avatar") {
    const owner = s.actors[source];
    const live = owner?.want && questFor(s, source, owner.want);
    return Boolean(live && sameQuest(live, want));
  }
  if (kind === "place") return s.placeCard?.[source] === want.step.items[0];
  return entityActive(s, want.step.at);
}

// Avatar and place requests settle through world credit. Routes and carried items settle here.
export function settleLevelQuest(before, s, actor, api, log, action) {
  const prev = levelQuest(before, actor);
  // A shared move can bring another traveler to their destination.
  for (const other of humanAvatarIds) {
    if (other === actor) continue;
    const record = s.actors[other]?.levelQuest;
    if (record?.assist && !stillOpen(s, record.assist)) delete record.assist;
    if (record && !record.pendingRest && before.actors[other]?.place !== s.actors[other].place &&
        [before.actors[other]?.place, s.actors[other].place].includes(record.target)) record.arrived = true;
    if (record?.pendingRest && (action.kind === "pack" || before.actors[other]?.place !== s.actors[other].place))
      record.target = restTarget(s, other);
  }
  if (!prev) {
    delete s.actors[actor].levelQuest;
    return;
  }
  const a = s.actors[actor], moved = before.actors[actor].place !== a.place;
  const current = levelQuest(s, actor);
  if (current?.level !== prev.level) { delete a.levelQuest; return; }
  if (!current.required) return;
  const record = remember(s, actor, prev);
  const here = a.place === record.target;
  if (!record.pendingRest && prev.locked && (prev.atGoal || here)) record.arrived = true;
  const assist = current.assist;
  if (assist) {
    const { kind, want } = assist;
    const returning = kind === "route" && action.kind === "move";
    const carrying = kind === "item" && rootHolder(s, assist.source) === actor;
    if (moved && (returning || carrying) && questMet(s, actor, want)) {
      if (kind === "item") closeQuest(a, want, s.turn);
      api.log(actor, want, assist.source);
      // Preserve a legacy receipt if an earlier walk already claimed this place.
      if (returning && !record.earned.includes(questTerms(want))) record.assist = assist;
      earnSeal(s, actor, record.assist.want);
    } else if (!stillOpen(s, assist)) delete record.assist;
  }
  const waited = action.kind === "wait" && !action.sleep && !action.guards;
  if (record.pendingRest || (!prev.locked && ((moved && here) || (waited && (here || record.arrived))))) {
    if (!record.pendingRest) api.log(actor, prev.root, actor);
    if (prev.level >= 3) {
      delete record.arrived;
      record.pendingRest = true;
      record.target = restTarget(s, actor);
      if (!prev.pendingRest || !action.sleep || before.actors[actor].sleeping ||
          a.sleeping?.since !== s.turn || a.place !== record.target) return;
    }
    if (recordQuestCompletion(s, actor)) api.levelUp(actor);
    delete a.levelQuest;
    const next = levelQuest(s, actor);
    if (next) remember(s, actor, next);
    return;
  }
  if (prev.locked && !levelQuest(s, actor).locked) {
    log(s, "World", `${nameOf(actor)} opens the level ${prev.level} quest.`, {
      kind: "narration", actorId: actor, witnesses: [actor], consequence: true,
    });
  }
  if (record.arrived) return;
  if (!entityActive(s, record.target) ||
      (moved && !routeBetween(s, a.place, record.target, actor)))
    record.target = destination(s, actor, prev.level);
}

export function validLevelQuest(s, actor) {
  const a = s.actors[actor], record = a.levelQuest;
  if (record === undefined) return true;
  if (!record || !humanAvatar(actor) || !Number.isInteger(record.level) ||
      Object.keys(record).some(k => !["level", "since", "target", "earned", "assist", "arrived", "pendingRest"].includes(k)) ||
      record.level !== arcanaLevel(s, actor) + 1 || record.level < 2 || record.level > LEVEL_CAP ||
      !Number.isSafeInteger(record.since) || record.since < 0 || record.since > s.turn ||
      typeof record.target !== "string" || !Object.hasOwn(places, record.target) ||
      !Array.isArray(record.earned) || new Set(record.earned).size !== record.earned.length ||
      !record.earned.every(key => typeof key === "string" && key.length <= 400)) return false;
  const seals = sealsOf(a, record.level - 1);
  if (record.earned.length > seals ||
      (record.arrived !== undefined && (record.arrived !== true || record.pendingRest))) return false;
  if (record.pendingRest !== undefined && (record.pendingRest !== true || record.level < 3 ||
      seals !== record.level - 1 || (record.target !== a.place && !sanctuaries.includes(record.target)))) return false;
  const assist = record.assist;
  if (assist === undefined) return true;
  if (!assist || seals >= record.level - 1 || Object.keys(assist).length !== 3 ||
      typeof assist.source !== "string" || !validQuest(s, actor, assist.want)) return false;
  const { source, kind, want } = assist;
  const type = kind === "avatar" ? "resident" : kind === "route" ? "place" : kind;
  if (want.from !== offerId(type, source) || record.earned.includes(questTerms(want))) return false;
  if (kind === "avatar") return Object.hasOwn(s.actors, source) && !humanAvatar(source);
  if (kind === "item") return want.kind === "item" && source === want.target && Object.hasOwn(s.items, source) &&
    want.step?.verb === "bring" && want.step.at === (things[source].home ?? things[source].holder);
  if (!Object.hasOwn(places, source) || want.kind !== "place") return false;
  return kind === "place" ? want.target === source && want.step?.verb === "lay" &&
    want.step.items.length === 1 && things[want.step.items[0]]?.holder === source :
    kind === "route" && !want.step && Object.hasOwn(places, want.target);
}
