// Quest cards and earned tarot rewards read their presentation from the rules.
import { LEVEL_CAP, assistOffers, hasResidentTrust, levelQuest, CONNECT_TARGET, layMet, questsOf, wantedItems, wantKey, conditionsMet, consumable, entityActive, spentByChoice, questFor, revealed, ownerWant, UNKNOWN, conditionWords, kindOf, wantWords, arcanaLevel, arcanumTerms, isArcanum, spreadOf, firstFoolSlot, homeOf, stepGoal, boxOffer, currentActor, itemPlace, movesTo, nameOf, placeOffer, places, residentOffer, rootHolder, placeWant, legacyQuestFactId, questFactId, questIdeaId, tarotCardLevel } from "./rules.mjs";
import { mealConflict, firstLoafCue, quotedPayment, sharedWalkCards, toldWant, crossings, groupOn, transports, transportScenery } from "./rules.mjs";
import { inSentence, theName } from "./combat-beats.mjs";
import { arcanumArt } from "./glimpse-card.mjs";
import { tarotInstruction, arcanaCards } from "./rules.mjs";
import { TAROT_BACK, TAROT_LOCKED_BACK } from "./locked-box.mjs";
import { cardLevel, levelTier, romanLevel } from "./rarity.mjs";
import { POLYNICES_GRAVE, polynicesRitual, questMinor, minorProgress, SUIT_FOR } from "./rules.mjs";
import { graveLevel, humanAvatar, spiritWant } from "./rules.mjs";

export const QUEST_CARD = "quest";
const HOLLOW = "greek-polynices-hollow";
const stages = ["fallen", "anointed", "veiled", "grave"];
function burial(world, want) {
  if (want.target !== HOLLOW || want.step?.verb !== "lay") return {};
  const remaining = layMet(world, want)
    ? []
    : want.step.items.filter((id) => !spentByChoice(world, id));
  return {
    art: `assets/greek-drama/polynices-${stages[want.step.items.length - remaining.length]}.webp`,
    remaining,
  };
}

// The rite appears where the people and remaining supplies can perform it.
// Keep the saved quest and its index while its card waits off the table.
export function questVisible(world, quest) {
  if (!quest) return false;
  if (quest.seals !== undefined) return true;
  if (quest.target !== HOLLOW || quest.step?.verb !== "lay") return true;
  return world.actors[quest.actor]?.place === HOLLOW &&
    world.actors["greek-antigone"]?.place === HOLLOW &&
    conditionsMet(world, "greek-drama", burial(world, quest).remaining.map(
      (item) => ({ kind: "item_near", item, place: HOLLOW }),
    ), quest.actor);
}

const questShape = (world, actor, want, key, index) => {
  const ideaId = questIdeaId(actor, want);
  const owner = want.step?.verb === "give" && want.step.to;
  const payment = owner && world.actors[owner]?.want?.target === want.target && quotedPayment(world, owner, actor);
  return {
    key,
    index,
    actor,
    kind: want.kind,
    target: want.target === CONNECT_TARGET ? null : want.target,
    xp: world.actors[actor].xp,
    level: want.quest?.level ?? null,
    left: want.quest?.left ?? 0,
    step: payment ? { verb: "trade", to: owner, for: payment } : want.step ?? null,
    ...(want.lit === undefined ? {} : { lit: want.lit }),
    ...(want.from ? { from: want.from } : {}),
    ...(ideaId ? { ideaId } : {}),
    // A home quest (want.mjs) says "home"; no other bring does.
    ...(want.story ? { story: true } : {}),
    ...burial(world, want),
    ...(stepGoal(world, want, actor) === want
      ? {}
      : { goal: stepGoal(world, want, actor) }),
  };
};
export function questCards(world, actor = currentActor(world)) {
  const cards = questsOf(world, actor).map((want, index) =>
    questShape(world, actor, want, wantKey(actor, want), index),
  );
  return withRitual(world, actor, cards);
}

function withMinor(world, actor, quest) {
  const minor = questMinor(world, actor, quest);
  return minor ? { ...quest, minor } : quest;
}

export function revealedMinor(quest, known = () => false) {
  if (!quest?.minor || quest.unheard || quest.layers || quest.pendingTarot ||
      quest.face === "down" || quest.face === "locked" || !quest.target) return null;
  const { step } = quest;
  const named = [quest.offer, quest.assisting, quest.personal?.source, quest.target,
    step?.at, step?.to, step?.with, step?.for, ...(step?.items ?? [])];
  return named.every(id => !id || known(id)) ? quest.minor : null;
}

export function suitHeading(heading, role) {
  const suit = SUIT_FOR[role];
  heading.dataset.suit = suit.toLowerCase();
  heading.title = `${suit} · ${role}`;
  return heading;
}

export function minorTitle(minor, traveler) {
  const label = document.createElement("span");
  label.className = "minor-title";
  label.dataset.suit = minor.suit.toLowerCase();
  label.textContent = minor.title;
  if (traveler?.minorChart?.[minor.id]) {
    const { level, tier } = minorProgress(traveler.minorCounts?.[minor.id] ?? 1);
    label.textContent += ` · Level ${romanLevel(level)} · ${tier.label}`;
  }
  return label;
}

function withRitual(world, actor, cards) {
  cards.push(...sharedWalkCards(world, actor, toldWant));
  const { level, acceptedBy, offering } = polynicesRitual(world);
  if (offering && acceptedBy.includes(actor)) cards.push({
    key: `polynices:${actor}:${level + 1}`, index: -1, actor, kind: "item", target: offering,
    ritual: "polynices", step: { verb: "bring", at: POLYNICES_GRAVE },
  });
  return cards.map(quest => withMinor(world, actor, quest));
}
const routeStep = offer => offer?.kind === "route"
  ? { returnTrip: offer.discovery ? "return" : "explore" } : {};
// A buried player's one quest: what their grave wants next, which only the
// living can bring. At level 21 the grave is whole and oblivion opens.
function graveQuest(world, actor) {
  const fate = world.actors?.[actor]?.fate;
  if (fate?.state !== "grave" || !humanAvatar(actor)) return null;
  const level = graveLevel(world, actor), want = spiritWant(world, actor);
  const instruction = fate.oblivion ? "You have passed into oblivion."
    : want ? `Your grave wants ${theName(want)} at ${inSentence(fate.place)}. Only the living can bring it, and they hear it only from you in the Aether.`
    : "Your grave is whole. A portal to oblivion has opened somewhere in the Aether.";
  return {
    key: `grave:${actor}:${level}`, index: -1, actor, ritual: "grave", level, instruction,
    kind: want ? "item" : "connect", target: want ?? null,
    step: want ? { verb: "bring", at: fate.place } : null,
  };
}
export function playerQuestCards(world, actor = currentActor(world)) {
  const grave = graveQuest(world, actor);
  if (grave) return [grave];
  const cards = personalCards(world, actor);
  const cue = firstLoafCue(world, actor);
  if (cue) {
    const clash = cue.step.verb === "eat" && mealConflict(world, actor, cue.target);
    const next = clash ? { ...cue, key: cue.key + ":clash", owner: clash[0], kind: "person", target: clash[0],
      label: "Supper waits", clash: true, model: clash[1], item: cue.target, step: { verb: "talk" } } : cue;
    cards.unshift({ ...next, actor, index: -1, ritual: "first-loaf" });
  }
  return cards;
}

function personalCards(world, actor) {
  const progress = levelQuest(world, actor);
  if (!progress) {
    if (arcanaLevel(world, actor) !== LEVEL_CAP) return questCards(world, actor);
    return withRitual(world, actor, [{
      key: `level:${actor}:complete`, index: -1, actor,
      kind: "connect", target: null, step: null, level: LEVEL_CAP,
      required: 0, seals: 0, locked: false, maxLevel: true,
    }]);
  }
  const { level, required, seals, locked, root, assist, phase, personal } = progress;
  const want = assist?.want ?? root;
  const choices = locked && !assist && !progress.pendingTarot ? assistOffers(world, actor) : null;
  const face = phase === "personal" ? `personal:${personal?.revision ?? "waiting"}` : assist?.source ?? "root";
  const key = `level:${actor}:${level}:${face}`;
  return withRitual(world, actor, [{
    ...questShape(world, actor, want, key, -1),
    level, required, seals, locked, assisting: assist?.source ?? null,
    ...(phase ? { phase } : {}),
    ...(phase === "personal" && personal ? { personal } : {}),
    ...(progress.blocked ? { blocked: true } : {}),
    ...routeStep(assist),
    ...(progress.pendingRest ? { pendingRest: true } : {}),
    ...(progress.pendingTarot && locked && !assist ? { pendingTarot: true } : {}),
    ...(choices && !choices.length && !hasResidentTrust(world, actor) ? { needsTrust: true } : {}),
    ...(choices ? { hintSource: choices[0]?.source ?? null } : {}),
    atGoal: Boolean(progress.atGoal && !assist),
    ...(!assist && !progress.pendingRest && !progress.pendingTarot && phase !== "personal"
      ? { layers: Math.max(1, required - seals) } : {}),
  }]);
}

export function liveQuestCards(world, tarots, withheld) {
  const personal = playerQuestCards(world);
  const choosing = tarots.some(card => card.choice || card.turnable || card.face === "reward");
  const front = quest => quest.seals !== undefined || (!choosing && quest.ritual === "first-loaf");
  return [
    // The final milestone belongs on the character sheet.
    ...personal.filter(quest => front(quest) && !quest.maxLevel),
    ...tarots.filter(card => card.face !== "down"),
    ...tarots.filter(card => card.face === "down" && (card.index !== withheld || (card.dream && card.choice))),
    ...personal.filter(quest => !front(quest)),
  ];
}

export function assistCard(world, viewer, offer) {
  const { source, want } = offer;
  return withMinor(world, viewer, {
    ...questShape(world, viewer, want, `offer:${viewer}:${source}:${want.kind}:${want.target}`, -1),
    offer: source, ...routeStep(offer),
  });
}

export function ownerCard(world, viewer, owner) {
  const place = places[owner] && placeWant(world, owner);
  const want = place || ownerWant(world, owner);
  if (!want) return null;
  const card = (place || revealed(world, owner, want, viewer)) && questFor(world, owner, want);
  const factId = place ? null : questFactId(owner, want);
  const staged = factId && factId !== legacyQuestFactId(owner, want.target);
  const completed = !place && !world.actors[owner].want && world.actors[owner].completedQuest;
  const berth = completed && world.actors[viewer]?.place === want.target &&
    crossings.find((crossing) => crossing.id === want.step?.crossing);
  const ship = berth && transports[berth.transport]?.place;
  const shipCall = ship && {
    id: berth.transport,
    place: ship,
    status: !groupOn(world, "sea")
      ? "Sea is turned off. Turn it on in Settings to use the ship."
      : transportScenery(world, want.target, nameOf)[0],
  };
  // A completed call still supplies the ship controls at its berth.
  if (completed && !shipCall?.status) return null;
  return card
    ? withMinor(world, viewer, {
        ...questShape(world, viewer, card, `offer:${viewer}:${owner}:${card.kind}:${card.target}`, -1),
        offer: owner,
        ...(staged ? { factId } : {}),
        ...(completed ? { completed } : {}),
        ...(shipCall?.status ? { shipCall } : {}),
        ...(place ? { lies: rootHolder(world, card.step.items[0]) } : {}),
      })
    : null;
}
export function offerCard(world, actor = currentActor(world), box = null, resident = null) {
  const place = Boolean(box) && box === world.actors[actor]?.place;
  const asked = place
    ? placeOffer(world, actor)
    : box
      ? boxOffer(world, box, actor)
      : residentOffer(world, actor, resident);
  if (!asked) return null;
  const mark = place ? "place" : box ? "box" : `${asked.want.kind}:${asked.want.target}`;
  return withMinor(world, actor, {
    ...questShape(world, actor, asked.want, `offer:${actor}:${asked.source}:${mark}`, -1),
    offer: asked.source,
    full: asked.full,
    ...(box ? { box: true } : {}),
    ...(place ? { place: true } : {}),
  });
}
const SPOKEN = {
  name: inSentence,
  kind: kindOf,
  drink: (id) => consumable(id) === "drink",
};
// A locked face-down card on a person (world/talk-cards.mjs) says what opens it.
export function talkWords(quest, known = () => true) {
  const who = known(quest.offer) ? nameOf(quest.offer) : "them";
  if (quest.lock === "Carry a lamp") return `Carry a lamp to see ${who}`;
  return `${who} is ${quest.lock.toLowerCase()}`;
}
export function offerWords(quest, known = () => true) {
  if (quest.talk) return talkWords(quest, known);
  if (quest.holderCard) return quest.instruction;
  const who = nameOf(quest.offer),
    from = quest.heardFrom,
    source = from ? `${who} via ${nameOf(from)}` : who,
    said = quest.goal ?? quest;
  if (quest.needsTrust) return "Earn trust by bringing someone what they need";
  if (quest.shipCall) return quest.shipCall.status;
  if (said.step?.verb === "trade") return questCaption(quest, false, null, known);
  if (quest.unheard || quest.returnTrip || (quest.kind === "item" && quest.offer === quest.target && quest.step?.verb === "bring"))
    return questCaption(quest, false, null, known);
  if (quest.lies) {
    const [item] = quest.step.items;
    const thing = known(item) ? theName(item) : UNKNOWN.item;
    const home = known(quest.offer) ? theName(quest.offer) : UNKNOWN.place;
    if (quest.lies === quest.actor) return `Return ${thing} to ${home}`;
    const where = places[quest.lies]
      ? known(quest.lies) ? theName(quest.lies) : UNKNOWN.place
      : known(quest.lies) ? nameOf(quest.lies) : UNKNOWN.person;
    return `Bring ${thing} from ${where} back to ${home}`;
  }
  if (
    said.kind === "item" &&
    said.step?.verb === "give" &&
    (said === quest || said.step.to === quest.offer)
  ) {
    if (!known(said.target)) return `${source} asks for ${UNKNOWN.item}`;
    if (said.lit !== undefined)
      return `${source} asks for ${said.lit ? "the lit " : "the dark "}${nameOf(said.target)}`;
    return `${source} asks for ${theName(said.target)}`;
  }
  return `${source}: ${questCaption(quest, false, null, known)}`;
}
export const isTarotKey = (id) => typeof id === "string" && id.startsWith("tarot:");
export const discardable = (quest) => quest?.kind === "arcanum" && !quest.choice && ["up", "locked"].includes(quest.face);
export const tarotBack = (face, dream = false) =>
  ((face === "down" && !dream) || ["locked", "offered"].includes(face))
    ? TAROT_LOCKED_BACK : TAROT_BACK;
export function levelCards(world, actor = currentActor(world), readInstruction = text => text) {
  const first = firstFoolSlot(world, actor);
  return spreadOf(world, actor).map(({ index, card, face, bonus, turnable, choice, dream, story }, _, all) => ({
    key:
      face === "down"
        ? `tarot:${actor}:down:${all.slice(0, index).filter((slot) => slot.face === "down").length}`
        : dream && face === "locked" ? `tarot:${actor}:locked:${index}` : `tarot:${actor}:${card}`,
    index,
    actor,
    kind: "arcanum",
    face,
    ...(first?.card === card ? { reading: true } : {}),
    ...(turnable ? { turnable: true } : {}),
    ...(dream ? { dream: true } : {}),
    ...(bonus ? { bonus: true } : {}),
    ...(choice ? { choice: true, choices: all.filter((slot) => slot.choice).length } : {}),
    target: face === "down" || (dream && face === "locked") ? null : card,
    level: story === undefined ? Math.min(21, tarotCardLevel(world, actor, card) + 1) : arcanaCards[card].number,
    ...(story !== undefined && face !== "reward" ? { instruction: readInstruction(tarotInstruction(world, actor, arcanaCards[card].number, story)) } : {}),
    left: 1,
    step: null,
    art: turnable ? TAROT_BACK : story !== undefined && face !== "reward" ? tarotBack("locked") : ["up", "reward"].includes(face) ? arcanumArt(card) : tarotBack(face, dream),
    conditions: face === "reward" ? [] : arcanumTerms(world, actor, index),
    home: homeOf(actor, world) ?? null,
  }));
}
export const tarotArtKey = (id) => `tarot-art:${id}`;
export const isTarotArtKey = (key) =>
  typeof key === "string" && key.startsWith("tarot-art:") && isArcanum(key.slice(10));
export function tarotArtSeen(world, key, seen) {
  const card = levelCards(world).find((quest) => quest.key === key);
  if (card?.instruction || (card?.dream && card.choice)) return true;
  if (!card || !["up", "reward"].includes(card.face)) return null;
  return Boolean(card.choice && card.face === "up") ||
    seen.has(tarotArtKey(card.target)) ||
    Boolean(world.actors[card.actor]?.upgrades?.includes(card.target));
}
export function spreadLocks(world, actor = currentActor(world)) {
  const reading = firstFoolSlot(world, actor)?.card;
  const ids = (down) =>
    spreadOf(world, actor)
      .filter(({ card, face }) => card !== reading && (!down || ["down", "locked"].includes(face)))
      .map(({ card, face, dream, index }) =>
        dream && face === "locked" ? `tarot:${actor}:locked:${index}` : `tarot:${actor}:${card}`);
  return [ids(false), ids(true)];
}
export const questCard = (world, actor = currentActor(world)) =>
  questCards(world, actor)[0] ?? null;

// The exposed roots tell the traveller what kind of tool to look for.
// Learning the item names it on the same quest, wherever it is carried.
function bankRopeClue(want, known) {
  if (want.target !== "willows-bank" || want.step?.verb !== "lay" ||
      want.step.items.length !== 1 || want.step.items[0] !== "willows-rope") return null;
  const item = known("willows-rope") ? inSentence("willows-rope") : "a rope";
  const where = known(want.target) ? `at ${theName(want.target)}` : UNKNOWN.place;
  return `lay ${item} ${where}`;
}

export function loafKnown({ owner, target, step }, known) {
  return [owner, target, step.at, step.to, step.with, ...(step.items ?? [])]
    .filter(Boolean).every((id) => known(id));
}

// A quest in words: the one wording of a want (world/want-words.mjs), with
// the first letter raised. A card the traveler has not discovered is worded
// as unknown; `covered` marks the target as one even when `known` is not given.
export function questCaption(
  quest,
  covered = false,
  verb = null,
  known = () => true,
) {
  if (quest.ritual === "first-loaf" && !covered && loafKnown(quest, known) && (!quest.item || known(quest.item))) {
    if (quest.clash && known(quest.model))
      return `${nameOf(quest.target)} and ${nameOf(quest.model)} won't eat together.`;
    const source = quest.model && known(quest.model) ? ` · from ${nameOf(quest.model)}` : "";
    return quest.label + source;
  }
  if (quest.instruction) return quest.instruction;
  if (quest.talk) return talkWords(quest, known);
  if (quest.needsTrust && quest.offer) return offerWords(quest, known);
  if (quest.unheard) return quest.kind === "place" ? "Reveal what’s missing" :
    `Reveal ${known(quest.offer) ? `${nameOf(quest.offer)}'s` : "their"} card`;
  if (quest.returnTrip) {
    const place = covered || !known(quest.target) ? UNKNOWN.place : nameOf(quest.target);
    return quest.returnTrip === "explore" ? `Go somewhere new and return to ${place}` : `Find your way back to ${place}`;
  }
  if (quest.seals !== undefined) {
    const level = quest.level ? `Level ${romanLevel(quest.level)} · ` : "";
    if (quest.maxLevel) return `${level}All level quests complete`;
    if (quest.pendingTarot) return quest.settleFirst ? "Wait here, then sleep to choose a tarot card" :
      "Sleep and choose a tarot card before taking a new request";
    if (quest.pendingRest) {
      if (!quest.atGoal) return "Rest at a sanctuary to level up";
      return quest.settleFirst ? "Wait here, then sleep to level up" : "Sleep here to level up";
    }
    if (quest.phase === "personal") {
      if (!quest.personal) return "Your seals are safe. Look for a way back to a familiar place";
      const shown = id => !(covered && id === quest.target) && known(id);
      if (quest.kind === "place") return shown(quest.target)
        ? `Return to ${inSentence(quest.target)}` : "Return to a familiar place";
      const words = wantWords(quest.personal.want, shown, { cards: SPOKEN });
      return words[0].toUpperCase() + words.slice(1);
    }
    if (!quest.required) return "Fulfill a request or open a locked box";
    if (quest.assisting) {
      if (quest.kind === "item" && quest.step?.verb === "give" && quest.step.to === quest.assisting) {
        const who = known(quest.assisting) ? inSentence(quest.assisting) : UNKNOWN.person;
        const item = covered || !known(quest.target) ? UNKNOWN.item
          : quest.target === "lamp" ? "the lamp" : theName(quest.target);
        return `Help ${who} get ${item}`;
      }
      return questCaption({ ...quest, seals: undefined, level: null }, covered, verb, known);
    }
    if (quest.needsTrust) return "Earn trust by bringing someone what they need";
    if (quest.phase === "helping" && quest.hintSource === null)
      return "Reveal a request or look in another place";
    if (quest.hintSource === null) return "Look for a request somewhere new";
    return quest.hintSource && known(quest.hintSource)
      ? `Select ${inSentence(quest.hintSource)}, then tap the small card` : "Select a card with a tarot back tucked behind it";
  }
  if (quest.ritual === "walk") {
    const partner = quest.step.with ?? quest.target;
    const who = !covered && known(partner) ? inSentence(partner) : UNKNOWN.person;
    const shelter = !covered && known(quest.shelter) ? nameOf(quest.shelter) : "shelter";
    const progress = `(${quest.visited}/${quest.stops})`;
    if (quest.kind === "item") return `Share any food with ${who} at ${shelter} ${progress}`;
    const where = !covered && known(quest.step.at) ? nameOf(quest.step.at) : UNKNOWN.place;
    const walk = `Walk with ${who} to ${where}`;
    if (!quest.visited) {
      const food = !covered && known(quest.food) ? theName(quest.food) : "a meal";
      return `${walk} to share ${food} later at ${shelter}`;
    }
    return quest.step.at === quest.shelter
      ? `${walk} and share any food ${progress}`
      : `${walk} ${progress}. Share any food at ${shelter}`;
  }
  if (quest.ritual === "polynices") return `Bring ${nameOf(quest.target)} to Polynices’s grave.`;
  if (quest.face === "offered") return quest.caption;
  if (quest.dream && quest.face === "down") return "Hidden card";
  if (quest.dream && quest.face === "locked") return "Locked card";
  if (quest.turnable) return "The Listener dealt you a card";
  if (quest.reading && quest.face === "reward") return "The Fool · Enter a place new to you with empty hands";
  if (quest.face === "reward") return `Collect ${nameOf(quest.target)}`;
  const shown = (id) => !(covered && id === quest.target) && known(id);
  const want = quest.goal ??
    (quest.remaining && !quest.remaining.length
    ? { kind: "place", target: quest.target }
    : {
        kind: quest.kind,
        target: quest.target,
        ...(quest.step ? { step: quest.step } : {}),
        ...(quest.lit === undefined ? {} : { lit: quest.lit }),
        ...(quest.story ? { story: true } : {}),
      });
  const words =
    want.kind === "person" && (!want.step || want.step.verb === "talk")
      ? `Meet ${shown(want.target) ? nameOf(want.target) : "someone"}`
    : quest.kind === "arcanum"
      ? (conditionWords(quest.conditions, known, { home: quest.home, cards: SPOKEN }) ?? "…")
      : want.step?.verb === "call"
        ? `Hold ${shown("cloth") ? inSentence("cloth") : "something"} at ${shown(want.target) ? inSentence(want.target) : "an unknown place"}; keep ${shown("lamp") ? theName("lamp") : "a light"} burning on the ground`
        : bankRopeClue(want, shown) ?? wantWords(want, shown, {
          cards: SPOKEN,
          here: quest.here,
          // The accessible goal names the same verb as the place card, including
          // places whose name is known but which this avatar has not visited yet.
          approach:
            verb === "Discover" ? "discover" : verb === "Go to" ? "go to" : null,
        });
  const caption = words[0].toUpperCase() + words.slice(1);
  return quest.level && !quest.bonus && !quest.dream ? `Level ${romanLevel(quest.level)}: ${caption}` : caption;
}

export const questHeading = (quest) =>
  quest.holderCard ? "Help" :
  quest.ritual === "first-loaf" ? "First Loaf" :
  quest.ritual === "grave" ? `Grave · Level ${romanLevel(quest.level)}` :
  quest.phase === "personal" ? "Personal" :
  quest.layers ? "Request" : quest.assisting ? null : quest.pendingTarot ? "Tarot" :
  quest.seals !== undefined ? `Level ${romanLevel(quest.level)}`
    : quest.face === "offered" ? quest.heading
    : quest.choice ? (quest.dream ? "Choose a dream" : `Choose 1 of ${quest.choices ?? 3}`)
    : quest.face === "reward" ? "Collect"
    : quest.dream ? "Tarot"
    : quest.bonus ? "Bonus quest"
    : quest.level ? "Level Up" : null;

export function questDetail(quest, known = () => true) {
  if (!quest?.phase || quest.pendingTarot) return "";
  if (quest.phase === "personal" && quest.personal) {
    const { source, reason } = quest.personal;
    return [source, quest.target, quest.step?.at].every(id => !id || known(id)) ? reason : "";
  }
  return `${quest.seals} of ${quest.required} seals`;
}

export function questLabel(quest, near, caption, known = () => true) {
  if (quest.instruction) return quest.offer ? offerWords(quest, known) : quest.instruction;
  if (quest.ritual === "first-loaf") {
    const who = !quest.clash && quest.kind === "person" && known(quest.target) ? ` · ${nameOf(quest.target)}` : "";
    return `First Loaf${who} · ${caption}`;
  }
  if (quest.face === "offered") return quest.ready ? `${quest.heading} from the Listener` : "View the Listener's card offer";
  if (quest.choice && quest.dream)
    return quest.face === "up" ? `Dream ${nameOf(quest.target)}` : `Dream the ${quest.face === "locked" ? "locked" : "hidden"} card`;
  if (quest.choice) return `Choose 1 of ${quest.choices ?? 3}: ${caption}`;
  if (quest.turnable) return "Reveal";
  if (quest.face === "down") return "A face-down card";
  if (quest.face === "reward") return `Collect ${nameOf(quest.target)}`;
  if (quest.offer) return offerWords(quest, known);
  if (quest.bonus) return `Bonus quest: ${caption}`;
  if (quest.phase === "helping" && !quest.pendingTarot)
    return `${questDetail(quest)} · ${caption}${near ? ", near" : ""}`;
  if (quest.layers || quest.assisting || quest.pendingTarot) return caption + (near ? ", near" : "");
  if (quest.seals !== undefined)
    return `Level ${romanLevel(quest.level)} · ${caption}${near && !quest.layers ? ", near" : ""}`;
  const title = quest.level && !quest.dream ? `Level Up ${romanLevel(quest.level)}: ${caption}` : caption;
  return `Quest: ${title}${near ? ", near" : ""}`;
}

// Places between here and there along the routes this avatar can use now.
export const questDistance = (world, actor, to) =>
  movesTo(world, actor, to);

// The place a quest card's screen shows behind its figures, or null: a
// step's own place (`at`) once it is known, or else, for a held thing,
// where the player stands when the thing is there too. A step bound to a
// place the player has not found shows no place (questBox shows the carved
// box instead). A Give, and a person quest with no place in it, show their
// figures on the card's dark ground.
export function questGround(world, quest, covered, known = () => true) {
  const { step, target } = quest;
  if (step?.at) return known(step.at) ? step.at : null;
  if (step?.verb === "give" || quest.kind !== "item" || covered || !target) return null;
  const here = world.actors[quest.actor]?.place;
  return itemPlace(world, target) === here ? here : null;
}

// Whether the card shows the carved box for a step's place: one rule for
// every unknown part, as a Give shows it for an unknown recipient. A step
// bound to a place not yet found (Bring the board home to a pavilion not
// yet discovered) shows the box in the place's slot; a step with a
// recipient (`to`) shows that recipient there instead.
export const questBox = (quest, known = () => true) =>
  Boolean(quest.step?.at && !quest.step.to && !known(quest.step.at));

// Near is within two moves along the routes this avatar can use now. The
// card shows only near or far: never who holds the target or how many moves.
export const NEAR_MOVES = 2;
export function questNear(world, quest) {
  if (quest.unheard || quest.talk) return false;
  if (quest.layers) return false;
  if (quest.returnTrip === "explore" || !quest.target || quest.kind === "arcanum") return false;
  const { actor, kind, target } = quest;
  const near = (at) => {
    const moves = at ? questDistance(world, actor, at) : null;
    return moves !== null && moves <= NEAR_MOVES;
  };
  if (kind === "item") return wantedItems(quest).some((id) =>
    (id === target || entityActive(world, id)) && near(itemPlace(world, id)),
  );
  return near(kind === "place" ? target : world.actors[target]?.place);
}

// The quest's one short verb, the step's own when it has one. A rest step
// shows the way there, and the rest once the player stands there (#2255); an
// unvisited or covered place is discovered.
const STEP_LABELS = {
  call: "Call ship",
  find: "Find",
  give: "Give",
  trade: "Trade",
  bring: "Bring",
  meet: "Meet",
  threaten: "Threaten",
  attack: "Strike",
};
export function questVerb(world, quest, covered = false) {
  if (quest.talk) return quest.lock;
  if (quest.unheard) return "Reveal";
  if (quest.holderCard) return "Help";
  if (quest.ritual === "walk" && quest.kind === "person") return "Walk";
  if (quest.maxLevel) return "Complete";
  if (quest.pendingRest || quest.pendingTarot) return "Sleep";
  if (quest.phase === "personal" && !quest.personal) return "Search";
  if (quest.phase === "personal" && quest.kind === "place") return "Return";
  if (quest.returnTrip) return quest.returnTrip === "explore" ? "Explore" : "Return";
  if (quest.layers) return "Help";
  if (quest.kind === "connect" && quest.seals !== undefined) return "Help";
  if (quest.shipCall) return "Ship";
  if (quest.step?.verb === "lay")
    return quest.goal ? questVerb(world, { ...quest.goal, actor: quest.actor }, covered) : "Lay";
  if (quest.step?.verb === "eat")
    return consumable(quest.target) === "drink" ? "Drink" : "Eat";
  if (STEP_LABELS[quest.step?.verb]) return STEP_LABELS[quest.step.verb];
  if (quest.kind === "item") return "Hold";
  if (quest.kind === "person") return "Meet";
  if (quest.kind === "connect") return "Introduce";
  if (
    quest.step?.verb === "rest" &&
    world.actors[quest.actor]?.place === quest.target
  )
    return "Rest";
  const seen = world.actors[quest.actor]?.visited || [];
  return covered || !seen.includes(quest.target) ? "Discover" : "Go to";
}

// A quest's colour is the tier of the highest-level thing it names (its
// target, a step's recipient and place), as other cards take theirs, and a
// level quest's at least the level it leads to. What the player has not
// found (`known` is false) stays unknown. Presentation only, from levels in
// the world.
export function questTier(quest, world = null, known = () => true) {
  if (quest.kind === "arcanum") return levelTier(quest.level);
  const named = [quest.target, quest.step?.to, quest.step?.at];
  const levels = world
    ? named.filter((id) => id && known(id)).map((id) => cardLevel(world, id))
    : [];
  return levelTier(Math.max(quest.level ?? 0, ...levels));
}

// A rite can be played alongside the primary quest.
export const questId = (quest) => quest?.ritual ? `quest:${quest.ritual}` : `${QUEST_CARD}:0`;
export const isQuestId = (id) => id === questId() || id === "quest:polynices" || id === "quest:first-loaf" || id === "quest:grave";

export function handWithQuest(cards, world, ids = []) {
  const hand = cards.filter((id) => !isQuestId(id));
  if (ids.length) hand.splice(Math.max(0, hand.indexOf(currentActor(world))), 0, ...ids);
  return hand;
}
