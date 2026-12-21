import { followQuests, sideQuest } from "./hand-dock.mjs";
import { riteCardOf } from "./rules.mjs";
import { lampCharge } from "./lamp-charge.mjs";
import {
  createQuestEntries,
  entryDelays,
  questEntryKey,
  questFaceKey,
  riseIn,
} from "./card-entry.mjs";
import { EXIT_MS, cardOf, dropCards, ghostsOver } from "./card-exit.mjs";
import { fadeGhost } from "./card-ghost.mjs";
import { setCardLabel } from "./card-label.mjs";
import { levelUpCard, transformPortrait } from "./card-level-up.mjs";
import { finishCardReveal, tellCard } from "./card-reveal.mjs";
import { SWAP_REDUCED_MS, nearestFirst, swapTiming } from "./card-swap.mjs";
import { TRAVEL_EASE, TRAVEL_MS, tuckFrames } from "./card-travel.mjs";
import {
  LAMP_LOCK, RAISE_LAMP, offerLamp,
  availableCards,
  cardObservation,
  cardActions,
  gateBoxLabel,
  pairVerb,
  sealedReason,
  playLabel,
} from "./cards.mjs";
import { playCardLift, playPairSnap } from "./card-sfx.mjs";
import { sceneLightPhase } from "./daylight.mjs";
import { packTapKind } from "./hand-state.mjs";
import { imageUrl } from "./images.mjs";
import { LISTENER_CARD } from "./listener-offer-view.mjs";
import {
  LOCKED_BACK,
  TAROT_BACK,
  TAROT_LOCKED_BACK,
  lockCaption,
} from "./locked-box.mjs";
import { shadeAppearance, showShade } from "./player-fate-art.mjs";
import { tableHolder, tableType } from "./mystery-view.mjs";
import {
  isTarotKey,
  questCaption,
  questHeading,
  questId,
  questLabel as questCardLabel,
  questNear,
  questTier,
  questVerb,
  revealedMinor,
  spreadLocks,
  tarotBack,
} from "./quest-card.mjs";
import {
  questFan,
  syncTableFold,
  tableOwner,
} from "./quest-hand.mjs";
import {
  questCardView,
  questSceneView,
  questScreen,
} from "./quest-screen.mjs";
import { crossedPortraitTier } from "./rarity-portraits.mjs";
import {
  blankLevel,
  cardLevel,
  levelTier,
  romanLevel,
  shownLevel,
} from "./rarity.mjs";
import {
  currentActor,
  LAMP_ROOM_LIMIT,
  curseOffer,
  corpseAt,
  fateCardOf,
  landedFateCard,
  heldItem,
  itemCopies,
  legalActions,
  locationWeather,
  people,
  places,
  restPlace,
} from "./rules.mjs";
import {
  locationOverlay,
  locationVariant,
  portrait,
  packBack, packShape, wayCarving,
  stageOf,
  travelCard,
} from "./scene.mjs";
import { revealedCover } from "./stage-reveal.mjs";
import { renderWeather } from "./weather-view.mjs";

export const CARD_BACK = "./assets/card-back.webp";
const UNKNOWN_SIGHT = { path: "Unknown path", person: "Unknown person", item: "Unknown item" };
const levelLabel = quest => `Level ${romanLevel(quest.level)}`;
const cardBackImage = (src = CARD_BACK) => `url("${imageUrl(src, "card")}")`;

export function handCardBack(world, id) {
  const lock = sealedReason(world, id);
  if (lock === LAMP_LOCK) return LOCKED_BACK;
  return lock ? (wayCarving(world, id) ?? LOCKED_BACK) : packBack(id, CARD_BACK);
}

export function stackEdges(frame, count, back = CARD_BACK, locked = false) {
  const quest = frame.dataset.want && !frame.dataset.pack;
  const depth = (quest && Number(frame.dataset.depth ?? frame.dataset.layers)) || Math.min(count, 3);
  const edges = frame.querySelectorAll(":scope > .place-edge");
  const image = depth && cardBackImage(quest ? TAROT_BACK : back);
  const outer = locked ? cardBackImage(LOCKED_BACK) : image;
  if (edges.length === depth && (!depth || edges[depth - 1].style.getPropertyValue("--card-back") === outer)) return;
  for (const edge of edges) edge.remove();
  if (quest) frame.style.setProperty("--quest-depth", String(depth));
  for (let i = depth; i > 0; i--) {
    const edge = document.createElement("span");
    edge.className = "place-edge";
    edge.style.setProperty("--i", String(quest ? depth + 1 - i : i));
    edge.style.setProperty("--card-back", i === depth ? outer : image);
    if (locked && i === depth) edge.classList.add("locked-edge");
    if (i === 1 && frame.dataset.levelBase) {
      edge.classList.add("level-base");
      edge.textContent = frame.dataset.levelBase;
      edge.setAttribute("aria-hidden", "true");
    }
    frame.prepend(edge);
  }
}

export function createHandCards({
  hand,
  reducedMotion,
  node,
  frameFigure,
  elysiumPortrait,
  sleepView,
  expandedHolders,
  fresh,
  shownLevels,
  tarotLocks,
  pack,
  reveal,
  getWorld,
  getSelected,
  setSelected,
  getQuestOpen,
  setQuestOpen,
  getQuestFresh,
  setQuestFresh,
  setRestedChoice,
  setRowCollapsed,
  setRoomFan,
  setAvatarFan,
  getShownPhase,
  getReviewing,
  getFeaturedRoomItem,
  getListenerCardHeld,
  setSwapFrom,
  cardIsCovered,
  cardIsClosed,
  cardArt,
  placeArt,
  cardBack,
  displayName,
  knownName,
  sightKind = () => null,
  sightText = (text) => text,
  placeHere,
  pipPrelude,
  selectionBlocked,
  asleepWorld,
  handCard,
  isStackedLock,
  isResidentOffer,
  visibleQuests,
  foldQuest,
  revealHandCard,
  tableQuest,
  questEntry,
  entryIdOf,
  avatarStack,
  syncHandStack,
  packTell,
  packTucked,
  applyPackFrame,
  meetingCard,
  openPack,
  skipPack,
  turnCard,
  choose,
  dropQueuedPlay,
  returnToLive,
  dreamReady,
  commitAction,
  render,
}) {
  const questsInView = createQuestEntries();
  let unheardRequest = null, heardRequest = null;
  // Quests turned face up at least once: only these show their parts' tier
  // while folded.
  const revealedQuests = new Set();

  const unknownSight = (id) => UNKNOWN_SIGHT[sightKind(id)];
  const sightName = (id, fallback) => unknownSight(id) ?? knownName(id, fallback);
  const inventoryText = (ids) => ids.map((id) =>
    unknownSight(id) ?? (cardIsClosed(id) ? "covered" : displayName(id))).join(", ");
  const inventoryObservation = (id, held) => held.length
    ? ` ${places[id] ? "Contains" : "Carries"} ${inventoryText(held)}. Select to show these cards.`
    : "";
  function sightObservation(world, id) {
    if (unknownSight(id)) return "";
    const fate = fateCardOf(world, id);
    if (fate && unknownSight(fate.holder))
      return fate.carried ? "Someone carries this Fate card." : "This curse afflicts someone here.";
    const item = world.items[id];
    if (item && (unknownSight(item.holder) || Object.keys(world.items).some(
      (other) => world.items[other].holder === id && unknownSight(other),
    ))) return "You can feel it in your hand.";
    return elysiumPortrait.text(cardObservation(world, id));
  }

  const inventoryCards = (world, holder) =>
    availableCards(world).filter((id) => tableHolder(world, id) === holder && !landedFateCard(world, id));

  function holderCardHidden(holder, raised, landed) {
    if (landed) return cardIsClosed(holder);
    return !expandedHolders.has(holder) && (Boolean(places[holder]) || !raised);
  }

  const actionLabel = (world, selected) => {
    const { actions, hint, price } = cardActions(world, selected, known);
    return price && !actions.length ? hint : playLabel(actions[0], world);
  };
  const pairVisible = id => !unknownSight(id) && !cardIsClosed(id) && !packTucked(id);
  function syncPair(frame, button, id) {
    const verb = !frame.hidden && !getQuestOpen() && !pack.has(id) &&
      pairVerb(getWorld(), getSelected(), id, pairVisible);
    if (verb) {
      button.dataset.pair = verb;
      button.querySelector(".sr-only").textContent += ` Pair to preview ${verb}.`;
    } else delete button.dataset.pair;
  }

  function updateCardSelection(frame, questBefore) {
    if (frame.dataset.want) {
      const button = frame.querySelector(".card");
      const picked = getQuestOpen() === frame.dataset.questId;
      frame.dataset.raised = button.dataset.picked = String(picked);
      if (button.hasAttribute("aria-pressed"))
        button.setAttribute("aria-pressed", String(picked));
      const entry = questEntry(frame.dataset.questId);
      if (entry) describeQuest(button, entry.quest);
      syncHandStack(frame, frame.dataset.questId);
      applyPackFrame(frame, frame.dataset.questId);
      return;
    }
    const fold = frame.querySelector(":scope > .quest-fold");
    const button = frame.querySelector(".card"),
      id = button.dataset.card;
    if (fold) {
      const returning = fold.hidden;
      syncQuestFold(fold);
      describeFold(button, fold);
      if (returning && !fold.hidden && !reducedMotion.matches) {
        // The small card and the fold share a top-right pivot, even mid-turn.
        const { pose, width } = questBefore.get(id) ?? {};
        const shift = width ? `${width}px` : "100%";
        const transform = `translateX(calc(-${shift} - var(--quest-gap))) ${pose && pose !== "none" ? pose : ""}`;
        fold.animate([{ transform, offset: 0 }, {}], { duration: 170, easing: "ease-out" });
      }
    }
    const world = getWorld();
    const selected = getSelected();
    const raised =
        selected.includes(id) || Boolean(places[id] && expandedHolders.has(id)),
      label = raised ? actionLabel(world, selected) : "",
      held = people[id] || places[id] ? inventoryCards(world, id) : [];
    frame.dataset.raised = String(raised);
    button.setAttribute("aria-pressed", String(raised));
    button.dataset.selected = String(selected.includes(id));
    button.classList.toggle("new", !unknownSight(id) && !cardIsClosed(id) && fresh.has(id));
    if (frame.dataset.holder)
      frame.hidden = holderCardHidden(frame.dataset.holder, raised, landedFateCard(world, id));
    if (held.length) {
      frame.dataset.expanded = String(expandedHolders.has(id));
      button.setAttribute("aria-expanded", String(expandedHolders.has(id)));
    }
    syncHandStack(frame, id);
    applyPackFrame(frame, id);
    if (!cardIsClosed(id)) button.querySelector(".sr-only").textContent =
      sightText(sightObservation(world, id) + (label ? ` ${label}.` : "") + inventoryObservation(id, held));
    syncPair(frame, button, id);
  }

  // The lid that lifts is the one the card lay under (card-reveal.mjs).
  function openingLid(button, lid) {
    const back = lid && button.querySelector(".card-back");
    if (back && !button.dataset.sight) back.src = lid;
    return button;
  }

  function departHand() {
    if (document.body.dataset.handAway) return;
    const world = getWorld();
    const row = [...hand.children],
      staying = new Set(availableCards(world)),
      leaving = row.filter(
        (frame) =>
          !frame.hidden &&
          frame.querySelector(".card[data-card]") &&
          !staying.has(cardOf(frame)),
      ),
      { exits } = swapTiming(leaving.length);
    setSwapFrom({
      at: performance.now(),
      left: leaving.length,
      fallen: leaving.length ? exits.at(-1) + EXIT_MS : 0,
    });
    dropCards(
      nearestFirst(leaving, row, currentActor(world)),
      handExits(),
      exits,
    );
    for (const frame of leaving) {
      frame.dataset.gone = "true";
      frame.style.visibility = "hidden";
    }
  }

  function motionKey(frame) {
    const card = frame.querySelector(".card");
    if (card.dataset.card || !frame.dataset.questId) return card.dataset.card;
    const kind =
      card.dataset.want === "arcanum"
        ? "tarot"
        : frame.dataset.questId.split(":")[0];
    return `${kind}:${card.dataset.questEntry}`;
  }

  // Deals the shown hand afresh, 70 ms apart; reduced motion fades it in.
  function dealHand() {
    const row = [...hand.children].filter((f) => !f.hidden && !sideQuest(f));
    if (reducedMotion.matches)
      hand.animate({ opacity: [0, 1] }, { duration: SWAP_REDUCED_MS });
    else
      entryDelays(row.length).forEach((delay, i) => riseIn(row[i], { delay }));
    followQuests(hand);
  }

  function handExits() {
    let layer = hand.parentElement.querySelector(":scope > .card-exits");
    if (!layer) {
      layer = node("div", undefined, "card-exits");
      layer.setAttribute("aria-hidden", "true");
      hand.after(layer);
    }
    return layer;
  }

  // A quest newly dealt lies face down until it is seen, then turns a beat
  // later. Once turned it stays face up while it stays in the hand, folded or
  // shown. A tap still plays it at once.
  function showQuests(opening) {
    const offer = hand.querySelector('.want-frame:not([hidden]) > .want-card[data-quest-id^="offer:"]');
    const id = offer?.dataset.questId;
    const heard = offer?.dataset.unrevealed === "false" && !opening && !getReviewing();
    const flip = heard && id === unheardRequest;
    unheardRequest = offer?.dataset.questEntry.startsWith("locked:") ? id : null;
    if (flip) heardRequest = { id, turn: getWorld().turn };
    if (!heard || heardRequest?.id !== id || heardRequest.turn !== getWorld().turn || getQuestOpen())
      heardRequest = null;
    if (heardRequest) offer.parentElement.dataset.raised = "true";
    if (flip) void turnCard(offer);
    const card = hand.querySelector(
      `.want-frame[data-quest-id="${questId()}"] > .want-card`,
    );
    if (!card) {
      questsInView.show(null);
      return;
    }
    const key = card.dataset.questFace,
      seen = !card.closest(".want-frame").hidden;
    // Folding leaves progress visible while targets keep their discovery rules.
    if (questEntry(card.dataset.questId)?.quest?.seals !== undefined) questsInView.seen(key);
    if (card.dataset.face === "down") {
      questsInView.show(key, seen);
      questsInView.turned(key);
    }
    questsInView.show(key, seen, { opening });
    const down = questsInView.down(key);
    setQuestClosed(card, down);
    if (!down && seen) revealedQuests.add(key);
  }

  function setQuestClosed(card, closed) {
    card.dataset.unrevealed = String(closed || card.dataset.face === "down");
    card.dataset.locked = "false";
    const entry = questEntry(card.dataset.questId);
    if (entry) {
      describeQuest(card, entry.quest);
      card.dataset.near = String(!closed && questNear(getWorld(), entry.quest));
      card.setAttribute(
        "aria-label",
        closed
          ? "Face-down quest"
          : questLabel(entry.quest, card.dataset.near === "true"),
      );
    }
  }

  function describeQuest(card, quest) {
    const minor = card.dataset.unrevealed === "false" && revealedMinor(quest, known);
    const { next, under } = avatarStack(card.dataset.questId) ?? {};
    if (next && quest.offer) card.dataset.remaining = String(under);
    else delete card.dataset.remaining;
    const more = next && `${under} more ${under === 1 ? "card" : "cards"}. Tap again to see the next card in this stack.`;
    const description = [minor?.title, more].filter(Boolean).join(". ");
    if (description) card.setAttribute("aria-description", description);
    else card.removeAttribute("aria-description");
  }

  function turnQuest(key) {
    const card = [
      ...hand.querySelectorAll(".want-frame:not([hidden]) > .want-card"),
    ].find((el) => el.dataset.questFace === key);
    // Folded away before its turn, it turns when it is next seen.
    if (!card) return questsInView.unseen(key);
    if (!questsInView.turned(key)) return;
    revealedQuests.add(key);
    setQuestClosed(card, false);
    void turnCard(card);
  }

  function tuckQuest(frame, from) {
    frame.hidden = false;
    const [ghost] = ghostsOver([frame], handExits());
    frame.hidden = true;
    const holder =
        hand.querySelector(`[data-card="${frame.dataset.holder}"]`) ?? ghost,
      { start, end } = tuckFrames(
        from,
        holder.getBoundingClientRect(),
        ghost.getBoundingClientRect(),
      );
    ghost.style.translate = start;
    fadeGhost(ghost, end, TRAVEL_MS, 0, TRAVEL_EASE);
  }

  function painting(source, avatar, world, id) {
    const graphic = node("span", undefined, "art");
    const img = node("img");
    img.decoding = "async";
    img.fetchPriority = "low";
    img.src = imageUrl(source, "card");
    img.alt = "";
    img.draggable = false;
    if (avatar) {
      if (world) showShade(img, world, id);
      frameFigure(img);
    }
    graphic.append(img);
    return { graphic, img };
  }
  function itemState(el, id, item) {
    if (typeof item.lit === "boolean") el.dataset.lit = String(item.lit);
    if (id === "lamp" && Number.isInteger(item.fuelRooms)) el.append(lampCharge(node, item.fuelRooms));
  }
  function finishFace(el, graphic, title, id, level, observation) {
    el.append(graphic, setCardLabel(node("span", undefined, "name"), title));
    if (observation) el.append(observation);
    if (level != null) {
      const numeral = node("span", shownLevel(id, level), "card-level");
      numeral.setAttribute("aria-hidden", "true");
      el.append(numeral);
    }
  }
  function profileCard(face) {
    const { id, name, trust, level } = face;
    const el = node("div", undefined, trust ? "card avatar" : "card item");
    el.setAttribute("role", "img");
    el.setAttribute("aria-label", name);
    if (!id) {
      el.dataset.unrevealed = "true";
      const back = node("img", undefined, "card-back");
      back.src = imageUrl(CARD_BACK, "card");
      back.alt = "";
      el.append(back);
      return el;
    }
    const { graphic, img } = painting(trust ? portrait(id) : cardArt(id), Boolean(trust));
    img.onerror = () => img.remove();
    finishFace(el, graphic, name, id, level);
    if (trust) {
      const marks = node("span", undefined, "minor-title");
      marks.dataset.suit = "scarf";
      marks.style.setProperty("--trust", trust);
      el.setAttribute("aria-description", `Trust ${trust}`);
      el.append(marks);
    } else {
      const tier = levelTier(level);
      el.dataset.tier = tier.id;
      el.style.setProperty("--tier-color", tier.color);
      if (face.held) el.dataset.held = "true";
      const state = [face.held && "Held", tier.label, `level ${level}`];
      if (typeof face.lit === "boolean") state.push(face.lit ? "Lit" : "Unlit");
      if (id === "lamp" && Number.isInteger(face.fuelRooms))
        state.push(`Fuel ${face.fuelRooms} of ${LAMP_ROOM_LIMIT}`);
      el.setAttribute("aria-description", state.filter(Boolean).join(", "));
      itemState(el, id, face);
    }
    return el;
  }

  function card(id) {
    const world = getWorld();
    const selected = getSelected();
    const sight = sightKind(id), unknown = UNKNOWN_SIGHT[sight];
    const type = tableType(world, id),
      crossingFace =
        type === "location" && !sight ? travelCard(world, id, cardIsCovered) : null,
      name = unknown ?? crossingFace?.name ?? displayName(id),
      clue = lockCaption(world, id, known),
      locked = clue !== null,
      curse = locked ? curseOffer(world, currentActor(world), id) : null,
      gateLabel = locked && gateBoxLabel(world, id),
      hidden = cardIsCovered(id) || (locked && !curse);
    const raised =
      selected.includes(id) || Boolean(places[id] && expandedHolders.has(id));
    const el = node(
      "button",
      undefined,
      sight ? "card" : `card ${type}${fateCardOf(world, id) || curse ? " fate-card" : ""}`,
    );
    const rite = riteCardOf(world, id);
    if (rite && !sight) Object.assign(el.dataset, { rite: rite.rite, riteDone: String(rite.done) });
    const level = hidden || sight ? 1 : cardLevel(world, id),
      tier = levelTier(level),
      levelWords = blankLevel(id, level) ? "" : `, level ${level}`;
    if (sight) el.dataset.sight = sight;
    else {
      el.dataset.level = String(level);
      el.dataset.tier = tier.id;
      const tell = packTell(id);
      if (tell) tellCard(el, tell);
      el.style.setProperty("--tier-color", tier.color);
    }
    el.dataset.selected = String(selected.includes(id));
    el.type = "button";
    el.classList.toggle("new", !hidden && !sight && fresh.has(id));
    el.dataset.card = id;
    if (type === "avatar" && !sight)
      el.dataset.sleeping = String(
        (Boolean(world.actors[id]?.sleeping) && shadeAppearance(world, id) !== "painted") || corpseAt(world, id, placeHere()),
      );
    el.disabled = selectionBlocked();
    el.setAttribute("aria-pressed", String(raised));
    el.setAttribute(
      "aria-label",
      sight ? name : `${name}, ${type}, ${tier.label}${levelWords}`,
    );
    el.setAttribute("aria-describedby", `card-detail-${id}`);
    const { graphic, img } = painting(
      sight ? CARD_BACK
        : curse ? `./assets/fates/${curse.fate || "death"}.webp`
        : locked ? LOCKED_BACK
        : type === "item" || type === "grave" ? cardArt(id)
        : type === "avatar" ? tablePortrait(id)
        : placeArt(id),
      type === "avatar" && !sight, world, id,
    );
    if (type === "location" && !sight) {
      const focus = stageOf(world, id).focus;
      if (!locked && focus)
        img.style.objectPosition = `${focus.x ?? 50}% ${focus.y ?? 50}%`;
      graphic.dataset.timeOfDay = sceneLightPhase(id, world.turn);
      renderWeather(graphic, locationWeather(world, id));
      if (restPlace(world, currentActor(world), id)) el.dataset.sanctuary = "true";
      el.dataset.locationVariant = locationVariant(world, id);
      const src = locationOverlay(world, id);
      if (src) {
        const overlay = node("img", undefined, "location-overlay");
        overlay.src = imageUrl(src, "card");
        overlay.alt = "";
        graphic.append(overlay);
      }
    }
    if (type === "item" && !sight && !locked && world.items[id]) {
      const item = world.items[id];
      // Observable physical states, and the Lamp's charges as three moons.
      itemState(el, id, item);
      const covering = Object.keys(world.items).find(
        (other) => world.items[other].holder === id,
      );
      if (covering) el.dataset.covered = "true";
      if (!unknownSight(covering) && revealedCover(covering, cardIsClosed)) {
        const cloth = node("img", undefined, "object-cover");
        cloth.decoding = "async";
        cloth.src = imageUrl(cardArt(covering), "card");
        cloth.alt = "";
        graphic.append(cloth);
      }
    }
    const label = raised ? sightText(actionLabel(world, selected)) : "";
    const observation = node(
      "span",
      sightObservation(world, id),
      "sr-only",
    );
    observation.id = `card-detail-${id}`;
    if (raised && label) observation.textContent += ` ${label}.`;
    if (hidden) observation.textContent = "";
    const lampLock = clue === LAMP_LOCK || clue === RAISE_LAMP;
    const title = sight ? name : curse || lampLock ? clue : locked ? "Locked" : hidden ? "" : name;
    finishFace(el, graphic, title, id, type !== "location" && !sight ? level : null, observation);
    el.addEventListener("click", () => {
      choose(id);
      (getSelected().length > 1 ? playPairSnap : playCardLift)();
    });
    const frame = node("div", undefined, "card-frame");
    const shape = packShape(id);
    if (shape && !sight) Object.assign(frame.dataset, { shape }), frame.style.setProperty("--card-shape", shape);
    frame.dataset.raised = String(raised);
    frame.append(el);
    if (id === currentActor(world) && !sight && !hidden && offerLamp(world, pairVisible)) {
      const raise = node("button", RAISE_LAMP, "raise-lamp");
      raise.type = "button";
      raise.disabled = selectionBlocked();
      raise.setAttribute("aria-description", "Light the way without spending a turn.");
      raise.onclick = () => {
        if (!raise.isConnected || selectionBlocked() || !offerLamp(getWorld(), pairVisible)) return;
        setSelected([]);
        expandedHolders.add(currentActor(getWorld()));
        choose("lamp");
      };
      frame.append(raise);
    }
    const holder = tableHolder(world, id), landed = landedFateCard(world, id);
    if (people[holder] || places[holder]) {
      frame.dataset.holder = holder;
      frame.hidden = holderCardHidden(holder, raised, landed);
      if (!sight) el.setAttribute(
        "aria-label",
        `${name}, ${landed ? "afflicts" : places[holder] ? "at" : "carried by"} ${sightName(holder, "someone")}, ${tier.label}${levelWords}`,
      );
    }
    if (!locked && (people[id] || places[id])) {
      const held = inventoryCards(world, id);
      if (held.length && !hidden) {
        frame.dataset.inventory = String(held.length);
        frame.dataset.expanded = String(expandedHolders.has(id));
        el.setAttribute("aria-expanded", String(expandedHolders.has(id)));
        observation.textContent += inventoryObservation(id, held);
        const chosen = people[id] ? heldItem(world, id) : null;
        const item =
          id === placeHere()
            ? (getFeaturedRoomItem() ??
              held.find((itemId) => !isStackedLock(itemId) && !packTucked(itemId)))
            : (chosen && held.includes(chosen) && !packTucked(chosen)
                ? chosen
                : (held.find((itemId) => !packTucked(itemId)) ?? held[0]));
        if (item) {
          const preview = node("img", undefined, "held-preview");
          preview.decoding = "async";
          preview.src = imageUrl(
            unknownSight(item) ? CARD_BACK : cardIsClosed(item) ? cardBack(item) : cardArt(item),
            "card",
          );
          preview.alt = "";
          preview.draggable = false;
          frame.prepend(preview);
        }
      }
    }
    if (!hidden && foldQuest()?.actor === id) frame.prepend(questFold());
    else if (
      !hidden &&
      !pipPrelude() &&
      tableQuest(id)
    )
      frame.prepend(questFold(id));
    const fold = frame.querySelector(".quest-fold");
    if (fold) describeFold(el, fold);
    el.dataset.locked = String(locked && !curse);
    if (gateLabel && !sight) el.dataset.gateLock = "true";
    if (lampLock) el.dataset.lampLock = "true";
    el.dataset.unrevealed = String(cardIsCovered(id) && !locked);
    const back = node("img", undefined, "card-back");
    back.src = imageUrl(sight ? CARD_BACK : cardBack(id), "card");
    back.alt = "";
    back.draggable = false;
    el.append(back);
    if (sight && locked) {
      el.setAttribute("aria-label", lampLock ? `${name}. ${clue}.` : `${name}. Locked.`);
      el.removeAttribute("aria-describedby");
    } else if (sight) {
      el.setAttribute("aria-label", name);
    } else if (curse) {
      el.setAttribute("aria-label", clue);
      el.removeAttribute("aria-describedby");
    } else if (hidden) {
      el.setAttribute(
        "aria-label",
        gateLabel ||
          (lampLock ? clue : locked ? "Locked box" : "Closed box. Select to inspect."),
      );
      el.removeAttribute("aria-describedby");
    }
    syncHandStack(frame, id);
    applyPackFrame(frame, id);
    syncPair(frame, el, id);
    return frame;
  }

  // The quest card: a small screen showing the player doing the quest's verb
  // with its target, with only the verb, the level and the tier colour as
  // words. It glows while the target is near, and plays nothing.
  const questCovered = (quest) =>
    !quest.target || Boolean(unknownSight(quest.target)) ||
    (quest.lit === undefined
      ? !known(quest.target)
      : cardIsClosed(quest.target));
  const known = (id) => itemCopies(id).some((stock) => !unknownSight(stock) && !cardIsClosed(stock));
  function shownQuestCaption(quest, includeLevel = true) {
    const hidden = questCovered(quest);
    const shown = includeLevel ? quest : { ...quest, level: null };
    if (!includeLevel && (quest.pendingTarot || (quest.pendingRest && quest.atGoal)))
      shown.settleFirst = !legalActions(getWorld(), quest.actor).some(action => action.sleep);
    return elysiumPortrait.text(
      sightText(questCaption(shown, hidden, questVerb(getWorld(), quest, hidden), known)),
    );
  }
  const drawnPortrait = (
    id,
    sleeping = getWorld().actors[id]?.sleeping ||
      sleepView.sleeper === id ||
      corpseAt(getWorld(), id, placeHere()),
  ) =>
    (!["shade", "grave"].includes(getWorld().actors[id]?.fate?.state) ||
      corpseAt(getWorld(), id, placeHere())) &&
    shadeAppearance(getWorld(), id) !== "painted" && !cardIsClosed(id) &&
    (elysiumPortrait.source(id, sleeping) ||
      elysiumPortrait.drawings.source(getWorld(), id, Boolean(sleeping)));
  const tablePortrait = (id) =>
    drawnPortrait(id) ||
    portrait(id, null, asleepWorld(getWorld()), !getListenerCardHeld());
  const questArt = {
    profileCard,
    url: (src) => imageUrl(src, "card"),
    portrait: (id) => unknownSight(id) ? CARD_BACK : tablePortrait(id),
    thing: (id) => unknownSight(id) ? CARD_BACK : cardArt(id),
    place: (id) => unknownSight(id) ? CARD_BACK : placeArt(id),
    back: (id) => unknownSight(id) ? CARD_BACK : cardBack(id),
  };
  const questView = (quest) =>
    questSceneView(getWorld(), quest, known, questCovered(quest));
  const questLabel = (quest, near) =>
    sightText(questCardLabel(quest, near, shownQuestCaption(quest, false), known));
  function questFace(quest, verb) {
    const screen = questScreen(questCardView(quest, questView, known), questArt);
    if (quest.instruction || quest.face === "down" || (quest.choice && quest.dream)) return [screen];
    const head = node("span", undefined, "quest-head");
    if (quest.seals !== undefined && !quest.assisting) {
      head.dataset.levelQuest = "true";
      head.append(node("span", quest.phase === "personal" ? verb : questHeading(quest), "quest-verb"));
      return [screen, head];
    }
    head.append(
      setCardLabel(
        node("span", undefined, "quest-verb"),
        questHeading(quest) ?? verb,
      ),
      node(
        "span",
        questHeading(quest) === "Level Up" || (quest.choice && !quest.dream) ? romanLevel(quest.level) : "",
        "quest-level",
      ),
    );
    return [screen, head];
  }
  function questFrame({ id, quest }) {
    const world = getWorld();
    const picked = getQuestOpen() === id,
      covered = isTarotKey(id) && cardIsCovered(id);
    const hidden = questCovered(quest),
      tier = questTier(quest, world, known),
      verb = questVerb(world, quest, hidden),
      near =
        !covered &&
        (quest.ready ||
          quest.turnable ||
          (quest.reading && quest.face === "reward") ||
          (!hidden && questNear(world, quest)));
    const el = node("button", undefined, "card want-card");
    el.type = "button";
    el.disabled = selectionBlocked();
    el.dataset.questId = id;
    el.dataset.want = quest.kind;
    el.dataset.tier = tier.id;
    el.dataset.near = String(near);
    el.style.setProperty("--tier-color", tier.color);
    el.dataset.questKey = quest.key;
    el.dataset.questEntry = quest.unheard ? `locked:${quest.offer}` : `${quest.offer ? "offer:" : ""}${questEntryKey(quest)}`;
    el.dataset.questFace = `${quest.offer ? "offer:" : ""}${questFaceKey(quest)}`;
    if (quest.face) el.dataset.face = quest.face;
    if (quest.holderCard) el.dataset.invitation = "true";
    if (quest.offer && quest.needsTrust) el.dataset.locked = "true";
    if (quest.talk) el.dataset.talk = quest.talk;
    if (quest.talk === "locked") el.dataset.locked = "true";
    el.dataset.unrevealed = String(
      quest.unheard || covered || quest.face === "down" || questsInView.down(questFaceKey(quest)),
    );
    const tell = packTell(id);
    if (tell) tellCard(el, tell);
    el.dataset.picked = String(picked);
    if (id === LISTENER_CARD) el.dataset.ready = String(quest.ready);
    const dreamChoice = quest.choice && quest.dream;
    if (!dreamChoice) el.setAttribute("aria-pressed", String(picked));
    describeQuest(el, quest);
    el.setAttribute(
      "aria-label",
      covered ? "A face-down card" : questLabel(quest, near),
    );
    el.append(
      Object.assign(node("img", undefined, "card-back"), {
        src: imageUrl(tarotBack(quest.instruction || quest.talk === "locked" ? "locked" : quest.face, quest.dream), "card"),
        ...(quest.dream && quest.choice ? { decoding: "sync", fetchPriority: "high" } : {}),
        alt: "",
        draggable: false,
      }),
      ...(quest.talk === "locked" ? [node("span", quest.lock, "name")]
        : quest.offer && quest.needsTrust ? [node("span", "Locked", "name")]
        : covered || quest.layers ? [] : questFace(quest, verb)),
    );
    el.addEventListener("click", () => {
      if (finishCardReveal(id) || selectionBlocked()) return;
      if (dreamChoice) {
        if (!el.isConnected || !dreamReady()) return;
        const currentWorld = getWorld();
        const live = questEntry(id)?.quest;
        if (!live?.dream || !live.choice) return;
        const action = legalActions(currentWorld).find(
          (offer) => offer.kind === "accept" && offer.tarot === live.index && offer.take,
        );
        if (!action) return;
        sleepView.readFrom(el, currentWorld, live.actor);
        if (getReviewing()) returnToLive();
        commitAction(action, currentWorld.revision);
        return;
      }
      const packKind = packTapKind({
        packHas: pack.has(id),
        meeting: meetingCard(id),
        packState: pack.state,
        packTop: Boolean(pack.frameFor(id)?.top),
        packRunning: pack.running,
      });
      if (packKind)
        return packKind === "open_pack"
          ? openPack()
          : packKind === "skip_pack"
            ? skipPack()
            : undefined;
      if (getQuestOpen() === id && getShownPhase() === "choosing") {
        const next = avatarStack(id)?.next;
        if (next && questEntry(next)) return openQuest(next);
        setQuestOpen(false);
        render();
      } else openQuest(id);
    });
    const frame = node("div", undefined, "card-frame want-frame");
    frame.dataset.want = quest.kind;
    if (sideQuest(frame)) frame.addEventListener("click", event => {
      if (event.target.classList.contains("place-edge")) el.click();
    });
    const { layers, depth, seals } = questFan(quest);
    if (quest.phase) frame.dataset.phase = quest.phase;
    if (seals) frame.dataset.seals = seals;
    if (depth) {
      if (layers) frame.dataset.layers = String(layers);
      frame.dataset.depth = String(depth);
      frame.dataset.levelBase = levelLabel(quest);
      if (quest.layers) frame.dataset.request = "true";
    }
    frame.dataset.questId = id;
    frame.dataset.raised = String(picked);
    frame.dataset.holder = isResidentOffer(id)
      ? tableOwner(id, world, currentActor(world), questEntry(id))
      : quest.actor;
    frame.append(el);
    syncHandStack(frame, id);
    applyPackFrame(frame, id);
    return frame;
  }
  function openQuest(id = entryIdOf(foldQuest())) {
    if (selectionBlocked()) return;
    if (getReviewing()) returnToLive();
    dropQueuedPlay();
    setQuestFresh(false);
    setQuestOpen(id);
    setRestedChoice(null);
    setSelected([]);
    const world = getWorld(), actor = currentActor(world);
    const owner = isResidentOffer(id) ? tableOwner(id, world, actor, questEntry(id)) : actor;
    expandedHolders.clear();
    expandedHolders.add(owner);
    const holder = tableHolder(world, owner);
    if (holder) expandedHolders.add(holder);
    if (isResidentOffer(id)) setAvatarFan(null);
    setRoomFan(null);
    setRowCollapsed(false);
    render();
    hand.querySelector(`.want-card[data-quest-id="${id}"]`)?.focus({ preventScroll: true });
    revealHandCard(id);
    const quest = questEntry(id)?.quest;
    if (quest && !quest.unheard && questsInView.down(questFaceKey(quest)))
      turnQuest(questFaceKey(quest));
  }
  const questShown = (quest) =>
    Boolean(quest) && visibleQuests().some(q => avatarStack(entryIdOf(q))?.shown);
  // The folded quest: the card back with a line in its tier colour, which pulses
  // while the quest is new and holds a halo while it is near.
  function syncQuestFold(fold) {
    const world = getWorld();
    const { owner } = fold.dataset;
    if (owner) {
      const entry = tableQuest(owner);
      return syncTableFold(fold, world, entry, known, entry && avatarStack(entry.id)?.fanned);
    }
    const quest = foldQuest();
    fold.hidden = !quest || questShown(quest);
    const label = quest?.ritual === "first-loaf" ? "Loaf"
      : quest?.seals !== undefined && !quest.maxLevel ? levelLabel(quest) : "";
    if (fold.textContent !== label) fold.textContent = label;
    if (!quest) return;
    fold.style.setProperty(
      "--card-back",
      cardBackImage(tarotBack(quest.face, quest.dream)),
    );
    fold.style.setProperty(
      "--tier-color",
      (revealedQuests.has(questFaceKey(quest))
        ? questTier(quest, world, known)
        : questTier(quest)
      ).color,
    );
    fold.dataset.glow = getQuestFresh()
      ? "invite"
      : !questCovered(quest) && questNear(world, quest)
        ? "near"
        : "none";
  }
  function describeFold(button, fold) {
    const status = { invitation: "Invitation to help. ", up: "Revealed card. ", down: "Face-down card. ", locked: "Locked card. " };
    const goal = fold.textContent ? `${fold.textContent} quest. ` : "";
    const description = fold.dataset.owner ? status[fold.dataset.face] ?? "" : goal;
    button.setAttribute("aria-description", `${description}Select to show the quest on the left.`);
  }
  function questFold(owner) {
    const fold = node("span", undefined, "quest-fold");
    fold.setAttribute("aria-hidden", "true");
    fold.style.setProperty("--card-back", cardBackImage(TAROT_BACK));
    if (owner) fold.dataset.owner = owner;
    syncQuestFold(fold);
    fold.addEventListener("click", () => fold.parentElement.querySelector(".card").click());
    return fold;
  }
  function playLevelUps() {
    const world = getWorld();
    for (const button of hand.querySelectorAll(".card[data-card]:not([data-sight])")) {
      const id = button.dataset.card,
        level = Number(button.dataset.level),
        from = shownLevels.get(id);
      shownLevels.set(id, level);
      if (
        from < level &&
        !cardIsCovered(id) &&
        !button.closest(".card-frame").hidden
      )
        void levelUpCard(button, from, {
          frame: frameFigure,
          previousPortrait: crossedPortraitTier(id, from, level)
            ? imageUrl(portrait(id), "card")
            : null,
        });
    }
    for (const id of tarotLocks.draw(...spreadLocks(world)))
      void transformPortrait(
        handCard(id)?.querySelector(".card-back"),
        imageUrl(TAROT_LOCKED_BACK, "card"),
        { reduced: reducedMotion.matches },
      );
  }

  return {
    updateCardSelection,
    openingLid,
    departHand,
    motionKey,
    dealHand,
    handExits,
    showQuests,
    setQuestClosed,
    turnQuest,
    tuckQuest,
    card,
    known,
    questCovered,
    shownQuestCaption,
    drawnPortrait,
    tablePortrait,
    questArt,
    questView,
    questLabel,
    questFrame,
    openQuest,
    questShown,
    syncQuestFold,
    questFold,
    playLevelUps,
  };
}

export function trackCardHover(...hands) {
  let hoveredCard = null;
  const clearHover = () => { if (hoveredCard) { delete hoveredCard.dataset.hovered; hoveredCard = null; } };
  const hoverCard = (event) => {
    if (event.pointerType !== "mouse") return;
    const card = event.target.closest(".card");
    if (card === hoveredCard) return;
    clearHover();
    if (card) (hoveredCard = card).dataset.hovered = "true";
  };
  for (const hand of hands) {
    hand?.addEventListener("pointermove", hoverCard);
    hand?.addEventListener("pointerleave", clearHover);
  }
  return clearHover;
}
