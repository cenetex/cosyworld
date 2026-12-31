import {
  STACK_CLEAR_MS,
  STACK_FADE_MS,
  STACK_LEAVE_MS,
  STACK_MS,
  STACK_NEARER,
  createBeatMotion,
} from "./beat-motion.mjs";
import { beatSummary, sceneBeats } from "./beats.mjs";
import {
  fadeGhost,
  fixedGhost,
  pinGhost,
  releaseGhosts,
} from "./card-ghost.mjs";
import { createTapGuard } from "./card-travel.mjs";
import { nameLetters } from "./card-names.mjs";
import {
  createRevealPainter,
  createTextReveal,
  letterSpans,
} from "./dialogue.mjs";
import { describeBeatCards } from "./dialogue-cards.mjs";
import { DREAM_TIER, withDream } from "./dream-card.mjs";
import { createEventStrip, splitTold, toldItems } from "./event-strip.mjs";
import { firstFoolBeat } from "./first-fool-view.mjs";
import { setStyle } from "./hand-dock.mjs";
import { imageUrl } from "./images.mjs";
import { localRuntime } from "./local-service.mjs";
import { count } from "./metrics.mjs";
import { SILENT_TEXT } from "./narrative.mjs";
import { playerGraveArt, shadeAppearance, showShade } from "./player-fate-art.mjs";
import { pondSignalBeat } from "./pond-signal-view.mjs";
import {
  phase,
  revealedBeat,
  tapPrompt,
} from "./presentation.mjs";
import { actionScene, questScreen } from "./quest-screen.mjs";
import { currentActor, nameOf, people, places } from "./rules.mjs";
import {
  renderRoomStatus,
  sharedNextLine,
  sharedSpeechState,
} from "./shared.mjs";
import { lineFacts } from "./talk-shots.mjs";
import { hiddenFor } from "./unlock-view.mjs";

export function frontBeatOf(front, viewer, shown = true, facts = null) {
  if (!front || !shown) return null;
  const line = front.line || null;
  if (!line && !front.silent) return null;
  const text = line?.text ?? "";
  const narrated = line?.kind === "narration" && Boolean(line.actorId) && !line.entityId;
  const speaker = narrated ? null : front.speakerId ?? line?.actorId ?? null;
  const partner = line?.targetId ?? facts?.listener ?? null;
  return {
    ...(facts && { ...(facts.notable && { notable: facts.notable }),
      mood: facts.mood, reaction: facts.reaction, strength: facts.strength }),
    speaker,
    listener: speaker === viewer ? partner : partner ?? viewer ?? null,
    text,
    silent: front.silent === true || ["", "…", SILENT_TEXT].includes(text.trim()),
    key: front.key,
  };
}

export function createBeatTracker(onBeatChange = () => {}) {
  let beat = null;
  return {
    get: () => beat,
    update(next) {
      const changed = next?.key !== beat?.key || next?.speaker !== beat?.speaker ||
        next?.silent !== beat?.silent || !next !== !beat;
      beat = next;
      if (changed) onBeatChange(beat);
      return changed;
    },
  };
}

export function createDialogueStack({
  dialogue,
  speechRow,
  beatBehind,
  actionBeat,
  actionPanelEl,
  cardActions,
  actionBeatHeading,
  speaker,
  storyStatusEl,
  speakerPortrait,
  beatCaptions,
  dialogueText,
  dialogueAdvance,
  speechHint,
  speechAnnouncement,
  liveLine,
  reducedMotion,
  node,
  beatIcon,
  namedSpan,
  frameFigure,
  elysiumPortrait,
  sleepView,
  reveal,
  speechText,
  speechSounds,
  characterSpeech,
  exchange,
  playQueue,
  sharedSession,
  seenCaptions,
  completedSpeech,
  getActionPanel,
  getWorld,
  getSelected,
  getRowCollapsed,
  getQuestOpen,
  getReviewing,
  setReviewing,
  getReviewBeat,
  setReviewBeat,
  getRestedChoice,
  setRestedChoice,
  getRestedRevision,
  getLineSeq,
  setLineSeq,
  getShownSceneLine,
  setShownSceneLine,
  setSpeechKey,
  setCompletedSpokenLine,
  localReplyPending,
  setStoryStatus,
  getCombatHeld,
  getSharedLineSeq,
  getSharedLineStart,
  isSharedAdvanceRequested,
  setSharedAdvanceRequested,
  readerState,
  ownPlayInFlight,
  syncLayering,
  syncSpeechPlayback,
  syncSharedLine,
  finishSpokenLine,
  render,
  renderScene,
  renderActions,
  packPrompt,
  cardIsCovered,
  known,
  sightKind = () => null,
  sightKey = () => "",
  displayName,
  voidSpeaker,
  tablePortrait,
  drawnPortrait,
  placeArt,
  cardArt,
  questArt,
  pipPrelude,
  pipReady,
  leaveToOpening,
  lineKey,
  sceneCards,
  onBeatChange = () => {},
}) {
  const frontBeat = createBeatTracker(onBeatChange);
  const {
    animate: animateStack,
    frontGhost,
    placePreviousBeat,
    playMotion,
    stackGhost,
  } = createBeatMotion({
    front: speechRow,
    behind: beatBehind,
    panel: actionBeat,
    dialogue,
    reduced: () => reducedMotion.matches,
    setStyle,
  });

  // Effect captions being written onto a card (inscribe()), with their pens.
  const inscribing = new Map();
  let shownCaptions = { key: null, count: 0 };
  let shownPhase = null;
  let announcedBeat = null;
  let readingNote = null;
  const eventStrip = createEventStrip();
  let frontCaptions = [];
  let stackView = { beats: [], frontIndex: -1, liveIndex: -1 };
  let stackRendered = { key: null, speaker: null, place: null };

  const replyStatus = dialogue.querySelector("#reply-status");
  const knowledge = dialogue.querySelector("#dialogue-knowledge");

  const choiceKey = () =>
    `${getSelected().join("+")}:${getQuestOpen()}:${getRowCollapsed()}`;

  function syncReplyStatus(room = getWorld().actors[currentActor(getWorld())].place) {
    const pendingReply = sharedSession
      ? sharedSession.state.queue?.some(entry => entry.status === "working") &&
        !sharedNextLine(readerState(), room, getSharedLineSeq() ?? getSharedLineStart() ?? -Infinity)
      : localReplyPending() && !exchange.hasUnreadLines;
    replyStatus.toggleAttribute("data-pending",
      Boolean(pendingReply && !getReviewing() && !sleepView.reading && !getQuestOpen()));
  }

  function nextSharedLine() {
    const line = getShownSceneLine();
    return sharedSession && line && !isSharedAdvanceRequested() &&
      sharedNextLine(readerState(), line.locationId, line.seq);
  }

  function resultReady() {
    return !sharedSession && !exchange.active && !ownPlayInFlight() &&
      getRestedChoice() !== null && getRestedRevision() !== getWorld().revision &&
      !speechRow.hidden && !dialogueAdvance.hidden;
  }

  function updateSpeechControls(complete) {
    complete &&= inscribing.size === 0;
    const reviewing = getReviewing();
    const { frontIndex, liveIndex } = stackView;
    const forward =
      reveal.morePages ||
      (reviewing && (frontIndex < liveIndex || choiceInStack())) ||
      (exchange.current && !exchange.waiting) ||
      nextSharedLine() || resultReady() || pipReady();
    const label = reviewing
      ? "Step forward to a later beat"
      : "Continue to the next beat";
    const dreamTap = sleepView.dreamTap;
    const held = !forward && complete && Boolean(document.getElementById("stage")?.hasAttribute("data-cutscene"));
    const ready = Boolean(forward) || held;
    const cue =
      dreamTap !== null
        ? tapPrompt(
            dreamTap,
            dreamTap !== "Finish",
            dreamTap === "Continue" ? "Continue the dream" : dreamTap || "Dream",
          )
        : tapPrompt(
            held ? "Next" : ready ? "Continue" : "",
            complete,
            held ? "End the scene" : ready ? label : "The latest beat",
          );
    const button = dialogueAdvance,
      hint = speechHint;
    button.dataset.revealing = String(
      dreamTap === null ? !complete : dreamTap === "Finish",
    );
    button.toggleAttribute(
      "aria-disabled",
      dreamTap === "" || (dreamTap === null && complete && !ready),
    );
    button.setAttribute("aria-label", cue.label);
    hint.toggleAttribute("data-advance", ["Continue", "Finish", "Next"].includes(cue.hint));
    hint.textContent = cue.hint;
    hint.hidden = button.hidden || !hint.textContent;
  }

  function presentPhase() {
    if (sleepView.reading) return "revealing";
    const world = getWorld();
    if (getRestedChoice() !== choiceKey()) setRestedChoice(null);
    const packAsk = Boolean(packPrompt()),
      chosen = getSelected().length > 0 || getQuestOpen() || packAsk;
    const rowCollapsed = getRowCollapsed();
    if (
      getRestedChoice() !== null &&
      getRestedRevision() !== world.revision &&
      !ownPlayInFlight() &&
      !exchange.active && !resultReady()
    )
      setRestedChoice(null);
    return phase({
      reviewing: getReviewing() && stackView.frontIndex < stackView.liveIndex,
      revealing:
        !reveal.complete ||
        exchange.hasNext ||
        inscribing.size > 0,
      raised: !rowCollapsed || packAsk,
      chosen: chosen && !pipReady(),
      rested: getRestedChoice() !== null,
    });
  }

  function syncPhase() {
    const actionPanel = getActionPanel();
    if (getReviewing() && actionPanel.hasAbandonQuest()) {
      actionPanel.clearAbandonQuest();
      renderActions();
    }
    actionPanel.syncActionReveal();
    if (presentPhase() !== shownPhase) renderActions();
    else syncActionBeat();
  }

  function returnToLive() {
    setReviewing(false);
    setReviewBeat(null);
    setLineSeq(
      sharedSession ? getSharedLineSeq() : (exchange.current?.seq ?? null),
    );
    syncSpeechPlayback();
    syncSharedLine();
    renderScene();
    if (!dialogueAdvance.hidden) dialogueAdvance.focus();
  }

  function renderBeatStack({ view, scene, visibleText }) {
    const world = getWorld();
    const reviewing = getReviewing();
    const sharedSpeech = sharedSession
      ? sharedSpeechState(sharedSession.state, scene.locationId)
      : null;
    if (sharedSpeech) setStoryStatus(sharedSpeech.status);
    syncReplyStatus(scene.locationId);
    const shared = Boolean(sharedSession);
    const viewer = currentActor(world);
    const sharedLineSeq = getSharedLineSeq();
    const liveThrough = sharedSession
      ? (sharedLineSeq ?? getSharedLineStart() ?? -Infinity)
      : exchange.active
        ? (exchange.current?.seq ?? -Infinity)
        : Infinity;
    const hiddenSpeech = (line) =>
      sleepView.hidesLine(line) ||
      (line.seq > liveThrough && (shared || line.turn === world.turn));
    // Queued shared plays commit before their words. While the room clock still
    // has lines to read, later turns' actions wait for their own scene.
    const shownTurn = sharedSession
      ? view.log.find((entry) => entry.seq === liveThrough)?.turn
      : undefined;
    const moreToRead =
      shownTurn !== undefined &&
      (!isSharedAdvanceRequested() || Boolean(sharedNextLine(readerState(), scene.locationId, liveThrough)));
    const hiddenAction = (entry) =>
      (moreToRead && entry.turn > shownTurn) ||
      // A zero-turn change joins the stack after the reply being read.
      // Its caption must leave that reply's Continue control in front.
      (!sharedSession && exchange.current && entry.seq > liveThrough);
    const scened = sceneBeats(view, {
      viewer,
      shared,
      held: getCombatHeld(),
      hiddenSpeech,
      hiddenAction,
    });
    const dreaming = sleepView.dream();
    const { read, told } = splitTold(scened);
    const dreamt = withDream(read, dreaming?.beat, {
      front: dreaming?.front,
    });
    const beats = dreamt.beats.map((beat) => revealedBeat(beat, visibleText));
    // A play without a caption leaves the previous turn in history until its reply arrives.
    const awaitingBeat = !shared && exchange.preparing && beats.at(-1)?.turn < world.turn;
    const liveIndex = awaitingBeat ? beats.length : beats.length - 1;
    let frontIndex = -1;
    if (reviewing) {
      const reviewBeat = getReviewBeat();
      frontIndex = beats.findIndex((beat) => beat.key === reviewBeat);
      const lineSeq = getLineSeq();
      if (frontIndex < 0 && lineSeq !== null)
        frontIndex = beats.findIndex((beat) => beat.line?.seq === lineSeq);
    }
    if (frontIndex < 0)
      frontIndex = dreamt.front >= 0 ? dreamt.front : liveIndex;
    const latestTold = told.at(-1)?.anchor ?? -Infinity;
    const passed = !reviewing && dreamt.front < 0 && (beats[frontIndex]?.anchor ?? Infinity) < latestTold;
    let front = passed ? null : beats[frontIndex] || null;
    if (!reviewing && !pipPrelude()) {
      const told = firstFoolBeat(world, front, known);
      if (readingNote?.run !== world.run?.seed) readingNote = { run: world.run?.seed, key: null };
      if (told !== front && (readingNote.key ??= front.key) === front.key) front = told;
      front = pondSignalBeat(world, front, known);
    }
    if (!reviewing && !sleepView.reading)
      eventStrip.show(world.run?.seed, toldItems([...told, front]));
    if (front?.actions?.length) front = { ...front, actions: [] };
    const behind = !passed && frontIndex > 0 ? beats[frontIndex - 1] : null;
    const behindLive = reviewing && (frontIndex < liveIndex || choiceInStack());
    stackView = { beats, frontIndex, liveIndex };
    // Measure the direction of the move before the cards change.
    const frontKey = front?.key ?? null;
    let direction = null;
    if (frontKey !== stackRendered.key) {
      const was = beats.findIndex((beat) => beat.key === stackRendered.key);
      direction =
        stackRendered.place !== scene.locationId || !stackRendered.key
          ? "arrive"
          : was < 0 || was < frontIndex
            ? "forward"
            : "back";
    }
    // The leaving cards are copies, so the real cards can change at once.
    releaseGhosts(speechRow.parentElement);
    const stepping = direction === "forward" || direction === "back";
    const ghost = {
      behind:
        (direction === "forward" || (stepping && reducedMotion.matches)) &&
        !beatBehind.hidden
          ? stackGhost(beatBehind)
          : null,
      front: stepping && !speechRow.hidden ? frontGhost(direction) : null,
    };
    // The stack clearing fades out over 200 ms: the whole panel when nothing
    // else stays in it, else the front card.
    if (!front && !speechRow.hidden)
      fadeGhost(
        fixedGhost(actionPanelEl.hidden ? dialogue : speechRow),
        {},
        STACK_CLEAR_MS,
      );
    stackRendered = {
      key: frontKey,
      speaker: front?.speakerId ?? null,
      place: scene.locationId,
    };
    const line = front?.line || null;
    setShownSceneLine(line);
    elysiumPortrait.observe(
      world,
      viewer,
      line && completedSpeech.has(lineKey(line, scene.locationId))
        ? line
        : null,
    );
    const text = front?.silent && !reviewing ? SILENT_TEXT : line?.text || "";
    // Narration tells the scene: no one is named as saying it.
    const narrated = line?.kind === "narration" && !line.speaker && Boolean(people[front?.speakerId]);
    speaker.textContent = narrated ? "" :
      voidSpeaker(front?.speakerId) ||
      visibleText(
        front
          ? line?.speaker ||
              front.label ||
              (front.speakerId ? nameOf(front.speakerId) : "")
          : "",
      );
    storyStatusEl.hidden = !front?.pending || behindLive;
    speechRow.setAttribute("aria-busy", String(!storyStatusEl.hidden));
    const ownAction =
      front &&
      !front.line &&
      !front.pending &&
      !front.dream &&
      front.actions.some((action) => action.seq === front.anchor) &&
      view.log.find(
        (entry) =>
          entry.seq === front.anchor &&
          entry.kind === "action" &&
          entry.actorId === front.speakerId,
      );
    const hiddenActor = ownAction && hiddenFor(world, viewer)?.id;
    const actionView =
      ownAction && !sightKey() &&
      actionScene(
        ownAction,
        (id) => id !== hiddenActor && !cardIsCovered(id),
      );
    const portraitId =
      (ownAction ? actionView?.actor : narrated ? scene.locationId : front?.speakerId) || null;
    const portraitBox = speakerPortrait;
    const portraitSource = beatPortrait(portraitId);
    const portraitKey = JSON.stringify([
      beatPortraitKey(portraitId),
      actionView,
      actionView?.here && placeArt(actionView.here),
      actionView && beatPortraitKey(actionView.to || actionView.target),
    ]);
    if (
      portraitBox.dataset.entity !== (portraitId || "") ||
      portraitBox.dataset.source !== portraitKey
    ) {
      portraitBox.dataset.entity = portraitId || "";
      portraitBox.dataset.source = portraitKey;
      releaseImages(portraitBox);
      portraitBox.replaceChildren();
      if (actionView) {
        portraitBox.dataset.kind = "action";
        portraitBox.append(questScreen(actionView, questArt));
      } else if (portraitId && portraitSource) {
        const image = node("img");
        image.alt = "";
        image.decoding = "async";
        image.src = portraitSource;
        if (!sightKind(portraitId)) showShade(image, world, portraitId);
        portraitBox.dataset.kind = people[portraitId] ? "avatar" : "scene";
        if (people[portraitId]) frameFigure(image);
        portraitBox.append(image);
      }
    }
    frontCaptions = (front?.actions || []).map((action) => action.text);
    const captions = beatCaptions;
    const captionKey = JSON.stringify([front?.key, front?.actions || []]);
    const kept =
      shownCaptions.key === front?.key ? shownCaptions.count : Infinity;
    if (front && !front.pending)
      shownCaptions = { key: front.key, count: front.actions.length };
    if (captions.dataset.key !== captionKey) {
      captions.dataset.key = captionKey;
      for (const item of captions.children) finishInscribing(item);
      captions.replaceChildren(
        ...(front?.actions || []).map((action, index) => {
          const item = node("span", undefined, "beat-caption");
          item.dataset.kind = action.kind;
          item.toggleAttribute(
            "data-primary",
            !front.line &&
              !front.pending &&
              !front.dream &&
              action.seq === front.anchor,
          );
          item.toggleAttribute(
            "data-named",
            action.text.startsWith(`${displayName(front.speakerId)} `),
          );
          item.append(beatIcon(action.icon), namedSpan(action.text));
          const key = JSON.stringify([action.seq, action.text]);
          if (
            index >= kept ||
            (!text && !front.pending && !reviewing && !seenCaptions.has(key))
          )
            inscribe(item, action.text);
          seenCaptions.add(key);
          return item;
        }),
      );
      while (seenCaptions.size > 200)
        seenCaptions.delete(seenCaptions.values().next().value);
    }
    captions.hidden = !front?.actions.length;
    const showFront = Boolean(front);
    if (knowledge) knowledge.textContent = reviewing ? "" : describeBeatCards(
      front?.cards, { displayName, cardIsCovered, speaker: front?.speakerId },
    );
    dialogue.dataset.behind = String(Boolean(behind));
    speechRow.hidden = !showFront;
    syncDialogueShown();
    if (front?.dream)
      speechRow.style.setProperty("--tier-color", DREAM_TIER.color);
    else speechRow.style.removeProperty("--tier-color");
    speechRow.dataset.beat = front?.dream
      ? "dream"
      : front?.line
        ? front.silent
          ? "silent"
          : "speech"
        : front?.pending
          ? "pending"
          : "action";
    dialogueText.hidden = !text;
    dialogueAdvance.hidden =
      !text &&
      !front?.actions.length &&
      !sleepView.dreamTap;
    speechHint.hidden = true;
    if (text) {
      const lineSpeaker = line.entityId || line.actorId || scene.locationId;
      const key = lineKey(line, scene.locationId);
      // A local line from an earlier turn that is still the latest beat was
      // already read; it stays whole instead of being written again.
      reveal.show(key, text, lineSpeaker, {
        instant:
          front.silent ||
          completedSpeech.has(key) ||
          (!sharedSession && !reviewing && line.turn !== world.turn),
      });
    } else {
      reveal.cancel();
      setCompletedSpokenLine(null);
      characterSpeech.clear({
        keepPrefetch: Boolean(localRuntime() && exchange.preparing),
      });
      setSpeechKey(null);
      speechText.forget();
      dialogueText.replaceChildren();
      const announce =
        front && !front.pending && front.actions.length
          ? `${visibleText(nameOf(front.speakerId))}: ${frontCaptions.join(" ")}`
          : "";
      if (announce && announcedBeat !== front.key) {
        announcedBeat = front.key;
        speechAnnouncement.textContent = announce;
      } else if (!announce) speechAnnouncement.textContent = "";
    }
    updateSpeechControls(reveal.pageComplete);
    const behindButton = beatBehind;
    behindButton.hidden = !behind;
    // A hidden card runs no animation, so its motion would never end.
    if (!behind) delete behindButton.dataset.motion;
    if (behind) {
      const summary = beatSummary(behind);
      summary.speaker =
        voidSpeaker(behind.speakerId) || visibleText(summary.speaker);
      const behindKey = JSON.stringify([
        behind.key,
        summary.text,
        summary.speaker,
        behind.speakerId,
        beatPortraitKey(behind.speakerId),
      ]);
      if (behindButton.dataset.key !== behindKey) {
        behindButton.dataset.key = behindKey;
        fillPortrait(
          behindButton.querySelector(".beat-behind-portrait"),
          behind.speakerId,
        );
        const words = behindButton.querySelector(".beat-behind-text");
        const first = behind.actions.at(-1);
        const caption = node("span", undefined, "beat-behind-caption");
        if (first) caption.append(beatIcon(first.icon), namedSpan(first.text));
        if (first && behindButton.dataset.beatKey === behind.key)
          inscribe(caption, first.text);
        behindButton.dataset.beatKey = behind.key;
        words.replaceChildren(
          node("strong", summary.speaker),
          ...(summary.speech
            ? [
                Object.assign(namedSpan(summary.speech), {
                  className: "beat-behind-speech",
                }),
              ]
            : []),
          ...(first ? [caption] : []),
        );
        behindButton.dataset.beat = behind.line ? "speech" : "action";
      }
      behindButton.setAttribute(
        "aria-label",
        `Step back to ${summary.speaker}: ${summary.speech || behind.actions.at(-1)?.text || ""}`,
      );
    }
    if (sharedSession) renderRoomStatus(sharedSession);
    frontBeat.update(frontBeatOf(front, viewer, showFront, lineFacts(world, front?.line, sharedSession?.state)));
    animateStack(direction, ghost);
    syncPhase();
  }

  // The main action uses the dialogue's pace. Added effects write in 300 to
  // 900 ms. A tap finishes the card; reduced motion shows it at once.
  function inscribe(item, text) {
    if (reducedMotion.matches) return;
    const words = node("span"),
      glyphs = letterSpans(text);
    words.append(...glyphs);
    nameLetters(glyphs, text, sceneCards());
    item.lastChild.replaceWith(words);
    const beat =
      Math.min(900, Math.max(300, text.length * 20)) / glyphs.length;
    const painter = createRevealPainter(words, { caret: false });
    const pen = createTextReveal({
      delay: item.hasAttribute("data-primary") ? undefined : () => beat,
      frame(value) {
        painter.paint(value);
        if (!value.complete || !inscribing.has(item)) return;
        item.classList.remove("inscribe");
        inscribing.delete(item);
        updateSpeechControls(reveal.pageComplete);
        syncPhase();
      },
    });
    item.classList.add("inscribe");
    inscribing.set(item, pen);
    painter.start(glyphs);
    pen.show(text, text, null);
    queueMicrotask(syncPhase);
  }

  function finishInscribing(only) {
    for (const item of only ? [only] : [...inscribing.keys()])
      inscribing.get(item)?.finish();
  }

  // The art for a beat's speaker: a person, a place, or an item.
  // Dropping the address lets the browser free the decoded picture now rather
  // than whenever the node is collected.
  function releaseImages(root) {
    if (!root) return;
    for (const image of root.querySelectorAll("img"))
      image.removeAttribute("src");
  }

  function fillPortrait(face, id) {
    releaseImages(face);
    face.replaceChildren();
    const source = beatPortrait(id);
    if (!source) return;
    const image = node("img");
    image.alt = "";
    image.decoding = "async";
    image.src = source;
    if (!sightKind(id)) showShade(image, getWorld(), id);
    face.dataset.kind =
      people[id] && !playerGraveArt(getWorld(), id) ? "avatar" : "scene";
    if (face.dataset.kind === "avatar") frameFigure(image);
    face.append(image);
  }

  function beatPortrait(id) {
    if (!id || sightKind(id) || (sightKey() && places[id]) || cardIsCovered(id)) return "";
    return imageUrl(
      people[id] && !playerGraveArt(getWorld(), id)
        ? tablePortrait(id)
        : places[id]
          ? placeArt(id)
          : cardArt(id),
      "card",
    );
  }

  const beatPortraitKey = (id) =>
    [id && !sightKind(id) && drawnPortrait(id) ? [id, elysiumPortrait.key] : beatPortrait(id),
      id && !sightKind(id) ? shadeAppearance(getWorld(), id) : null];

  // A ready or pending play, or words the player must see, are a beat in
  // front of the dialogue. The spoken beat settles behind it and comes back
  // forward when it leaves; reduced motion crossfades. The hand never moves.
  function syncDialogueShown() {
    dialogue.hidden = Boolean(document.querySelector("#travel.travelling[data-shore-walk]")) ||
      (speechRow.hidden && actionPanelEl.hidden && dialogue.dataset.behind !== "true");
    syncLayering();
  }

  // A held cutscene line has the screen alone, with no choice beat over it.
  function inCutscene() {
    return Boolean(document.getElementById("stage")?.matches("[data-cutscene], [data-rite-acting]"));
  }
  function choiceInStack() {
    return (
      !inCutscene() &&
      !getActionPanel()?.getBorrowedBeat() &&
      shownPhase === "choosing" &&
      (cardActions.childElementCount > 0 || !actionBeatHeading.hidden)
    );
  }

  function choiceInFront() {
    return choiceInStack() && !getReviewing() && !actionBeat.hidden;
  }

  function syncLiveBeat() {
    const { liveIndex, frontIndex } = stackView;
    // One live control, only while behind live, counting the newer beats.
    const newer = Math.max(0, liveIndex + Number(choiceInStack()) - frontIndex);
    liveLine.hidden = !getReviewing() || !newer;
    liveLine.dataset.live = String(liveLine.hidden);
    liveLine.querySelector(".beat-live-count").textContent = newer
      ? ` · ${newer}`
      : "";
    liveLine.setAttribute("aria-label", newer
      ? `Return to live dialogue · ${newer} newer`
      : "Return to live dialogue");
  }

  function showLiveChoice() {
    returnToLive();
    renderActions();
    if (choiceInStack())
      cardActions.querySelector("button:enabled")?.focus();
  }

  function syncActionBeat() {
    const panel = actionPanelEl,
      front = speechRow,
      show = !sleepView.reading && (
        Boolean(getActionPanel()?.getBorrowedBeat()) ||
        (shownPhase !== "revealing" &&
          !getReviewing() &&
          choiceInStack()));
    const drawn = Boolean(document.body.dataset.handExpanded);
    if (drawn) {
      syncLiveBeat();
      if (show && choiceInStack())
        dialogueAdvance.setAttribute("aria-label", "Step back in dialogue");
      else updateSpeechControls(reveal.pageComplete);
    }
    if (panel.hidden !== show) return;
    if (!drawn || sleepView.reading) {
      panel.hidden = !show;
      panel.parentElement.dataset.action = String(show);
      panel.parentElement.hidden &&= !show;
      return;
    }
    const still = reducedMotion.matches,
      moves = panel.parentElement.dataset.dropped !== "true",
      played = !show && getRestedChoice() !== null;
    // A play hands over to its beat at once: a copy of the box folding onto
    // a front card still waiting for words read as a second, empty box.
    const ghost =
      moves && !played && (show ? still && !front.hidden && front : panel)
        ? pinGhost(show ? front : panel, "4")
        : null;
    if (ghost && !show) {
      // The stack keeps its foot as it shrinks, and the leaving copy must
      // not hold the spoken beat behind it.
      ghost.style.top = "auto";
      ghost.style.bottom = `${panel.parentElement.clientHeight - panel.offsetTop - panel.offsetHeight}px`;
      ghost.classList.remove("action-panel");
    }
    panel.hidden = !show;
    panel.parentElement.dataset.action = String(show);
    syncDialogueShown();
    placePreviousBeat();
    if (!moves) return;
    if (still) return fadeGhost(ghost, {}, STACK_FADE_MS);
    playMotion(panel, show ? "arrive" : null);
    if (!front.hidden) playMotion(front, show ? "settle" : "return");
    fadeGhost(ghost, { transform: STACK_NEARER }, STACK_LEAVE_MS);
  }

  function stepBack() {
    finishInscribing();
    const { beats, frontIndex } = stackView;
    const beat =
      beats[Math.min(beats.length - 1, frontIndex - Number(!choiceInFront()))];
    if (!beat) return false;
    count("scrollback.open");
    setReviewing(true);
    syncSpeechPlayback();
    setReviewBeat(beat.key);
    if (beat.line) setLineSeq(beat.line.seq);
    renderScene();
    return true;
  }

  function stepForward() {
    if (!getReviewing()) return false;
    const next = stackView.frontIndex + 1;
    if (
      next > stackView.liveIndex ||
      (next === stackView.liveIndex &&
        (!choiceInStack() || !stackView.beats[next]))
    ) {
      showLiveChoice();
      return true;
    }
    const beat = stackView.beats[next];
    setReviewBeat(beat.key);
    if (beat.line) setLineSeq(beat.line.seq);
    renderScene();
    return true;
  }

  // Tap the front card: finish the line, step toward live, or move the
  // exchange on to its next speaker.
  function advanceFront() {
    const shownSceneLine = getShownSceneLine();
    if (!dialogueText.hidden && !reveal.pageComplete) {
      count("line.finish_early");
      reveal.finish();
      speechSounds.stop();
      return;
    }
    if (!dialogueText.hidden && reveal.nextPage()) {
      updateSpeechControls(false);
      return;
    }
    if (stepForward()) return;
    if (pipReady()) return leaveToOpening();
    if (resultReady()) {
      setRestedChoice(null);
      return renderScene();
    }
    if (exchange.current || (sharedSession && shownSceneLine)) {
      if (sharedSession ? !nextSharedLine() : exchange.waiting) return;
      count("line.skip");
      characterSpeech.clear();
      syncSpeechPlayback();
      finishSpokenLine();
      if (sharedSession) {
        setSharedAdvanceRequested(true);
        syncSharedLine();
        renderScene();
        queueMicrotask(() => playQueue.flush());
      } else {
        if (!exchange.hasNext && exchange.read) setRestedChoice(null);
        exchange.advance();
      }
      updateSpeechControls(reveal.pageComplete);
    }
  }

  liveLine.onclick = showLiveChoice;
  document.addEventListener("cosy:scene-change", () => {
    syncActionBeat();
    updateSpeechControls(reveal.pageComplete);
  });
  const tapGuard = createTapGuard();
  document.addEventListener("click", (event) => {
    if (!dialogue.contains(event.target)) tapGuard.clear();
  }, true);
  dialogue.addEventListener(
    "click",
    (event) => {
      if (event.detail && event.target.closest("#action-beat, #speech-row")) {
        if (tapGuard.refuses(event.timeStamp, Boolean(event.target.closest("#action-beat")))) {
          event.preventDefault();
          return event.stopPropagation();
        }
      }
      if (!event.target.closest("#speech-row")) return;
      if (sleepView.dreamTap !== null) {
        event.stopPropagation();
        if (sleepView.dreamTap) sleepView.tap();
        return;
      }
      if (!choiceInFront()) return;
      event.stopPropagation();
      stepBack();
    },
    true,
  );
  beatBehind.onclick = stepBack;
  // The portrait, name and words share the same advance control.
  speechRow.addEventListener(
    "click",
    (event) => {
      if (inscribing.size) {
        event.stopPropagation();
        return finishInscribing();
      }
      if (event.target.closest("#voice-retry")) return;
      if (reveal.pageComplete) document.dispatchEvent(new Event("cosy:scene-next"));
      advanceFront();
    },
    true,
  );
  // ↑ steps back in time and ↓ toward live, from the stack or the open scene.
  document.addEventListener("keydown", (event) => {
    if (
      !["ArrowUp", "ArrowDown"].includes(event.key) ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      document.querySelector("dialog[open], .world-menu:popover-open")
    )
      return;
    const target = event.target;
    // A chosen hand card or the action beat's buttons step the stack too.
    if (target !== document.body && !target.closest?.(".dialogue, #hand"))
      return;
    const moved = event.key === "ArrowUp" ? stepBack() : stepForward();
    if (moved) event.preventDefault();
  });
  {
    const scrollableInDirection = (target, dy) => {
      for (let el = target instanceof Element ? target : target?.parentElement; el && el !== dialogue; el = el.parentElement) {
        if (el.scrollHeight <= el.clientHeight + 1) continue;
        const overflow = getComputedStyle(el).overflowY;
        if (overflow !== "auto" && overflow !== "scroll") continue;
        if (dy > 0 ? el.scrollTop + el.clientHeight < el.scrollHeight - 1 : el.scrollTop > 1) return true;
      }
      return false;
    };
    let wheelAt = 0;
    dialogue.addEventListener(
      "wheel",
      (event) => {
        // A sideways scroll of the hand never steps the stack.
        if (event.ctrlKey || document.querySelector("dialog[open], .world-menu:popover-open")) return;
        if (Math.abs(event.deltaY) < 4) return;
        if (Math.abs(event.deltaX) >= Math.abs(event.deltaY)) return;
        if (scrollableInDirection(event.target, event.deltaY)) return;
        event.preventDefault();
        if (performance.now() - wheelAt < STACK_MS + 100) return;
        wheelAt = performance.now();
        if (event.deltaY < 0) stepBack();
        else stepForward();
      },
      { passive: false },
    );
    // Swipe down brings the earlier card forward; swipe up steps toward live.
    let touch = null;
    dialogue.addEventListener(
      "touchstart",
      (event) => {
        const point = event.touches[0];
        touch = point ? { x: point.clientX, y: point.clientY, target: event.target } : null;
      },
      { passive: true },
    );
    dialogue.addEventListener("touchend", (event) => {
      const point = event.changedTouches[0];
      if (!touch || !point) return;
      const dx = point.clientX - touch.x,
        dy = point.clientY - touch.y,
        origin = touch.target;
      touch = null;
      if (document.querySelector("dialog[open], .world-menu:popover-open")) return;
      if (Math.abs(dy) < 32 || Math.abs(dy) < Math.abs(dx)) return;
      if (scrollableInDirection(origin, -dy)) return;
      const moved = dy > 0 ? stepBack() : stepForward();
      if (moved && event.cancelable) event.preventDefault();
    });
  }

  return {
    choiceKey,
    updateSpeechControls,
    syncReplyStatus,
    presentPhase,
    syncPhase,
    returnToLive,
    renderBeatStack,
    finishInscribing,
    releaseImages,
    beatPortraitKey,
    syncActionBeat,
    advanceFront,
    getShownPhase: () => shownPhase,
    setShownPhase: (value) => {
      shownPhase = value;
    },
    getAnnouncedBeat: () => announcedBeat,
    setAnnouncedBeat: (value) => {
      announcedBeat = value;
    },
    getFrontCaptions: () => frontCaptions,
    getFrontBeat: frontBeat.get,
  };
}
