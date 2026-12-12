import { currentActor, controlledByHuman, humanAvatar, humanAvatarIds } from "../human-cast.mjs";
import { LEVEL_CAP, maddened } from "../level-tiers.mjs";
import { entityActive } from "../pack-registry.mjs";
import { homeOf, restsAt } from "./home.mjs";
import { CONNECT_TARGET, closeQuest, earnSeal, lostOf, newWant, questMet, questTerms, validQuest, sameQuest } from "../want.mjs";
import { questFor } from "../talk-quest.mjs";
import { arcanaLevel, questThreshold, recordQuestCompletion } from "./arcana-record.mjs";
import { sourceOffers } from "./assist-offers.mjs";
import { places, sanctuaries, things } from "./catalog.mjs";
import { rootHolder } from "./items.mjs";
import { routeBetween } from "./routing.mjs";
import { offerId } from "./offers.mjs";

function restTarget(s, actor) {
  const here = s.actors[actor].place;
  if (restsAt(actor, here)) return here;
  let nearest;
  for (const place of new Set([...sanctuaries, homeOf(actor)])) {
    if (!entityActive(s, place)) continue;
    const route = routeBetween(s, here, place, actor);
    if (route && (!nearest || route.length < nearest.length)) nearest = route;
  }
  return nearest?.at(-1) ?? homeOf(actor);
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
  const seals = required ? sealsOf(a, required) : 0;
  const saved = a.levelQuest?.level === level ? a.levelQuest : null;
  const pendingRest = required ? seals >= required : Boolean(saved?.pendingRest);
  const target = pendingRest ? restTarget(s, actor) : null;
  const root = target ? newWant("place", target, saved?.since ?? 0) : newWant("connect", CONNECT_TARGET, 0);
  return {
    level, required, seals, locked: seals < required, atGoal: pendingRest && restsAt(actor, a.place),
    root, assist: activeAssist(saved?.assist),
    ...(a.arcana?.spread?.some(slot => slot.choice && slot.dream && slot.tierLevel) ? { pendingTarot: true } : {}),
    ...(pendingRest ? { pendingRest: true } : {}),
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
    a.levelQuest = { level: quest.level, since: s.turn, target: quest.pendingRest ? quest.root.target : homeOf(actor), earned: [] };
  }
  return a.levelQuest;
}

export function changeAssist(s, actor, action, log) {
  const quest = levelQuest(s, actor);
  const record = remember(s, actor, quest);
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
export function settleLevelQuest(before, s, actor, api, action) {
  const prev = levelQuest(before, actor);
  for (const other of humanAvatarIds) {
    if (other === actor) continue;
    const record = s.actors[other]?.levelQuest;
    if (record?.assist && !stillOpen(s, record.assist)) delete record.assist;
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
  if (!current.required && !current.pendingRest) return;
  const record = remember(s, actor, prev);
  delete record.arrived;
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
  const ready = assist ? levelQuest(s, actor) : current;
  if (!ready.pendingRest) { delete record.pendingRest; return; }
  record.pendingRest = true;
  record.target = ready.root.target;
  if (!prev.pendingRest || !ready.atGoal || !action.sleep || before.actors[actor].sleeping ||
      a.sleeping?.since !== s.turn || a.sleeping.place !== a.place) return;
  delete a.levelQuest;
  if (prev.level === 1 || recordQuestCompletion(s, actor)) api.levelUp(actor);
  const next = levelQuest(s, actor);
  if (next) remember(s, actor, next);
}

export function validLevelQuest(s, actor) {
  const a = s.actors[actor], record = a.levelQuest;
  if (record === undefined) return true;
  if (!record || !humanAvatar(actor) || !Number.isInteger(record.level) ||
      Object.keys(record).some(k => !["level", "since", "target", "earned", "assist", "arrived", "pendingRest"].includes(k)) ||
      record.level !== arcanaLevel(s, actor) + 1 || record.level < 1 || record.level > LEVEL_CAP ||
      !Number.isSafeInteger(record.since) || record.since < 0 || record.since > s.turn ||
      typeof record.target !== "string" || !Object.hasOwn(places, record.target) ||
      !Array.isArray(record.earned) || new Set(record.earned).size !== record.earned.length ||
      !record.earned.every(key => typeof key === "string" && key.length <= 400)) return false;
  if (record.level === 1)
    return record.pendingRest === true && a.arcana?.questCount === 1 && !record.earned.length &&
      !record.assist && !record.arrived && restsAt(actor, record.target);
  const seals = sealsOf(a, record.level - 1);
  if (record.earned.length > seals ||
      (record.arrived !== undefined && (record.arrived !== true || record.pendingRest))) return false;
  if (record.pendingRest !== undefined && (record.pendingRest !== true ||
      seals !== record.level - 1 || (record.target !== a.place && !restsAt(actor, record.target)))) return false;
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
