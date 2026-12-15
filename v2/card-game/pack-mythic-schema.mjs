const record = (v) => Boolean(v && typeof v === "object" && !Array.isArray(v));
const owns = (o, k) => record(o) && typeof k === "string" && Object.hasOwn(o, k);
const only = (o, keys) => record(o) && Object.keys(o).every((k) => keys.includes(k));
const textOk = (v, max) => typeof v === "string" && v.trim().length > 0 && v.length <= max;
const whole = (n, min = 0) => Number.isSafeInteger(n) && n >= min;
const distinct = (list) => new Set(list).size === list.length;
const MAX_OATH_GRIEVANCES = 32;
const MAX_SEA_GRUDGES = 32;

export const MYTHIC_EFFECT_KINDS = [
  "mythic_grievance", "mythic_slight", "mythic_grief", "mythic_ransom",
  "mythic_anchor", "mythic_hold", "mythic_grudge", "mythic_tribute",
];

const hasPlace = (pack, hub, id) =>
  owns(pack?.places, id) || (Array.isArray(hub?.places) && hub.places.includes(id));
const hasEntity = (pack, id) => owns(pack?.items, id) || owns(pack?.avatars, id);
const sameLane = (g, a, b) => (g.from === a && g.to === b) || (g.from === b && g.to === a);
const okHold = (pack, hub, h, extra = []) =>
  only(h, [...extra, "place", "guest", "host", "releaseItem", "untilTurn"]) &&
  hasPlace(pack, hub, h.place) && owns(pack.avatars, h.guest) &&
  (h.host === undefined || (owns(pack.avatars, h.host) && h.host !== h.guest)) &&
  (h.releaseItem === undefined || owns(pack.items, h.releaseItem)) &&
  (h.untilTurn === undefined || whole(h.untilTurn));
const okGrudge = (pack, hub, g, extra = []) =>
  only(g, [...extra, "actor", "from", "to", "patron"]) && owns(pack.avatars, g.actor) &&
  hasPlace(pack, hub, g.from) && hasPlace(pack, hub, g.to) && g.from !== g.to && textOk(g.patron, 80);
const okTribute = (pack, hub, t, extra = []) =>
  only(t, [...extra, "place", "vassalPlace", "overlord", "period", "demanded"]) &&
  owns(pack.places, t.place) && hasPlace(pack, hub, t.vassalPlace) && t.vassalPlace !== t.place &&
  (t.overlord === undefined || owns(pack.avatars, t.overlord)) &&
  (t.period === undefined || whole(t.period, 1)) &&
  (t.demanded === undefined || owns(pack.avatars, t.demanded));
const okSlight = (pack, s, extra = []) =>
  only(s, [...extra, "actor", "slightedBy", "prize"]) &&
  owns(pack.avatars, s.actor) && owns(pack.avatars, s.slightedBy) && s.actor !== s.slightedBy &&
  (s.prize === undefined || owns(pack.items, s.prize));

export function mythicProblems(pack, hub = null) {
  const m = pack?.mythic;
  if (m === undefined) return [];
  if (!only(m, ["oaths", "wrath", "odyssey", "labyrinth"]))
    return [`${pack.id}: mythic may only declare oaths, wrath, odyssey, and labyrinth`];
  const problems = [];
  const check = (ok, msg) => ok || problems.push(`${pack.id}: ${msg}`);
  if (m.oaths !== undefined) {
    const o = m.oaths;
    check(
      only(o, ["contested", "coalitions"]) &&
        (o.contested === undefined || (Array.isArray(o.contested) && o.contested.length <= 64 &&
          distinct(o.contested) && o.contested.every((id) => hasEntity(pack, id)))) &&
        (o.coalitions === undefined || (Array.isArray(o.coalitions) && o.coalitions.length <= 32 &&
          o.coalitions.every((p) => Array.isArray(p) && p.length === 2 && p[0] !== p[1] &&
            p.every((fid) => owns(pack.factions, fid))))),
      "mythic.oaths needs valid contested entities and distinct pack faction coalitions",
    );
  }
  if (m.wrath !== undefined) {
    const w = m.wrath;
    check(
      only(w, ["watched", "slights"]) &&
        (w.watched === undefined || (Array.isArray(w.watched) && w.watched.length <= 32 &&
          distinct(w.watched) && w.watched.every((id) => owns(pack.avatars, id)))) &&
        (w.slights === undefined || (Array.isArray(w.slights) && w.slights.length <= 32 &&
          distinct(w.slights.map((s) => s?.actor)) && w.slights.every((s) => okSlight(pack, s)))),
      "mythic.wrath needs valid watched avatars and slight declarations",
    );
  }
  if (m.odyssey !== undefined) {
    const od = m.odyssey;
    check(
      only(od, ["anchors", "holds", "grudges"]) &&
        (od.anchors === undefined || (Array.isArray(od.anchors) && od.anchors.length <= 32 &&
          distinct(od.anchors.map((a) => a?.actor)) &&
          od.anchors.every((a) => only(a, ["actor", "place"]) && owns(pack.avatars, a.actor) && hasPlace(pack, hub, a.place)))) &&
        (od.holds === undefined || (Array.isArray(od.holds) && od.holds.length <= 32 &&
          distinct(od.holds.map((h) => h?.place)) && od.holds.every((h) => okHold(pack, hub, h)))) &&
        (od.grudges === undefined || (Array.isArray(od.grudges) && od.grudges.length <= 32 &&
          od.grudges.every((g) => okGrudge(pack, hub, g)))),
      "mythic.odyssey needs valid anchors, holds, and sea grudges",
    );
  }
  if (m.labyrinth !== undefined) {
    const lab = m.labyrinth;
    check(
      only(lab, ["tributes", "mazes", "beasts"]) &&
        (lab.tributes === undefined || (Array.isArray(lab.tributes) && lab.tributes.length <= 16 &&
          distinct(lab.tributes.map((t) => t?.place)) && lab.tributes.every((t) => okTribute(pack, hub, t)))) &&
        (lab.mazes === undefined || (Array.isArray(lab.mazes) && lab.mazes.length <= 16 &&
          distinct(lab.mazes.map((mz) => mz?.place)) &&
          lab.mazes.every((mz) => only(mz, ["place", "threadItem", "exitTo"]) &&
            owns(pack.places, mz.place) && owns(pack.items, mz.threadItem) &&
            hasPlace(pack, hub, mz.exitTo) && mz.exitTo !== mz.place))) &&
        (lab.beasts === undefined || (Array.isArray(lab.beasts) && lab.beasts.length <= 16 &&
          distinct(lab.beasts.map((b) => b?.actor)) &&
          lab.beasts.every((b) => only(b, ["actor", "lair"]) && owns(pack.avatars, b.actor) && owns(pack.places, b.lair)))),
      "mythic.labyrinth needs valid tributes, mazes, and beasts",
    );
  }
  return problems;
}

export function mythicEffectOk(pack, e, hub = null) {
  if (!record(e) || !MYTHIC_EFFECT_KINDS.includes(e.kind)) return false;
  if (e.kind === "mythic_grievance")
    return only(e, ["kind", "fromFaction", "againstFaction", "target"]) &&
      owns(pack.factions, e.fromFaction) && e.fromFaction !== e.againstFaction &&
      (owns(pack.factions, e.againstFaction) || owns(pack.avatars, e.againstFaction)) && hasEntity(pack, e.target);
  if (e.kind === "mythic_slight") return okSlight(pack, e, ["kind"]);
  if (e.kind === "mythic_grief")
    return only(e, ["kind", "fallen", "killer", "kin"]) && owns(pack.avatars, e.fallen) &&
      owns(pack.avatars, e.killer) && e.fallen !== e.killer &&
      (e.kin === undefined || (owns(pack.avatars, e.kin) && e.kin !== e.killer));
  if (e.kind === "mythic_ransom")
    return only(e, ["kind", "kin", "holder", "fallen"]) && owns(pack.avatars, e.kin) &&
      owns(pack.avatars, e.holder) && owns(pack.avatars, e.fallen) && e.kin !== e.holder;
  if (e.kind === "mythic_anchor")
    return only(e, ["kind", "actor", "place"]) && owns(pack.avatars, e.actor) && hasPlace(pack, hub, e.place);
  if (e.kind === "mythic_hold") return okHold(pack, hub, e, ["kind"]);
  if (e.kind === "mythic_grudge") return okGrudge(pack, hub, e, ["kind"]);
  if (e.kind === "mythic_tribute") return okTribute(pack, hub, e, ["kind"]);
  return false;
}

export function applyMythicEffect(world, e) {
  if (!record(world) || !record(e)) return false;
  const turn = world.turn ?? 0;
  if (e.kind === "mythic_grievance") {
    const o = ((world.mythic ??= {}).oaths ??= {});
    const add = (from) => {
      const list = (o.grievances ??= []).filter(
        (g) => !(g.fromFaction === from && g.againstFaction === e.againstFaction && g.target === e.target),
      );
      list.push({ fromFaction: from, againstFaction: e.againstFaction, target: e.target, turn });
      o.grievances = list.length > MAX_OATH_GRIEVANCES ? list.slice(-MAX_OATH_GRIEVANCES) : list;
    };
    add(e.fromFaction);
    for (const ally of o.coalitions?.[e.fromFaction] ?? [])
      if (ally && ally !== e.fromFaction && ally !== e.againstFaction) add(ally);
    return true;
  }
  if (e.kind === "mythic_slight") {
    if (!world.actors?.[e.actor] || world.actors[e.actor].fate || !world.actors?.[e.slightedBy] || e.actor === e.slightedBy) return false;
    const w = ((world.mythic ??= {}).wrath ??= { watched: [], withdrawn: {}, vengeance: {}, ransom: {} });
    if (w.vengeance?.[e.actor]) return false;
    (w.withdrawn ??= {})[e.actor] = {
      slightedBy: e.slightedBy,
      ...(e.prize && Object.hasOwn(world.items || {}, e.prize) ? { prize: e.prize } : {}),
      turn,
    };
    return true;
  }
  if (e.kind === "mythic_grief") {
    if (!world.actors?.[e.fallen] || !world.actors?.[e.killer] || e.fallen === e.killer) return false;
    const kin = e.kin && world.actors[e.kin] && e.kin !== e.killer ? e.kin : null;
    let flipped = false;
    for (const [id, a] of Object.entries(world.actors)) {
      if (id === e.fallen || id === e.killer || a.fate || (a.trust?.[e.fallen] ?? 0) < 2) continue;
      const w = ((world.mythic ??= {}).wrath ??= { watched: [], withdrawn: {}, vengeance: {}, ransom: {} });
      delete w.withdrawn?.[id];
      (w.vengeance ??= {})[id] = { target: e.killer, fallen: e.fallen, turn, ...(kin && kin !== id ? { kin } : {}) };
      a.want = { kind: "person", target: e.killer, since: turn, refusals: 0, step: { verb: "attack" } };
      delete a.content;
      flipped = true;
    }
    return flipped;
  }
  if (e.kind === "mythic_ransom") {
    if (!world.actors?.[e.kin] || !world.actors?.[e.holder] || !world.actors?.[e.fallen] || e.kin === e.holder) return false;
    const w = ((world.mythic ??= {}).wrath ??= { watched: [], withdrawn: {}, vengeance: {}, ransom: {} });
    delete w.withdrawn?.[e.kin];
    if (Array.isArray(world.standoffs)) {
      world.standoffs = world.standoffs.filter((c) => {
        if (!Object.hasOwn(c.resolve || {}, e.kin) || !Object.hasOwn(c.resolve || {}, e.holder)) return true;
        for (const f of ["resolve", "guarding", "struck", "steppedBack"]) delete c[f]?.[e.kin];
        for (const map of [c.covering, c.hitBy])
          for (const [k, v] of Object.entries(map || {})) if (k === e.kin || v === e.kin) delete map[k];
        return Object.keys(c.resolve || {}).length >= 2;
      });
    }
    (w.ransom ??= {})[e.kin] = { holder: e.holder, fallen: e.fallen, turn };
    world.actors[e.kin].want = { kind: "person", target: e.holder, since: turn, refusals: 0 };
    delete world.actors[e.kin].content;
    return true;
  }
  if (e.kind === "mythic_anchor") {
    if (!world.actors?.[e.actor]) return false;
    (((world.mythic ??= {}).odyssey ??= {}).anchors ??= {})[e.actor] = { place: e.place, since: turn };
    return true;
  }
  if (e.kind === "mythic_hold") {
    if (!world.actors?.[e.guest]) return false;
    const entry = { guest: e.guest };
    if (e.host && world.actors?.[e.host] && e.host !== e.guest) entry.host = e.host;
    if (e.releaseItem && Object.hasOwn(world.items || {}, e.releaseItem)) entry.releaseItem = e.releaseItem;
    if (whole(e.untilTurn)) entry.untilTurn = e.untilTurn;
    (((world.mythic ??= {}).odyssey ??= {}).holds ??= {})[e.place] = entry;
    return true;
  }
  if (e.kind === "mythic_grudge") {
    if (!world.actors?.[e.actor] || e.from === e.to) return false;
    const list = ((((world.mythic ??= {}).odyssey ??= {}).grudges ??= {})[e.actor] ??= []);
    if (!list.some((g) => sameLane(g, e.from, e.to))) {
      list.push({ from: e.from, to: e.to, patron: e.patron, since: turn });
      if (list.length > MAX_SEA_GRUDGES) list.splice(0, list.length - MAX_SEA_GRUDGES);
    }
    return true;
  }
  if (e.kind === "mythic_tribute") {
    (((world.mythic ??= {}).labyrinth ??= {}).tributes ??= {})[e.place] = {
      vassalPlace: e.vassalPlace, period: whole(e.period, 1) ? e.period : 1, lastTurn: turn,
      ...(e.overlord && world.actors?.[e.overlord] ? { overlord: e.overlord } : {}),
      ...(e.demanded && world.actors?.[e.demanded] ? { demanded: e.demanded } : {}),
    };
    return true;
  }
  return false;
}
