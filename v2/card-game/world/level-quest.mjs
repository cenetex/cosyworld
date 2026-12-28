import { currentActor, controlledByHuman, humanAvatar, humanAvatarIds } from "../human-cast.mjs";
import { LEVEL_CAP, maddened } from "../level-tiers.mjs";
import { minorCard } from "../minor-arcana.mjs";
import { entityActive } from "../pack-registry.mjs";
import { homeOf, restsAt } from "./home.mjs";
import { CONNECT_TARGET, creditPlayerQuest, creditSeal, earnSeal, lostOf, newWant, questMet, questTerms, validQuest, sameQuest } from "../want.mjs";
import { servesRequest } from "../talk-quest.mjs";
import { playedEvent } from "./arc-memory.mjs";
import { arcanaLevel, questThreshold, recordQuestCompletion } from "./arcana-record.mjs";
import { sourceOffers } from "./assist-offers.mjs";
import { itemDesireOf, pinAssistDesire, placeDesireOf } from "./ecosystem.mjs";
import { places, sanctuaries, things } from "./catalog.mjs";
import { nearestRoute } from "./routing.mjs";
import { offerId } from "./offers.mjs";
import { completedHolder } from "./holder-tarot.mjs";
import { offerPull } from "./story-shapes.mjs";
import { personalWant, personalMet, personalInvalid, validPersonal } from "./personal-want.mjs";

function restTarget(s, actor) {
  const here = s.actors[actor].place;
  if (restsAt(actor, here)) return here;
  const places = [...new Set([...sanctuaries, homeOf(actor)])].filter((place) => entityActive(s, place));
  return nearestRoute(s, here, places, actor)?.at(-1) ?? homeOf(actor);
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
  const earned = arcanaLevel(s, actor);
  if (earned >= LEVEL_CAP) return null;
  const level = earned + 1;
  const saved = a.levelQuest?.level === level ? a.levelQuest : null;
  const seals = saved?.version === 2 ? saved.receipts.length : earned ? sealsOf(a, earned) : 0;
  const arc = saved?.version === 2 || (earned > 0 && !seals && !saved?.assist &&
    !saved?.legacy && !saved?.pendingRest && !saved?.arrived);
  const required = arc ? level : earned;
  const phase = arc ? saved?.phase ?? "helping" : null;
  const pendingRest = arc ? phase === "rest" : earned ? seals >= earned : Boolean(saved?.pendingRest);
  const target = pendingRest ? restTarget(s, actor) : null;
  const root = target ? newWant("place", target, saved?.since ?? 0) :
    saved?.personal?.want ?? newWant("connect", CONNECT_TARGET, 0);
  return {
    level, required, seals, locked: seals < required, atGoal: pendingRest && restsAt(actor, a.place),
    root, assist: activeAssist(saved?.assist),
    ...(arc ? { phase, receipts: saved?.receipts ?? [] } : saved?.receipts ? { receipts: saved.receipts } : {}),
    ...(phase === "personal" ? saved.personal ? { personal: saved.personal } : { blocked: true } : {}),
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
  const requests = offers.filter(o => o.kind !== "route" && !o.neural);
  const seenSource = new Set(quest.receipts?.map(r => r.source));
  const seenKind = new Set(quest.receipts?.map(r => r.kind));
  const rank = o => 2 * Number(seenSource.has(o.source)) + Number(seenKind.has(o.kind));
  const pull = o => (o.kind === "avatar" ? offerPull(s, o.source) : 0);
  requests.sort((a, b) => pull(a) - pull(b) || rank(a) - rank(b));
  const local = requests.some(o => o.kind !== "avatar" || s.actors[o.source].place === a.place);
  return (local ? requests : offers).map(({ kind, source, want }) => ({ kind, source, want }));
}

export const assistOffer = (s, actor, source) =>
  assistOffers(s, actor).find(o => o.source === source) ?? null;

function remember(s, actor, quest, since = s.turn) {
  const a = s.actors[actor];
  if (a.levelQuest?.level !== quest.level) {
    a.levelQuest = { level: quest.level, since, target: quest.pendingRest ? quest.root.target : homeOf(actor), earned: [] };
  }
  if (quest.phase && !a.levelQuest.version) Object.assign(a.levelQuest, {
    version: 2, earnedLevel: quest.level - 1, phase: "helping", receipts: [],
  });
  return a.levelQuest;
}

function setAside(record) {
  if (!record.version && record.assist) record.legacy = true;
  delete record.assist;
  delete record.start;
}

export function changeAssist(s, actor, action, log) {
  const quest = levelQuest(s, actor);
  const record = remember(s, actor, quest);
  if (action.kind === "unassist") setAside(record);
  else {
    record.assist = assistOffer(s, actor, action.target);
    if (record.assist) {
      const { kind, source, want } = record.assist;
      const classicItem = kind === "item" && want.step?.verb === "bring" && want.step.at === (things[source]?.home ?? things[source]?.holder);
      const classicPlace = kind === "place" && things[want.step?.items?.[0]]?.holder === source;
      if ((kind === "item" && !classicItem) || (kind === "place" && !classicPlace)) pinAssistDesire(s, record.assist);
    }
    if (record.version === 2) record.start = s.actors[actor].place;
  }
  log(s, "World", action.text, { kind: "action", verb: action.kind, actorId: actor, witnesses: [actor] });
}

function stillOpen(s, actor, assist) {
  const { kind, source, want } = assist;
  if (kind === "route") return entityActive(s, source);
  if (!entityActive(s, source) || lostOf(s, want)) return false;
  if (kind === "avatar") return servesRequest(s, actor, source, want);
  if (kind === "place") {
    const item = want.step.items[0];
    if (s.placeCard?.[source] === item) return true;
    const d = s.ecosystem?.placeDesire?.[source] ?? placeDesireOf(s, source);
    return Boolean(d && d.kind === "item" && !d.classic && d.target === item && entityActive(s, item));
  }
  const home = things[source]?.home ?? things[source]?.holder;
  if (want.step?.verb === "bring" && want.step.at === home) return entityActive(s, want.step.at);
  const d = s.ecosystem?.itemDesire?.[source] ?? itemDesireOf(s, source);
  if (want.step?.verb === "give")
    return Boolean(d?.kind === "holder" && d.target === want.step.to && entityActive(s, want.step.to) && !s.actors[want.step.to]?.fate);
  return Boolean(d?.kind === "visit" && d.target === want.step.at && entityActive(s, want.step.at));
}

export function checkAssist(s, actor) {
  const record = s.actors[actor]?.levelQuest;
  if (record?.assist && !stillOpen(s, actor, record.assist)) setAside(record);
}

function settlePersonal(before, s, actor, record, action) {
  if (record?.phase !== "personal") return;
  if (!record.personal || personalInvalid(s, actor, record.personal)) {
    delete record.personal;
    const goal = personalWant(s, actor, record.receipts);
    if (!goal) {
      record.blocked = true;
      return;
    }
    delete record.blocked;
    if (!goal.rest) {
      record.personal = goal;
      return;
    }
    record.fallback = s.actors[actor].place;
  } else if (!action || !personalMet(before, s, actor, record.personal, action)) return;
  record.phase = "rest";
  record.metRevision = s.revision;
  record.pendingRest = true;
  record.target = restTarget(s, actor);
}

function settleStoryHelp(before, s, actor, api) {
  const source = completedHolder(before, s, actor);
  if (!source) return;
  const want = { ...newWant("person", source, before.turn), from: offerId("resident", source), story: true };
  if (!arcanaLevel(s, actor)) {
    creditPlayerQuest(s, actor, api, want);
    return;
  }
  const record = s.actors[actor].levelQuest;
  if (record?.version !== 2 || record.phase !== "helping") return;
  if (record.assist && (sameQuest(record.assist.want, want) || record.receipts.length + 1 === record.level)) return;
  creditSeal(s, actor, { kind: "avatar", source, want }, before.actors[actor].place);
}

// Discovery routes require a return trip after the first visit.
export function settleLevelQuest(before, s, actor, api, action) {
  const prev = levelQuest(before, actor);
  for (const other of humanAvatarIds) {
    if (other === actor) continue;
    const record = s.actors[other]?.levelQuest;
    checkAssist(s, other);
    settlePersonal(before, s, other, record, null);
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
  if (!current.required && !current.pendingRest) {
    settleStoryHelp(before, s, actor, api);
    return;
  }
  const record = remember(s, actor, prev, before.turn);
  delete record.arrived;
  const assist = current.assist;
  if (assist) {
    const { kind, want } = assist;
    if (kind === "route" && !assist.discovery && moved && action.actor === actor &&
        a.place !== assist.source && !before.actors[actor].visited.includes(a.place) && a.visited.includes(a.place))
      record.assist.discovery = a.place;
    const returning = kind === "route" && assist.discovery && action.kind === "move";
    if (action.actor === actor && moved && returning && questMet(s, actor, want)) {
      api.log(actor, want, assist.source);
      // Preserve a legacy receipt if an earlier walk already claimed this place.
      if (returning && !record.earned.includes(questTerms(want))) record.assist = assist;
      earnSeal(s, actor, record.assist.want);
    } else if (!stillOpen(s, actor, assist)) setAside(record);
  }
  settleStoryHelp(before, s, actor, api);
  const receipt = record.receipts?.at(-1);
  if (receipt?.revision === s.revision) {
    const event = playedEvent(before, s, actor, action);
    if (event) receipt.seq = event.seq;
  }
  if (receipt?.revision === s.revision && receipt.kind === "avatar") {
    if (action.kind === "trade" && action.target === receipt.source &&
        receipt.want.step?.verb === "give") receipt.use = "trade";
    if (action.decision && action.target === receipt.source) receipt.use = "first";
    if (action.kind === "drop" && action.minor === minorCard("Lamp", "Three").id &&
        receipt.want.step?.verb === "lay") receipt.use = "shared";
  }
  settlePersonal(before, s, actor, record, action);
  const ready = levelQuest(s, actor);
  if (!ready.pendingRest) { delete record.pendingRest; return; }
  record.pendingRest = true;
  record.target = ready.root.target;
  if (!prev.pendingRest || prev.pendingTarot || !ready.atGoal || !action.sleep || before.actors[actor].sleeping ||
      a.sleeping?.since !== s.turn || a.sleeping.place !== a.place) return;
  if (record.receipts) {
    if (a.lastArc) (a.pastArcs ??= []).push(a.lastArc);
    a.lastArc = { version: 2, level: record.level, receipts: record.receipts, completedAt: s.revision };
  }
  delete a.levelQuest;
  if (record.version === 2 || prev.level === 1 || recordQuestCompletion(s, actor)) api.levelUp(actor);
  const next = levelQuest(s, actor);
  if (next) remember(s, actor, next);
}

const commonKeys = ["level", "since", "target", "earned", "assist", "pendingRest"];
const arcKeys = new Set([...commonKeys, "version", "earnedLevel", "phase", "receipts", "personal",
  "start", "fallback", "metRevision", "blocked"]);
const oldKeys = new Set([...commonKeys, "arrived", "legacy"]);
const firstKeys = new Set([...oldKeys, "receipts"]);

function validReceipts(s, actor, receipts, count, until = s.revision, first = false) {
  if (!Array.isArray(receipts) || receipts.length !== count) return false;
  const seen = new Set();
  let revision = 0, turn = 0, seq = 0;
  for (const r of receipts) {
    if (r?.seq !== undefined) {
      if (!Number.isSafeInteger(r.seq) || r.seq <= seq || r.seq > s.eventSeq) return false;
      const event = s.log.find(e => e.seq === r.seq);
      if (event && (event.turn !== r.turn || event.actorId !== actor ||
          event.kind !== "action" || event.generated)) return false;
      seq = r.seq;
    }
    if (!r || r.actor !== actor ||
        Object.keys(r).length !== 10 + Number(r.use !== undefined) + Number(r.discovery !== undefined) + Number(r.seq !== undefined) ||
        (r.use !== undefined && (r.kind !== "avatar" ||
          !(r.want?.step?.verb === "lay" && ["first", "shared"].includes(r.use) ||
            r.want?.step?.verb === "give" && ["first", "trade"].includes(r.use)))) ||
        !Number.isSafeInteger(r.turn) || r.turn <= turn || r.turn > s.turn ||
        !Number.isSafeInteger(r.revision) || r.revision <= revision || r.revision > until ||
        r.eventId !== actor + ":" + r.revision || r.revision < r.turn ||
        typeof r.start !== "string" || typeof r.place !== "string" ||
        !Object.hasOwn(places, r.place) || !Object.hasOwn(places, r.start) ||
        !validSource(s, actor, r, true, first) || r.terms !== questTerms(r.want) || seen.has(r.terms) ||
        (first ? r.want.since > r.turn : r.want.since >= r.turn) ||
        (r.kind === "route" && (r.source !== r.place || r.source !== r.start || r.want.target !== r.source)) ||
        (r.kind === "item" && r.want.step.verb === "bring" && r.want.step.at !== r.place)) return false;
    seen.add(r.terms);
    revision = r.revision;
    turn = r.turn;
  }
  return true;
}

function validArc(s, actor, record) {
  const { level, earnedLevel, phase, earned, receipts, assist, personal, pendingRest, fallback, metRevision } = record;
  const a = s.actors[actor], count = earned.length;
  if (level < 2 || !Number.isInteger(earnedLevel) || earnedLevel !== level - 1 || count > level ||
      !["helping", "personal", "rest"].includes(phase) ||
      (phase === "helping") !== (count < level) ||
      (count || a.arcana?.questCount !== undefined
        ? a.arcana?.questCount !== questThreshold(earnedLevel) + count
        : earnedLevel !== Math.min(LEVEL_CAP, a.arcana?.level ?? a.arcana?.proved?.length ?? 0)) ||
      !validReceipts(s, actor, receipts, count) ||
      receipts.some((r, i) => r.terms !== earned[i] || r.turn <= record.since)) return false;
  if (assist !== undefined) {
    if (phase !== "helping" || !assist || typeof record.start !== "string" || !Object.hasOwn(places, record.start) ||
        !validAssist(s, actor, assist) ||
        earned.includes(questTerms(assist.want)) ||
        (assist.kind === "route" && (assist.want.target !== assist.source || record.start !== assist.source))) return false;
  } else if (record.start !== undefined) return false;
  if (record.blocked !== (phase === "personal" && personal === undefined ? true : undefined)) return false;
  if (personal !== undefined) {
    if (phase === "helping" || !validPersonal(s, actor, personal) ||
        personal.revision < receipts.at(-1).revision || personal.revision > s.revision) return false;
    const { want } = personal;
    if (personal.eventId === undefined && (want.kind !== "place" || personal.source !== want.target ||
        !restsAt(actor, want.target))) return false;
  }
  if (phase !== "rest") return pendingRest === undefined && metRevision === undefined && fallback === undefined;
  return pendingRest === true && restsAt(actor, record.target) &&
    Number.isSafeInteger(metRevision) && metRevision <= s.revision &&
    (personal ? fallback === undefined && metRevision > personal.revision :
      restsAt(actor, fallback) && metRevision >= receipts.at(-1).revision);
}

export function validLevelQuest(s, actor) {
  const a = s.actors[actor], record = a.levelQuest, archive = a.lastArc;
  const history = a.pastArcs;
  if (history !== undefined && (!archive || !Array.isArray(history) || !history.length ||
      history.length > LEVEL_CAP - 1)) return false;
  if (archive !== undefined) {
    if (!archive || !humanAvatar(actor) || archive.level !== arcanaLevel(s, actor)) return false;
    let level = 0, completedAt = 0;
    for (const arc of [...(history ?? []), archive]) {
      if (!arc || Object.keys(arc).length !== 4 || arc.version !== 2 ||
          !Number.isSafeInteger(arc.completedAt) || arc.completedAt > s.revision ||
          !Number.isInteger(arc.level) || arc.level <= level || arc.level > archive.level ||
          !validReceipts(s, actor, arc.receipts, arc.level, arc.completedAt - 1, arc.level === 1) ||
          arc.receipts[0].revision <= completedAt) return false;
      level = arc.level;
      completedAt = arc.completedAt;
    }
  }
  if (record === undefined) return true;
  const keys = record?.version === 2 ? arcKeys : record?.level === 1 ? firstKeys : oldKeys;
  if (!record || !humanAvatar(actor) || !Number.isInteger(record.level) ||
      Object.keys(record).some(k => !keys.has(k)) ||
      record.level !== arcanaLevel(s, actor) + 1 || record.level < 1 || record.level > LEVEL_CAP ||
      !Number.isSafeInteger(record.since) || record.since < 0 || record.since > s.turn ||
      typeof record.target !== "string" || !Object.hasOwn(places, record.target) ||
      !Array.isArray(record.earned) || new Set(record.earned).size !== record.earned.length ||
      !record.earned.every(key => typeof key === "string" && key.length <= 400)) return false;
  if (record.version === 2) return validArc(s, actor, record);
  if (record.legacy !== undefined && (record.legacy !== true || record.level === 1)) return false;
  if (record.level === 1)
    return record.pendingRest === true && a.arcana?.questCount === 1 && !record.earned.length &&
      !record.assist && !record.arrived && restsAt(actor, record.target) &&
      (record.receipts === undefined || (validReceipts(s, actor, record.receipts, 1, s.revision, true) &&
        record.receipts[0].turn === record.since));
  const seals = sealsOf(a, record.level - 1);
  if (record.earned.length > seals ||
      (record.arrived !== undefined && (record.arrived !== true || record.pendingRest))) return false;
  if (record.pendingRest !== undefined && (record.pendingRest !== true ||
      seals !== record.level - 1 || (record.target !== a.place && !restsAt(actor, record.target)))) return false;
  const assist = record.assist;
  if (assist === undefined) return true;
  return Boolean(assist && seals < record.level - 1 && validAssist(s, actor, assist) &&
    !record.earned.includes(questTerms(assist.want)));
}

function validAssist(s, actor, assist) {
  return Object.keys(assist).length === 3 + Number(assist.discovery !== undefined) &&
    validSource(s, actor, assist);
}

function validSource(s, actor, assist, isReceipt = false, first = false) {
  const { source, kind, want } = assist;
  if (typeof source !== "string" || !validQuest(s, actor, want)) return false;
  if (assist.discovery !== undefined && (kind !== "route" || assist.discovery === source ||
      !s.actors[actor].visited?.includes(assist.discovery))) return false;
  const type = kind === "avatar" ? "resident" : kind === "route" ? "place" : kind;
  if (want.from !== offerId(type, source)) return false;
  if (first && ["home", "box"].includes(kind)) return source.length > 0 && !assist.discovery;
  if (first && !["place", "avatar"].includes(kind)) return false;
  if (kind === "avatar") return Object.hasOwn(s.actors, source) && !humanAvatar(source);
  if (kind === "item") {
    if (want.kind !== "item" || source !== want.target || !Object.hasOwn(s.items, source)) return false;
    const home = things[source].home ?? things[source].holder;
    if (want.step?.verb === "bring" && want.step.at === home) return true;
    if (isReceipt)
      return (want.step?.verb === "bring" && Object.hasOwn(places, want.step.at)) ||
        (want.step?.verb === "give" && Object.hasOwn(s.actors, want.step.to) && !humanAvatar(want.step.to));
    const d = s.ecosystem?.itemDesire?.[source] ?? itemDesireOf(s, source);
    return Boolean(d && ((want.step?.verb === "bring" && d.kind === "visit" && want.step.at === d.target && Object.hasOwn(places, d.target)) ||
      (want.step?.verb === "give" && d.kind === "holder" && want.step.to === d.target && Object.hasOwn(s.actors, d.target) && !humanAvatar(d.target))));
  }
  if (!Object.hasOwn(places, source) || want.kind !== "place") return false;
  if (kind === "place") {
    if (want.target !== source || want.step?.verb !== "lay" || want.step.items.length !== 1) return false;
    const item = want.step.items[0];
    if (things[item]?.holder === source) return true;
    if (isReceipt) return Object.hasOwn(things, item);
    const d = s.ecosystem?.placeDesire?.[source] ?? placeDesireOf(s, source);
    return Boolean(d && d.kind === "item" && !d.classic && d.target === item && Object.hasOwn(things, item));
  }
  return kind === "route" && !want.step && Object.hasOwn(places, want.target);
}
