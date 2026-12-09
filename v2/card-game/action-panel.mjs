import { showActionBeatNote } from "./action-beat-note.mjs";
import {
  playButtonLabel,
  renderCardDescriptor,
  renderPlayButtons,
} from "./card-descriptor.mjs";
import { TAP_GUARD_MS } from "./card-travel.mjs";
import {
  TOO_MANY_ITEMS,
  asleepReason,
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
import { firstFoolNote } from "./first-fool-view.mjs";
import { inspectClosedCards } from "./locked-box.mjs";
import { PACK_REVEAL_ONE } from "./pack-opening.mjs";
import { pondSignalNote } from "./pond-signal-view.mjs";
import {
  actionTapVerb,
  refusalLabel,
  refusalSentence,
  tapPrompt,
} from "./presentation.mjs";
import { pickedQuestAction } from "./quest-action.mjs";
import {
  isTarotKey,
  offerWords,
  questTier,
  tarotBack,
} from "./quest-card.mjs";
import { actionScene, questScreen } from "./quest-screen.mjs";
import { cardLevel, levelTier } from "./rarity.mjs";
import {
  currentActor,
  legalActions,
  nameOf,
  people,
  places,
  priorRefusal,
  talkRewardPreview,
  talkRewardTier,
  returnsPondLamp,
  things,
} from "./rules.mjs";

export function createActionPanel({
  actionBeat,
  cardActionsEl,
  selectionNameEl,
  playStatusEl,
  playReadoutEl,
  playDock,
  settingsScreen,
  reducedMotion,
  node,
  elysiumPortrait,
  cardDrawings,
  pack,
  getWorld,
  getSelected,
  getDragging,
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
  placeArt,
  beatPortraitKey,
  releaseImages,
  pipPrelude,
  selectionBlocked,
  commitAction,
  showItemView,
  uncover,
  notice,
  choiceKey,
}) {
  let actionMessage;
  let borrowedBeat = null;
  let keptBorrowedBeat = null;
  let abandonQuest = null,
    heldAt = -Infinity;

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
    const cards = document.querySelector(".action-beat-cards"),
      key = JSON.stringify([
        recipe,
        here,
        verb,
        ids,
        ids.map(beatPortraitKey),
        actionView,
        asScene,
      ]);
    // The memo is a digest, not the key: the key names the cards in play, and
    // a card the traveler has not discovered must not be named in the page.
    const digest = Array.from(key).reduce(
      (hash, char) => (Math.imul(hash, 31) + char.charCodeAt(0)) | 0,
      7,
    );
    if (cards.dataset.cards === String(digest)) return;
    cards.dataset.cards = String(digest);
    releaseImages(cards);
    if (actionView) {
      cards.replaceChildren(questScreen(actionView, questArt, asScene));
      return;
    }
    if (recipe) {
      const scene = questScreen(
        {
          kind: "item",
          actor: ids.at(-2),
          here: ids.at(-1),
          target: ids[0],
          items: ids.slice(0, -2),
        },
        questArt,
      );
      scene.dataset.recipe = "true";
      cards.replaceChildren(scene);
      return;
    }
    const [actor, ...others] = ids;
    const items = others.filter((id) => things[id]);
    const other = others.find((id) => people[id]);
    const target =
      items[0] || other || others.find((id) => places[id]) || here;
    const kind = items.length ? "item" : other ? "person" : "place";
    const to = items.length ? other : null;
    if (!actor) return cards.replaceChildren();
    cards.replaceChildren(
      questScreen({ actor, kind, target, here, verb, items, to }, questArt),
    );
  }

  // Another part of the table, such as the ☰ menu, can borrow the action
  // beat: { avatar, cards: [{ src, level, color, lit, ground }], name, info,
  // message, note, edit?: { key, label, value, onInput }, buttons: [{ label, id, run }] }.
  // The name and its info line read in
  // the middle, then the note; the buttons sit on the right, and a beat may
  // have none. It replaces the play's beat until cleared.
  function showActionBeat(beat) {
    borrowedBeat = beat;
    if (keptBorrowedBeat) keptBorrowedBeat = beat;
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
    const single = !borrowedBeat.edit && borrowedBeat.buttons.length === 1,
      combined = single && borrowedBeat.avatar;
    renderCardDescriptor(borrowedBeat, {
      placeArt,
      showNote: showActionBeatNote,
      showMessage: combined
        ? (root) =>
            writeActionMessage(
              root,
              borrowedBeat.message ??
                [borrowedBeat.name, borrowedBeat.info]
                  .filter(Boolean)
                  .join(" · "),
              JSON.stringify(borrowedBeat),
              borrowedBeat.name,
            )
        : undefined,
    });
    if (!combined) {
      actionReveal.cancel();
      actionMessage = null;
    }
    const button = single && cardActionsEl.firstElementChild;
    if (button?.disabled) {
      // A reason is the corner cue in its own words, as Locked is.
      actionBeat.dataset.cardTap = "hint";
      button.removeAttribute("aria-label");
      for (const key of ["tapVerb", "tapName", "tapHint", "revealing"])
        delete button.dataset[key];
    } else if (button) cardTapHint(button);
    syncActionReveal();
    syncActionBeat();
  }

  function paintActionTap(button, complete) {
    const cue = tapPrompt(
      button.dataset.tapVerb,
      complete,
      button.dataset.tapName,
      (word) =>
        word !== "The" &&
        Object.keys(people).some((id) => nameOf(id).split(" ")[0] === word),
    );
    const revealing = String(!complete);
    if (button.dataset.revealing !== revealing)
      button.dataset.revealing = revealing;
    if (button.dataset.tapHint !== cue.hint) button.dataset.tapHint = cue.hint;
    if (button.getAttribute("aria-label") !== cue.label)
      button.setAttribute("aria-label", cue.label);
    if (actionBeat.dataset.cardTap === "hint" && button.textContent !== cue.hint)
      button.textContent = cue.hint;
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
    actionBeat.dataset.cardTap = "hint";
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
      getDragging().length > 0 || !rowCollapsed || settingsScreen.open,
    );
    syncLayering();
    if (borrowedBeat) return showBorrowedBeat();
    const rested = shownPhase !== "choosing";
    const packAsk = !rested ? prompt : null;
    const chosen = packAsk ? [] : selected;
    const { actions: offered, hint } = cardActions(world, chosen);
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
      !selected.length &&
      isTarotKey(questOpen) &&
      cardIsCovered(questOpen)
        ? questOpen
        : null;
    const closed = chosen.some(cardIsClosed) || Boolean(coveredPick);
    const sealed = !rested && closed;
    const lockShown = sealed
      ? inspectClosedCards(world, chosen, coveredPick, cardIsCovered, known)
      : null;
    const openingBox = lockShown?.reveal;
    const actions = lockShown?.accept
      ? [lockShown.accept]
      : rested || closed
        ? []
        : ready;
    const clientText = packAsk
      ? packAsk.text
      : !rested &&
          selected.length === 1 &&
          things[selected[0]]?.view &&
          !cardIsClosed(selected[0])
        ? `Look at ${theName(selected[0])} up close.`
        : "";
    // An Ask, Trade or Invite of a sleeping resident says so (rules 100).
    // Its names go through the same discovery screen as every other word: a
    // card the traveler has not found is not named (rules 133).
    const asleepWords =
      !rested && !closed && !actions.length && asleepReason(world, chosen);
    const asleep = asleepWords && visibleText(asleepWords);
    // A Take refused for space says why in the context button (#2018). It
    // plays nothing; the cards stay as they are.
    const crowded =
      !rested &&
      !closed &&
      hint === TOO_MANY_ITEMS &&
      selected.find((id) => things[id]);
    const crowdedWords =
      crowded &&
      `You can carry three items. Put one down to take ${theName(crowded).toLowerCase()}.`;
    const noPlay =
      !rested &&
      !closed &&
      !questOpen &&
      !rowCollapsed &&
      !actions.length &&
      !asleep &&
      !crowded &&
      !clientText &&
      selected.length > 0 &&
      visibleText(hint ?? "");
    const selectionName = selected
      .map((id) => (cardIsClosed(id) ? "Closed box" : displayName(id)))
      .join(" + ");
    selectionNameEl.textContent = selected.length
      ? selectionName
      : "Card actions";
    // The beat shows the cards being played and says what the play will do.
    const heading = document.querySelector(".action-beat-heading"),
      actor = currentActor(world),
      name = nameOf(actor),
      // The chosen quest card names itself, as a play does.
      questShown =
        !selected.length && !rested && !coveredPick ? pickedQuest() : null,
      blockedPrior =
        actions.length === 1 ? priorRefusal(world, actor, actions[0]) : "",
      sentence = lockShown
        ? lockShown.text
        : questShown
          ? questShown.offer
            ? offerWords(questShown, known)
            : shownQuestCaption(questShown, false)
          : (
              (blockedPrior &&
                (actions[0].kind === "talk"
                  ? blockedPrior
                  : `${nameOf(actions[0].target)} already declined. ${blockedPrior}`)) ||
              (actions[0] && playText(actions[0])) ||
              clientText ||
              // A blocked play's reason is the card's own words.
              asleep ||
              crowdedWords ||
              noPlay ||
              ""
            ).replace(/\b(the|an?) (?:the|an?) /giu, "$1 ");
    heading.hidden = !sentence;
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
      playLabel(actions[0], world),
      lockShown?.recipe,
      lockShown
        ? coveredPick
          ? { kind: "arcanum", art: tarotBack(pickedQuest()?.face) }
          : lockShown.curse
            ? { kind: "arcanum", art: `./assets/fates/${lockShown.fate || "death"}.webp` }
            : { kind: "place", target: lockShown.id, covered: true }
        : packAsk
          ? // The pack is the carved back, as any unknown card is.
            { kind: "place", target: pack.ids[0], covered: true }
          : questShown
            ? questView(questShown)
            : actions[0]
              ? actionScene(
                  {
                    actorId: actor,
                    verb: actions[0].kind,
                    itemId: actions[0].item,
                    targetId: actions[0].target,
                    receiveId: actions[0].receive,
                    locationId:
                      actions[0].kind === "move" ? actions[0].target : here,
                  },
                  known,
                )
              : null,
      !packAsk && (!lockShown || Boolean(coveredPick) || Boolean(lockShown.curse)),
    );
    // A quest keeps its own tier; other plays take the rarest selected card.
    const renderedActions = actions.map((action) => {
      const shared =
        sharedRefusal?.key === action.key ? sharedRefusal.reason : "";
      const local = shared ? "" : priorRefusal(world, actor, action);
      const refused = shared || local;
      const talkReward =
        !refused && action.kind === "talk"
          ? talkRewardPreview(world, actor, action.target)
          : null;
      const tier = talkReward
        ? talkRewardTier(world, actor, action.target)
        : null;
      const blockedLabel =
        local && action.kind === "talk"
          ? "Already spoken"
          : local && actions.length === 1
            ? "Already declined"
            : refusalLabel(refused);
      return {
        action,
        refused,
        talkReward,
        tier,
        disabled: !refused && selectionBlocked(),
        label: elysiumPortrait.text(
          refused ? blockedLabel : playLabel(action, world),
        ),
        title: elysiumPortrait.text(
          refused || lockShown?.acceptText || playText(action),
        ),
      };
    });
    const talkBoost = renderedActions.reduce(
      (top, item) =>
        item.tier && (!top || item.tier.rank > top.tier.rank) ? item : top,
      null,
    );
    const rarest = questShown
      ? questTier(questShown, world, known)
      : [
          ...involved.map((id) => levelTier(cardLevel(world, id))),
          ...(talkBoost ? [talkBoost.tier] : []),
        ].reduce(
          (top, tier) => (tier.rank > top.rank ? tier : top),
          levelTier(0),
        );
    actionBeat.dataset.tier = rarest.id;
    if (talkBoost) actionBeat.dataset.talkReward = talkBoost.talkReward;
    else delete actionBeat.dataset.talkReward;
    actionBeat.style.setProperty("--tier-color", rarest.color);
    const revision = world.revision;
    renderPlayButtons(
      row,
      renderedActions,
      elysiumPortrait.text(sentence),
      (action, renderedAt) => commitAction(action, revision, renderedAt),
    );
    if (packAsk) {
      const reveal = node("button", packAsk.label, "card-primary");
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
    const picked = !rested && !coveredPick ? pickedQuest() : null;
    const questAction = pickedQuestAction(
      picked,
      picked ? legalActions(world) : [],
      revision,
      abandonQuest,
    );
    if (abandonQuest !== questAction?.confirmKey) abandonQuest = null;
    if (questAction) {
      const { action, label, confirmKey } = questAction;
      const button = node(
        "button",
        label,
        confirmKey ? "card-action" : "card-primary",
      );
      button.type = "button";
      if (!confirmKey) button.dataset.action = action.kind;
      else {
        button.dataset.dropQuest = String(picked.index);
        button.dataset.destructive = "";
      }
      button.title = questAction.title;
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
      !cardIsCovered(viewed) &&
      !sealedReason(world, viewed) &&
      !asleepReason(world, selected) &&
      hint !== TOO_MANY_ITEMS
    ) {
      const look = node("button", "Look", "card-action");
      look.type = "button";
      look.dataset.look = viewed;
      look.title = `Look at ${theName(viewed)} up close`;
      look.onclick = () => showItemView(viewed);
      row.append(look);
    }
    if (sealed && !lockShown.accept) {
      const why = node(
        "button",
        openingBox ? PACK_REVEAL_ONE : lockShown.status,
        "card-action",
      );
      why.type = "button";
      why.disabled = Boolean(openingBox) && selectionBlocked();
      why.title = lockShown.text;
      if (openingBox) {
        why.dataset.openBox = openingBox;
        why.onclick = () => {
          if (
            !selectionBlocked() &&
            (getSelected().includes(openingBox) ||
              getQuestOpen() === openingBox) &&
            cardIsCovered(openingBox)
          ) {
            // The replacement action must not catch a second tap on Open.
            setLastPlayAt(performance.now());
            uncover(openingBox);
          }
        };
      } else {
        blockPlay(why, "gate");
        why.setAttribute("aria-label", `${lockShown.status}. ${lockShown.text}`);
      }
      row.append(why);
      cardTapHint(why, openingBox ? PACK_REVEAL_ONE : lockShown.status);
    }
    for (const [reason, kind] of [
      [asleep, "asleep"],
      [crowdedWords, "carry"],
      [!row.childElementCount && noPlay, "hint"],
    ]) {
      if (!reason) continue;
      const blocked = node("button", reason, "card-primary");
      blocked.type = "button";
      blockPlay(blocked, kind);
      row.append(blocked);
    }
    let message = heading.lastElementChild,
      blockedCard = false;
    const only = actions.length === 1 ? actions[0] : null;
    if (
      sentence &&
      row.childElementCount === 1 &&
      !row.firstElementChild.dataset.blocked &&
      !lockShown?.accept &&
      (only || packAsk || openingBox || row.firstElementChild.dataset.look)
    ) {
      const button = row.firstElementChild,
        label = playButtonLabel(button);
      panel.setAttribute("data-card-tap", "");
      if (only?.kind === "wait" && !only.label && !only.guards)
        button.dataset.waitSentence = "";
      nameActionTap(
        button,
        openingBox
          ? PACK_REVEAL_ONE
          : packAsk
            ? packAsk.label
            : actionTapVerb(only, label),
        only?.label === "Wake" ? sentence : label,
      );
      message = button;
      heading.hidden = true;
    } else if (lockShown?.accept) {
      cardTapHint(
        row.firstElementChild,
        "Accept quest",
        `Accept quest. ${lockShown.acceptText}`,
      );
    } else if (questShown && row.childElementCount === 1) {
      cardTapHint(row.firstElementChild, questAction?.tap);
    } else if (
      sentence &&
      !sealed &&
      row.childElementCount === 1 &&
      row.firstElementChild.dataset.blocked
    ) {
      // A blocked play is the same full card. Its reason is the card's words;
      // beside a play or quest named above, the reason is the corner cue.
      blockedCard = true;
      if (!lockShown && !questShown && !actions[0] && !clientText) {
        panel.setAttribute("data-card-tap", "");
        message = row.firstElementChild;
        heading.hidden = true;
      } else panel.dataset.cardTap = "hint";
    }
    const draw =
      !rested && viewed && !cardIsCovered(viewed) && cardDrawings.button(world, viewed);
    if (draw) {
      const button = node("button", draw.label, "card-action");
      button.type = "button";
      button.dataset.draw = viewed;
      button.disabled = Boolean(draw.blocked);
      if (draw.press) button.onclick = draw.press;
      row.append(button);
    }
    const note = document.querySelector(".action-beat-note");
    let noteText =
      !rested && !packAsk && !lockShown && !picked && !pipPrelude()
        ? (only?.kind === "give" && returnsPondLamp(world, only)
            ? ""
            : pondSignalNote(world, known, selected)) ||
          firstFoolNote(world, known)
        : "";
    if (abandonQuest) {
      panel.dataset.tier = "danger";
      panel.style.setProperty("--tier-color", "var(--danger)");
      noteText = `${shownQuestCaption(picked, false)}.`;
    }
    showActionBeatNote(note, {
      note: noteText,
      profileFor: !rested && !closed && viewed,
    });
    const text = abandonQuest
      ? "Discard this quest?"
      : elysiumPortrait.text(sentence);
    writeActionMessage(
      message,
      text,
      JSON.stringify([choiceKey(), picked?.key, text]),
      name,
    );
    // A blocked reason ignores the tap that finishes typed words.
    if (sealed || blockedCard) actionReveal.finish();
    delete actionBeat.dataset.avatar;
    // A refused play whose cards are no longer chosen says so on the status
    // line, briefly, as its button would.
    const aside =
      sharedRefusal && !actions.some((a) => a.key === sharedRefusal.key);
    if (aside)
      notice(
        `Not played: ${sharedRefusal.label}. ${refusalSentence(sharedRefusal.reason)}`,
        "rejected",
      );
    else if (playStatusEl.dataset.playStatus === "rejected") notice("");
    syncActionBeat();
    // A refused play reads its reason to a screen reader, as its button shows.
    const readout = (a) =>
      refusedPlay(a)
        ? `Not played: ${playLabel(a)}. ${refusedPlay(a)}`
        : playLabel(a);
    playReadoutEl.textContent = chosen.length
      ? [
          selectionName,
          lockShown?.text || actions.map(readout).join(". ") || crowdedWords || hint,
        ]
          .filter(Boolean)
          .map(elysiumPortrait.text)
          .join(". ")
      : picked
        ? shownQuestCaption(picked, false)
        : "";
  }

  actionBeat.addEventListener(
    "click",
    (event) => {
      const button = event.target.closest("button");
      if (button?.dataset.blocked) {
        if (button.title) notice(button.title);
        return event.stopPropagation();
      }
      if (
        !actionMessage ||
        event.target.closest("a[href]") ||
        (button && !event.currentTarget.hasAttribute("data-card-tap"))
      )
        return;
      if (!actionReveal.complete) {
        event.stopPropagation();
        actionReveal.finish();
        return;
      }
      if (!button && event.currentTarget.hasAttribute("data-card-tap"))
        cardActionsEl
          .querySelector("button:enabled:not([data-blocked]):not([data-draw])")
          ?.click();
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
