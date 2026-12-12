import life from "../world-life.json" with { type: "json" };
import { controlledByHuman, humanAvatar, humanPresent } from "../human-cast.mjs";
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
const fields = new Set(["phase", "since", "model", "source", "block", "refusal", "report", "exchange",
  "witnesses", "dissent", "walk", "practice", "taught", "misses", "spent", "batch", "joined"]);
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
  for (const k of ["block", "refusal", "report", "exchange"]) {
    if (f[k] === undefined) continue;
    if (!seq(f[k]) || f[k] <= last) return false;
    last = f[k];
  }
  if (["compete", "invite", "blame", "agree", "pause", "aid"].includes(f.phase) && !f.block) return false;
  if ((["blame", "agree", "pause", "aid"].includes(f.phase) || f.report) && !f.refusal) return false;
  if ((["agree", "pause", "aid"].includes(f.phase) || f.exchange) && !f.report) return false;
  if (f.phase === "aid" && !f.exchange) return false;
  if (f.walk !== undefined && (!shape(f.walk, "by,index,returning") || !human(f.walk.by) ||
    typeof f.walk.returning !== "boolean" || !Number.isInteger(f.walk.index) ||
    f.walk.index < 0 || f.walk.index >= road.length)) return false;
  if (f.witnesses !== undefined && !unique(f.witnesses, id => actor(id) || (typeof id === "string" && Object.hasOwn(s.actors, id)))) return false;
  for (const k of ["joined", "dissent", "spent", "batch"]) if (f[k] !== undefined && f[k] !== true) return false;
  if (f.practice !== undefined && !practices.includes(f.practice)) return false;
  if (f.misses !== undefined && f.misses !== 1) return false;
  const t = f.taught;
  return t === undefined || (shape(t, "by,kind,seen,seq") && actor(t.by) && practices.includes(t.kind) &&
    seq(t.seq) && unique(t.seen, id => actor(id) && id !== t.by));
}

// A host who wants the first serving can decline the other host's offer.
// These preferences only apply to the one witnessed table and loaf.
export function keepsServing(s, owner, item, recipient) {
  const f = s.firstLoaf;
  return item === bread && owner === baker && recipient === elder && f?.phase === "compete" &&
    ongoing(s, f) && hosts.every(id => at(s, id, court));
}
export function declinesServing(s, actor, companion, item) {
  const f = s.firstLoaf;
  return item === bread && actor === baker && companion === elder && f?.phase === "serve" &&
    ongoing(s, f) && trusts(s, elder, baker) && hosts.every(id => at(s, id, court));
}
export function learnsOffering(s, actor, item, recipient) {
  const f = s.firstLoaf;
  return item === bread && recipient === elder && humanPresent(s, actor) && at(s, elder, well) &&
    f?.batch && f.taught?.kind === "outside" && f.taught.seen.includes(elder);
}
const pathFor = w => w.returning ? [...road].reverse() : road;
export function walkTogether(s, actor, companion, to) {
  const f = s.firstLoaf;
  if (companion !== guest || !f?.refusal || !humanPresent(s, actor) || !awake(s, guest)) return false;
  const w = f.walk;
  if (!w) return at(s, guest, court) && to === well;
  if (w.index === road.length - 1) return !w.returning && at(s, guest, home) && to === road.at(-2);
  return w.by === actor && pathFor(w)[w.index + 1] === to;
}

function visit(s, f, e) {
  if (!f.refusal || !["accompany", "move"].includes(e.verb)) return;
  const id = e.actorId, w = f.walk;
  const invited = e.verb === "accompany" && e.targetId === guest && e.accepted && humanPresent(s, id);
  if (invited && e.fromLocationId === court && e.destinationId === well && !w)
    f.walk = { by: id, index: 0, returning: false };
  if (invited && e.fromLocationId === home && e.destinationId === road.at(-2) &&
      w && !w.returning && w.index === road.length - 1)
    f.walk = { by: id, index: 0, returning: true };
  const trip = f.walk;
  if (!trip || (!invited && ![guest, trip.by].includes(id)) || !humanPresent(s, trip.by)) return;
  const stop = pathFor(trip)[trip.index + 1];
  if (stop && at(s, guest, stop) && at(s, trip.by, stop)) {
    trip.index++;
    if (trip.returning && stop === court) f.joined = true;
  }
}
function practice(s, f, e, kind) {
  const by = e.actorId, last = f.taught;
  if (!humanPresent(s, by) && !hosts.includes(by)) return;
  if (last && !f.batch) return;
  if (last?.kind === kind && last.seen.includes(by)) f.practice = kind;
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
  const starts = player && to === baker && atTable(s, e) &&
    ((talks && owns(s, by)) || (given && owns(s, baker)));
  if (starts && (!ongoing(s, f) || f.phase === "done")) {
    const { taught, practice, spent, batch, misses } = f || {};
    f = s.firstLoaf = { phase: "offer", since: s.turn, model: by, source: seq };
    for (const [key, v] of Object.entries({ taught, practice, spent, batch, misses }))
      if (v) f[key] = v;
  }
  if (!f) return;
  if (s.usedUp.includes(bread)) f.spent = true;
  else if (f.spent) {
    delete f.spent;
    f.batch = true;
  }
  if (verb === "drop" && itemId === bread && e.fromLocationId === well && owns(s, well) &&
      (f.exchange || f.practice || f.taught?.kind === "outside") && !at(s, guest, court)) {
    practice(s, f, e, "outside");
    f.phase = "done";
  }
  if (verb === "eat" && itemId === bread && !e.reason && player && e.fromLocationId === court) {
    if (f.joined && table.every(id => e.sharedWithIds?.includes(id))) practice(s, f, e, "welcome");
    else if (f.practice && !to) {
      if (f.misses) { delete f.practice; delete f.misses; delete f.taught; }
      else f.misses = 1;
    }
    f.phase = "done";
  }
  visit(s, f, e);
  if (!ongoing(s, f) || f.phase === "done") return;
  const phase = next => { f.phase = next; f.since = s.turn; };
  if (atTable(s, e)) {
    if (given && player && to === baker && f.phase === "offer" && owns(s, baker)) {
      f.model = by;
      phase("serve");
    } else if (f.phase === "serve" && verb === "eat" && by === baker && to === elder && itemId === bread &&
        e.accepted === false && declinesServing(s, by, to, itemId)) {
      f.block = seq;
      f.witnesses = e.witnesses.filter(id => sees(s, e, id) && s.actors[id]).slice(0, 16);
      phase("compete");
    } else if (f.phase === "compete" && verb === "ask" && by === elder && to === baker && itemId === bread &&
        e.accepted === false && s.turn > f.since) {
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
    } else if (f.phase === "pause" && verb === "ask" && itemId === bread &&
        by === elder && to === baker && e.accepted && owns(s, elder) && !at(s, guest, court)) {
      f.exchange = seq;
      phase("aid");
    }
  }
  if (f.refusal && talks && player && f.witnesses.includes(to) && !hosts.includes(to) &&
      (sees(s, e, to) || s.actors[to]?.fate?.state === "shade")) {
    f.dissent = true;
    phase("heard");
  }
  if (f.phase === "agree" && atTable(s, e) && arrived(e, guest) && s.actors[guest].place !== court &&
      (verb === "move" || verb === "accompany")) phase("pause");
  if (f.phase === "pause" && at(s, guest, court)) phase("agree");
}

export function firstLoafIntent(s, id) {
  const f = s.firstLoaf;
  if (!f || !hosts.includes(id) || !free(s, id)) return null;
  const act = (verb, target, item) => a => a.kind === verb && a.target === target && a.item === item;
  if (id === elder && f.batch && f.taught?.kind === "outside" && f.taught.seen.includes(elder) &&
      owns(s, elder) && at(s, elder, well)) return act("drop", well, bread);
  if (!ongoing(s, f) || f.phase === "done" || !hosts.every(h => at(s, h, court) && free(s, h))) return null;
  if (id === elder && f.phase === "aid" && owns(s, elder) && at(s, f.model, court) && humanPresent(s, f.model))
    return act("give", f.model, bread);
  if (!owns(s, baker)) return null;
  if (id === baker && f.phase === "serve") return act("eat", elder, bread);
  if (id === elder && ((f.phase === "compete" && s.turn > f.since) ||
      (f.phase === "pause" && !at(s, guest, court) && trusts(s, elder, baker)))) return act("ask", baker, bread);
  if (id === baker && f.phase === "invite" && s.turn > f.since && at(s, guest, court) && free(s, guest))
    return act("eat", guest, bread);
  if (id === baker && f.phase === "blame" && s.turn > f.since && trusts(s, baker, elder))
    return a => a.kind === "talk" && a.target === elder;
  if (id === baker && f.phase === "heard" && at(s, f.model, court) && humanPresent(s, f.model))
    return act("give", f.model, bread);
  return null;
}

export function firstLoafCue(s, actor) {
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
  if (f?.walk && (!f.joined || f.phase !== "done") && present) {
    const w = f.walk;
    if (!w.returning && w.index === road.length - 1 && here === home)
      return walk(road.at(-2), "Walk back together");
    const next = pathFor(w)[w.index + 1];
    if (next && w.by === actor && here === pathFor(w)[w.index])
      return walk(next, w.returning ? "Walk back together" : "Walk home together");
  }
  if (here === well && carrying && (f?.practice === "outside" || f?.exchange && f.phase !== "done"))
    return cue(well, "place", well, { verb: "lay", items: [bread] }, "Bread for the Well");
  if (here === well && present && f?.practice === "welcome") return walk(court, "Welcome a guest");
  if (!tableHere) return null;
  if (f?.joined && present && carrying && f.phase !== "done")
    return cue(guest, "item", bread, { verb: "eat", at: court }, "Share Bread");
  if (!ongoing(s, f) || f.phase === "done") {
    if (carrying && present) return talk(baker, "Who will serve?");
    return null;
  }
  if (f.phase === "offer" && carrying)
    return cue(baker, "item", bread, { verb: "give", to: baker }, "Let Dione serve");
  if (!f.witnesses?.includes(actor) && actor !== f.model) return null;
  if (f.phase === "serve") return talk(elder, "Meet the other host", baker);
  if (f.phase === "compete" || f.phase === "invite") return talk(elder, "Two hosts, one loaf", baker);
  if (f.phase === "blame" && present) return talk(guest, "Hear the guest", baker);
  if (f.phase === "agree" && present) return walk(well, "Walk to the Well");
  if (f.phase === "heard" && present) return walk(well, "Walk home together");
  if (f.phase === "pause" || (f.phase === "aid" && !carrying)) return talk(elder, "See who helps", baker);
  if (f.phase === "aid" && carrying)
    return cue(elder, "person", elder, { verb: "bring", at: well }, "Take Bread to the Well");
  return null;
}
