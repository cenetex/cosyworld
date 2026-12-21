import { itemPrice, mealConflict, SUPPER_WAIT, FAR_BANK, FARE, LANDING, aetherShade, reservedFerry } from "./rules.mjs";
import { heldItem, isNight, nightTrailDarkness, lampLockedWays, visibleExits, journeyWays, rescueGuard, lampRoomFlame, RADIO_ITEM, consumable, entityActive, packPlaces, packDefinitions, packThings, packPeople, joinWants, currentActor, places, people, things, nameOf, legalActions, itemPlace, rootHolder, sealedWays, shutBoxesAt, worldKnownActors as knownActors, controlledByHuman, staysLabel, staysByRole, gateHeld, gatePost } from "./rules.mjs";
import { questCaption, questVerb } from "./quest-card.mjs";
import { inSentence, theName } from "./combat-beats.mjs";
import { matchingPairAction } from "./presentation.mjs";
import { academyQuestText, lookLine, priorRefusal } from "./rules.mjs";
import { riteCardIds, riteCardOf, riteCardText } from "./rules.mjs";
import { corpseAt, fateCardIds, fateCardOf, fateName, landedFateCard, shadeUnseen } from "./rules.mjs";
import { curseOffer, placeCraftOutput, placeLightSource, travelLightRoutes } from "./rules.mjs";
import { beastLairOf, exits, grudgeLockedCourses, isContestedTarget, isHeldAtPlace, isWithdrawn, mazeBlocksExit, ransomOf, seaLaneBlockedByGrudge, transportPlace, vengeanceOf } from "./rules.mjs";

// Locked boxes show their backs. The context button explains the lock (rules 133).
const gateDestinations = (world, player, here) =>
  gatePost(here)
    ? sealedWays(world, player)
        .filter(({ to }) => gateHeld(world, here, to, player))
        .map(({ to }) => to)
    : [];

export function gateBoxLabel(world, id) {
  if (!places[id]) return null;
  const player = currentActor(world);
  const here = world.actors[player]?.place;
  return gateHeld(world, here, id, player) &&
    gateDestinations(world, player, here).includes(id)
    ? "Defeat the guard"
    : null;
}

function lockedMaze(world, here, actor) {
  const maze = world.mythic?.labyrinth?.mazes?.[here];
  return maze && mazeBlocksExit(world, here, maze.exitTo, actor) && visibleExits(world, here, null).includes(maze.exitTo)
    ? maze : null;
}

const authoredBoxes = (world) => {
  const player = currentActor(world);
  const at = world.actors[player]?.place;
  const boxes = shutBoxesAt(world, at, player);
  const present = new Set(boxes.map(({ id }) => id));
  const ways = new Set([...gateDestinations(world, player, at), ...grudgeLockedCourses(world, at, player)]);
  const maze = lockedMaze(world, at, player);
  if (maze) ways.add(maze.exitTo);
  for (const id of ways)
    if (!present.has(id)) boxes.push({ id, kind: "way", at, open: false, want: null, goals: [] });
  return boxes;
};
// Share one lock projection across a redraw. World objects can change in place between redraws.
let lockView;
export function withCardLocks(world, draw) {
  const previous = lockView;
  lockView = { world };
  try {
    return draw();
  } finally {
    lockView = previous;
  }
}

function handActions(world) {
  return lockView?.world === world
    ? (lockView.actions ??= legalActions(world))
    : legalActions(world);
}

const lampBox = (id, at) => ({ id, kind: "lamp", at, open: false, want: null, goals: [] });

export function shutBoxes(world) {
  if (lockView?.world === world && lockView.boxes) return lockView.boxes;
  const boxes = authoredBoxes(world);
  const present = new Set(boxes.map(box => box.id));
  const at = world.actors[currentActor(world)].place;
  for (const id of lampLockedWays(world)) {
    if (!present.has(id)) boxes.push(lampBox(id, at));
  }
  if (lockView?.world === world) lockView.boxes = boxes;
  return boxes;
}

function shutBox(world, id) {
  if (lockView?.world === world) return shutBoxes(world).find(box => box.id === id);
  const authored = authoredBoxes(world).find(box => box.id === id);
  if (authored || !places[id]) return authored;
  const actor = currentActor(world), here = world.actors[actor].place;
  if (id !== here && lampLockedWays(world, actor, id).length) return lampBox(id, here);
}
// An undiscovered resident can wait as an existing locked card, without
// becoming an active actor or receiving plays before its requirements hold.
export const sealedAvatar = (world, id) => {
  const box = shutBox(world, id);
  return box?.kind === "resident" ? { at: box.at } : null;
};

export function availableCards(world) {
  // Owners, routes and actions read the same table many times during one draw.
  if (lockView?.world === world) return (lockView.cards ??= cardsAtTable(world)).slice();
  return cardsAtTable(world);
}

function cardsAtTable(world) {
  const player = currentActor(world),
    here = world.actors[player].place;
  // The dead see only themselves and the rites the living owe their body.
  const rites = riteCardIds(world, player);
  if (rites.length) return [player, ...rites];
  const items = Object.keys(things).filter(
    (id) =>
      entityActive(world, id) &&
      itemPlace(world, id) === here &&
      people[world.items[id].holder]?.doomCard !== id,
  );
  const cast = Object.keys(people).filter(
    (id) =>
      entityActive(world, id) &&
      ((world.actors[id].place === here &&
        (id === player || !shadeUnseen(world, id))) ||
        corpseAt(world, id, here) ||
        // A buried player's shade has gone below, but the grave stays here.
        (world.actors[id].fate?.state === "grave" && world.actors[id].fate.place === here)) &&
      (!world.controlledActors?.includes(id) ||
        world.presentActors?.includes(id)),
  );
  const shade = aetherShade(world, player);
  if (shade && !cast.includes(shade)) cast.push(shade);
  cast.sort((a, b) => Number(b === player) - Number(a === player));
  const after = (holder) =>
    items
      .filter((id) => world.items[id].holder === holder)
      .flatMap((id) => [id, ...after(id)]);
  const destinations = [...new Set([...visibleExits(world, here, player, true), ...journeyWays(world, player)])].filter(
    (place) =>
      !world.presentActors ||
      world.presentActors.filter((id) => world.actors[id]?.place === place)
        .length < 4,
  );
  // A battle here locks the room: no leaving and no changing items. The
  // hand keeps the people, this place (Wait), and the demanded item while
  // it can be handed over.
  const fight = world.standoffs?.find((c) => c.location === here);
  if (fight) {
    const demanded =
      fight.defender === player && fight.item ? [fight.item] : [];
    const meals = fight.resolve[player] < 4
      ? items.filter((id) => world.items[id].holder === player && consumable(id)) : [];
    return [...cast, ...[...demanded, ...meals].filter((id) => items.includes(id)), here];
  }
  const road = packPlaces[here]?.road;
  // Every shut box lies in the hand face down (rules 133): a way, a made
  // thing waiting for its maker, a resident, a port, a door.
  const sealed = shutBoxes(world)
    .map((box) => box.id)
    .filter((id) => !destinations.includes(id));
  return [
    ...cast.flatMap((id) => {
      const fates = fateCardIds(world, id);
      const landed = fates.filter((card) => landedFateCard(world, card));
      return [id, ...landed, ...after(id), ...fates.filter((card) => !landed.includes(card))];
    }),
    ...(road && destinations.includes(road[0]) ? [road[0]] : []),
    here,
    ...after(here),
    ...fateCardIds(world, here),
    ...destinations.filter((id) => !road || id !== road[0]),
    ...new Set(sealed),
  ];
}
// A person here whom the rules have not met yet, whatever this browser saw.
export function unmet(world, id) {
  const player = currentActor(world);
  return Boolean(people[id]) && id !== player &&
    world.actors[id]?.place === world.actors[player]?.place &&
    entityActive(world, id) && !knownActors(world).includes(id);
}
// The people here whom the rules met after `turn`.
export const metSince = (world, turn) =>
  availableCards(world).filter((id) => people[id] && id !== currentActor(world) && [
    world.opening?.met, world.packs?.[packPeople[id]?.packId]?.met,
  ].some((met) => met?.[id] > turn));
export function cardType(id) {
  return things[id] || id?.startsWith?.("fate:") || id?.startsWith?.("rite:") ? "item" : people[id] ? "avatar" : "location";
}

export function avatarPlays(world, id) {
  if (!people[id]) return [];
  const { action } = cardPlay(world, [id]);
  return action ? [action] : [];
}
export function cardChoices(world, id) {
  if (!availableCards(world).includes(id)) return [];
  const fixture = fixtureOn(id, handActions(world));
  return fixture ? [fixture] : [];
}
const fixtureOn = (id, actions) =>
  actions.find((a) => a.target === id && a.fixture);

export function placePlays(world, id) {
  if (!places[id] || world.actors[currentActor(world)].place !== id) return [];
  return cardChoices(world, id);
}

// Why a Take is missing when the actor's hands are full (#2018). The rules
// own the carry limit: an item within reach, in a room no battle locks, is
// refused only for space, so its missing Take says so.
export const TOO_MANY_ITEMS = "Your hands are full. Put an item down first.";
function carryFull(world, id) {
  const actor = currentActor(world),
    here = world.actors[actor].place;
  return (
    itemPlace(world, id) === here &&
    !people[rootHolder(world, id)] &&
    !world.standoffs?.some((c) => c.location === here) &&
    !handActions(world).some((a) => a.kind === "take" && a.item === id)
  );
}

// Why an Ask, Trade or Invite is missing: the resident it needs is asleep
// (rules 100), for the context button. Talk wakes it; a Give it keeps.
export function asleepReason(world, selected) {
  const sleeper = selected
    .map((id) => (people[id] ? id : things[id] ? rootHolder(world, id) : null))
    .find(
      (id) =>
        id &&
        id !== currentActor(world) &&
        world.actors[id]?.sleeping?.until !== undefined,
    );
  return sleeper
    ? `${nameOf(sleeper)} is asleep`
    : invitationReason(world, selected);
}
// What opens a locked card, in words: each want it waits on, worded by the one
// wording of a want (quest-card.mjs) and screened by what the traveler has
// discovered (`known`; the default knows nothing, so it names nothing). The
// rules own the goals (`box.goals`, world/boxes.mjs); a box with none shows
// only that it is shut.
export const LAMP_LOCK = "carry a lamp";
export const RAISE_LAMP = "Raise the Lamp";
export const LOCKED_BOX = "A locked box.";

function lampStowed(world, actor, visible) {
  const { lamp, cloth } = world.items;
  return lamp?.holder === actor && lamp.fuelRooms > 0 && cloth?.holder !== "lamp" &&
    !world.actors[actor]?.sleeping && visible("lamp") && heldItem(world, actor) !== "lamp";
}

export function offerLamp(world, visible) {
  const actor = currentActor(world);
  return lampStowed(world, actor, visible) && availableCards(world).includes("lamp") &&
    (nightTrailDarkness(world, actor) === 1 || shutBoxes(world).some(box => box.kind === "lamp"));
}

const plainWait = a => a?.kind === "wait" && !a.sleep && !a.guards && !a.waitingForShip;

function lampHint(world, actor, id, known, limit) {
  if (lampStowed(world, actor, known)) return RAISE_LAMP;
  const { place, sleeping } = world.actors[actor];
  if (limit === 1 || !isNight(world) || !isNight({ turn: world.turn + 1 }) ||
      id === "attic" || id === "pond" || world.items.lamp.holder === actor ||
      sleeping || transportPlace(place) || !known(place)) return LAMP_LOCK;
  return plainWait(cardPlay(world, [place]).action)
    ? "Carry a lamp. To rest, choose Wait on your place card, then pick it again for Sleep."
    : LAMP_LOCK;
}

export function lockWords(world, id, known = () => false, limit = Infinity) {
  const actor = currentActor(world);
  if (id === FAR_BANK && world.actors[actor]?.place === LANDING && !reservedFerry(world, actor) && rootHolder(world, FARE) !== actor)
    return known(FARE) ? "Bring the Obols to the boat." : "Bring the fare to the boat.";
  const barred = world.mythic && places[id] && barredWay(world, actor, id, known);
  if (barred) return barred;
  const box = shutBox(world, id);
  if (!box) return null;
  if (box.kind === "lamp") return lampHint(world, actor, id, known, limit);
  if (box.kind === "hub" && box.goals[0]?.target === "lamp" && known("lamp")) {
    const { holder, fuel } = world.items.lamp;
    if (!box.goals[0].lit) {
      if (holder === actor) return "Stow the Lamp";
      if (holder === box.at) return "Take the Lamp, then stow it";
      return "The mirror needs darkness";
    }
    if (!fuel) return "Refuel the Lamp";
    if (holder === actor && world.items.cloth?.holder !== "lamp") return "Raise the Lamp to light the water";
    return "The water needs lamplight";
  }
  const academy = academyQuestText(world, id);
  if (academy) return academy;
  const curse = curseOffer(world, actor, id);
  if (curse) return `Take ${theName(curse.card)}`;
  const text = joinWants(
    (box.goals.length ? box.goals : box.want ? [box.want] : [])
      // The locked card itself cannot explain how to open it.
      .filter((goal) => goal.target !== id).slice(0, limit),
    (goal) => {
      const quest = { actor, ...goal };
      return questCaption(quest, false, questVerb(world, quest), known);
    },
  );
  return text || gateBoxLabel(world, id) || LOCKED_BOX;
}
export const sealedReason = lockWords;
function barredWay(world, actor, to, known) {
  const here = world.actors[actor]?.place;
  if (!here || to === here) return null;
  if (transportPlace(here) ? grudgeLockedCourses(world, here, actor).includes(to) : seaLaneBlockedByGrudge(world, actor, here, to))
    return "Sea lane barred by grudge.";
  const maze = lockedMaze(world, here, actor);
  if (maze?.exitTo === to) return known(maze.threadItem)
    ? `Passages shift without a thread of ${nameOf(maze.threadItem)}.` : "Passages shift without a thread.";
  return isHeldAtPlace(world, here, actor) && exits(world, here).includes(to) ? "Held here until released." : null;
}
function mythicObservation(world, id) {
  const actor = world.actors[id];
  if (ransomOf(world, id)) return "Unarmed on ransom truce.";
  if (vengeanceOf(world, id)) return "Sworn to vengeance.";
  if (isWithdrawn(world, id)) return "Withdrawn from duty.";
  if (isHeldAtPlace(world, actor.place, id)) return "Held here.";
  if (beastLairOf(world, id) === actor.place) return "Stalks its lair.";
  return isContestedTarget(world, id) ? "Contested prize." : null;
}
function invitationTarget(world, selected) {
  if (selected.length !== 2) return null;
  const player = currentActor(world);
  if (!selected.some((id) => places[id] && id !== world.actors[player].place))
    return null;
  return selected.find((id) => people[id] && id !== player) ?? null;
}

export function invitationPartner(world, selected, next) {
  return selected.find((id) => invitationTarget(world, [id, next]));
}

function invitationReason(world, selected) {
  const who = invitationTarget(world, selected);
  if (
    !who ||
    world.actors[who]?.place !== world.actors[currentActor(world)].place
  )
    return null;
  if (controlledByHuman(world, who))
    return `${nameOf(who)} chooses their own route`;
  return staysByRole(world, who) ? staysLabel(nameOf(who)) : null;
}

// Resolve one play for the context row and drag gestures.
export function cardPlay(world, selected) {
  return playFromHand(world, [...new Set(selected)], availableCards(world));
}
export const fateReason = (world, id) => {
  const card = fateCardOf(world, id);
  if (!card) return null;
  const curse = { blind: "blindness", mute: "muteness", mad: "madness" }[card.fate] ?? fateName(card.fate).toLowerCase();
  return card.carried
    ? `${nameOf(card.holder)} holds the ${fateName(card.fate)} Curse.`
    : `${nameOf(card.holder)} is cursed with ${curse}.`;
};
const isWalkingAction = a => a.kind === "move" || (a.kind === "expedition" && ["descend", "backtrack"].includes(a.phase));
function lightDirections(world, actor, steps) {
  const routes = travelLightRoutes(world, actor, steps);
  if (!routes.length) return "";
  function sourceName(id) {
    const source = placeLightSource(world, id);
    if (source) return source.bearing;
    const lampHere = world.items.lamp.lit && world.items.cloth?.holder !== "lamp" && itemPlace(world, "lamp") === id;
    return `the ${lampHere ? "lamp" : "light"} at ${inSentence(id)}`;
  }
  if (routes.every(({ step, lights }) => lights.includes(step)))
    return `You can see ${routes.map(({ step }) => sourceName(step)).join(" and ")}.`;
  return routes.map(({ step, lights }) =>
    `The path through ${inSentence(step)} leads toward ${lights.map(sourceName).join(" or ")}.`,
  ).join(" ");
}
function playFromHand(world, cards, available) {
  // A rite card is a debt the living owe the body; the dead cannot play it.
  const rite = cards.find((id) => riteCardOf(world, id));
  if (rite) return { action: null, hint: riteCardText(world, rite, nameOf) };
  const fated = cards.find((id) => fateCardOf(world, id));
  if (fated) {
    const cut = handActions(world).find(
      (a) => a.kind === "cut" && a.fateCard === fated && (cards.length === 1 || cards.includes(a.item)),
    );
    if (cut && cards.every((id) => id === fated || id === cut.item))
      return { action: cut, hint: cut.text };
    return { action: null, hint: fateReason(world, fated) };
  }
  const own = selectionPlay(world, cards, available);
  const actor = currentActor(world);
  if (own.action) {
    if (cards.length === 1 && isWalkingAction(own.action)) {
      const bearing = lightDirections(world, actor, [own.action.target]);
      if (bearing) return { action: { ...own.action, shown: bearing }, hint: bearing };
    }
    return own;
  }
  if (
    cards.length < 2 ||
    cards.length > 3 ||
    invitationTarget(world, cards)
  )
    return own;
  if (cards.some((id) => !available.includes(id))) return own;
  const player = currentActor(world);
  const order = [
    cards.find((id) => people[id] && id !== player),
    cards.find((id) => things[id]),
    cards.find((id) => places[id]),
  ];
  for (const id of order.filter(Boolean)) {
    const alone = selectionPlay(world, [id], available);
    if (order[0] && alone.action?.kind === "wait")
      return selectionPlay(world, [order[0]], available);
    if (alone.action) return alone;
    if (id === order[0]) return alone;
  }
  return own;
}
function selectionPlay(world, selected, available = availableCards(world)) {
  const cards = [...new Set(selected)];
  const result = (found, hint) => {
    const action = shownPlay(world, found);
    return { action, hint: playText(action, world) || hint };
  };
  if (!cards.length || cards.some((id) => !available.includes(id)))
    return result(null, "Choose a card from this hand.");
  if (cards.length > 3) return result(null, "Choose one card or a pair.");
  const actions = handActions(world);
  const player = currentActor(world);
  // A meal is eaten from its own card and shared with the room.
  if (cards.length === 3) return result(null, "Choose one card or a pair.");
  const here = world.actors[player].place;
  const wait = actions.find((a) => a.kind === "wait" && !a.sleep && !a.guards);
  const find = (kind, item, target) =>
    actions.find(
      (a) =>
        a.kind === kind &&
        (item === undefined || a.item === item) &&
        (target === undefined || a.target === target),
    );
  const request = (item, owner) =>
    actions.find((a) => (a.kind === "ask" || a.kind === "threaten") &&
      a.item === item && a.cards.includes(item) && (!owner || a.target === owner));
  const use = (id) =>
    id === RADIO_ITEM ? find("radio", id) : undefined;
  if (cards.length === 1) {
    const id = cards[0];
    // A local fixture takes the place of a plain Wait.
    if (places[id])
      return result(
        id === here
          ? fixtureOn(id, actions) || find("expedition", null, id) || wait
          : find("move", null, id) ||
              find("course", null, id) ||
              find("expedition", null, id) ||
              actions.find((a) => a.kind === "accept" && a.curse && a.box === id),
        sealedReason(world, id) ||
          (id === here ? "Nothing to do here now." : `No way to ${nameOf(id)} from here.`),
      );
    if (id === currentActor(world))
      return result(actions.find((a) => a.kind === "accept" && a.label === "Collect" && a.tarot !== undefined) || find("guard") || wait);
    if (people[id])
      return result(
        actions.find((a) => a.ritual === "polynices" && a.kind === "accept" && a.target === id) ||
          find("bury", null, id) ||
          find("intercept", null, id) ||
          find("attack", null, id),
        sealedReason(world, id) ||
          (world.actors[id]?.place === here ? lookLine(world, currentActor(world), id, nameOf(id)) : `${nameOf(id)} is not here.`),
      );
    if (sealedReason(world, id)) return result(null, sealedReason(world, id));
    const holder = world.items[id].holder;
    if (
      people[rootHolder(world, id)] &&
      rootHolder(world, id) !== currentActor(world)
    )
      return result(
        request(id),
        things[holder]
          ? `Play ${nameOf(holder)} to ask for the covered pair.`
          : `Make room to ask for ${theName(id)}.`,
      );
    if (holder !== currentActor(world)) {
      const guard = rescueGuard(world, player, id);
      if (guard) return result(null, `${nameOf(guard)} guards ${theName(id)}.`);
      return result(
        find("take", id) || find("read", id),
        carryFull(world, id)
          ? TOO_MANY_ITEMS
          : "Pair a carried item with this place to make room.",
      );
    }
    const meal = actions.find(
      (a) => a.kind === "eat" && a.item === id && !a.target,
    );
    if (meal) return result(meal);
    if (consumable(id) && mealConflict(world, player, id))
      return result(null, SUPPER_WAIT);
    return result(
      use(id) || find("cut", id) || find("read", id),
      `${nameOf(currentActor(world))} holds ${theName(id)}.`,
    );
  }
  const item = cards.find((id) => things[id]);
  const location = cards.find((id) => places[id]);
  const avatar = cards.find((id) => people[id]);
  if (
    cards.includes(currentActor(world)) &&
    cards.some((id) => people[id] && id !== currentActor(world))
  ) {
    const other = cards.find((id) => people[id] && id !== currentActor(world));
    const engage = actions.find((a) => a.kind === "expedition" && a.phase === "engage-monster" && a.target === other);
    return engage ? result(engage) : selectionPlay(world, [other], available);
  }
  if (item && avatar === currentActor(world)) return playFromHand(world, [item], available);
  if (cards.includes("cloth")) {
    const beneath = cards.find((id) => id !== "cloth");
    if (things[beneath] && world.items.cloth.holder === beneath)
      return result(find("take", "cloth"), TOO_MANY_ITEMS);
  }
  if (avatar && location)
    return result(
      avatar === currentActor(world)
        ? location === here
          ? (world.actors[player].sleeping && actions.find((a) => a.sleep)) ||
            wait
          : find("move", null, location)
        : location === here
          ? find("expedition", null, avatar)
          : actions.find(
              (a) =>
                a.kind === "accompany" &&
                a.target === avatar &&
                (a.destination === location || a.cards[1] === location),
            ),
      asleepReason(world, cards) ||
        sealedReason(world, location) ||
        "Choose an open path to invite this resident along.",
    );
  // An item lying here pairs with this place to be used where it lies.
  if (item && location)
    return result(
      location === here
        ? actions.find((a) => a.ritual === "polynices" && a.item === item && a.target === here) ||
            find("shrine", item, here) ||
            actions.find((a) => a.kind === "expedition" && a.item === item && a.cards.includes(here)) ||
            find("drop", item, here) ||
            (rootHolder(world, item) !== currentActor(world)
              ? use(item)
              : undefined)
        : find("move", item, location),
      "Carry this item to play it with a location.",
    );
  if (item && avatar)
    return result(
      find("give", item, avatar) || request(item, avatar),
      rootHolder(world, item) === avatar
        ? cardPlay(world, [item]).hint
        : rootHolder(world, item) === currentActor(world)
          ? `${nameOf(avatar)} needs carrying space for that.`
          : `Take ${theName(item)} first.`,
    );
  const fuse = matchingPairAction(actions, "fuse", cards);
  if (fuse) return result(fuse);
  const trade = matchingPairAction(actions, "trade", cards);
  if (trade) return result(trade);
  const heldByOther = cards.find(
    (id) =>
      things[id] &&
      people[rootHolder(world, id)] &&
      rootHolder(world, id) !== currentActor(world),
  );
  if (heldByOther) {
    const give = cards.find(
      (id) => things[id] && world.items[id].holder === currentActor(world),
    );
    const other = rootHolder(world, heldByOther);
    // Trade is offered whenever both sides have room, so only space is missing.
    if (give) return result(null, "Make room for both sides of the exchange.");
    return result(null, `Talk with ${nameOf(other)} to learn their quest.`);
  }
  return result(null, "");
}
// Preview only actions added by the pair, excluding single-card fallbacks.
export function pairVerb(world, selected, id, visible) {
  if (selected.length !== 1 || selected[0] === id) return "";
  const pair = [selected[0], id];
  const actor = currentActor(world);
  if (pair.includes(actor) || !pair.every(visible)) return "";
  const { action } = selectionPlay(world, pair);
  if (!action || (action.target && !pair.includes(action.target) && !visible(action.target)) ||
      priorRefusal(world, actor, action)) return "";
  if (action.kind === "drop")
    return action.label?.split(" ")[0] ?? "Put down";
  if (action.kind === "expedition" && action.cards.length === 2)
    return action.label?.split(" ")[0] ?? "Explore";
  return { give: "Give", trade: "Trade", accompany: "Invite", fuse: "Fuse", shrine: "Offer" }[action.kind] ?? "";
}

// A card tapped beside a raised held thing pairs with it only when the pair
// plays; one taken or travelled to alone puts the held thing aside.
export function settledChoice(world, cards, id) {
  if (cards.length !== 2 || !cards.includes(id)) return cards;
  if (invitationTarget(world, cards)) return cards;
  if (!things[id] && !places[id]) return cards;
  const available = availableCards(world);
  if (selectionPlay(world, cards, available).action) return cards;
  const alone = playFromHand(world, [id], available).action?.kind;
  return alone === "take" || alone === "move" || alone === "course"
    ? [id]
    : cards;
}
// The row shows one play for this selection. The world owns legality.
export function cardActions(world, selected, visible = null) {
  const cards = [...new Set(selected)];
  const available = availableCards(world);
  const primary = playFromHand(world, cards, available);
  if (
    !cards.length ||
    cards.length > 3 ||
    cards.some((id) => !available.includes(id))
  )
    return { actions: [], hint: primary.hint };
  if (visible && cards.length === 1 && things[cards[0]] && !sealedReason(world, cards[0])) {
    const item = cards[0];
    const price = itemPrice(world, currentActor(world), item, handActions(world), visible);
    if (price?.action) return { actions: [price.action], hint: "", price: price.face };
    if (price) {
      const hint = questCaption({ kind: "item", target: price.payment, step: { verb: "trade", for: item } }, false, null, visible);
      return { actions: [], hint, price: price.face };
    }
  }
  const actions = primary.action ? [primary.action] : [];
  let hint = actions.length ? "" : primary.hint;
  if (hint === LAMP_LOCK && visible && cards.length === 1) hint = lampHint(world, currentActor(world), cards[0], visible);
  if (cards.length === 1) {
    const id = cards[0];
    if (id === currentActor(world)) {
      hint = "Select another card to make a pair.";
    } else if (people[id]) {
      const offers = handActions(world).filter((a) => a.target === id);
      const offered = (kind) => offers.some((a) => a.kind === kind && a.cards.length);
      // Each hint names only a play the rules offer for this person now.
      hint = offered("ask")
        ? "Select a carried item to ask for it."
        : offered("accompany")
          ? `Pair with a place to invite ${nameOf(id)} along.`
          : "";
    }
  }
  return { actions, hint };
}

function shownPlay(world, action) {
  const output = placeCraftOutput(world, action);
  if (output === "willows-paddle") return {
    ...action,
    label: "Lay",
    shown: `${nameOf(action.actor)} lowers the Rope over the Crumbling Bank.`,
  };
  if (output) return {
    ...action,
    label: "Press",
    shown: `${nameOf(action.actor)} presses ${nameOf(action.item)} at ${nameOf(action.target)}.`,
  };
  if (
    action?.kind === "wait" &&
    !action.guards &&
    world.actors[action.actor]?.sleeping
  )
    return {
      ...action,
      label: action.sleep ? "Sleep on" : "Wake",
      shown: action.sleep
        ? `${nameOf(action.actor)} sleeps on.`
        : `Wake ${nameOf(action.actor)}`,
    };
  return action;
}

// The combat verbs read Strike and Guard at the table. The rules keep their
// own kinds (attack, guard) and journal text, so only the words change here.
function sailing(action, world) {
  return action?.kind === "wait" && !action.label && !action.sleep && !action.guards && !action.waitingForShip &&
    world?.transports?.[world.actors[action.actor]?.place]?.phase === "sea";
}

export function playText(action, world = null) {
  const who = nameOf(action?.actor),
    other = inSentence(action?.target);
  if (sailing(action, world)) return `${who} sails on.`;
  if (action?.kind === "attack") return action.label === "Pierce" ? action.text : `${who} strikes ${other}.`;
  if (action?.kind === "guard") return `${who} stands guard.`;
  if (action?.kind === "intercept") return `${who} guards ${other}.`;
  return [action?.item, action?.target, action?.receive].reduce(
    (text, id) => text?.replaceAll(` ${nameOf(id)}`, ` ${inSentence(id)}`),
    action?.shown || action?.text,
  );
}

export function playLabel(action, world = null) {
  if (action?.waitingForShip && action.label === "Wait") return "Wait for ship";
  // A fixture, a quest or tarot card, or a rest names its own play.
  if (action?.label) return action.label;
  if (sailing(action, world)) return "Sail on";
  if (action?.kind === "move" && !action.item && world?.actors) {
    if (transportPlace(action.target)) return "Board";
    if (transportPlace(world.actors[action.actor]?.place)) return "Go ashore";
  }
  if (action?.kind === "trade")
    return `Trade ${inSentence(action.item)} for ${inSentence(action.receive)}`;
  if (action?.kind === "threaten")
    return `Threaten ${inSentence(action.target)}${action.item ? ` for ${inSentence(action.item)}` : ""}`;
  if (action?.kind === "give") return `Give to ${inSentence(action.target)}`;
  if (action?.kind === "eat")
    return `${consumable(action.item) === "drink" ? "Drink" : "Eat"}${action.target ? ` with ${inSentence(action.target)}` : ""}`;
  if (action?.kind === "ask")
    return `Ask ${inSentence(action.target)} for ${inSentence(action.item)}`;
  if (action?.kind === "accompany")
    return `Invite ${inSentence(action.target)} along`;
  if (action?.kind === "drop" && !action.item) return "Discard";
  if (action?.kind === "focus") return "Choose quest";
  if (action?.kind === "bury" && action.rite) return { anoint: "Anoint", shroud: "Shroud" }[action.rite] ?? "Bury";
  if (action?.kind === "move" && action.item)
    return `Carry to ${inSentence(action.target)}`;
  return {
    accept: "Accept",
    guard: "Guard",
    intercept: "Guard",
    attack: "Strike",
    take: "Take",
    drop: "Put down",
    light: "Light",
    snuff: "Put out",
    ring: "Ring",
    bury: "Bury",
    cut: "Cut",
    fuse: "Fuse",
    shrine: "Offer",
    expedition: "Explore",
    cover: "Cover",
    move: "Travel",
    talk: "Talk",
    wait: "Wait",
  }[action?.kind];
}

// An awake player can sleep by choosing the same Wait again. A quest's
// rest shortcut continues to offer Sleep on while its owner is asleep.
export function restPlays(world, actions, again, cards = []) {
  const asleep = Boolean(world.actors[currentActor(world)].sleeping);
  const sleep =
    (asleep ? !cards.length : again) &&
    actions.some(plainWait) &&
    handActions(world).find((a) => a.sleep);
  return actions.flatMap((a) => {
    if (!sleep || !plainWait(a)) return [shownPlay(world, a)];
    return [shownPlay(world, sleep)];
  });
}

export function cardObservation(world, id) {
  if (fateCardOf(world, id)) return fateReason(world, id);
  if (riteCardOf(world, id)) return riteCardText(world, id, nameOf);
  const item = world.items[id];
  if (item) {
    const observations = [];
    if (id === RADIO_ITEM)
      observations.push(item.radioOn === true ? "Radio on" : "Radio off");
    if (typeof item.lit === "boolean")
      observations.push(
        id === "lamp" && item.fuelRooms !== undefined
          ? lampRoomFlame(item)
          : item.lit
            ? "Lit"
            : "Unlit",
      );
    const cover = Object.keys(world.items).find(
      (other) => world.items[other].holder === id,
    );
    if (cover) observations.push(`Covered by ${nameOf(cover)}`);
    if (isContestedTarget(world, id)) observations.push("Contested prize");
    observations.push(
      things[item.holder]
        ? `On ${nameOf(item.holder)}`
        : people[rootHolder(world, id)]
          ? `Carried by ${nameOf(rootHolder(world, id))}`
          : "Resting here",
    );
    return observations.join(". ") + ".";
  }
  if (world.actors[id])
    return (world.mythic && mythicObservation(world, id)) || (world.actors[id].awake === false || world.actors[id].sleeping
      ? "Asleep."
      : "Here.");
  return id === world.actors[currentActor(world)].place
    ? "Here."
    : "A way onward.";
}
