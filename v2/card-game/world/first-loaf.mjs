import { gainTrust, trustedExample } from "./company.mjs";
import life from "../world-life.json" with { type: "json" };
import { controlledByHuman, humanAvatar, humanPresent } from "../human-cast.mjs";
import { resentment } from "../motives.mjs";
import { entityActive } from "../pack-registry.mjs";

const { baker, elder, guest, bread, road } = life.firstLoaf;
const [court, well] = road, home = road.at(-1);
const hosts = [baker, elder], table = [...hosts, guest];
const practices = ["outside", "welcome"];
const stages = ["offer", "serve", "compete", "invite", "blame", "agree", "pause", "aid", "heard", "done"];
const ongoing = (s, f) => f && (s.turn - f.since <= 6 || ["aid", "heard", "done"].includes(f.phase));
const owns = (s, id) => s.items[bread]?.holder === id && !s.usedUp.includes(bread);
const awake = (s, id) => s.actors[id] && entityActive(s, id) && !s.actors[id].sleeping && !s.actors[id].fate;
const at = (s, id, place) => awake(s, id) && s.actors[id].place === place;
const free = (s, id) => awake(s, id) && !controlledByHuman(s, id) &&
  s.peaceUntil[id] <= s.turn && !s.standoffs.some(c => Object.hasOwn(c.resolve, id));
const sees = (s, e, id) => e.witnesses.includes(id) && awake(s, id);
const trusts = (s, id, model) => (s.actors[id]?.trust?.[model] ?? 0) > 0;
const fields = new Set(["phase", "since", "model", "source", "block", "contest", "refusal", "report", "departure", "exchange", "invited", "welcomed", "repair",
  "witnesses", "dissent", "walk", "copied", "practice", "taught", "misses", "spent", "batch", "joined"]);
const shape = (v, keys) => v && typeof v === "object" && !Array.isArray(v) &&
  Object.keys(v).sort().join() === keys;
const unique = (ids, test) => Array.isArray(ids) && ids.length <= 16 && new Set(ids).size === ids.length && ids.every(test);
export function validFirstLoaf(s) {
  const f = s.firstLoaf;
  if (f === undefined) return true;
  const seq = n => Number.isSafeInteger(n) && n > 0 && n <= s.eventSeq;
  const human = id => typeof id === "string" && !!humanAvatar(id) && Object.hasOwn(s.actors, id);
  const actor = id => human(id) || table.includes(id);
  if (!f || Object.keys(f).some(k => !fields.has(k)) || !stages.includes(f.phase) ||
      !human(f.model) || !seq(f.source) || !Number.isInteger(f.since) || f.since < 0 || f.since > s.turn ||
      !table.every(id => Object.hasOwn(s.actors, id)) || !s.items[bread]) return false;
  let last = f.source;
  for (const k of ["block", "contest", "refusal", "report", "departure", "exchange", "repair"]) {
    if (f[k] === undefined) continue;
    if (!seq(f[k]) || f[k] <= last) return false;
    last = f[k];
  }
  if (["compete", "invite", "blame", "agree", "pause", "aid"].includes(f.phase) && !f.block) return false;
  if ((["blame", "agree", "pause", "aid"].includes(f.phase) || f.report) && !f.refusal) return false;
  if ((["agree", "pause", "aid"].includes(f.phase) || f.exchange) && !f.report) return false;
  if ((f.phase === "aid" && !f.exchange) || (f.exchange && !f.departure) ||
      (f.departure && !f.report) || (f.refusal && !f.contest) || (f.contest && !f.block) ||
      (f.block && !Array.isArray(f.witnesses)) || (f.phase === "invite" && !f.contest) ||
      (f.phase === "pause" && !f.departure) || (f.phase === "heard" && !f.dissent) ||
      ((f.walk || f.dissent) && !f.refusal) || (f.invited && !f.walk) ||
      (f.joined && (!f.walk?.returning || f.walk.index !== road.length - 1)) ||
      (f.repair && !f.joined) || (f.welcomed !== undefined && !seq(f.welcomed))) return false;
  if (f.walk !== undefined && (!shape(f.walk, "by,index,returning") || !human(f.walk.by) ||
    typeof f.walk.returning !== "boolean" || !Number.isInteger(f.walk.index) ||
    f.walk.index < 0 || f.walk.index >= road.length)) return false;
  if (f.witnesses !== undefined && !unique(f.witnesses, id => actor(id) || (typeof id === "string" && Object.hasOwn(s.actors, id)))) return false;
  for (const k of ["joined", "dissent", "spent", "batch", "invited"]) if (f[k] !== undefined && f[k] !== true) return false;
  if ((f.practice !== undefined) !== (f.copied !== undefined) ||
      (f.practice !== undefined && !practices.includes(f.practice)) || (f.batch && f.spent)) return false;
  if (f.misses !== undefined && f.misses !== 1) return false;
  const lesson = t => shape(t, "by,kind,seen,seq") && actor(t.by) && practices.includes(t.kind) &&
    seq(t.seq) && unique(t.seen, id => actor(id) && id !== t.by);
  return (f.taught === undefined || lesson(f.taught)) &&
    (f.copied === undefined || (lesson(f.copied) && f.copied.seq < f.taught?.seq && f.copied.kind === f.practice &&
      f.taught.kind === f.practice && f.copied.seen.includes(f.taught.by)));
}

export function keepsServing(s, owner, item, recipient) {
  const f = s.firstLoaf;
  return item === bread && owner === baker && recipient === elder && f?.phase === "compete" &&
    ongoing(s, f) && hosts.every(id => at(s, id, court));
}
export function declinesServing(s, actor, companion, item) {
  const f = s.firstLoaf;
  if (item !== bread || !ongoing(s, f) || f.phase === "done" || !hosts.every(id => at(s, id, court))) return false;
  if (actor === baker && companion === elder && f.phase === "serve" && trusts(s, elder, baker)) return true;
  if (actor === baker && companion === guest && f.phase === "invite" && f.witnesses?.includes(guest)) return true;
  return companion === guest && Boolean(f.refusal) && !wantsSupper(s, actor, guest, bread);
}
export function learnsOffering(s, actor, item, recipient) {
  const f = s.firstLoaf;
  return item === bread && recipient === elder && humanPresent(s, actor) && at(s, elder, well) &&
    learned(s, f, "outside");
}
function learned(s, f, kind) {
  if (!f?.batch || f.taught?.kind !== kind) return false;
  const example = f.taught.by === elder ? f.copied : f.taught;
  return example?.kind === kind && trustedExample(s, elder, example.by, example.seen) && !resentment(s, elder, example.by);
}
export function wantsSupper(s, actor, companion, item) {
  const f = s.firstLoaf;
  if (!f && s.loafHint?.actor === actor && s.loafHint.supper)
    return item === bread && companion === guest && at(s, guest, court) && at(s, actor, court);
  return item === bread && companion === guest && f?.invited && f.joined && f.walk.by === actor &&
    (f.phase !== "done" || (f.welcomed && f.batch)) && at(s, guest, court) && at(s, actor, court);
}
export const supperWithGuest = (s, actor) => Boolean(wantsSupper(s, actor, guest, bread));
const pathFor = w => w.returning ? [...road].reverse() : road;
export function walkTogether(s, actor, companion, to) {
  const f = s.firstLoaf;
  if (companion !== guest || !f || !awake(s, guest)) return false;
  if (to === court && at(s, guest, well) && (learned(s, f, "welcome") || f.practice === "welcome"))
    return actor === elder || humanPresent(s, actor);
  if (!f.refusal || f.phase === "done" || !ongoing(s, f) || !humanPresent(s, actor)) return false;
  const w = f.walk;
  if (!w) return at(s, guest, court) && to === well;
  if (w.index === road.length - 1) return w.by === actor && !w.returning && at(s, guest, home) && to === road.at(-2);
  return w.by === actor && at(s, guest, pathFor(w)[w.index]) && pathFor(w)[w.index + 1] === to;
}

function visit(s, f, e) {
  if (!f.refusal || !ongoing(s, f) || f.phase === "done" || !["accompany", "move"].includes(e.verb)) return;
  const id = e.actorId, w = f.walk;
  const invited = e.verb === "accompany" && e.targetId === guest && e.accepted && humanPresent(s, id);
  if (invited && e.fromLocationId === court && e.destinationId === well && !w)
    f.walk = { by: id, index: 0, returning: false };
  if (invited && e.fromLocationId === home && e.destinationId === road.at(-2) &&
      w?.by === id && !w.returning && w.index === road.length - 1)
    f.walk = { by: id, index: 0, returning: true };
  const trip = f.walk;
  if (!trip || (!invited && ![guest, trip.by].includes(id)) || !humanPresent(s, trip.by)) return;
  const stop = pathFor(trip)[trip.index + 1];
  if (stop && at(s, guest, stop) && at(s, trip.by, stop)) {
    trip.index++;
    if (trip.returning && stop === court) f.joined = true;
  }
}
function practice(s, f, e, kind, by = e.actorId) {
  const last = f.taught;
  if (!humanPresent(s, by) && !hosts.includes(by)) return;
  if (last && !f.batch) return;
  if (f.practice === kind && last?.kind === kind) {
    delete f.misses;
    delete f.batch;
    return;
  }
  if (last?.kind !== kind) {
    delete f.copied;
    delete f.practice;
  }
  if (last?.kind === kind && last.seen.includes(by)) {
    f.practice = kind;
    f.copied = last;
  }
  const seen = e.witnesses.filter(id => id !== by && (table.includes(id) || humanPresent(s, id)) && awake(s, id));
  f.taught = { by, kind, seen: seen.slice(0, 16), seq: e.seq };
  delete f.batch;
  delete f.misses;
}
const arrived = (e, id) => e.actorId === id ||
  (e.verb === "accompany" && e.accepted && e.targetId === id);
const atTable = (s, e) => e.fromLocationId === court && hosts.every(id => sees(s, e, id));

export function recordFirstLoaf(s, e) {
  let f = s.firstLoaf;
  const { actorId: by, targetId: to, verb, itemId, seq } = e;
  const talks = verb === "talk", player = humanPresent(s, by);
  const given = verb === "give" && e.accepted && itemId === bread && !e.handover;
  const starts = talks && player && to === baker && atTable(s, e) && owns(s, by) && at(s, guest, court);
  if (starts && (!ongoing(s, f) || f.phase === "done")) {
    const { taught, copied, practice, spent, batch, misses } = f || {};
    f = s.firstLoaf = { phase: "offer", since: s.turn, model: by, source: seq };
    for (const [key, v] of Object.entries({ taught, copied, practice, spent, batch, misses }))
      if (v) f[key] = v;
  }
  if (!f) return;
  if (s.usedUp.includes(bread)) f.spent = true;
  else if (f.spent) {
    delete f.spent;
    f.batch = true;
  }
  if (verb === "accompany" && by === elder && to === guest && e.accepted && e.fromLocationId === well &&
      e.destinationId === court && learned(s, f, "welcome") && at(s, guest, court)) f.welcomed = seq;
  if (verb === "drop" && itemId === bread && e.fromLocationId === well && owns(s, well) &&
      (f.exchange || f.practice || f.taught?.kind === "outside") && !at(s, guest, court)) {
    practice(s, f, e, "outside");
    f.phase = "done";
  }
  if (verb === "eat" && by === elder && to === guest && e.accepted && itemId === bread &&
      f.welcomed && e.fromLocationId === court && sees(s, e, guest)) {
    practice(s, f, e, "welcome");
    delete f.welcomed;
    f.phase = "done";
  }
  if (verb === "eat" && itemId === bread && !e.reason && player && e.fromLocationId === court) {
    if (((f.repair && f.phase !== "done") || f.welcomed) && table.every(id => e.sharedWithIds?.includes(id)))
      practice(s, f, e, "welcome", f.welcomed ? elder : by);
    else if (f.practice && !to) {
      if (f.misses) { delete f.practice; delete f.copied; delete f.misses; delete f.taught; }
      else f.misses = 1;
    }
    delete f.welcomed;
    f.phase = "done";
  }
  if (f.spent) delete f.batch;
  visit(s, f, e);
  if (!ongoing(s, f) || f.phase === "done") return;
  const phase = next => { f.phase = next; f.since = s.turn; };
  if (atTable(s, e)) {
    if (given && player && by === f.model && to === baker && f.phase === "offer" && owns(s, baker)) {
      f.model = by;
      phase("serve");
    } else if (f.phase === "serve" && verb === "eat" && by === baker && to === elder && itemId === bread &&
        e.accepted === false && declinesServing(s, by, to, itemId)) {
      f.block = seq;
      f.witnesses = e.witnesses.filter(id => sees(s, e, id) && s.actors[id]).slice(0, 16);
      phase("compete");
    } else if (f.phase === "compete" && verb === "ask" && by === elder && to === baker && itemId === bread &&
        e.accepted === false && s.turn > f.since) {
      f.contest = seq;
      phase("invite");
    } else if (f.phase === "invite" && verb === "eat" && by === baker && to === guest && itemId === bread) {
      if (e.accepted) phase("done");
      else if (sees(s, e, guest)) {
        f.refusal = seq;
        phase("blame");
      }
    } else if (f.phase === "blame" && talks && by === baker && to === elder && trusts(s, elder, baker)) {
      f.report = seq;
      phase("agree");
    } else if (f.joined && !f.repair && verb === "ask" && itemId === bread && by !== to && hosts.includes(by) &&
        hosts.includes(to) && e.accepted && owns(s, by) && sees(s, e, guest)) {
      f.repair = seq;
      const guide = f.walk.by;
      if (f.invited && humanPresent(s, guide) && sees(s, e, guide))
        for (const host of hosts)
          if (free(s, host) && !trusts(s, host, guide) && trusts(s, guide, host) &&
              !resentment(s, host, guide) && !resentment(s, guide, host)) gainTrust(s, host, guide);
    } else if (f.phase === "pause" && verb === "ask" && itemId === bread &&
        by === elder && to === baker && e.accepted && owns(s, elder) && !at(s, guest, court)) {
      f.exchange = seq;
      phase("aid");
    }
  }
  if (talks && to === guest && f.walk?.by === by && !f.walk.returning && f.walk.index === road.length - 1 &&
      at(s, guest, home) && free(s, guest) && !resentment(s, guest, by)) f.invited = true;
  if (f.refusal && talks && player && f.witnesses.includes(to) && !hosts.includes(to) &&
      (sees(s, e, to) || s.actors[to]?.fate?.state === "shade")) {
    f.dissent = true;
    phase("heard");
  }
  if (f.phase === "agree" && atTable(s, e) && arrived(e, guest) && s.actors[guest].place !== court &&
      (verb === "move" || verb === "accompany")) {
    f.departure = seq;
    phase("pause");
  }
  if (f.phase === "pause" && at(s, guest, court)) phase("agree");
}

export function firstLoafIntent(s, id, shareDecision) {
  const f = s.firstLoaf;
  if (!f || !table.includes(id) || !free(s, id)) return null;
  if (id === guest) {
    if (ongoing(s, f) && ["compete", "invite", "blame", "agree", "heard"].includes(f.phase) &&
        !f.walk && at(s, id, court) && at(s, f.model, court) && humanPresent(s, f.model) &&
        f.witnesses.includes(id) && !resentment(s, id, f.model)) {
      const after = f.refusal || f.contest || f.block;
      const other = !f.refusal && f.contest ? elder : f.model;
      if (!s.log.some(e => e.seq > after && e.actorId === id && e.verb === "talk" && e.targetId === other))
        return a => a.kind === "talk" && a.target === other;
    }
    return null;
  }
  const act = (verb, target, item) => a => a.kind === verb && a.target === target && a.item === item;
  if (id === elder && learned(s, f, "welcome")) {
    if (f.welcomed) {
      if (!at(s, elder, court) || !at(s, guest, court) || !free(s, guest) ||
          !shareDecision(s, elder, guest, bread)) return null;
      if (owns(s, court)) return act("take", null, bread);
      return owns(s, elder) ? act("eat", guest, bread) : null;
    }
    if (at(s, elder, well) && at(s, guest, well) && free(s, guest) && shareDecision(s, elder, guest, bread))
      return a => a.kind === "accompany" && a.target === guest && a.destination === court;
    if (at(s, elder, court) && !at(s, guest, court)) {
      const last = s.log.findLast(e => e.seq > f.taught.seq && e.witnesses?.includes(elder) &&
        (e.verb === "move" || (e.verb === "accompany" && e.accepted)) &&
        (arrived(e, guest) || arrived(e, elder)));
      if (last && arrived(last, guest) && last.destinationId === well &&
          s.log.some(e => e.seq > last.seq && e.verb === "craft" && e.itemId === bread && e.witnesses?.includes(elder)))
        return a => a.kind === "move" && a.target === well;
    }
  }
  if (id === elder && learned(s, f, "outside") &&
      owns(s, elder) && at(s, elder, well)) return act("drop", well, bread);
  if (!ongoing(s, f) || f.phase === "done" || !hosts.every(h => at(s, h, court) && free(s, h))) return null;
  if (f.joined && !f.repair && at(s, guest, court)) {
    const other = id === baker ? elder : baker;
    if (owns(s, other) && trusts(s, id, other)) return act("ask", other, bread);
    return null;
  }
  if ((f.exchange || f.repair) && owns(s, id) && at(s, f.model, court) && humanPresent(s, f.model))
    return act("give", f.model, bread);
  if (!owns(s, baker)) return null;
  if (id === baker && f.phase === "serve") return act("eat", elder, bread);
  if (id === elder && ((f.phase === "compete" && s.turn > f.since) ||
      (f.phase === "pause" && !at(s, guest, court) && trusts(s, elder, baker)))) return act("ask", baker, bread);
  if (id === baker && f.phase === "invite" && s.turn > f.since && at(s, guest, court) && free(s, guest))
    return act("eat", guest, bread);
  if (id === baker && f.phase === "blame" && s.turn > f.since && trusts(s, baker, elder))
    return a => a.kind === "talk" && a.target === elder;
  return null;
}

export function firstLoafFacts(s, id, name) {
  const f = s.firstLoaf;
  if (!f?.block || !f.witnesses.includes(id) || !ongoing(s, f)) return [];
  if (f.phase === "done") {
    if (f.practice && f.taught?.by === id)
      return [f.practice === "welcome" ? "You brought a guest back from the well for supper." : "You left bread at the well."];
    return [];
  }
  if (id === guest && f.invited) return [`You want supper with ${name(f.walk.by)} after walking back together.`];
  if (hosts.includes(id) && f.report && !f.dissent) {
    const report = `${name(baker)} blames ${name(guest)} for the quarrel. ${name(elder)} agrees. This is their belief.`;
    return [report, ...(f.exchange ? ["The baker gave the loaf to the Elder after the guest left."] : [])];
  }
  if (id === baker && f.phase === "blame")
    return [`You suspect ${name(guest)} caused the quarrel by declining supper.`];
  if (f.refusal && !hosts.includes(id))
    return [`You saw ${name(elder)} refuse the first serving before the guest was asked to eat.`];
  if (hosts.includes(id)) return [`You and ${name(id === baker ? elder : baker)} each wanted to be the one to serve the loaf.`];
  return [];
}

export function firstLoafCue(s, actor) {
  if (s.loafHint && !s.firstLoaf) return s.loafHint.actor === actor ? s.loafHint.cue : null;
  const here = s.actors?.[actor]?.place;
  if (!road.includes(here) || !humanPresent(s, actor) || !s.items?.[bread]) return null;
  const f = s.firstLoaf;
  const cue = (owner, kind, target, step, label, model) =>
    ({ key: `loaf:${f?.source ?? 0}:${label}`, owner, kind, target, step, label, ...(model ? { model } : {}),
      ...(hosts.includes(owner) && hosts.includes(model) ? { item: bread } : {}) });
  const talk = (who, label, from) => cue(who, "person", who, { verb: "talk" }, label, from);
  const walk = (to, label) => cue(guest, "person", guest, { verb: "bring", at: to }, label);
  const tableHere = here === court && hosts.every(id => at(s, id, court));
  const carrying = owns(s, actor);
  const present = at(s, guest, here);
  if (f && f.phase !== "done" && actor !== f.model && !f.witnesses?.includes(actor) && f.walk?.by !== actor) return null;
  if (f?.walk && !f.joined && f.phase !== "done" && ongoing(s, f) && present && f.walk.by === actor) {
    const w = f.walk;
    if (!w.returning && w.index === road.length - 1 && here === home)
      return f.invited ? walk(road.at(-2), "Walk back together") : talk(guest, "Ask about supper");
    const next = pathFor(w)[w.index + 1];
    if (next && w.by === actor && here === pathFor(w)[w.index])
      return walk(next, w.returning ? "Walk back together" : "Walk home together");
  }
  if (here === well && carrying && present && at(s, elder, well) && learned(s, f, "welcome"))
    return talk(elder, "Who will walk back?");
  if (here === well && carrying && learned(s, f, "outside") && at(s, elder, well))
    return cue(elder, "item", bread, { verb: "give", to: elder }, "Let the Elder offer");
  if (here === well && carrying && (f?.practice === "outside" || f?.exchange && f.phase !== "done"))
    return cue(well, "place", well, { verb: "lay", items: [bread] }, "Bread for the Well");
  if (here === well && present && f?.practice === "welcome") return walk(court, "Welcome a guest");
  if (!tableHere) return null;
  if (present && carrying && f?.joined && f.phase !== "done" && !f.invited) return null;
  if (present && carrying && ((f?.joined && f.phase !== "done") || f?.welcomed))
    return cue(guest, "item", bread, { verb: "eat", at: court }, "Share Bread");
  if (!ongoing(s, f) || f.phase === "done") {
    if (carrying && present) return talk(baker, "Who will serve?");
    return null;
  }
  if (f.phase === "offer" && carrying)
    return cue(baker, "item", bread, { verb: "give", to: baker }, "Let Dione serve");
  if (f.phase === "serve") return talk(elder, "Meet the other host", baker);
  if (f.phase === "compete" || f.phase === "invite") return talk(elder, "Two hosts, one loaf", baker);
  if (f.phase === "blame" && present) return talk(guest, "Hear the guest", baker);
  if (f.phase === "agree" && present) return walk(well, "Walk to the Well");
  if (f.joined && !carrying) return talk(elder, "See who helps", baker);
  if (f.phase === "heard" && present) return walk(well, "Walk home together");
  if (f.phase === "pause" || (f.phase === "aid" && !carrying)) return talk(elder, "See who helps", baker);
  if (f.phase === "aid" && carrying)
    return cue(elder, "person", elder, { verb: "bring", at: well }, "Take Bread to the Well");
  return null;
}
