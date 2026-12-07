import { dormant, packPeople, packThings } from "../pack-registry.mjs";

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

function retargetList(cards, from, to, dead) {
  if (!Array.isArray(cards)) return cards;
  const seen = new Set();
  return cards
    .map((card) => (card?.for === from ? { ...card, for: to } : card))
    .filter((card) => {
      if (card?.for === to && dead) return false;
      const key = `${card?.fate}:${card?.for}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}

function retargetWant(want, from, to, self) {
  if (!want) return want;
  const target = want.target === from ? to : want.target;
  if (want.kind === "person" && target === self) return null;
  const step = want.step && {
    ...want.step,
    ...(want.step.to === from ? { to } : {}),
    ...(want.step.with === from ? { with: to } : {}),
  };
  if (step?.to === self || step?.with === self) return null;
  return { ...want, target, ...(step ? { step } : {}) };
}

function foldResident(s, from, to) {
  const old = s.actors?.[from], kept = s.actors?.[to];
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
      kept.talked = [...new Set([...(kept.talked || []), ...old.talked])].filter((x) => x !== to && x !== from).sort();
      if ((old.xp ?? 0) > (kept.xp ?? 0)) kept.xp = old.xp;
      if ((old.level ?? 0) > (kept.level ?? 0)) kept.level = old.level;
    }
  }
  const dead = Boolean(kept?.fate);
  for (const [id, a] of Object.entries(s.actors || {})) {
    if (id === from) continue;
    if (a.trust && Object.hasOwn(a.trust, from)) {
      if (id !== to) a.trust[to] = Math.max(a.trust[to] ?? 0, a.trust[from]);
      delete a.trust[from];
    }
    if (a.fateQueue) a.fateQueue = retargetList(a.fateQueue, from, to, dead);
    if (a.fateStack) a.fateStack = retargetList(a.fateStack, from, to, dead);
    if (a.want) a.want = retargetWant(a.want, from, to, id);
    if (Array.isArray(a.quests))
      a.quests = a.quests.map((q) => retargetWant(q, from, to, id)).filter(Boolean);
    if (Array.isArray(a.talked) && a.talked.includes(from))
      a.talked = [...new Set(a.talked.map((x) => (x === from ? to : x)).filter((x) => x !== id))].sort();
    if (a.contact) delete a.contact[from];
    if (a.gaveUp?.target === from) delete a.gaveUp;
    if (a.gift === from) a.gift = id === to ? undefined : to;
    if (Array.isArray(a.rumours))
      a.rumours = a.rumours.filter((r) => ![r?.subject, r?.holder, r?.teller].includes(from));
  }
  if (s.items?.shears?.fateStack)
    s.items.shears.fateStack = retargetList(s.items.shears.fateStack, from, to, dead);
  if (s.items?.shears?.woolDay) delete s.items.shears.woolDay[from];
  if (Array.isArray(s.conversations)) {
    const pairs = new Set();
    s.conversations = s.conversations
      .map((row) => ({ ...row, actors: row.actors.map((x) => (x === from ? to : x)).sort() }))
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
  }
  delete s.knowledge?.known?.[from];
  for (const e of s.log || []) {
    for (const field of ["actorId", "targetId", "coveredId", "ownerId", "holderId", "entityId"])
      if (e?.[field] === from) e[field] = to;
    for (const field of ["witnesses", "mentions", "cast"])
      if (Array.isArray(e?.[field]) && e[field].includes(from))
        e[field] = [...new Set(e[field].map((x) => (x === from ? to : x)))];
    if (e?.wantMet?.target === from) e.wantMet.target = to;
  }
}

export function forgetGoneResidents(s) {
  for (const id of gone) {
    if (!s.actors?.[id]) continue;
    const place = s.actors[id].place;
    for (const item of Object.values(s.items || {}))
      if (item?.holder === id) item.holder = place;
    if (foldInto[id]) foldResident(s, id, foldInto[id]);
    delete s.actors[id];
    delete s.memories?.[id];
    delete s.peaceUntil?.[id];
    delete s.motives?.grievances?.[id];
    delete s.life?.actors?.[id];
    delete s.routeKnowledge?.[id];
    for (const pack of Object.values(s.packs || {})) delete pack?.met?.[id];
    for (const a of Object.values(s.actors)) delete a?.trust?.[id];
  }
  for (const [id, person] of Object.entries(packPeople)) {
    if (!s.actors?.[id] || !dormant(s, id)) continue;
    Object.assign(s.actors[id], { place: person.place, crossed: 0, lastTalk: -9 });
    for (const pack of Object.values(s.packs || {})) delete pack?.met?.[id];
    for (const [item, held] of Object.entries(s.items || {})) {
      if (held?.holder !== id) continue;
      if (packThings[item]?.holder === id) held.history = [];
      else held.holder = packThings[item]?.holder ?? person.place;
    }
  }
}
