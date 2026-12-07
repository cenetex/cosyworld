import { dormant, entityEnabled, packPeople, packThings } from "../pack-registry.mjs";
import { questTerms } from "../knowledge.mjs";

const gone = [
  "greek-story-euripides-phoenician-women-second",
  "greek-story-sophocles-oedipus-tyrannus-second",
  "greek-story-sophocles-oedipus-tyrannus-first",
  "greek-electra-sophocles",
  "greek-electra-euripides",
  "greek-story-euripides-orestes-first",
  "greek-orestes-sophocles",
  "greek-orestes-euripides",
  "greek-helen-egypt",
  "greek-helen-troy",
  "greek-menelaus-troy",
];

const foldInto = {
  "greek-story-sophocles-oedipus-tyrannus-first": "greek-story-euripides-phoenician-women-first",
  "greek-electra-sophocles": "greek-electra-aeschylus",
  "greek-electra-euripides": "greek-electra-aeschylus",
  "greek-story-euripides-orestes-first": "greek-electra-aeschylus",
  "greek-orestes-sophocles": "greek-orestes-aeschylus",
  "greek-orestes-euripides": "greek-orestes-aeschylus",
  "greek-helen-egypt": "solar-flit",
  "greek-helen-troy": "solar-flit",
  "greek-menelaus-troy": "greek-menelaus-egypt",
};

const mapIds = (list, from, to, exclude = null) =>
  [...new Set(list.map((x) => (x === from ? to : x)).filter((x) => x && x !== exclude))].sort();

function retargetList(cards, from, to, dead) {
  if (!Array.isArray(cards)) return cards;
  const seen = new Set();
  return cards
    .map((card) => (card?.for === from ? (to ? { ...card, for: to } : null) : card))
    .filter((card) => {
      if (!card || (to && card.for === to && dead)) return false;
      const key = `${card.fate}:${card.for}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}

function retargetWant(want, from, to, self) {
  if (!want) return null;
  if (!to) return want.target === from || want.step?.to === from || want.step?.with === from ? null : want;
  const target = want.target === from ? to : want.target;
  if (want.kind === "person" && target === self) return null;
  const step = want.step && {
    ...want.step,
    ...(want.step.to === from ? { to } : {}),
    ...(want.step.with === from ? { with: to } : {}),
  };
  if (step?.to === self || step?.with === self || (step?.to && step.to === target)) return null;
  return { ...want, target, ...(step ? { step } : {}) };
}

function retargetQuests(a, from, to, self) {
  const held = [a.want, ...(Array.isArray(a.under) ? a.under : [])].filter(Boolean);
  if (!held.length) return;
  const seen = new Set(), kept = [];
  for (const q of held) {
    const next = retargetWant(q, from, to, self);
    if (!next) continue;
    const key = questTerms(next);
    if (seen.has(key)) continue;
    seen.add(key);
    kept.push(next);
  }
  a.want = kept[0] ?? null;
  if (kept.length > 1) a.under = kept.slice(1);
  else delete a.under;
}

function cleanKnowledge(s, from, to) {
  const k = s.knowledge;
  if (!k || typeof k !== "object") return;
  const drop = (id) => {
    delete k.facts[id];
    for (const known of Object.values(k.known || {})) delete known?.[id];
  };
  delete k.known?.[from];
  for (const [id, fact] of Object.entries(k.facts || {})) {
    const src = fact?.source;
    if (src?.actorId === from) {
      if (!to || src.kind === "quest" || src.kind === "topic") { drop(id); continue; }
      src.actorId = to;
    }
    if (src?.kind === "repair" && src.answers?.recipient === from) {
      if (!to) { drop(id); continue; }
      src.answers.recipient = to;
    }
    if (Array.isArray(src?.witnesses) && src.witnesses.includes(from))
      src.witnesses = mapIds(src.witnesses, from, to);
  }
  for (const [actor, known] of Object.entries(k.known || {})) {
    for (const [id, m] of Object.entries(known || {})) {
      const fact = k.facts?.[id];
      if (!fact || (fact.source?.kind === "quest" && fact.source.actorId === actor)) { delete known[id]; continue; }
      if (m?.kind === "heard" && m.teller === from) {
        if (to && to !== actor) m.teller = to;
        else delete known[id];
      } else if (m?.kind !== "heard" && !fact.source?.witnesses?.includes(actor)) delete known[id];
    }
  }
  if (Array.isArray(k.pending))
    k.pending = k.pending.filter(
      (p) => p && p.speaker !== from && p.listener !== from &&
        Object.hasOwn(k.facts || {}, p.factId) && Object.hasOwn(k.known?.[p.speaker] || {}, p.factId),
    );
}

function cleanWorldRefs(s, from, to) {
  delete s.life?.actors?.[from];
  for (const [id, life] of Object.entries(s.life?.actors || {})) {
    for (const e of Array.isArray(life?.experiences) ? life.experiences : [])
      if (e?.other === from) e.other = to && id !== to ? to : null;
    for (const [item, att] of Object.entries(life?.attachments || {}))
      if (att?.from === from) to && id !== to ? (att.from = to) : delete life.attachments[item];
    if (life?.company && Object.hasOwn(life.company, from)) {
      if (to && id !== to) life.company[to] = Math.max(life.company[to] ?? 0, life.company[from]);
      delete life.company[from];
    }
  }
  const fields = ["actorId", "targetId", "coveredId", "ownerId", "holderId", "entityId", "wantId"];
  if (Array.isArray(s.log))
    s.log = s.log.filter((e) => {
      if (!e || typeof e !== "object") return true;
      if (!to) {
        if (e.actorId === from || e.wantMet?.target === from ||
            (e.verb === "accompany" && e.targetId === from) || (e.handover && e.targetId === from)) return false;
        for (const f of fields) if (e[f] === from) delete e[f];
        for (const f of ["witnesses", "mentions", "cast"])
          if (Array.isArray(e[f]) && e[f].includes(from)) e[f] = e[f].filter((x) => x !== from);
        if (Array.isArray(e.items)) e.items = e.items.filter((item) => item?.holder !== from);
        return true;
      }
      for (const f of fields) if (e[f] === from) e[f] = to;
      for (const f of ["witnesses", "mentions", "cast"])
        if (Array.isArray(e[f]) && e[f].includes(from)) e[f] = [...new Set(e[f].map((x) => (x === from ? to : x)))];
      for (const item of Array.isArray(e.items) ? e.items : []) if (item?.holder === from) item.holder = to;
      if (e.wantMet?.target === from) e.wantMet.target = to;
      if (e.verb === "want_met" && e.wantMet && typeof e.wantKey === "string") {
        const prefix = `${e.actorId}:${e.wantMet.kind}:${e.wantMet.target}:`;
        if (!e.wantKey.startsWith(prefix)) e.wantKey = `${prefix}${e.wantKey.split(":").slice(3).join(":")}`.slice(0, 600);
      }
      if (e.handover && e.actorId === e.targetId) delete e.handover;
      return !(e.verb === "accompany" && e.actorId === e.targetId);
    });
  const oldOpening = s.opening?.met?.[from];
  let oldPackMet;
  for (const pack of Object.values(s.packs || {}))
    if (pack?.met && Object.hasOwn(pack.met, from)) {
      if (oldPackMet === undefined || pack.met[from] < oldPackMet) oldPackMet = pack.met[from];
      delete pack.met[from];
    }
  if (s.opening?.met) delete s.opening.met[from];
  if ((oldOpening !== undefined || oldPackMet !== undefined) && to && s.actors?.[to] && !dormant(s, to) && entityEnabled(s, to, true)) {
    const packMet = s.packs?.[packPeople[to]?.packId]?.met;
    const turns = [s.opening?.met?.[to], packMet?.[to], oldOpening, oldPackMet].filter(Number.isSafeInteger);
    if (turns.length) {
      const earliest = Math.min(...turns);
      if (s.opening?.met) s.opening.met[to] = earliest;
      if (packMet) packMet[to] = earliest;
    }
  }
  delete s.invitedPlaces?.[from];
  delete s.defeats?.[from];
  for (const key of ["gateOpen", "opened"])
    if (s[key] && typeof s[key] === "object") {
      for (const [k, ids] of Object.entries(s[key])) {
        if (!Array.isArray(ids) || !ids.includes(from)) continue;
        const next = mapIds(ids, from, to);
        if (next.length) s[key][k] = next;
        else delete s[key][k];
      }
      if (!Object.keys(s[key]).length) delete s[key];
    }
  for (const [item, holder] of Object.entries(s.guardLoans || {}))
    if (holder === from) to ? (s.guardLoans[item] = to) : delete s.guardLoans[item];
  for (const [shield, rec] of Object.entries(s.guardCrowns || {}))
    if (rec?.ruler === from) to ? (rec.ruler = to) : delete s.guardCrowns[shield];
  for (const rec of Object.values(s.elysiumEncounters || {}))
    if (rec?.returnedBy === from) to ? (rec.returnedBy = to) : (delete rec.returnedAt, delete rec.returnedBy, delete rec.portraitReady);
}

function foldResident(s, from, to) {
  const old = s.actors?.[from], kept = to ? s.actors?.[to] : null;
  if (old && kept) {
    const home = packPeople[to]?.home ?? kept.place;
    if (old.fate && !kept.fate) {
      kept.fate = { ...old.fate, home, ...(old.fate.state === "grave" ? { place: home } : {}) };
      if (kept.fate.state === "grave") {
        kept.place = home;
        for (const item of Object.values(s.items || {}))
          if (item?.holder === to) item.holder = home;
        if (kept.heldItem !== undefined) kept.heldItem = null;
      }
      delete kept.homeward;
    }
    if (old.doom && !kept.doom && !kept.fate) {
      kept.doom = { ...old.doom };
      if (old.curses?.death) (kept.curses ??= {}).death ??= { ...old.curses.death };
      if (old.fateCards?.death !== undefined) (kept.fateCards ??= {}).death ??= old.fateCards.death;
    }
    for (const [other, level] of Object.entries(old.trust || {}))
      if (other !== to && s.actors?.[other])
        kept.trust[other] = Math.max(kept.trust?.[other] ?? 0, level);
    if (Array.isArray(old.talked) && old.talked.length) {
      kept.talked = [...new Set([...(kept.talked || []), ...old.talked])].filter((x) => x !== to && x !== from).sort().slice(0, 64);
      if ((old.xp ?? 0) > (kept.xp ?? 0)) kept.xp = old.xp;
      if ((old.level ?? 0) > (kept.level ?? 0)) kept.level = old.level;
    }
  }
  const dead = Boolean(kept?.fate);
  for (const [id, a] of Object.entries(s.actors || {})) {
    if (id === from) continue;
    if (a.trust && Object.hasOwn(a.trust, from)) {
      if (to && id !== to) a.trust[to] = Math.max(a.trust[to] ?? 0, a.trust[from]);
      delete a.trust[from];
    }
    if (a.fateQueue) a.fateQueue = retargetList(a.fateQueue, from, to, dead);
    if (a.fateStack) a.fateStack = retargetList(a.fateStack, from, to, dead);
    retargetQuests(a, from, to, id);
    if (a.completedQuest) {
      if (a.completedQuest.by === from) to ? (a.completedQuest.by = to) : delete a.completedQuest;
      if (a.completedQuest) {
        const next = retargetWant(a.completedQuest.want, from, to, id);
        if (next) a.completedQuest.want = next;
        else delete a.completedQuest;
      }
    }
    if (Array.isArray(a.talked) && a.talked.includes(from)) a.talked = mapIds(a.talked, from, to, id).slice(0, 64);
    if (Array.isArray(a.told) && a.told.includes(from)) {
      const next = mapIds(a.told, from, to, id);
      if (next.length) a.told = next;
      else delete a.told;
    }
    if (Array.isArray(a.foreseen) && a.foreseen.includes(from)) a.foreseen = mapIds(a.foreseen, from, to).slice(0, 64);
    if (a.contact) delete a.contact[from];
    if (a.gaveUp?.target === from) delete a.gaveUp;
    if (a.gift === from) to && id !== to ? (a.gift = to) : delete a.gift;
    if (a.offered?.from === from) to && id !== to ? (a.offered.from = to) : delete a.offered;
    if (Array.isArray(a.rumours)) {
      a.rumours = a.rumours.filter((r) => ![r?.subject, r?.holder, r?.teller].includes(from));
      if (!a.rumours.length) delete a.rumours;
    }
    if (Array.isArray(a.sleeping?.present) && a.sleeping.present.includes(from))
      a.sleeping.present = mapIds(a.sleeping.present, from, to);
  }
  if (s.items?.shears?.fateStack)
    s.items.shears.fateStack = retargetList(s.items.shears.fateStack, from, to, dead);
  if (s.items?.shears?.woolDay) delete s.items.shears.woolDay[from];
  if (Array.isArray(s.conversations)) {
    const pairs = new Set();
    s.conversations = s.conversations
      .filter((row) => to || !row?.actors?.includes(from))
      .map((row) => (to ? { ...row, actors: row.actors.map((x) => (x === from ? to : x)).sort() } : row))
      .filter((row) => {
        if (row.actors[0] === row.actors[1]) return false;
        const key = row.actors.join(":");
        if (pairs.has(key)) return false;
        pairs.add(key);
        return true;
      });
  }
  if (Array.isArray(s.standoffs))
    s.standoffs = s.standoffs.filter((c) => c.challenger !== from && c.defender !== from && !Object.hasOwn(c.resolve || {}, from));
  for (const list of Object.values(s.motives?.grievances || {}))
    if (Array.isArray(list))
      for (let i = list.length - 1; i >= 0; i--)
        if (list[i]?.other === from) list.splice(i, 1);
  for (const m of Object.values(s.memories || {})) {
    delete m?.seen?.[from];
    delete m?.subjects?.[from];
    if (Array.isArray(m?.learning))
      m.learning = m.learning.filter((l) => l?.target !== from && l?.goal?.target !== from && l?.action?.target !== from);
  }
  cleanKnowledge(s, from, to);
  cleanWorldRefs(s, from, to);
}

export function forgetGoneResidents(s) {
  for (const id of gone) {
    if (!s.actors?.[id]) continue;
    const place = s.actors[id].place;
    for (const item of Object.values(s.items || {}))
      if (item?.holder === id) item.holder = place;
    foldResident(s, id, foldInto[id] ?? null);
    delete s.actors[id];
    delete s.memories?.[id];
    delete s.peaceUntil?.[id];
    delete s.motives?.grievances?.[id];
    delete s.routeKnowledge?.[id];
  }
  for (const [id, person] of Object.entries(packPeople)) {
    if (!s.actors?.[id] || !dormant(s, id)) continue;
    Object.assign(s.actors[id], { place: person.place, crossed: 0, lastTalk: -9 });
    for (const pack of Object.values(s.packs || {})) delete pack?.met?.[id];
    delete s.opening?.met?.[id];
    for (const [item, held] of Object.entries(s.items || {})) {
      if (held?.holder !== id) continue;
      if (packThings[item]?.holder === id) held.history = [];
      else held.holder = packThings[item]?.holder ?? person.place;
    }
  }
}
