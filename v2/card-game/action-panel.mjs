import { travelPreview, wildernessClue } from "./wilderness-spread-view.mjs";
import { AJAX, AJAX_GRAVE, ajaxBuriedAtGrave, ajaxCrossing, POLYNICES_GRAVE, polynicesRitual } from "./rules.mjs";
import { showActionBeatNote } from "./action-beat-note.mjs";
import {
  playButtonLabel,
  renderCardDescriptor,
  renderPlayButton,
} from "./card-descriptor.mjs";
import { TAP_GUARD_MS } from "./card-travel.mjs";
import {
  TOO_MANY_ITEMS,
  asleepReason,
  availableCards,
  cardActions,
  playLabel,
  playText,
  restPlays,
  sealedReason,
} from "./cards.mjs";
import { theName } from "./combat-beats.mjs";
import {
  createRevealPainter,
  createTextReveal,
  letterSpans,
  splitLetters,
} from "./dialogue.mjs";
import { hiddenFor } from "./unlock-view.mjs";
import { inspectClosedCards, lampInvitation } from "./locked-box.mjs";
import { PACK_REVEAL_ONE } from "./pack-opening.mjs";
import {
  actionTapVerb,
  tapPrompt,
} from "./presentation.mjs";
import { playCommit } from "./card-sfx.mjs";
import { questReminder } from "./quest-hand.mjs";
import { pickedQuestAction } from "./quest-action.mjs";
import { firstLoafAction, questGuidance } from "./quest-step.mjs";
import {
  isTarotKey,
  minorTitle,
  offerWords,
  questTier,
  revealedMinor,
  tarotBack,
} from "./quest-card.mjs";
import { actionScene, questScreen } from "./quest-screen.mjs";
import { cardLevel, levelTier } from "./rarity.mjs";
import {
  currentActor,
  fateTraits,
  legalActions,
  nameOf,
  playMinor,
  talkContext,
  people,
  places,
  priorRefusal,
  rootHolder,
  talkRewardPreview,
  talkRewardTier,
  things,
} from "./rules.mjs";

const anonymousName = {
  path: "Unknown path",
  person: "Unknown person",
  item: "Unknown item",
};

export function createActionPanel({
  actionBeat,
  cardActionsEl,
  selectionNameEl,
  playReadoutEl,
  playDock,
  settingsScreen,
  reducedMotion,
  node,
  elysiumPortrait,
  pack,
  getWorld,
  getSelected,
  getRowCollapsed,
  getQuestOpen,
  setQuestOpen,
  getReviewing,
  getFreshStart,
  freshStartBeat,
  getSharedRefusal,
  setSharedRefusal,
  getLastWait,
  setShownPhase,
  setLastPlayAt,
  presentPhase,
  syncLayering,
  syncActionBeat,
  packPrompt,
  packSteppedAt,
  openPack,
  revealAllPack,
  skipPack,
  foldHand,
  questEntry,
  pickedQuest,
  shownQuestCaption,
  questArt,
  questView,
  cardIsCovered,
  cardIsClosed,
  known,
  visibleText,
  displayName,
  sightKind = () => null,
  sightText = (text) => text,
  placeArt,
  beatPortraitKey,
  releaseImages,
  selectionBlocked,
  commitAction,
  preparePlay,
  showItemView,
  uncover,
  choiceKey,
  stow = () => {},
}) {
  let actionMessage;
  let borrowedBeat = null;
  let keptBorrowedBeat = null;
  let abandonQuest = null,
    heldAt = -Infinity;

  const masked = (id) => id && sightKind(id);
  function tradeReveal(world, quest) {
    if (quest?.step?.verb !== "trade" || pack.running) return null;
    const cards = availableCards(world);
    return [quest.target, quest.step.for].find(id => cards.includes(id) && cardIsCovered(id) &&
      !masked(id) && !sealedReason(world, id) && hiddenFor(world, quest.actor)?.id !== id);
  }
  function blindScene() {
    const world = getWorld();
    return fateTraits(world, currentActor(world)).senses?.includes("blind");
  }

  function shownText(text) {
    if (typeof text !== "string" || /^carry a lamp[.!?]?$/iu.test(text)) return text;
    return sightText(elysiumPortrait.text(text));
  }

  function shownLabel(action, world) {
    const label = playLabel(action, world);
    if (action?.kind === "take" && masked(action.item))
      return "Take an unknown item";
    if (action?.kind === "move" && masked(action.target) && ["Travel", "Board", "Go ashore"].includes(label))
      return "Walk";
    return shownText(label);
  }

  function screenedView(view) {
    if (!view || view.kind === "arcanum") return view;
    const dark = blindScene();
    const items = view.items?.filter((id) => !masked(id));
    const target = (dark && view.kind === "place") || masked(view.target)
      ? items?.[0] ?? null
      : view.target;
    return {
      ...view,
      actor: masked(view.actor) ? null : view.actor,
      target,
      items,
      covered: view.covered || Boolean(view.target && !target),
      here: dark || masked(view.here) ? null : view.here,
      hereCovered: view.hereCovered || dark || Boolean(masked(view.here)),
      to: masked(view.to) ? null : view.to,
      toCovered: view.toCovered || Boolean(masked(view.to)),
      at: masked(view.at) ? null : view.at,
      atCovered: view.atCovered || Boolean(masked(view.at)),
    };
  }

  const actionReveal = createTextReveal({
    reduced: () => reducedMotion.matches,
    frame(value) {
      actionMessage.frame = value;
      actionMessage.painter.paint(value);
      const button = document.querySelector(
        "#action-beat[data-card-tap] #card-actions button[data-tap-verb]",
      );
      if (button) paintActionTap(button, value.complete);
    },
  });

  function writeActionMessage(root, text, key, name) {
    if (!text) {
      actionReveal.cancel();
      actionMessage = null;
      delete root.dataset.revealing;
      root.textContent = "";
      return;
    }
    const frame = actionMessage?.frame;
    if (actionMessage?.root === root && frame?.key === key) return;
    const glyphs = letterSpans(text);
    root.replaceChildren(...glyphs);
    if (text.startsWith(`${name} `)) {
      const speaker = node("strong");
      root.prepend(speaker);
      speaker.append(...glyphs.slice(0, splitLetters(name).length));
    }
    const painter = createRevealPainter(root);
    painter.start(glyphs);
    actionMessage = { root, painter, frame };
    if (frame?.key === key) painter.paint(frame);
    else actionReveal.show(key, text, currentActor(getWorld()));
  }

  function syncActionReveal() {
    const menu = Boolean(document.querySelector(".world-menu:popover-open"));
    // The Leave message stays in front while its menu is open.
    const inFront = menu && borrowedBeat?.message;
    actionReveal.pause(
      document.hidden ||
        Boolean(document.querySelector("dialog[open]")) ||
        (!inFront && (getReviewing() || menu)),
    );
  }

  // Compose the avatar and selected cards over the scene, as quest cards do.
  function showBeatCards(
    ids,
    here,
    verb,
    recipe = false,
    actionView = null,
    asScene = true,
  ) {
    const [actor, ...others] = ids;
    const items = others.filter((id) => things[id]);
    const other = others.find((id) => people[id]);
    const view = screenedView(
      actionView ?? (recipe
        ? {
            kind: "item",
            actor: ids.at(-2),
            here: ids.at(-1),
            target: ids[0],
            items: ids.slice(0, -2),
          }
        : actor
          ? {
              actor,
              kind: items.length ? "item" : other ? "person" : "place",
              target: items[0] || other || others.find((id) => places[id]) || here,
              here,
              verb,
              items,
              to: items.length ? other : null,
            }
          : null),
    );
    const cards = document.querySelector(".action-beat-cards");
    const key = JSON.stringify([
      recipe,
      ids.map((id) => masked(id) ? null : beatPortraitKey(id)),
      view,
      asScene,
    ]);
    const digest = Array.from(key).reduce(
      (hash, char) => (Math.imul(hash, 31) + char.charCodeAt(0)) | 0,
      7,
    );
    if (cards.dataset.cards === String(digest)) return;
    cards.dataset.cards = String(digest);
    releaseImages(cards);
    if (!view) return cards.replaceChildren();
    const scene = questScreen(view, questArt, recipe && !actionView ? false : asScene);
    if (recipe && !actionView) scene.dataset.recipe = "true";
    cards.replaceChildren(scene);
  }

  // Another part of the table, such as the ☰ menu, can borrow the action
  // beat: { avatar, cards: [{ src, level, color, lit, ground }], name, info,
  // message, note, edit?: { key, label, value, onInput }, buttons: [{ label, id, run }] }.
  // The name and its info line read in
  // the middle, then the note; the buttons sit on the right, and a beat may
  // have none. It replaces the play's beat until cleared.
  function showActionBeat(beat) {
    borrowedBeat = beat;
    if (keptBorrowedBeat || beat.passing) keptBorrowedBeat = beat;
    renderActions();
  }
  function clearActionBeat(beat) {
    if (beat && beat === keptBorrowedBeat) return;
    if (!borrowedBeat || (beat && borrowedBeat !== beat)) return;
    borrowedBeat = null;
    keptBorrowedBeat = null;
    syncActionReveal();
    renderActions();
  }
  // The menu light-dismisses on a card tap. Keep its chosen message for the
  // second tap; another card or Back returns to the table.
  actionBeat.addEventListener("pointerdown", () => {
    if (borrowedBeat?.avatar) keptBorrowedBeat = borrowedBeat;
  });
  document.addEventListener(
    "click",
    (event) => {
      if (!keptBorrowedBeat || event.target.closest("#action-beat")) return;
      clearActionBeat();
      if (event.target.closest(".dialogue")) event.stopPropagation();
    },
    true,
  );
  document.addEventListener(
    "keydown",
    (event) => {
      if (!keptBorrowedBeat || !["Escape", "ArrowUp"].includes(event.key))
        return;
      clearActionBeat();
      event.preventDefault();
      event.stopPropagation();
    },
    true,
  );

  function showBorrowedBeat() {
    // One button and no text to edit: the whole descriptor is the button, as
    // a play's is (Settings, the ☰ menu, a seat). An avatar's beat types its
    // message; the others read at once, as they did.
    const beat = {
      ...borrowedBeat,
      name: shownText(borrowedBeat.name),
      info: shownText(borrowedBeat.info),
      message: shownText(borrowedBeat.message),
      note: shownText(borrowedBeat.note),
      buttons: borrowedBeat.buttons.map((b) => ({ ...b, label: shownText(b.label) })),
    };
    if (masked(beat.avatar)) {
      delete beat.avatar;
      beat.cards = [];
    } else if (blindScene()) {
      beat.cards = beat.cards.map((card) => ({ ...card, ground: null }));
    }
    const single = !beat.edit && beat.buttons.length === 1,
      combined = single && beat.avatar;
    renderCardDescriptor(beat, {
      placeArt,
      showNote: showActionBeatNote,
      showMessage: combined
        ? (root) =>
            writeActionMessage(
              root,
              beat.message ??
                [beat.name, beat.info].filter(Boolean).join(" · "),
              JSON.stringify(beat),
              beat.name,
            )
        : undefined,
    });
    if (!combined) {
      actionReveal.cancel();
      actionMessage = null;
    }
    const button = single && cardActionsEl.firstElementChild;
    if (button?.disabled) {
      actionBeat.setAttribute("data-card-tap", "");
      button.removeAttribute("aria-label");
      for (const key of ["tapVerb", "tapName", "revealing"])
        delete button.dataset[key];
    } else if (button) cardTapHint(button);
    syncActionReveal();
    syncActionBeat();
  }

  function paintActionTap(button, complete) {
    const cue = tapPrompt(button.dataset.tapVerb, complete, button.dataset.tapName);
    const revealing = String(!complete);
    if (button.dataset.revealing !== revealing)
      button.dataset.revealing = revealing;
    if (button.getAttribute("aria-label") !== cue.label)
      button.setAttribute("aria-label", cue.label);
    if (button.textContent !== cue.hint) button.textContent = cue.hint;
  }

  function nameActionTap(button, verb, label = button.textContent) {
    if (button.dataset.blocked) return;
    button.dataset.tapVerb = verb;
    button.dataset.tapName = label;
    paintActionTap(button, actionReveal.complete);
  }

  function cardTapHint(
    button,
    verb = actionTapVerb(null, button.textContent),
    label,
  ) {
    actionBeat.setAttribute("data-card-tap", "");
    nameActionTap(button, verb, label);
  }

  const refusedPlay = (action) => {
    const sharedRefusal = getSharedRefusal();
    if (sharedRefusal?.key === action.key) return sharedRefusal.reason;
    return priorRefusal(getWorld(), currentActor(getWorld()), action);
  };

  function cancelAbandon() {
    abandonQuest = null;
    renderActions();
    cardActionsEl.querySelector("[data-drop-quest]")?.focus();
  }

  function blockPlay(button, kind) {
    button.dataset.blocked = kind;
    button.setAttribute("aria-disabled", "true");
  }

  function renderActions() {
    const world = getWorld();
    const selected = getSelected();
    const rowCollapsed = getRowCollapsed();
    let questOpen = getQuestOpen();
    if (questOpen && !questEntry(questOpen)) {
      questOpen = false;
      setQuestOpen(false);
    }
    const row = cardActionsEl,
      panel = actionBeat;
    panel.querySelector(".minor-title")?.remove();
    panel.querySelector("[data-wilderness-spread]")?.remove();
    panel.removeAttribute("data-card-tap");
    const freshStart = getFreshStart();
    if (freshStart && !borrowedBeat)
      borrowedBeat = freshStart.beat = freshStartBeat();
    else if (freshStart && borrowedBeat !== freshStart.beat)
      freshStart.armed = false;
    let sharedRefusal = getSharedRefusal();
    if (
      sharedRefusal &&
      (sharedRefusal.choice !== selected.join("+") ||
        sharedRefusal.revision !== world.revision)
    ) {
      sharedRefusal = null;
      setSharedRefusal(null);
    }
    const shownPhase = presentPhase();
    setShownPhase(shownPhase);
    const prompt = packPrompt();
    // A folded row lies low even with a choice in it. Settings stands raised.
    playDock.dataset.selected = String(
      (selected.length > 0 && !rowCollapsed) || Boolean(prompt),
    );
    document.body.dataset.handExpanded = String(
      !rowCollapsed || settingsScreen.open,
    );
    syncLayering();
    if (borrowedBeat) return showBorrowedBeat();
    const rested = shownPhase !== "choosing";
    const packAsk = !rested ? prompt : null;
    const chosen = packAsk ? [] : selected;
    const visible = id => known(id) && !masked(id);
    const { actions: offered, hint, price } = cardActions(world, chosen, visible);
    const lastWait = getLastWait();
    const ready = restPlays(
      world,
      offered,
      lastWait?.key === chosen.join("+") &&
        lastWait.revision === world.revision,
      chosen,
    );
    const coveredPick =
      !rested &&
      !packAsk &&
      !selected.length &&
      isTarotKey(questOpen) &&
      cardIsCovered(questOpen)
        ? questOpen
        : null;
    const closed = Boolean(coveredPick) ||
      (chosen.some(cardIsClosed) && !lampInvitation(world, ready, cardIsCovered));
    const sealed = !rested && closed;
    const lockShown = sealed
      ? inspectClosedCards(world, chosen, coveredPick, cardIsCovered, known)
      : null;
    const questShown = !packAsk && !selected.length && !rested && !coveredPick ? pickedQuest() : null;
    const item = tradeReveal(world, questShown);
    const openingBox = lockShown?.reveal ?? item;
    const loaf = questShown?.ritual === "first-loaf";
    const questLegal = questShown ? legalActions(world) : [];
    const guide = questGuidance(world, questShown, questLegal, visible);
    const questAction = loaf || item ? null : pickedQuestAction(questShown, questLegal, world.revision, abandonQuest, guide);
    const requestPlay = (questShown?.unheard || questShown?.talk) && questAction;
    const only = loaf ? firstLoafAction(world, questShown, visible, questLegal)
      : requestPlay ? questAction.action : lockShown?.accept ?? (rested || closed ? null : ready[0]);
    const clientText = packAsk
      ? packAsk.text
      : !rested &&
          selected.length === 1 &&
          things[selected[0]]?.view &&
          !masked(selected[0]) &&
          !cardIsClosed(selected[0])
        ? `Look at ${theName(selected[0])} up close.`
        : "";
    // An Ask, Trade or Invite of a sleeping resident says so (rules 100).
    // Its names go through the same discovery screen as every other word: a
    // card the traveler has not found is not named (rules 133).
    const asleepWords =
      !rested && !closed && !only && asleepReason(world, chosen);
    const asleep = asleepWords && shownText(visibleText(asleepWords));
    // A Take refused for space says why in the context button (#2018). It
    // plays nothing; the cards stay as they are.
    const crowded =
      !rested &&
      !closed &&
      selected.some((id) => things[id]) &&
      hint === TOO_MANY_ITEMS &&
      hint;
    const noPlay =
      !rested &&
      !closed &&
      !questOpen && !price &&
      !rowCollapsed &&
      !only &&
      !asleep &&
      !crowded &&
      !clientText &&
      selected.length > 0 &&
      shownText(visibleText(hint ?? ""));
    const selectionName = selected
      .map((id) => anonymousName[masked(id)] ?? (cardIsClosed(id) ? "Closed box" : displayName(id)))
      .join(" + ");
    selectionNameEl.textContent = selected.length
      ? selectionName
      : "Card actions";
    // The beat shows the cards being played and says what the play will do.
    const heading = document.querySelector(".action-beat-heading"),
      actor = currentActor(world),
      name = nameOf(actor),
      refused = only ? shownText(refusedPlay(only)) : "",
      reason = only?.kind === "threaten"
        ? [priorRefusal(world, actor, { ...only, kind: "ask" }), "This starts a standoff."].filter(Boolean).join(" ")
        : "",
      sentence = shownText(lockShown
        ? lockShown.text
        : price && !only ? hint
        : questShown && only?.kind !== "wake"
          ? refused || (questShown.offer
            ? offerWords(questShown, known)
            : shownQuestCaption(questShown, false))
          : (
              // A blocked play's reason is the card's own words.
              refused || reason || (only && playText(only, world)) ||
              (!packAsk && (asleep || crowded)) ||
              clientText ||
              noPlay ||
              ""
            ).replace(/\b(the|an?) (?:the|an?) /giu, "$1 "));
    const play = !closed && !packAsk && !refused && only;
    // A Talk card keeps the conversation's own context card.
    const context = play?.kind === "talk" && !play.phase && (!questShown || questShown.unheard) &&
      talkContext(world, actor, play.target, visible);
    const minor = questShown && !questShown.unheard ? revealedMinor(questShown, visible)
      : context ? context.minor
      : (play?.kind === "ask" || play?.kind === "trade" || play?.minor && ["give", "drop"].includes(play.kind)) &&
        [play.item, play.receive, play.target, play.decision?.other].every(id => !id || visible(id))
        ? playMinor(world, actor, play) : null;
    if (minor && sentence) heading.before(minorTitle(minor, world.actors[actor]));
    // Who acts, then what it acts on: the chosen cards, or the place it
    // waits in.
    const others = selected.filter((id) => id !== actor);
    const here = world.actors[actor].place;
    const involved =
      lockShown || packAsk
        ? []
        : questShown
          ? [actor, questShown.target].filter((id) => id && !cardIsCovered(id))
          : sentence
            ? [actor, ...(others.length ? others : [here])]
            : [];
    showBeatCards(
      involved,
      here,
      shownLabel(only, world),
      lockShown?.recipe,
      lockShown
        ? coveredPick
          ? { kind: "arcanum", art: tarotBack(pickedQuest()?.face, pickedQuest()?.dream) }
          : lockShown.curse
            ? { kind: "arcanum", art: `./assets/fates/${lockShown.fate || "death"}.webp` }
            : { kind: "place", target: lockShown.id, covered: true }
        : packAsk
          ? // The pack is the carved back, as any unknown card is.
            { kind: "place", target: pack.ids[0], covered: true }
          : questShown
            ? questView(questShown)
            : price && !only
              ? { kind: "arcanum", art: tarotBack(price === "locked" ? "locked" : undefined) }
              : only
              ? actionScene(
                  {
                    actorId: actor,
                    verb: only.kind,
                    itemId: only.item,
                    targetId: only.target,
                    receiveId: only.receive,
                    locationId:
                      only.kind === "move" ? only.target : here,
                  },
                  known,
                )
              : null,
      !packAsk && (!lockShown || Boolean(coveredPick) || Boolean(lockShown.curse)),
    );
    // A quest keeps its own tier; other plays take the rarest selected card.
    const talkReward = !refused && only?.kind === "talk" && !masked(only.target)
      ? talkRewardPreview(world, actor, only.target)
      : null;
    const talkTier = talkReward ? talkRewardTier(world, actor, only.target) : null;
    const rarest = questShown
      ? questTier(questShown, world, (id) => known(id) && !masked(id))
      : [
          ...involved.filter((id) => !masked(id)).map((id) => levelTier(cardLevel(world, id))),
          ...(talkTier ? [talkTier] : []),
        ].reduce(
          (top, tier) => (tier.rank > top.rank ? tier : top),
          levelTier(0),
        );
    actionBeat.dataset.tier = rarest.id;
    if (talkTier) actionBeat.dataset.talkReward = talkReward;
    else delete actionBeat.dataset.talkReward;
    actionBeat.style.setProperty("--tier-color", rarest.color);
    const revision = world.revision;
    if (only && !refused) preparePlay(only);
    renderPlayButton(
      row,
      only && {
        action: only,
        refused,
        talkReward,
        tier: talkTier,
        disabled: !refused && selectionBlocked(),
        label: requestPlay ? questAction.label : shownLabel(only, world),
        title: shownText(refused || lockShown?.acceptText || (requestPlay ? sentence : playText(only, world))),
      },
      sentence,
      (action, renderedAt) => (playCommit(), commitAction(action, revision, renderedAt)),
    );
    if (packAsk) {
      const reveal = node("button", shownText(packAsk.label), "card-primary");
      reveal.type = "button";
      reveal.disabled = selectionBlocked();
      reveal.dataset.pack = packAsk.kind;
      reveal.onclick = () => {
        // A double tap on Reveal all, or on the last card, must not land on
        // the button that replaces it.
        if (
          packAsk.kind !== "reveal" &&
          performance.now() - packSteppedAt() < 250
        )
          return;
        if (packAsk.kind === "reveal") {
          openPack();
          revealAllPack();
        } else if (packAsk.kind === "finish") skipPack();
        else foldHand();
      };
      row.append(reveal);
    }
    const picked = questShown;
    if (abandonQuest !== questAction?.confirmKey) abandonQuest = null;
    if (questAction && !row.childElementCount) {
      const { action, label, confirmKey } = questAction;
      const button = node(
        "button",
        shownText(label),
        confirmKey ? "card-action" : "card-primary",
      );
      button.type = "button";
      if (!confirmKey) button.dataset.action = action.kind;
      else {
        button.dataset.dropQuest = String(picked.index);
        button.dataset.destructive = "";
      }
      button.setAttribute("aria-description", shownText(questAction.title));
      button.disabled = selectionBlocked();
      button.onclick = () => {
        if (performance.now() - heldAt < TAP_GUARD_MS) return;
        if (confirmKey && !abandonQuest) {
          abandonQuest = confirmKey;
          renderActions();
          row.lastElementChild?.focus();
          return;
        }
        abandonQuest = null;
        if (confirmKey) setQuestOpen(false);
        playCommit();
        commitAction(action, revision);
      };
      row.append(button);
    }
    // An item with its own view offers a client-only Look; it plays nothing.
    const viewed = selected.length === 1 && selected[0];
    if (
      !rested &&
      !row.children.length &&
      viewed &&
      things[viewed]?.view &&
      !masked(viewed) &&
      !cardIsCovered(viewed) &&
      !sealedReason(world, viewed) &&
      !asleepReason(world, selected) &&
      hint !== TOO_MANY_ITEMS
    ) {
      const look = node("button", "Look", "card-action");
      look.type = "button";
      look.dataset.look = viewed;
      look.setAttribute("aria-description", `Look at ${theName(viewed)} up close`);
      look.onclick = () => showItemView(viewed);
      row.append(look);
    }
    if ((sealed || item) && !lockShown?.accept && !row.childElementCount) {
      const why = node(
        "button",
        openingBox ? PACK_REVEAL_ONE : "",
        "card-action",
      );
      why.type = "button";
      why.disabled = Boolean(openingBox) && selectionBlocked();
      why.setAttribute("aria-description", sentence);
      if (openingBox) {
        why.dataset.openBox = openingBox;
        why.onclick = () => {
          if (
            !selectionBlocked() &&
            (getSelected().includes(openingBox) ||
              getQuestOpen() === openingBox ||
              (item && getQuestOpen() === questOpen && tradeReveal(getWorld(), pickedQuest()) === item)) &&
            cardIsCovered(openingBox)
          ) {
            // The replacement action must not catch a second tap on Open.
            setLastPlayAt(performance.now());
            uncover(openingBox);
          }
        };
      } else {
        blockPlay(why, "gate");
        why.setAttribute("aria-label", `${shownText(lockShown.status)}. ${shownText(lockShown.text)}`);
      }
      row.append(why);
      cardTapHint(why, openingBox ? PACK_REVEAL_ONE : shownText(lockShown.status));
    }
    // A carried item with no play of its own is held in hand: the bar says
    // so, and its one button puts the item away.
    const held =
      noPlay &&
      !row.childElementCount &&
      selected.length === 1 &&
      things[selected[0]] &&
      rootHolder(world, selected[0]) === actor
        ? selected[0]
        : null;
    if (held) {
      const button = node("button", "Stow", "card-primary");
      button.type = "button";
      button.dataset.stow = held;
      button.disabled = selectionBlocked();
      button.setAttribute("aria-description", shownText(`Stow ${theName(held)}`));
      button.onclick = () => {
        if (performance.now() - heldAt < TAP_GUARD_MS) return;
        stow(held);
      };
      row.append(button);
    }
    for (const [reason, kind] of [
      [asleep, "asleep"],
      [crowded, "carry"],
      [noPlay, "hint"],
    ]) {
      if (row.childElementCount) break;
      if (!reason) continue;
      const blocked = node("button", reason, "card-primary");
      blocked.type = "button";
      blockPlay(blocked, kind);
      row.append(blocked);
    }
    let blockedCard = false;
    if (
      sentence &&
      row.childElementCount === 1 &&
      !row.firstElementChild.dataset.blocked &&
      !lockShown?.accept &&
      (only ||
        packAsk ||
        openingBox ||
        row.firstElementChild.dataset.look ||
        row.firstElementChild.dataset.stow)
    ) {
      const button = row.firstElementChild,
        label = playButtonLabel(button);
      cardTapHint(
        button,
        openingBox
          ? PACK_REVEAL_ONE
          : packAsk
            ? shownText(packAsk.label)
            : button.dataset.stow
              ? "Stow"
              : requestPlay ? questAction.tap : actionTapVerb(only, label),
        only?.label === "Wake" ? sentence : label,
      );
    } else if (lockShown?.accept) {
      const label = lockShown.curse ? shownText(lockShown.accept.label) : "Accept quest";
      cardTapHint(
        row.firstElementChild,
        label,
        lockShown.curse ? label : shownText(`${label}. ${lockShown.acceptText}`),
      );
    } else if (questShown && !requestPlay && row.childElementCount === 1) {
      cardTapHint(row.firstElementChild, shownText(questAction?.tap));
    } else if (
      sentence &&
      !sealed &&
      row.childElementCount === 1 &&
      row.firstElementChild.dataset.blocked
    ) {
      blockedCard = true;
      panel.setAttribute("data-card-tap", "");
      row.firstElementChild.setAttribute("aria-label", sentence);
      row.firstElementChild.textContent = "";
    }
    const note = document.querySelector(".action-beat-note");
    const travel = travelPreview(world, questAction?.action ?? play, heading, shownText);
    let noteText = travel?.note ?? guide?.note ?? context?.note ?? "";
    let clueHeading = "";
    if (!travel && !noteText && !closed && !rested && !price && chosen.length === 1) {
      const clue = wildernessClue(world, actor, viewed, held ? "Stow" : playLabel(play, world));
      if (clue?.heading) clueHeading = shownText(clue.heading);
      else noteText = clue?.note || questReminder(world, actor, chosen[0], visible);
    }
    if (!closed && (viewed === AJAX_GRAVE || viewed === AJAX) && !masked(viewed) &&
        world.actors[actor].place === AJAX_GRAVE && world.actors[AJAX]?.fate?.state === "shade")
      noteText = "Bring Linen and the Camp’s Grave Tools here, then choose Bury on Ajax.";
    if (!closed && viewed === AJAX_GRAVE && !masked(viewed) && ajaxBuriedAtGrave(world)) {
      const grave = ajaxCrossing(world);
      noteText = [
        grave?.fareBy ? `Fare paid by ${nameOf(grave.fareBy)}` : "Lay Obols for passage",
        grave?.waterBy ? `Water from ${nameOf(grave.waterBy)}` : "Pour Water for his voice",
        grave?.breadBy ? `Bread from ${nameOf(grave.breadBy)}` : "Leave Bread for Ajax",
      ].join(" · ");
    }
    if (!closed && viewed === POLYNICES_GRAVE && !masked(viewed)) {
      const { level, offering, acceptedBy } = polynicesRitual(world);
      if (level >= 3) {
        let next = "";
        if (!world.polynicesRitual) next = "Waiting for the server’s ritual";
        else if (offering) next = acceptedBy.includes(actor) ? `Bring ${nameOf(offering)}` : "Seek his shade beyond the river";
        noteText = [`Grave level ${level}`, levelTier(level).label, next].filter(Boolean).join(" · ");
      }
    }
    if (abandonQuest) {
      panel.dataset.tier = "danger";
      panel.style.setProperty("--tier-color", "var(--danger)");
      noteText = `${shownQuestCaption(picked, false)}.`;
    }
    showActionBeatNote(note, {
      note: shownText(noteText),
      profileFor: !rested && !closed && !masked(viewed) && viewed,
    });
    const text = travel?.objective ? "" : abandonQuest ? "Discard this quest?" : clueHeading || sentence;
    heading.hidden = !text;
    writeActionMessage(
      heading.lastElementChild,
      text,
      JSON.stringify([choiceKey(), picked?.key, text]),
      name,
    );
    // A blocked reason ignores the tap that finishes typed words.
    if (sealed || blockedCard) actionReveal.finish();
    delete actionBeat.dataset.avatar;
    syncActionBeat();
    // A refused play reads its reason to a screen reader, as its button shows.
    const readout = refused
      ? shownText(`Not played: ${shownLabel(only, world)}. ${refused}`)
      : only && shownLabel(only, world);
    playReadoutEl.textContent = chosen.length
      ? [
          selectionName,
          minor?.title,
          travel?.objective ?? travel?.note ?? context?.note,
          clueHeading
            ? `${clueHeading} ${held ? "Stow" : readout}`
            : shownText(lockShown?.text) || readout || shownText(hint),
        ]
          .filter(Boolean)
          .join(". ")
      : picked
        ? shownText([minor?.title, shownQuestCaption(picked, false), noteText].filter(Boolean).join(". "))
        : "";
  }

  actionBeat.addEventListener(
    "click",
    (event) => {
      const button = event.target.closest("button");
      if (button?.dataset.blocked) return event.stopPropagation();
      if (
        !actionMessage ||
        event.target.closest("a[href]") ||
        (button && !event.currentTarget.hasAttribute("data-card-tap"))
      )
        return;
      if (!actionReveal.complete) {
        event.preventDefault();
        event.stopPropagation();
        actionReveal.finish();
      }
    },
    true,
  );

  return {
    showActionBeat,
    clearActionBeat,
    getBorrowedBeat: () => borrowedBeat,
    clearBorrowedBeat: () => {
      borrowedBeat = null;
    },
    hasAbandonQuest: () => Boolean(abandonQuest),
    clearAbandonQuest: () => {
      abandonQuest = null;
    },
    setHeldAt: (at) => {
      heldAt = at;
    },
    cancelAbandon,
    finishReveal: () => actionReveal.finish(),
    syncActionReveal,
    renderActions,
  };
}
