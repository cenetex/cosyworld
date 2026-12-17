import { bindSoul } from "./astrology.mjs";
import { earnedTrust } from "./company.mjs";
import { dormant, entityActive, packPeople, packPlaces, wasOf } from "../pack-registry.mjs";
import { controlledByHuman, fateAvatars, humanAvatarIds } from "../human-cast.mjs";
import { useUpForGood } from "../item-use.mjs";
import { heldItem } from "../held-item.mjs";
import { cappedRank, levelTier, maddened, tiers } from "../level-tiers.mjs";
import { aimMad, canonicalFate, CURSE_FORMS, CURSES, madWant, seeded, turnForm } from "./fates.mjs";
import { restForGood } from "./for-good.mjs";
import { DOOM_WANTS, tickDoom } from "./prophecy.mjs";
import { releaseQuest } from "../want.mjs";
import { residentForm } from "./forms.mjs";
import { dayOf } from "./rumours.mjs";

const SHEARS = "shears", WOOL = "greek-wool-fillets";
const FATE_AVATAR = Object.fromEntries(fateAvatars.map((a) => [a.fate, a.id]));
const FATE_IDS = new Set(Object.values(FATE_AVATAR));
export const isFateAvatar = (id) => FATE_IDS.has(id);
const shearsRoot = (s) => {
  let h = s.items?.[SHEARS]?.holder;
  while (s.items?.[h]) h = s.items[h].holder;
  return h ?? null;
};
const shearsActive = (s) => Boolean(s.items?.[SHEARS]) && entityActive(s, SHEARS);
let keepers = null;
export const fateKeeper = (s) =>
  (keepers ??= Object.keys(packPeople).filter((id) => packPeople[id].prophesies).sort()).find((id) => s.actors?.[id]) ?? null;
const carriable = (s, card) => {
  const a = s.actors[card.for];
  return Boolean(a) && !a.fate && !heldFate(s, card.for, card.fate);
};
const FATE_TERRACE = "greek-fates-terrace";
export const fatesAwake = (s) => {
  const t = s?.actors?.["greek-tiresias"];
  return Boolean(
    t &&
      !dormant(s, "greek-tiresias") &&
      (t.place === FATE_TERRACE || t.visited?.includes(FATE_TERRACE)),
  );
};
const keeperHere = (s, keeper) =>
  !dormant(s, keeper) &&
  entityActive(s, keeper) &&
  !s.actors[keeper].fate &&
  (keeper !== "greek-tiresias" || fatesAwake(s));

export function armFates(s, reach) {
  const keeper = fateKeeper(s);
  if (!keeper) return;
  const k = s.actors[keeper];
  for (const [from, to] of Object.entries(s.became ?? {}))
    if (to === keeper && s.actors[from]?.fateQueue) {
      k.fateQueue = [...(k.fateQueue ?? []), ...s.actors[from].fateQueue];
      delete s.actors[from].fateQueue;
    }
  if (k.fate) {
    delete k.fateQueue;
    for (const id of Object.values(FATE_AVATAR)) {
      const a = s.actors[id];
      if (a?.want?.kind === "person" && [keeper, a.fateStack?.[0]?.for].includes(a.want.target)) a.want = null;
      if (a?.fateStack?.length) a.fateStack = [];
    }
    return;
  }
  k.fateQueue = (k.fateQueue ?? []).filter((card) => carriable(s, card));
  for (const [fate, id] of Object.entries(FATE_AVATAR)) {
    const a = s.actors[id];
    if (!a || a.fate || dormant(s, id) || !entityActive(s, id)) continue;
    const errand = (target) => {
      if (a.want?.kind === "person" && a.want.target === target) return;
      a.want = { kind: "person", target, since: s.turn, refusals: 0 };
      delete a.content;
    };
    if (a.fateStack?.length) {
      errand(a.fateStack[0].for);
      continue;
    }
    if (!keeperHere(s, keeper)) continue;
    const kind = k.fateQueue.filter((card) => card.fate === fate && !dormant(s, card.for) && entityActive(s, card.for));
    if (!kind.length) continue;
    a.fateStack = kind.slice(0, 1);
    const near = new Set([a.place, ...reach(id)]);
    a.fateStack = [];
    const next = k.fateQueue.indexOf(kind.find((card) => near.has(s.actors[card.for].place)));
    if (next < 0) continue;
    if (a.place === k.place) a.fateStack = k.fateQueue.splice(next, 1);
    errand(a.fateStack.length ? a.fateStack[0].for : keeper);
  }
}
const FATE_NAMES = { blind: "Blind", death: "Death", mute: "Mute", exile: "Exile", raving: "Raving", mad: "Mad" };

function formFates(form) {
  if (!form) return [];
  const fates = [];
  if (form.senses?.includes("blind")) fates.push("blind");
  if (form.fate === "shade" || form.lastWalk) fates.push("death");
  if (form.expression === "movement") fates.push("mute");
  if (form.exile) fates.push("exile");
  if (form.expression === "emoji" || form.unbelieved) fates.push("raving");
  return fates;
}

export const walked = (actor) => Boolean(actor?.lastWalk) && Object.hasOwn(actor, "exile");

function activeFates(world, id) {
  const actor = world.actors[id];
  const fates = formFates(residentForm(world, id)).filter((fate) => fate !== "death" || !walked(actor));
  fates.push(...Object.keys(actor.curses ?? {}));
  if (actor.doom || actor.fate) fates.push("death");
  return fates;
}

export const bearers = (s) => Object.keys(s.actors).filter((id) => Array.isArray(s.actors[id].fateStack)).sort();
export const heldFate = (s, id, fate) =>
  activeFates(s, id).includes(fate) || Object.hasOwn(s.actors[id].fateCards ?? {}, fate);
export const fateComing = (s, id, fate) =>
  [
    ...bearers(s).map((bearer) => s.actors[bearer].fateStack),
    s.actors[fateKeeper(s)]?.fateQueue ?? [],
  ].some((cards) => cards.some((card) => card.for === id && card.fate === fate));
export const holdsFate = (s, id, fate) => heldFate(s, id, fate) || fateComing(s, id, fate);

export const fateAvatarOf = (s, fate) =>
  Array.isArray(s.actors[FATE_AVATAR[fate]]?.fateStack) ? FATE_AVATAR[fate] : null;

export const fateFits = (s, id, by, fate) => {
  const a = s.actors[id], bearer = fateAvatarOf(s, fate);
  return Boolean(a && bearer && fateKeeper(s)) && id !== by && !FATE_IDS.has(id) && !a.fate && !dormant(s, id) && !holdsFate(s, id, fate);
};

export function layFate(s, id, by, fate) {
  if (!fateFits(s, id, by, fate)) return false;
  (s.actors[fateKeeper(s)].fateQueue ??= []).push({ fate, for: id, by, turn: s.turn });
  return true;
}

export function layCurse(s, id, by) {
  const a = s.actors[id];
  if (!a || a.fate) return false;
  const fate = seeded(s, `curse:${by}:${id}`, CURSES.filter((one) => !holdsFate(s, id, one)));
  return Boolean(fate) && layFate(s, id, by, fate);
}

function bereave(s, dead) {
  const mourners = Object.keys(s.actors).filter(
    (id) =>
      id !== dead && !FATE_IDS.has(id) && !s.actors[id].fate && CURSES.some((fate) => !holdsFate(s, id, fate)) &&
      earnedTrust(s, id, dead) > 0 && entityActive(s, id),
  );
  const most = Math.max(0, ...mourners.map((id) => earnedTrust(s, id, dead)));
  const id = seeded(s, `bereaved:${dead}`, mourners.filter((other) => earnedTrust(s, other, dead) === most));
  return id && layCurse(s, id, dead) ? id : null;
}

export function handOver(s, card, level) {
  const id = card.for, a = s.actors[id];
  (a.curses ??= {})[card.fate] = { by: card.by, turn: s.turn };
  (a.fateCards ??= {})[card.fate] = s.turn;
  if (card.fate === "death")
    a.doom ??= { by: card.by, turn: s.turn, remaining: DOOM_WANTS };
  else if (card.fate === "mad") aimMad(s, id, a);
  else turnForm(s, id, a, CURSE_FORMS[card.fate]);
}

const tierXp = (rank) => (rank * (rank - 1)) / 2;

function advanceKeeperTier(s, level) {
  const keeper = fateKeeper(s);
  if (!keeper || !keeperHere(s, keeper)) return;
  const k = s.actors[keeper];
  if (maddened(k) || Object.hasOwn(k, "exile")) return;
  const next = tiers[levelTier(level(s, keeper)).rank + 1];
  if (!next) return;
  k.level ??= cappedRank(k.xp);
  k.xp = Math.max(k.xp || 0, tierXp(next.minRank));
}

export function passFateCards(s, level) {
  for (const bearer of bearers(s)) {
    const b = s.actors[bearer];
    if (!dormant(s, bearer) && entityActive(s, bearer)) {
      b.fateStack = b.fateStack.filter((card) => {
        const a = s.actors[card.for];
        if (!a || a.fate || heldFate(s, card.for, card.fate)) return false;
        if (a.place !== b.place || dormant(s, card.for) || !entityActive(s, card.for)) return true;
        handOver(s, card, level);
        advanceKeeperTier(s, level);
        return false;
      });
    }
  }
}

// The cursed avatar who holds Sage's Shears may cut its own landed curse,
// spending the shears for good. One tap: the shears or the curse card.
const holdsShears = (s, actor) =>
  shearsActive(s) && shearsRoot(s) === actor && s.items[SHEARS]?.holder === actor &&
  heldItem(s, actor) === SHEARS;

export function cutOffers(s, actor, offer, nameOf) {
  const a = s.actors[actor];
  if (!a || a.fate || dormant(s, actor) || !entityActive(s, actor) || !holdsShears(s, actor)) return [];
  const out = [];
  for (const cardId of fateCardIds(s, actor)) {
    const card = fateCardOf(s, cardId);
    if (!card || card.carried) continue;
    const action = offer(
      "cut",
      actor,
      SHEARS,
      actor,
      `${nameOf(actor)} cuts the ${fateName(card.fate)} Curse with the shears, spending them for good.`,
      [SHEARS],
    );
    action.fateCard = cardId;
    action.key += `:${cardId}`;
    out.push(action);
  }
  return out;
}

export function cutFate(s, actor, cardId) {
  const card = holdsShears(s, actor) ? fateCardOf(s, cardId) : null;
  if (!card || card.carried || card.holder !== actor) return false;
  const a = s.actors[actor];
  if (!a || a.fate) return false;
  if (a.curses) {
    delete a.curses[card.fate];
    if (!Object.keys(a.curses).length) delete a.curses;
  }
  if (a.fateCards) {
    delete a.fateCards[card.fate];
    if (!Object.keys(a.fateCards).length) delete a.fateCards;
  }
  if (card.fate === "death") delete a.doom;
  if (card.fate === "mad" && madWant(a.want)) releaseQuest(a, a.want);
  if (card.fate === "exile") delete a.exile;
  if (a.heldItem === SHEARS) delete a.heldItem;
  useUpForGood(s, SHEARS, restForGood(SHEARS));
  return true;
}

export function settleShearsWool(s) {
  const shears = s.items?.[SHEARS], wool = s.items?.[WOOL];
  if (!wool || !entityActive(s, WOOL)) return;
  const active = shearsActive(s);
  if (!active && !s.usedUp?.includes(SHEARS)) return;
  const day = dayOf(s);
  const candidates = active
    ? [shearsRoot(s)]
    : humanAvatarIds.filter((id) => s.actors?.[id] && controlledByHuman(s, id));
  for (const holder of candidates) {
    const actor = s.actors?.[holder];
    if (!actor || actor.fate || dormant(s, holder) || !entityActive(s, holder)) continue;
    const place = actor.place, road = packPlaces[place];
    if (!road?.road || wool.holder === place || wool.holder === holder) continue;
    if (shears?.woolDay?.[holder] === day) continue;
    if (s.actors[wool.holder]?.heldItem === WOOL) delete s.actors[wool.holder].heldItem;
    wool.holder = place;
    wool.history = [
      ...(wool.history ?? []),
      active ? `The shears drew Wool to ${road.name}.` : `Wool caught on the brambles along ${road.name}.`,
    ].slice(-12);
    if (shears) (shears.woolDay ??= {})[holder] = day;
    return;
  }
}

export function settleMadness(s) {
  for (const [id, a] of Object.entries(s.actors)) {
    const aimed = madWant(a.want), cursed = Object.hasOwn(a.curses ?? {}, "mad");
    if (a.fate || !(aimed || cursed) || (aimed && !heldFate(s, a.want.target, "death"))) continue;
    if (!aimed && aimMad(s, id, a)) continue;
    if (cursed) {
      delete a.curses.mad;
      delete a.fateCards?.mad;
    }
    if (!aimed) continue;
    if (!humanAvatarIds.includes(id)) {
      a.level ??= cappedRank(a.xp);
      a.xp += 1;
    }
    a.metTurn = s.turn;
    tickDoom(s, id);
    releaseQuest(a, a.want);
    if (!a.want) a.content = true;
  }
}

export function settleCurses(s, level, reach) {
  for (const [id, a] of Object.entries(s.actors))
    if (a.fate?.turn === s.turn && !Object.hasOwn(a.fate, "mourner")) a.fate.mourner = bereave(s, id);
  passFateCards(s, level);
  settleShearsWool(s);
  settleMadness(s);
  armFates(s, reach);
}

export function installFates(s) {
  for (const [id, a] of Object.entries(s.actors ?? {}))
    if (a.fateStack && !FATE_IDS.has(id)) delete a.fateStack;
  for (const id of Object.values(FATE_AVATAR)) if (s.actors?.[id]) s.actors[id].fateStack ??= [];
  for (const [id, a] of Object.entries(s.actors ?? {})) {
    if (a.fate) bindSoul(s, id);
    if (a.doom && a.doom.remaining === undefined) a.doom.remaining = DOOM_WANTS;
    const curse = a.curse;
    if (!curse) continue;
    delete a.curse;
    const fate = canonicalFate(curse.fate);
    if (Object.hasOwn(curse, "landed")) (a.curses ??= {})[fate] ??= { by: curse.by, turn: curse.landed };
    else if (!a.fate && !FATE_IDS.has(id) && !heldFate(s, id, fate) && !fateComing(s, id, fate) && fateAvatarOf(s, fate) && fateKeeper(s))
      (s.actors[fateKeeper(s)].fateQueue ??= []).push({ fate, for: id, by: curse.by, turn: Math.min(curse.turn, s.turn) });
  }
  if (s.items?.[SHEARS]) {
    delete s.items[SHEARS].fateStack;
    delete s.items[SHEARS].fateDay;
  }
}

export function settleFateCards(world, before) {
  for (const [id, actor] of Object.entries(world.actors)) {
    if (dormant(world, id) || (!packPeople[id]?.poses && !actor.curses && !actor.doom && !actor.fate)) continue;
    const priorId = wasOf(world, id).find((from) => from !== id && !before?.became?.[from]) ?? id;
    const prior = before?.actors[priorId];
    if (prior && actor.place !== prior.place) continue;
    const missing = activeFates(world, id).filter((fate) => !Object.hasOwn(actor.fateCards ?? {}, fate));
    if (!missing.length) continue;
    const previous = prior && (actor.metTurn ?? -1) <= (prior.metTurn ?? -1) ? activeFates(before, priorId) : [];
    for (const fate of missing) {
      if (!previous.includes(fate)) (actor.fateCards ??= {})[fate] = world.turn;
    }
  }
}

const turnOk = (world, turn) => Number.isSafeInteger(turn) && turn >= 0 && turn <= world.turn;
const plain = (v) => Boolean(v) && typeof v === "object" && !Array.isArray(v);

const cardOk = (world, card) =>
  plain(card) && CURSES.includes(card.fate) && Object.hasOwn(world.actors, card.for) &&
  typeof card.by === "string" && turnOk(world, card.turn);
const dayOk = (world, day) => Number.isSafeInteger(day) && day >= 0 && day <= dayOf(world);

export function validShears(world) {
  const shears = world.items?.[SHEARS];
  if (!shears) return true;
  if (shears.fateStack !== undefined || shears.fateDay !== undefined) return false;
  if (shears.woolDay !== undefined && (!plain(shears.woolDay) || Object.entries(shears.woolDay).some(([id, day]) =>
      !Object.hasOwn(world.actors, id) || !dayOk(world, day))))
    return false;
  return true;
}

export function validFateCards(world, id) {
  const actor = world.actors[id];
  if (actor.curse !== undefined) return false;
  if (actor.fate?.soulBearer !== undefined &&
      (humanAvatarIds.includes(id) || !humanAvatarIds.includes(actor.fate.soulBearer) ||
       !["shade", "grave"].includes(actor.fate.state))) return false;
  if (actor.curses !== undefined && (!plain(actor.curses) || Object.entries(actor.curses).some(([fate, c]) =>
    !CURSES.includes(fate) || !plain(c) || typeof c.by !== "string" || !turnOk(world, c.turn))))
    return false;
  if (["fateStack", "fateQueue"].some((key) => actor[key] !== undefined && (!Array.isArray(actor[key]) ||
      actor[key].some((card) => !cardOk(world, card)))))
    return false;
  const cards = actor.fateCards;
  if (cards === undefined) return true;
  if (!plain(cards)) return false;
  const active = activeFates(world, id);
  return Object.entries(cards).every(([fate, turn]) =>
    CURSES.includes(fate) && turnOk(world, turn) &&
    (active.includes(fate) || wasOf(world, id).some((source) =>
      packPeople[source]?.poses?.some((pose) => formFates(pose).includes(fate)),
    )),
  );
}

export const fateName = (fate) => FATE_NAMES[fate] ?? null;

export function fateCardIds(world, holder) {
  const a = world.actors?.[holder];
  if (!a) return [];
  const kept = Object.entries(a.fateCards ?? {})
    .filter(([fate]) => FATE_NAMES[fate])
    .sort(([x, tx], [y, ty]) => tx - ty || x.localeCompare(y))
    .map(([fate]) => `fate:${holder}:${fate}`);
  const carried = (a.fateStack ?? []).map((card, i) => `fate:${holder}:${card.fate}:${i}`);
  return [...kept, ...carried];
}

export function fateCardOf(world, id) {
  if (typeof id !== "string" || !id.startsWith("fate:")) return null;
  const [, source, fate, index] = id.split(":");
  const a = world?.actors?.[source];
  if (!a || !FATE_NAMES[fate]) return null;
  if (index === undefined) return Object.hasOwn(a.fateCards ?? {}, fate) ? { holder: source, fate, carried: false } : null;
  return a.fateStack?.[Number(index)]?.fate === fate ? { holder: source, fate, carried: true } : null;
}

export function landedFateCard(world, id) {
  const card = fateCardOf(world, id);
  return card && !card.carried ? card : null;
}

export function madStrikes(s, actor, played, legal, perform) {
  for (const id of humanAvatarIds) {
    const mad = s.actors[id], target = mad?.want?.target;
    if (!maddened(mad) || mad.want.step?.verb !== "attack" || !controlledByHuman(s, id) ||
        s.actors[target]?.place !== mad.place || (id === actor && played.target === target)) continue;
    const acts = legal(id).filter((x) => x.target === target);
    const strike = acts.find((x) => x.kind === "attack") ?? acts.find((x) => x.kind === "threaten");
    if (strike) perform(strike);
  }
}
