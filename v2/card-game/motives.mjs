import { lifeOf, attachmentValue, keepReason, lifeFacts } from "./life.mjs";
import {
  isFood,
  packTastes,
  packNames,
  packPeople,
  packThings,
} from "./pack-registry.mjs";
import { loseSupport } from "./world/aftermath.mjs";
import { grievanceActive } from "./knowledge.mjs";
import { matchesWantedItem, wantOf } from "./want.mjs";
import { intrinsicItemValue } from "./world/gems.mjs";
import { humanAvatarIds } from "./human-cast.mjs";
import { DAYLIGHT_TURNS } from "./level-tiers.mjs";
import forest from "./forest.json" with { type: "json" };
// Personal interests are derived from the shared world. Grievances retain the
// witnessed incident, so a reload and a later visit preserve the same opinion.
// The hub cast's tastes are authored in forest.json beside the pack residents'.
export const tastes = Object.defineProperties(
  Object.fromEntries(
    Object.entries(forest.people).map(([id, p]) => [
      id,
      { ...p.tastes, home: p.home, values: p.values },
    ]),
  ),
  Object.getOwnPropertyDescriptors(packTastes),
);
const actors = Object.keys(tastes);
const items = ["lamp", "oil", "bell", "cloth", ...Object.keys(packThings)];
export const names = {
  ...packNames,
  vale: "Vale",
  moth: "Pip",
  keeper: "The Keeper",
  lamp: "Lamp",
  oil: "Oil flask",
  bell: "Bell",
  cloth: "Black cloth",
};
export const hasMotives = (s) => s.motives?.version === 1;
// Every world keeps motives. The options of earlier callers are ignored.
export function enableMotives(s) {
  if (!s.motives)
    s.motives = {
      version: 1,
      grievances: Object.fromEntries(actors.map((id) => [id, []])),
    };
  return s;
}
export function owner(s, item) {
  const holder = s.items[item].holder;
  return items.includes(holder) ? s.items[holder].holder : holder;
}
// Dormant and repaired grievances keep their strength but stay off mind:
// out of prompts and out of hostile choices.
// A rivalry lasts only while its holder still wants the thing.
export const activeGrievances = (s, actor) =>
  (s.motives?.grievances[actor] || []).filter(
    (g) =>
      grievanceActive(s, g) &&
      (g.kind !== "rival" || matchesWantedItem(s.actors[actor]?.want, g.item)),
  );
export function resentment(s, actor, other) {
  return Math.min(
    3,
    activeGrievances(s, actor)
      .filter((g) => g.other === other)
      .reduce((n, g) => n + g.weight, 0),
  );
}
// A thing seen wanted is worth more. A resident who watches someone it
// trusts ask for, threaten over or bargain for a thing keeps a mark of it
// for one game day; each wanter seen adds 2, up to 4. The holder watches
// too, so a thing others want is harder to get, though the one bargaining
// for it is not counted against itself. A player is never marked.
export const SEEN_HELD = 6;
export const SEEN_TURNS = 2 * DAYLIGHT_TURNS;
export const SEEN_WORTH = 4;
const shownWant = (a) =>
  a.kind === "ask" || a.kind === "threaten"
    ? a.item
    : a.kind === "trade"
      ? a.receive
      : null;
export function seenWorth(s, actor, item, bargainer = null) {
  const wanters = new Set(
    (s.motives?.seen?.[actor] || [])
      .filter(
        (m) =>
          m.item === item &&
          m.other !== bargainer &&
          s.turn - m.turn < SEEN_TURNS,
      )
      .map((m) => m.other),
  );
  return Math.min(SEEN_WORTH, 2 * wanters.size);
}
function markSeen(s, a, witnesses) {
  const item = shownWant(a);
  if (!item || !s.items[item]) return;
  for (const id of witnesses) {
    if (
      id === a.actor ||
      !actors.includes(id) ||
      humanAvatarIds.includes(id) ||
      (s.actors[id]?.trust?.[a.actor] || 0) < 1
    )
      continue;
    s.motives.seen ??= {};
    const marks = (s.motives.seen[id] || []).filter(
      (m) => m.other !== a.actor || m.item !== item,
    );
    marks.push({ other: a.actor, item, turn: s.turn });
    s.motives.seen[id] = marks.slice(-SEEN_HELD);
  }
}
// Situational worth is data: each thing and each person may carry
// valueRules, read in order. A rule whose facts all hold adds to the
// value, or sets it outright and ends the reading.
const factHolds = (s, actor, f) => {
  if (f.holds) return !!s.items[f.holds] && owner(s, f.holds) === actor;
  if (!s.items[f.item]) return false;
  const v = Number(s.items[f.item][f.field] || 0);
  return (
    (f.min === undefined || v >= f.min) && (f.max === undefined || v <= f.max)
  );
};
const valueRules = (actor, item) => [
  ...(forest.things[item]?.valueRules || []),
  ...(packThings[item]?.valueRules || []),
  ...(forest.people[actor]?.valueRules?.[item] || []),
  ...(packPeople[actor]?.valueRules?.[item] || []),
];
export function valueOf(s, actor, item, bargainer = null) {
  let value = Math.max(tastes[actor]?.values[item] ?? 1, intrinsicItemValue(s, item) ?? 1);
  for (const rule of valueRules(actor, item)) {
    if (!rule.when.every((f) => factHolds(s, actor, f))) continue;
    if (rule.set !== undefined) return rule.set;
    value += rule.add;
  }
  const tags = packPeople[actor]?.tastes?.tags;
  if (tags?.some((tag) => packThings[item]?.tags?.includes(tag))) value += 2;
  if (s.standoffs?.some((c) => c.resolve[actor] < 4) && isFood(item)) value += 1;
  // The wanted item is worth more than anything spare.
  const want = s.actors[actor]?.want;
  if (matchesWantedItem(want, item)) value += 6;
  value += seenWorth(s, actor, item, bargainer);
  return Math.max(1, value) + attachmentValue(s, actor, item);
}
function bundleValue(s, actor, item, bargainer = null) {
  return (
    valueOf(s, actor, item, bargainer) +
    (s.items.cloth.holder === item ? valueOf(s, actor, "cloth") : 0)
  );
}
export function tradeDecision(s, requester, give, receive) {
  const seller = owner(s, receive);
  const premium = resentment(s, seller, requester) * 2;
  const favour = Math.min(2, s.actors[seller].trust[requester] || 0);
  const accepted =
    bundleValue(s, seller, give) >=
    bundleValue(s, seller, receive, requester) +
      (lifeOf(s, seller) ? 0 : 1) +
      premium -
      favour;
  return { accepted };
}
export function giftDecision(s, giver, item, recipient) {
  const annoyed = resentment(s, giver, recipient);
  const worth = bundleValue(s, giver, item, recipient);
  const spare = worth <= 3;
  const favour = s.actors[giver].trust[recipient] > 0 && worth <= 6;
  return {
    accepted: !annoyed && !keepReason(s, giver, item) && (spare || favour),
  };
}
// A companion with no reason to go declines, unless it owes a favour. The
// refusal is a code; the companion's own line says why.
export function socialTravel(s, requester, companion) {
  return {
    accepted: false,
    reason: resentment(s, companion, requester)
      ? "grudge"
      : !wantOf(s, companion) && (s.actors[companion].trust?.[requester] || 0) < 2
        ? "low-trust"
        : "wants-something-else",
  };
}
// The hub cast's grievances are authored in forest.json; a pack resident's
// noise taste is the same rule for a sound made beside it.
const grievanceRules = [
  ...Object.entries(packPeople)
    .filter(([, r]) => r.tastes.noise)
    .map(([id, r]) => [
      id,
      [{ kind: "noise", on: [{ kind: "ring" }], reason: r.tastes.noise }],
    ]),
  ...Object.entries(forest.people)
    .filter(([, p]) => p.grievances)
    .map(([id, p]) => [id, p.grievances]),
];
// A grievance names the play it was taken from by its event fact id. A
// repeat wakes a dormant or repaired grievance and adds to its strength.
export function recordReaction(s, a, witnesses, accepted, entry, woke = false) {
  if (!hasMotives(s)) return;
  markSeen(s, a, witnesses);
  // A rivalry ends once its holder no longer wants the thing.
  for (const id of actors)
    for (const g of s.motives.grievances[id] || [])
      if (
        g.kind === "rival" &&
        !g.repaired &&
        !matchesWantedItem(s.actors[id]?.want, g.item)
      )
        g.repaired = true;
  const incident = `event:${entry.seq}`;
  // The avatar a strike landed on: a guard who stepped in, or the target.
  const struck = entry.targetId ?? a.target;
  // What the incident took or damaged: a threat's stake or what the struck
  // avatar dropped (its own loss, not the one it guarded), or the light
  // spoiled. A gift of it answers the incident.
  const involved = (kind, id) =>
    kind === "threat"
      ? ((id === struck ? entry.droppedItemIds?.[0] : null) ?? a.item)
      : kind === "light"
        ? s.items[a.target]
          ? a.target
          : a.item
        : kind === "rival"
          ? shownWant(a)
          : null;
  const add = (id, reason, kind) => {
    if (id === a.actor || !witnesses.includes(id)) return;
    const list = s.motives.grievances[id];
    const prior = list.find((g) => g.other === a.actor && g.kind === kind);
    const item = involved(kind, id);
    const fresh = {
      incident,
      lastTouched: s.turn,
      repaired: false,
      ...(item ? { item } : {}),
    };
    if (prior) {
      delete prior.response;
      delete prior.comparison;
      delete prior.space;
      // A repeat names only what it touched; an older item no longer counts.
      if (!item) delete prior.item;
      Object.assign(prior, fresh, {
        weight: Math.min(3, prior.weight + 1),
        turn: s.turn,
      });
      list.splice(list.indexOf(prior), 1);
      list.push(prior);
    } else
      list.push({
        other: a.actor,
        kind,
        reason,
        turn: s.turn,
        weight: 1,
        ...fresh,
      });
    s.motives.grievances[id] = list.slice(-6);
  };
  // News between the pair, seen by both, keeps an active grievance on mind.
  // Only a new incident (below) wakes a dormant or repaired one: friendly
  // contact never brings an old grudge back.
  if (touchVerbs.includes(a.kind) && witnesses.includes(a.target))
    for (const [holder, other] of [
      [a.actor, a.target],
      [a.target, a.actor],
    ])
      for (const g of s.motives.grievances[holder] || [])
        if (g.other === other && grievanceActive(s, g)) g.lastTouched = s.turn;
  if (woke && !loseSupport(s, a.target, a.actor))
    add(a.target, `${names[a.actor]} woke me up.`, "noise");
  for (const [id, rules] of grievanceRules)
    for (const rule of rules)
      if (rule.on.some((p) => Object.entries(p).every(([k, v]) => a[k] === v)))
        add(id, rule.reason.replace("{actor}", names[a.actor]), rule.kind);
  // Rivalry: a resident that wants a thing and sees someone else show a
  // want for the same thing takes a grievance against them.
  const shown = shownWant(a);
  if (shown && s.items[shown])
    for (const id of witnesses)
      if (
        actors.includes(id) &&
        !humanAvatarIds.includes(id) &&
        matchesWantedItem(s.actors[id]?.want, shown)
      )
        add(id, `${names[a.actor]} wants what I want.`, "rival");
  if (a.kind === "threaten" || a.kind === "attack")
    add(a.target, `${names[a.actor]} picked a fight.`, "threat");
  // A guard beaten in the target's place lost what it dropped.
  if (
    a.kind === "attack" &&
    struck !== a.target &&
    entry.droppedItemIds?.length
  )
    add(struck, `${names[a.actor]} picked a fight.`, "threat");
  if (
    a.kind === "ask" &&
    !accepted &&
    s.log.some(
      (e) =>
        e.verb === "ask" && !e.generated && e.kind === "action" &&
        e.accepted === false &&
        e.seq < entry.seq &&
        e.actorId === a.actor &&
        e.targetId === a.target &&
        e.itemId === a.item &&
        s.turn - e.turn <= 6,
    )
  )
    add(
      a.target,
      `${names[a.actor]} kept asking for the same belongings.`,
      "pestering",
    );
}
const touchVerbs = ["give", "trade", "attack", "threaten", "accompany"];
// An accepted gift handed to a recipient present and aggrieved with its giver
// repairs only when it answers an open incident: it returns what the incident
// took or damaged, or it is the recipient's current want. Any other gift is
// an ordinary gift. `wanted` says whether the gift meets an item quest in the
// recipient's stack, lit-ness and all, read before the gift settles it.
export function repairAnswer(
  s,
  a,
  accepted,
  witnesses,
  wanted = false,
  handover = null,
) {
  if (
    a.kind !== "give" ||
    !accepted ||
    handover ||
    !witnesses.includes(a.target)
  )
    return null;
  const g = (s.motives?.grievances[a.target] || [])
    .filter(
      (g) =>
        g.other === a.actor &&
        !g.repaired &&
        g.incident &&
        (wanted || g.item === a.item),
    )
    .at(-1);
  return g ? { recipient: a.target, incident: g.incident } : null;
}
// A repair closes the recipient's own grievance for that incident and no
// one else's: witnesses and hearers learn of it, and their grudges keep to
// the dormancy clock. Closed is dormant, not deleted.
export function closeRepaired(s, fact) {
  const { recipient, incident } = fact.source.answers;
  for (const g of s.motives?.grievances[recipient] || [])
    if (g.other === fact.source.actorId && g.incident === incident)
      g.repaired = true;
}
// Tastes steer valuations only; a liking stated in the prompt became the
// avatar's whole voice (#1665), so speech hears what happened instead.
export function motiveFacts(s, actor, limit = 6, listener = null) {
  return [
    ...(lifeOf(s, actor) ? [lifeFacts(s, actor, listener).join(" ").slice(0, 240)] : []),
    ...activeGrievances(s, actor)
      .slice(-limit)
      .reverse()
      .map((g) => `Remembered grievance: ${g.reason}`),
  ].filter(Boolean);
}
const validSeen = (s, seen) =>
  seen === undefined ||
  (seen !== null &&
    typeof seen === "object" &&
    !Array.isArray(seen) &&
    Object.entries(seen).every(
      ([id, marks]) =>
        actors.includes(id) &&
        Array.isArray(marks) &&
        marks.length <= SEEN_HELD &&
        marks.every(
          (m) =>
            actors.includes(m.other) &&
            m.other !== id &&
            typeof m.item === "string" &&
            m.item.length <= 80 &&
            Number.isSafeInteger(m.turn) &&
            m.turn >= 0 &&
            m.turn <= s.turn,
        ),
    ));
export function validMotives(s) {
  if (s.motives === undefined) return true;
  const m = s.motives;
  return (
    m?.version === 1 &&
    m.questPrograms === undefined &&
    validSeen(s, m.seen) &&
    (m.scapegoatTurn === undefined ||
      (Number.isSafeInteger(m.scapegoatTurn) && m.scapegoatTurn >= 0 && m.scapegoatTurn <= s.turn)) &&
    Object.keys(m.grievances || {})
      .sort()
      .join() === actors.slice().sort().join() &&
    actors.every(
      (id) =>
        Array.isArray(m.grievances[id]) &&
        m.grievances[id].length <= 6 &&
        m.grievances[id].every(
          (g) =>
            actors.includes(g.other) &&
            g.other !== id &&
            ["noise", "light", "threat", "pestering", "rival"].includes(g.kind) &&
            typeof g.reason === "string" &&
            g.reason.length <= 180 &&
            Number.isSafeInteger(g.turn) &&
            g.turn >= 0 &&
            g.turn <= s.turn &&
            Number.isInteger(g.weight) &&
            g.weight >= 1 &&
            g.weight <= 3 &&
            // Saves from before #2020 lack the incident and its touch.
            (g.incident === undefined ||
              (/^event:[1-9]\d*$/u.test(g.incident) &&
                Number(g.incident.slice(6)) <= (s.eventSeq ?? Infinity))) &&
            (g.lastTouched === undefined ||
              (Number.isSafeInteger(g.lastTouched) &&
                g.lastTouched >= g.turn &&
                g.lastTouched <= s.turn)) &&
            (g.repaired === undefined || typeof g.repaired === "boolean") &&
            (g.item === undefined ||
              (typeof g.item === "string" && g.item.length <= 80)),
        ),
    )
  );
}
