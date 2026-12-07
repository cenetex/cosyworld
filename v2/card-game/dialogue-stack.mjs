import {
  STACK_CLEAR_MS,
  STACK_FADE_MS,
  STACK_LEAVE_MS,
  STACK_MS,
  STACK_NEARER,
  createBeatMotion,
} from "./beat-motion.mjs";
import { beatSummary, sceneBeats, withPending } from "./beats.mjs";
import {
  fadeGhost,
  fixedGhost,
  pinGhost,
  releaseGhosts,
} from "./card-ghost.mjs";
import { nameLetters } from "./card-names.mjs";
import {
  createRevealPainter,
  createTextReveal,
  letterSpans,
} from "./dialogue.mjs";
import { DREAMING_LABEL, DREAM_TIER, withDream } from "./dream-card.mjs";
import { firstFoolBeat } from "./first-fool-view.mjs";
import { paintGlimpse } from "./glimpse-card.mjs";
import { setStyle } from "./hand-dock.mjs";
import { imageUrl } from "./images.mjs";
import { localRuntime } from "./local-service.mjs";
import { count } from "./metrics.mjs";
import { SILENT_TEXT } from "./narrative.mjs";
import { playerGraveArt } from "./player-fate-art.mjs";
import { pondSignalBeat } from "./pond-signal-view.mjs";
import {
  THINKING_GRACE_MS,
  holdDialogueChoice,
  phase,
  revealedBeat,
  showPendingSpeech,
  tapPrompt,
} from "./presentation.mjs";
import { actionScene, questScreen } from "./quest-screen.mjs";
import { currentActor, nameOf, people, places } from "./rules.mjs";
import {
  renderRoomStatus,
  sharedNextLine,
  sharedSpeechState,
} from "./shared.mjs";
import { hiddenFor } from "./unlock-view.mjs";
import { nextSpeaker } from "./scene.mjs";

const THINKING_CONFIRM_MS = 3000;

export function createDialogueStack({
  dialogue,
  speechRow,
  beatBehind,
  actionBeat,
  actionPanelEl,
  cardActions,
  actionBeatHeading,
  playStatus,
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
  getStoryStatus,
  setStoryStatus,
  getPendingSpeaker,
  getCombatHeld,
  getSharedLineSeq,
  getSharedLineStart,
  isSharedAdvanceRequested,
  setSharedAdvanceRequested,
  isSharedSending,
  getSharedPlay,
  ownSharedEntry,
  readerState,
  onlyWordsPending,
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
  displayName,
  voidSpeaker,
  tablePortrait,
  drawnPortrait,
  placeArt,
  cardArt,
  questArt,
  pipPrelude,
  lineKey,
  sceneCards,
}) {
  const {
    animate: animateStack,
    foldGhost,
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
  // Since when only committed plays' words have kept the Thinking card.
  let thinkingSince = null;
  let thinkingGrace = null;
  let announcedBeat = null;
  let frontCaptions = [];
  let queuedChoice = false;
  let stackView = { beats: [], frontIndex: -1, liveIndex: -1, pending: null };
  let stackRendered = { key: null, speaker: null, place: null };
  // The Thinking card cancels in two taps: the first asks, the second
  // cancels. A pause, Escape or a tap elsewhere puts it back.
  let thinkingArmed = false,
    thinkingTimer = null;

  const choiceKey = () =>
    `${getSelected().join("+")}:${getQuestOpen()}:${getRowCollapsed()}`;

  function replyPending() {
    const shownSceneLine = getShownSceneLine();
    return sharedSession
      ? Boolean(
          shownSceneLine &&
            getStoryStatus() === "pending" &&
            !sharedNextLine(
              readerState(),
              shownSceneLine.locationId,
              shownSceneLine.seq,
            ),
        )
      : exchange.waiting;
  }

  function updateSpeechControls(complete) {
    complete &&= inscribing.size === 0;
    const reviewing = getReviewing();
    const shownSceneLine = getShownSceneLine();
    const waiting = !reviewing && replyPending() && !reveal.morePages;
    const { frontIndex, liveIndex, pending } = stackView;
    const own = frontIndex === liveIndex && pending?.own;
    const cancel =
      own?.cancel &&
      (thinkingArmed ? "Confirm" : own.committed ? "Stop waiting" : "Cancel");
    const sharedForward =
      sharedSession &&
      shownSceneLine &&
      !isSharedAdvanceRequested() &&
      (ownPlayInFlight() ||
        sharedNextLine(
          readerState(),
          shownSceneLine.locationId,
          shownSceneLine.seq,
        ));
    const forward =
      reveal.morePages ||
      (reviewing && (frontIndex < liveIndex || choiceInStack())) ||
      exchange.hasNext ||
      sharedForward ||
      queuedChoice ||
      (getRestedChoice() !== null && Boolean(exchange.current));
    const label = reviewing
      ? "Step forward to a later beat"
      : "Continue to the next beat";
    const dreamTap = sleepView.dreamTap;
    const cue =
      dreamTap !== null
        ? tapPrompt(
            dreamTap,
            dreamTap !== "Finish",
            dreamTap === "Continue" ? "Continue the dream" : dreamTap || "Dream",
          )
        : cancel
          ? tapPrompt(cancel, true, cancel === "Cancel" ? "Cancel play" : cancel)
          : tapPrompt(
              forward && !waiting ? "Continue" : "",
              complete,
              forward ? label : "The latest beat",
            );
    const button = dialogueAdvance,
      hint = speechHint;
    button.dataset.revealing = String(
      dreamTap === null ? !complete && !cancel : dreamTap === "Finish",
    );
    const waitingLine =
      dreamTap === null &&
      complete &&
      waiting &&
      !cancel &&
      storyStatusEl.hidden;
    if (dreamTap === "") button.setAttribute("aria-disabled", "true");
    else button.removeAttribute("aria-disabled");
    button.setAttribute(
      "aria-label",
      waitingLine ? "Thinking about the next reply" : cue.label,
    );
    hint.textContent = waitingLine ? "Thinking…" : cue.hint;
    hint.hidden = button.hidden || !hint.textContent;
  }

  function queueChoice() {
    const shownSceneLine = getShownSceneLine();
    const live =
      shownSceneLine &&
      !getReviewing() &&
      (sharedSession
        ? !isSharedAdvanceRequested() && shownSceneLine.seq === getSharedLineSeq()
        : exchange.current?.seq === shownSceneLine.seq);
    queuedChoice = holdDialogueChoice({
      queued: queuedChoice && !onlyWordsPending(),
      live,
      complete: reveal.complete,
      speaking: characterSpeech.busy || (!sharedSession && !exchange.read),
      next:
        live &&
        !onlyWordsPending() &&
        (exchange.hasNext ||
          replyPending() ||
          (sharedSession &&
            sharedNextLine(
              readerState(),
              shownSceneLine.locationId,
              shownSceneLine.seq,
            ))),
    });
  }

  function lingeringWords(inFlight, fresh) {
    // A play still queued, sending or waiting at the table can be withdrawn;
    // its Thinking card stands until the rules take it.
    const committed =
      inFlight &&
      !playQueue.pending &&
      !isSharedSending() &&
      !["sending", "accepted"].includes(getSharedPlay()?.state) &&
      ownSharedEntry()?.status !== "waiting";
    if (!committed) {
      thinkingSince = null;
      clearTimeout(thinkingGrace);
      return false;
    }
    if (thinkingSince === null) {
      thinkingSince = performance.now();
      clearTimeout(thinkingGrace);
      thinkingGrace = setTimeout(syncPhase, THINKING_GRACE_MS);
    }
    return fresh || performance.now() - thinkingSince >= THINKING_GRACE_MS;
  }

  function presentPhase() {
    const world = getWorld();
    if (getRestedChoice() !== choiceKey()) setRestedChoice(null);
    const packAsk = Boolean(packPrompt()),
      chosen = getSelected().length > 0 || getQuestOpen() || packAsk;
    const rowCollapsed = getRowCollapsed();
    if ((!rowCollapsed || packAsk) && chosen && getRestedChoice() === null)
      queueChoice();
    if (!queuedChoice && getRestedChoice() === null && exchange.read)
      queueMicrotask(() => exchange.settleLast());
    const inFlight = Boolean(stackView.pending) || Boolean(ownPlayInFlight());
    if (
      getRestedChoice() !== null &&
      getRestedRevision() !== world.revision &&
      !inFlight &&
      !exchange.active
    )
      setRestedChoice(null);
    return phase({
      reviewing: getReviewing() && stackView.frontIndex < stackView.liveIndex,
      revealing:
        queuedChoice ||
        !reveal.complete ||
        exchange.hasNext ||
        inscribing.size > 0,
      inFlight,
      lingering: lingeringWords(inFlight, chosen && getRestedChoice() === null),
      raised: !rowCollapsed || packAsk,
      chosen,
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
    const waitingSpeaker =
      sharedSpeech?.status === "pending"
        ? nextSpeaker(world, {
            actor: sharedSession.state.queue.find(
              (entry) => entry.status === "working",
            )?.actor,
          })
        : getPendingSpeaker();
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
      Boolean(sharedNextLine(readerState(), scene.locationId, liveThrough));
    const hiddenAction = (entry) =>
      (moreToRead && entry.turn > shownTurn) ||
      // A zero-turn change joins the stack after the reply being read.
      // Its caption must leave that reply's Continue control in front.
      ((sharedSession
        ? queuedChoice && !isSharedAdvanceRequested()
        : exchange.current) &&
        entry.seq > liveThrough);
    const scened = sceneBeats(view, {
      viewer,
      shared,
      held: getCombatHeld(),
      hiddenSpeech,
      hiddenAction,
    });
    const last = scened.findLast((beat) => beat.line)?.line;
    const lineFirst = sharedSession
      ? moreToRead ||
        (last?.seq === sharedLineSeq && !isSharedAdvanceRequested())
      : Boolean(exchange.current) &&
        (queuedChoice || !exchange.read || exchange.hasNext);
    const own = ownPlayInFlight();
    const pending = showPendingSpeech({
      shared,
      generating:
        (shared ? sharedSpeech.status : getStoryStatus()) === "pending",
      hasLine: shared ? sharedLineSeq !== null : Boolean(exchange.current),
      preparing: exchange.preparing,
      lineFirst,
      ownPlay: Boolean(own),
      committed: own?.committed,
    });
    const stack = withPending(scened, {
      speakerId: pending ? waitingSpeaker || viewer : null,
      turn: world.turn,
    });
    const dreaming = sleepView.dream();
    const dreamt = withDream(stack.beats, dreaming?.beat, {
      front: dreaming?.front,
    });
    const beats = dreamt.beats.map((beat) => revealedBeat(beat, visibleText));
    const pendingCard =
      !dreaming?.front &&
      stack.pending && {
        ...revealedBeat(stack.pending, visibleText),
        // Its two taps cancel the player's own play.
        own:
          stack.pending.speakerId === viewer || !sharedSession ? own : null,
      };
    const liveIndex = pendingCard ? beats.length : beats.length - 1;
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
    let front =
      frontIndex === beats.length ? pendingCard : beats[frontIndex] || null;
    if (!reviewing && !pipPrelude())
      front = pondSignalBeat(world, firstFoolBeat(world, front, known), known);
    const behind = frontIndex > 0 ? beats[frontIndex - 1] : null;
    const behindLive = reviewing && (frontIndex < liveIndex || choiceInStack());
    stackView = { beats, frontIndex, liveIndex, pending: pendingCard };
    // A new front beat moves the stack: forward when it is later, back when
    // earlier. Measured before the cards change.
    const frontKey = front?.key ?? null;
    let direction = null;
    if (frontKey !== stackRendered.key) {
      const was = beats.findIndex((beat) => beat.key === stackRendered.key);
      const settled =
        stackRendered.key?.startsWith("p:") &&
        front?.speakerId === stackRendered.speaker;
      direction =
        stackRendered.place !== scene.locationId || !stackRendered.key
          ? "arrive"
          : settled
            ? "settle"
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
    speaker.textContent =
      voidSpeaker(front?.speakerId) ||
      visibleText(
        front
          ? line?.speaker ||
              front.label ||
              (front.speakerId ? nameOf(front.speakerId) : "")
          : "",
      );
    const ownFront = behindLive ? null : front?.own || null;
    if (!ownFront?.cancel) disarmThinking(false);
    // The Thinking chip belongs to the Thinking card, never to a line.
    storyStatusEl.hidden = !front?.pending || behindLive;
    // A dream being written is the same card, "Dreaming…" (dream-card.mjs).
    storyStatusEl.lastElementChild.textContent = front?.dream
      ? DREAMING_LABEL
      : "Thinking…";
    storyStatusEl.dataset.armed = String(
      front?.dream ? front.armed : thinkingArmed,
    );
    storyStatusEl.setAttribute(
      "aria-label",
      front?.dream ? "Dreaming" : "Thinking about this scene",
    );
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
      ownAction &&
      actionScene(
        ownAction,
        (id) => id !== hiddenActor && !cardIsCovered(id),
      );
    const portraitId =
      (ownAction ? actionView?.actor : front?.speakerId) || null;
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
      } else if (portraitId) {
        const image = node("img");
        image.alt = "";
        image.decoding = "async";
        image.src = portraitSource;
        portraitBox.dataset.kind = people[portraitId] ? "avatar" : "scene";
        if (people[portraitId]) frameFigure(image);
        portraitBox.append(image);
      }
    }
    frontCaptions = (front?.actions || []).map((action) => action.text);
    const captions = beatCaptions;
    const captionKey = JSON.stringify([front?.key, front?.actions || []]);
    // Effects added to the same card are inscribed onto it, even when a
    // Thinking card stood in front for a moment.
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
    dialogue.dataset.behind = String(Boolean(behind));
    speechRow.hidden = !showFront;
    syncDialogueShown();
    if (front?.dream)
      speechRow.style.setProperty("--tier-color", DREAM_TIER.color);
    else speechRow.style.removeProperty("--tier-color");
    paintGlimpse(speechRow.parentElement, front?.companion ?? null, {
      artOf: beatPortrait,
      nameOf: (id) => visibleText(nameOf(id)),
    });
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
      !ownFront?.cancel &&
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
      speechSounds.stop();
      characterSpeech.clear({
        keepPrefetch: Boolean(localRuntime() && exchange.preparing),
      });
      setSpeechKey(null);
      speechText.forget();
      dialogueText.replaceChildren();
      // An action beat is announced when it arrives live.
      const announce =
        !reviewing && front && !front.pending && front.actions.length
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
    face.dataset.kind =
      people[id] && !playerGraveArt(getWorld(), id) ? "avatar" : "scene";
    if (face.dataset.kind === "avatar") frameFigure(image);
    face.append(image);
  }

  function beatPortrait(id) {
    if (!id || cardIsCovered(id)) return "";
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
    id && drawnPortrait(id) ? [id, elysiumPortrait.key] : beatPortrait(id);

  // A ready or pending play, or words the player must see, are a beat in
  // front of the dialogue. The spoken beat settles behind it and comes back
  // forward when it leaves; reduced motion crossfades. The hand never moves.
  function syncDialogueShown() {
    dialogue.hidden = speechRow.hidden && actionPanelEl.hidden;
    syncLayering();
  }

  function choiceInStack() {
    return (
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
    liveLine.title = newer
      ? `Return to live dialogue · ${newer} newer`
      : "Return to live dialogue";
    liveLine.setAttribute("aria-label", liveLine.title);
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
      show =
        Boolean(getActionPanel()?.getBorrowedBeat()) ||
        (shownPhase !== "revealing" &&
          !getReviewing() &&
          (choiceInStack() || !playStatus.hidden));
    // A notice before the first render (storage refused) only shows the beat.
    const drawn = Boolean(document.body.dataset.handExpanded);
    if (drawn) {
      syncLiveBeat();
      if (show && choiceInStack())
        dialogueAdvance.setAttribute("aria-label", "Step back in dialogue");
      else updateSpeechControls(reveal.pageComplete);
    }
    if (panel.hidden !== show) return;
    if (!drawn) {
      panel.hidden = !show;
      panel.parentElement.dataset.action = String(show);
      panel.parentElement.hidden &&= !show;
      return;
    }
    const still = reducedMotion.matches,
      moves = panel.parentElement.dataset.dropped !== "true";
    const ghost =
      moves && (show ? still && !front.hidden && front : panel)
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
    // A play folds into the stream: once this render has drawn the beat it
    // became, the box eases down onto that front card as it fades. A cancelled
    // play just leaves.
    if (!show && getRestedChoice() !== null)
      queueMicrotask(() => foldGhost(ghost));
    else fadeGhost(ghost, { transform: STACK_NEARER }, STACK_LEAVE_MS);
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
    if (exchange.current || (sharedSession && shownSceneLine)) {
      if (replyPending() || isSharedAdvanceRequested()) return;
      count("line.skip");
      characterSpeech.clear();
      syncSpeechPlayback();
      finishSpokenLine();
      if (sharedSession) {
        if (
          !sharedNextLine(
            readerState(),
            shownSceneLine.locationId,
            shownSceneLine.seq,
          )
        )
          queuedChoice = false;
        setSharedAdvanceRequested(true);
        syncSharedLine();
        renderScene();
        queueMicrotask(() => playQueue.flush());
      } else exchange.advance();
      updateSpeechControls(reveal.pageComplete);
    }
  }

  function disarmThinking(rerender = true) {
    clearTimeout(thinkingTimer);
    if (!thinkingArmed) return;
    thinkingArmed = false;
    if (rerender) renderScene();
  }

  function tapThinking() {
    const own = stackView.pending?.own;
    if (!own?.cancel) return;
    if (!thinkingArmed) {
      thinkingArmed = true;
      thinkingTimer = setTimeout(disarmThinking, THINKING_CONFIRM_MS);
      renderScene();
      return;
    }
    disarmThinking(false);
    own.cancel();
    render();
  }

  liveLine.onclick = showLiveChoice;
  dialogue.addEventListener(
    "click",
    (event) => {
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
  speechRow.addEventListener(
    "click",
    (event) => {
      const { pending, frontIndex, liveIndex } = stackView;
      if (!pending?.own || frontIndex !== liveIndex) return;
      event.stopPropagation();
      tapThinking();
    },
    true,
  );
  document.addEventListener(
    "pointerdown",
    (event) => {
      if (thinkingArmed && !event.target.closest?.("#speech-row"))
        disarmThinking();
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
    queueChoice,
    presentPhase,
    syncPhase,
    returnToLive,
    renderBeatStack,
    finishInscribing,
    releaseImages,
    beatPortraitKey,
    syncActionBeat,
    advanceFront,
    disarmThinking,
    getShownPhase: () => shownPhase,
    setShownPhase: (value) => {
      shownPhase = value;
    },
    getQueuedChoice: () => queuedChoice,
    setQueuedChoice: (value) => {
      queuedChoice = value;
    },
    getThinkingArmed: () => thinkingArmed,
    clearThinkingSince: () => {
      thinkingSince = null;
    },
    getAnnouncedBeat: () => announcedBeat,
    setAnnouncedBeat: (value) => {
      announcedBeat = value;
    },
    getFrontCaptions: () => frontCaptions,
  };
}
