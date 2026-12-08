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
  availableCards,
  cardObservation,
  cardPlay,
  gateBoxLabel,
  playLabel,
  sharedMeal,
} from "./cards.mjs";
import { locationDaylight } from "./daylight.mjs";
import { packTapKind } from "./hand-state.mjs";
import { imageUrl } from "./images.mjs";
import { LISTENER_CARD } from "./listener-offer-view.mjs";
import {
  LOCKED_BACK,
  TAROT_LOCKED_BACK,
  lockCaption,
} from "./locked-box.mjs";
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
  spreadLocks,
  tarotBack,
} from "./quest-card.mjs";
import {
  syncTableFold,
  tableBack,
  tableOwner,
  tableQuest,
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
  curseOffer,
  corpseAt,
  fateCardOf,
  heldItem,
  itemCopies,
  legalActions,
  locationWeather,
  nameOf,
  packCardBack,
  people,
  places,
} from "./rules.mjs";
import {
  locationOverlay,
  locationVariant,
  portrait,
  stageOf,
  travelCard,
} from "./scene.mjs";
import { sharedNextLine } from "./shared.mjs";
import { revealedCover } from "./stage-reveal.mjs";
import { renderWeather } from "./weather-view.mjs";

const CARD_BACK = "./assets/card-back.webp";

export function createHandCards({
  hand,
  stage,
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
  sharedSession,
  readerState,
  reveal,
  characterSpeech,
  getWorld,
  getSelected,
  setSelected,
  getDragging,
  setDragging,
  getQuestOpen,
  setQuestOpen,
  getQuestFresh,
  setQuestFresh,
  setRestedChoice,
  setSelectionRevision,
  setRowCollapsed,
  getRoomFan,
  setRoomFan,
  setAvatarFan,
  getShownPhase,
  getReviewing,
  getQueuedChoice,
  getFeaturedRoomItem,
  getListenerCardHeld,
  getSharedLineSeq,
  setSwapFrom,
  cardIsCovered,
  cardIsClosed,
  cardArt,
  placeArt,
  cardBack,
  displayName,
  knownName,
  placeHere,
  pipPrelude,
  selectionBlocked,
  asleepWorld,
  handCard,
  isStackedLock,
  isResidentOffer,
  visibleQuests,
  foldQuest,
  questEntry,
  entryIdOf,
  visibleListenerCard,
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
  dragPlay,
  selectCards,
  dropQueuedPlay,
  queueChoice,
  returnToLive,
  advanceFront,
  commitAction,
  render,
  renderActions,
}) {
  const questsInView = createQuestEntries();
  // Quests turned face up at least once: only these show their parts' tier
  // while folded.
  const revealedQuests = new Set();

  function updateCardSelection(frame) {
    if (frame.dataset.want) {
      const button = frame.querySelector(".card");
      const picked = getQuestOpen() === frame.dataset.questId;
      frame.dataset.raised = button.dataset.picked = String(picked);
      if (button.dataset.ready !== "true")
        button.setAttribute("aria-pressed", String(picked));
      syncHandStack(frame, frame.dataset.questId);
      applyPackFrame(frame, frame.dataset.questId);
      return;
    }
    const fold = frame.querySelector(":scope > .quest-fold");
    if (fold) syncQuestFold(fold);
    const button = frame.querySelector(".card"),
      id = button.dataset.card;
    const world = getWorld();
    const selected = getSelected();
    const raised =
        selected.includes(id) || Boolean(places[id] && expandedHolders.has(id)),
      label = raised ? playLabel(cardPlay(world, selected).action) : "",
      held =
        people[id] || places[id]
          ? availableCards(world).filter(
              (item) => tableHolder(world, item) === id,
            )
          : [];
    frame.dataset.raised = String(raised);
    button.setAttribute("aria-pressed", String(raised));
    button.dataset.selected = String(selected.includes(id));
    button.classList.toggle("new", !cardIsClosed(id) && fresh.has(id));
    if (frame.dataset.holder)
      frame.hidden = places[frame.dataset.holder]
        ? !expandedHolders.has(frame.dataset.holder)
        : !raised && !expandedHolders.has(frame.dataset.holder);
    if (held.length) {
      frame.dataset.expanded = String(expandedHolders.has(id));
      button.setAttribute("aria-expanded", String(expandedHolders.has(id)));
    }
    syncHandStack(frame, id);
    applyPackFrame(frame, id);
    if (cardIsClosed(id)) return;
    button.querySelector(".sr-only").textContent =
      elysiumPortrait.text(
        cardObservation(world, id) + (label ? ` ${label}.` : ""),
      ) +
      (held.length
        ? ` ${places[id] ? "Contains" : "Carries"} ${held.map((item) => (cardIsClosed(item) ? "covered" : nameOf(item))).join(", ")}. Select to show these cards.`
        : "");
  }

  // The lid that lifts is the one the card lay under (card-reveal.mjs).
  function openingLid(button, lid) {
    const back = lid && button.querySelector(".card-back");
    if (back) back.src = lid;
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
    const row = [...hand.children].filter((f) => !f.hidden);
    if (reducedMotion.matches)
      hand.animate({ opacity: [0, 1] }, { duration: SWAP_REDUCED_MS });
    else
      entryDelays(row.length).forEach((delay, i) => riseIn(row[i], { delay }));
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
    const card = hand.querySelector(
      `.want-frame[data-quest-id="${questId()}"] > .want-card`,
    );
    if (!card) {
      questsInView.show(null);
      return;
    }
    const key = card.dataset.questFace,
      seen = !card.closest(".want-frame").hidden;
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
      card.dataset.near = String(!closed && questNear(getWorld(), entry.quest));
      card.setAttribute(
        "aria-label",
        closed
          ? "Face-down quest"
          : questLabel(entry.quest, card.dataset.near === "true"),
      );
    }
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

  function card(id) {
    const world = getWorld();
    const selected = getSelected();
    const type = tableType(world, id),
      crossingFace =
        type === "location" ? travelCard(world, id, cardIsCovered) : null,
      name = crossingFace?.name ?? displayName(id),
      clue = lockCaption(world, id, known),
      locked = clue !== null,
      curse = locked ? curseOffer(world, currentActor(world), id) : null,
      gateLabel = locked && gateBoxLabel(world, id),
      hidden = cardIsCovered(id) || (locked && !curse);
    const raised =
      selected.includes(id) || Boolean(places[id] && expandedHolders.has(id));
    const chosen = raised ? cardPlay(world, selected) : null;
    const el = node(
      "button",
      undefined,
      `card ${type}${fateCardOf(world, id) || curse ? " fate-card" : ""}`,
    );
    const level = hidden ? 1 : cardLevel(world, id),
      tier = levelTier(level),
      levelWords = blankLevel(id, level) ? "" : `, level ${level}`;
    el.dataset.level = String(level);
    el.dataset.tier = tier.id;
    const tell = packTell(id);
    if (tell) tellCard(el, tell);
    el.dataset.selected = String(selected.includes(id));
    el.style.setProperty("--tier-color", tier.color);
    el.type = "button";
    el.classList.toggle("new", !hidden && fresh.has(id));
    el.dataset.card = id;
    if (type === "avatar")
      el.dataset.sleeping = String(
        Boolean(world.actors[id]?.sleeping) || corpseAt(world, id, placeHere()),
      );
    el.disabled = selectionBlocked();
    el.setAttribute("aria-pressed", String(raised));
    el.setAttribute(
      "aria-label",
      `${name}, ${type}, ${tier.label}${levelWords}`,
    );
    el.setAttribute("aria-describedby", `card-detail-${id}`);
    const graphic = node("span", undefined, "art");
    const img = node("img");
    img.decoding = "async";
    img.fetchPriority = "low";
    img.src = imageUrl(
      curse
        ? `./assets/fates/${curse.fate || "death"}.webp`
        : locked
          ? LOCKED_BACK
          : type === "item" || type === "grave"
            ? cardArt(id)
            : type === "avatar"
              ? tablePortrait(id)
              : placeArt(id),
      "card",
    );
    img.alt = "";
    img.draggable = false;
    if (type === "avatar") frameFigure(img);
    graphic.append(img);
    if (type === "location") {
      const focus = stageOf(world, id).focus;
      if (!locked && focus)
        img.style.objectPosition = `${focus.x ?? 50}% ${focus.y ?? 50}%`;
      graphic.dataset.timeOfDay = locationDaylight(world, id)?.phase || "day";
      renderWeather(graphic, locationWeather(world, id));
      el.dataset.locationVariant = locationVariant(world, id);
      const src = locationOverlay(world, id);
      if (src) {
        const overlay = node("img", undefined, "location-overlay");
        overlay.src = imageUrl(src, "card");
        overlay.alt = "";
        graphic.append(overlay);
      }
    }
    if (type === "item" && !locked && world.items[id]) {
      const item = world.items[id];
      // Observable physical states, never fuel arithmetic or puzzle progress.
      if (typeof item.lit === "boolean") el.dataset.lit = String(item.lit);
      if (typeof item.ringing === "number")
        el.dataset.ringing = String(item.ringing > 0);
      const covering = Object.keys(world.items).find(
        (other) => world.items[other].holder === id,
      );
      if (covering) el.dataset.covered = "true";
      if (revealedCover(covering, cardIsClosed)) {
        const cloth = node("img", undefined, "object-cover");
        cloth.decoding = "async";
        cloth.src = imageUrl(cardArt(covering), "card");
        cloth.alt = "";
        graphic.append(cloth);
      }
    }
    const label = playLabel(chosen?.action);
    const observation = node(
      "span",
      elysiumPortrait.text(cardObservation(world, id)),
      "sr-only",
    );
    observation.id = `card-detail-${id}`;
    if (raised && label) observation.textContent += ` ${label}.`;
    if (hidden) observation.textContent = "";
    el.append(
      graphic,
      setCardLabel(
        node("span", undefined, "name"),
        locked ? clue : hidden ? "" : name,
      ),
      observation,
    );
    // One faint numeral shows a selected person's or thing's level. Places
    // have no level of their own, so they carry none.
    if (type !== "location") {
      const numeral = node("span", shownLevel(id, level), "card-level");
      numeral.setAttribute("aria-hidden", "true");
      el.append(numeral);
    }
    el.addEventListener("click", () => choose(id));
    el.draggable = !el.disabled && !hidden;
    el.addEventListener("dragstart", (e) => {
      const currentSelected = getSelected();
      if (
        selectionBlocked() ||
        cardIsClosed(id) ||
        (currentSelected.includes(id) && currentSelected.some(cardIsClosed))
      ) {
        e.preventDefault();
        return;
      }
      const nextDragging = currentSelected.includes(id)
        ? [...currentSelected]
        : [id];
      setDragging(nextDragging);
      renderActions();
      setSelectionRevision(getWorld().revision);
      e.dataTransfer.setData("text/plain", JSON.stringify(nextDragging));
      e.dataTransfer.effectAllowed = "move";
      stage.dataset.play = playLabel(dragPlay(nextDragging)) || "";
      stage.classList.add("ready");
    });
    el.addEventListener("dragend", () => {
      setDragging([]);
      renderActions();
      stage.classList.remove("ready", "drag-over");
    });
    el.addEventListener("dragover", (e) => {
      if (getDragging().length) {
        e.preventDefault();
        el.classList.add("drag-over");
      }
    });
    el.addEventListener("dragleave", (e) => {
      if (!el.contains(e.relatedTarget)) el.classList.remove("drag-over");
    });
    el.addEventListener("drop", (e) => {
      e.preventDefault();
      e.stopPropagation();
      el.classList.remove("drag-over");
      const dragging = getDragging();
      const currentWorld = getWorld();
      if (
        !selectionBlocked() &&
        !cardIsClosed(id) &&
        dragging.length &&
        !dragging.includes(id)
      ) {
        dropQueuedPlay();
        setRowCollapsed(false);
        const withCard = [...dragging, id];
        selectCards(
          sharedMeal(currentWorld, withCard)
            ? withCard
            : places[dragging[0]] && places[id]
              ? [id]
              : [dragging[0], id],
        );
        setSelectionRevision(currentWorld.revision);
        render();
      }
      setDragging([]);
      stage.classList.remove("ready", "drag-over");
    });
    const frame = node("div", undefined, "card-frame");
    frame.dataset.raised = String(raised);
    frame.append(el);
    const holder = tableHolder(world, id);
    if (people[holder] || places[holder]) {
      frame.dataset.holder = holder;
      frame.hidden = places[holder]
        ? !expandedHolders.has(holder)
        : !raised && !expandedHolders.has(holder);
      el.setAttribute(
        "aria-label",
        `${name}, ${places[holder] ? "at" : "carried by"} ${knownName(holder, "someone")}, ${tier.label}${levelWords}`,
      );
    }
    if (!locked && (people[id] || places[id])) {
      const held = availableCards(world).filter(
        (item) => tableHolder(world, item) === id,
      );
      if (held.length && !hidden) {
        frame.dataset.inventory = String(held.length);
        frame.dataset.expanded = String(expandedHolders.has(id));
        el.setAttribute("aria-expanded", String(expandedHolders.has(id)));
        const named = held
          .filter((item) => !cardIsClosed(item))
          .map(displayName);
        if (named.length < held.length)
          named.push(`${held.length - named.length} covered`);
        if (held.length)
          observation.textContent += ` ${places[id] ? "Contains" : "Carries"} ${named.join(", ")}. Select to show these cards.`;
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
            cardIsClosed(item) ? cardBack(item) : cardArt(item),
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
      tableQuest(world, currentActor(world), id)
    )
      frame.prepend(questFold(id));
    el.dataset.locked = String(locked && !curse);
    if (gateLabel) el.dataset.gateLock = "true";
    el.dataset.unrevealed = String(cardIsCovered(id) && !locked);
    const back = node("img", undefined, "card-back");
    back.src = imageUrl(cardBack(id), "card");
    back.alt = "";
    back.draggable = false;
    el.append(back);
    if (curse) {
      el.setAttribute("aria-label", clue);
      el.removeAttribute("aria-describedby");
    } else if (hidden) {
      el.setAttribute(
        "aria-label",
        gateLabel ||
          (locked ? "Locked box" : "Closed box. Select to inspect."),
      );
      el.removeAttribute("aria-describedby");
    }
    syncHandStack(frame, id);
    applyPackFrame(frame, id);
    return frame;
  }

  const cardBackImage = (src = CARD_BACK) =>
    `url("${imageUrl(src, "card")}")`;
  // The quest card: a small screen showing the player doing the quest's verb
  // with its target, with only the verb, the level and the tier colour as
  // words. It glows while the target is near, and plays nothing.
  const questCovered = (quest) =>
    !quest.target ||
    (quest.lit === undefined
      ? !known(quest.target)
      : cardIsClosed(quest.target));
  const known = (id) => itemCopies(id).some((stock) => !cardIsClosed(stock));
  function shownQuestCaption(quest, includeLevel = true) {
    const hidden = questCovered(quest);
    const shown = includeLevel ? quest : { ...quest, level: null };
    return elysiumPortrait.text(
      questCaption(shown, hidden, questVerb(getWorld(), quest, hidden), known),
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
    !cardIsClosed(id) &&
    elysiumPortrait.source(id, sleeping);
  const tablePortrait = (id) =>
    drawnPortrait(id) ||
    portrait(id, null, asleepWorld(getWorld()), !getListenerCardHeld());
  const questArt = {
    url: (src) => imageUrl(src, "card"),
    portrait: tablePortrait,
    thing: (id) => cardArt(id),
    place: placeArt,
    back: cardBack,
  };
  const questView = (quest) =>
    questSceneView(getWorld(), quest, known, questCovered(quest));
  const questLabel = (quest, near) =>
    questCardLabel(quest, near, shownQuestCaption(quest, false), known);
  function questFace(quest, verb) {
    const screen = questScreen(questCardView(quest, questView, known), questArt);
    if (quest.face === "down") return [screen];
    const head = node("span", undefined, "quest-head");
    head.append(
      setCardLabel(
        node("span", undefined, "quest-verb"),
        questHeading(quest) ?? verb,
      ),
      node(
        "span",
        questHeading(quest) === "Level Up" || quest.choice ? romanLevel(quest.level) : "",
        "quest-level",
      ),
    );
    return [screen, head];
  }
  function questFrame({ id, quest }) {
    const world = getWorld();
    if (!quest)
      return tableBack(id, tableView(tableOwner(id, world, currentActor(world))));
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
    el.dataset.questEntry = `${quest.offer ? "offer:" : ""}${questEntryKey(quest)}`;
    el.dataset.questFace = `${quest.offer ? "offer:" : ""}${questFaceKey(quest)}`;
    if (quest.face) el.dataset.face = quest.face;
    el.dataset.unrevealed = String(
      covered || quest.face === "down" || questsInView.down(questFaceKey(quest)),
    );
    const tell = packTell(id);
    if (tell) tellCard(el, tell);
    el.dataset.picked = String(picked);
    if (id === LISTENER_CARD) el.dataset.ready = String(quest.ready);
    if (!quest.ready) el.setAttribute("aria-pressed", String(picked));
    el.setAttribute(
      "aria-label",
      covered ? "A face-down card" : questLabel(quest, near),
    );
    el.append(
      Object.assign(node("img", undefined, "card-back"), {
        src: imageUrl(
          quest.kind === "arcanum"
            ? tarotBack(quest.face)
            : packCardBack(quest.target) || CARD_BACK,
          "card",
        ),
        alt: "",
        draggable: false,
      }),
      ...(covered ? [] : questFace(quest, verb)),
    );
    el.addEventListener("click", () => {
      if (finishCardReveal(id) || selectionBlocked()) return;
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
      const currentWorld = getWorld();
      if (id === LISTENER_CARD) {
        const offered = visibleListenerCard();
        if (!offered) return;
        if (offered.quest.ready) {
          const action = legalActions(currentWorld).find(
            (offer) => offer.tarot === "offer",
          );
          if (!action) return;
          // Taking the offered card can also close the completed shared reply.
          if (
            sharedSession &&
            getQueuedChoice() &&
            reveal.complete &&
            !characterSpeech.busy &&
            !sharedNextLine(readerState(), placeHere(), getSharedLineSeq())
          )
            advanceFront();
          commitAction(action, currentWorld.revision);
          return;
        }
      }
      if (getQuestOpen() === id && getShownPhase() === "choosing") {
        setQuestOpen(false);
        render();
      } else {
        if (avatarStack(id)?.under && !isResidentOffer(id))
          setAvatarFan("quests");
        openQuest(id);
      }
    });
    const frame = node("div", undefined, "card-frame want-frame");
    frame.dataset.want = quest.kind;
    frame.dataset.questId = id;
    frame.dataset.raised = String(picked);
    frame.dataset.holder = isResidentOffer(id)
      ? tableOwner(id, world, currentActor(world))
      : quest.actor;
    frame.append(el);
    syncHandStack(frame, id);
    applyPackFrame(frame, id);
    return frame;
  }
  function openQuest(id = entryIdOf(foldQuest()), focus = false) {
    if (selectionBlocked()) return;
    if (getReviewing()) returnToLive();
    queueChoice();
    dropQueuedPlay();
    setQuestFresh(false);
    setQuestOpen(id);
    setRestedChoice(null);
    setSelected([]);
    if (getRoomFan() === "locks") setRoomFan(null);
    expandedHolders.add(currentActor(getWorld()));
    setRowCollapsed(false);
    render();
    if (focus)
      hand
        .querySelector(`.want-card[data-quest-id="${id}"]`)
        ?.focus({ preventScroll: true });
    const quest = questEntry(id)?.quest;
    if (quest && questsInView.down(questFaceKey(quest)))
      turnQuest(questFaceKey(quest));
  }
  const questShown = (quest) =>
    Boolean(quest) && expandedHolders.has(quest.actor);
  // The folded quest: the card back with a line in its tier colour, which pulses
  // while the quest is new and holds a halo while it is near.
  function syncQuestFold(fold) {
    const world = getWorld();
    const { owner } = fold.dataset;
    if (owner)
      return syncTableFold(
        fold,
        world,
        tableQuest(world, currentActor(world), owner),
        tableView(owner),
      );
    const quest = foldQuest();
    fold.hidden = !quest || questShown(quest);
    if (!quest) return;
    fold.style.setProperty(
      "--card-back",
      cardBackImage(
        quest.kind === "arcanum"
          ? tarotBack(quest.face)
          : packCardBack(quest.target) || CARD_BACK,
      ),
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
    const held = visibleQuests().length;
    fold.dataset.count = String(held);
    fold.setAttribute(
      "aria-label",
      `Quest: ${shownQuestCaption(quest)}.${held > 1 ? ` ${held - 1} more beneath it.` : ""} Open it.`,
    );
  }
  function questFold(owner) {
    const fold = node("button", undefined, "quest-fold");
    fold.type = "button";
    fold.style.setProperty("--card-back", cardBackImage());
    if (owner) fold.dataset.owner = owner;
    syncQuestFold(fold);
    fold.addEventListener("click", (event) => {
      event.stopPropagation();
      if (owner) tableView(owner).tap();
      else openQuest(undefined, true);
    });
    return fold;
  }
  const tableView = (owner) => ({
    fanned: getQuestOpen() === `offer:${owner}` || expandedHolders.has(owner),
    art: questArt,
    covered: questCovered,
    known,
    name: knownName,
    blocked: selectionBlocked(),
    tap: () => {
      if (questEntry(`offer:${owner}`)) openQuest(`offer:${owner}`, true);
      else if (!selectionBlocked() && !getSelected().includes(owner))
        choose(owner);
    },
  });
  function playLevelUps() {
    const world = getWorld();
    for (const button of hand.querySelectorAll(".card[data-card]")) {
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
