import { availableCards, playLabel } from "./cards.mjs";
import { combatBeats, lastSeq } from "./combat-beats.mjs";
import { count } from "./metrics.mjs";
import { leavePage } from "./page-fade.mjs";
import { isStaleRefusal, isUncertainRefusal } from "./presentation.mjs";
import {
  currentActor,
  heldItem,
  legalActions,
  nameOf,
  seatActors,
} from "./rules.mjs";
import { isSceneText } from "./scene.mjs";
import {
  hasSharedPlace,
  humanAvatars,
  sharedDealUnread,
  sharedNextLine,
  sharedReadingLine,
  sharedReadingState,
  sharedSilentLines,
  sharedVoiceReference,
} from "./shared.mjs";
import { renderPlayers } from "./toolbar.mjs";
import { hiddenFor, unlockedSince } from "./unlock-view.mjs";

export function createSharedTable({
  sharedSession,
  playStatus,
  elysiumPortrait,
  playQueue,
  completedSpeech,
  getWorld,
  setWorld,
  getSelected,
  setSelected,
  getEncountered,
  getReviewing,
  setReviewing,
  setReviewBeat,
  setRestedChoice,
  setLineSeq,
  setSelectionRevision,
  setRenderedHand,
  setPendingSpeaker,
  setCardsCooling,
  setStoryStatus,
  setQueuedChoice,
  setLastPlayAt,
  isCovering,
  hasCombatRelease,
  avatarKnown,
  selfKnown,
  cardIsCovered,
  shownWorld,
  readingPosition,
  rememberReading,
  rememberWait,
  heldSelection,
  keepHeldSelection,
  selectCards,
  lineKey,
  notice,
  render,
  renderActions,
  renderScene,
  restoreHandFocus,
  cancelTravel,
  travel,
  presentCombat,
  queueDiscoveries,
  showActionBeat,
  clearActionBeat,
}) {
  // Each shared reader keeps their own place in the room’s dialogue.
  let sharedLineSeq = null;
  let sharedAdvanceRequested = false;
  let sharedLineStart = null;
  // The player's latest shared play, from sending until the table settles it.
  let sharedPlay = null;
  let sharedSending = false;
  let sharedRefusal = null;
  let sharedNoticeSeen;
  let sharedWorldKey = "";
  let sharedNudgeKey = "";

  const readerState = () =>
    sharedReadingState(sharedSession.state, selfKnown());

  function ownSharedEntry() {
    return sharedSession?.state.queue?.find(
      (entry) => entry.actor === currentActor(getWorld()),
    );
  }

  const ownSharedQueued = () =>
    ["waiting", "retry"].includes(ownSharedEntry()?.status);

  // Until it resolves, the player's own play reads on its button as what their
  // avatar is doing. Only a refusal or an unconfirmed send needs words. A
  // refusal is its play's button label (refusalLabel) until the selection or
  // the world changes.
  function showSharedPlay(state, reason = "", code = null) {
    if (!sharedPlay) return;
    const world = getWorld();
    const play = sharedPlay,
      was = play.state;
    sharedPlay.state = state;
    if (state === "played" || state === "rejected") sharedPlay = null;
    if (state === "sending") sharedRefusal = null;
    // A play the server did not take wakes its rested beat: a refused one
    // says why there, and choosing its cards again offers it again.
    if (["rejected", "uncertain"].includes(state)) setRestedChoice(null);
    if (
      ["playing", "played"].includes(state) &&
      !["playing", "played"].includes(was)
    )
      rememberWait(play.action, play.choice);
    const shown = playStatus.dataset.playStatus;
    if (state === "rejected" && !isStaleRefusal({ reason, code }))
      sharedRefusal = {
        reason,
        key: play.action.key,
        label: play.label,
        choice: getSelected().join("+"),
        revision: world.revision,
      };
    if (state === "uncertain") notice(reason, state);
    else if (["uncertain", "queued"].includes(shown)) notice("");
    renderActions();
  }

  // Follow the play's key through the room queue into the committed history.
  // The server reports a refusal as a new notice for this player.
  function trackSharedPlay(value) {
    if (!sharedPlay || sharedPlay.state === "sending") return false;
    const { key, state } = sharedPlay;
    const entry = value.queue?.find((item) => item.id === key);
    const refusal = value.notice || "";
    if (entry) {
      const next = ["waiting", "retry"].includes(entry.status)
        ? "sent"
        : "playing";
      if (next !== state) showSharedPlay(next);
    } else if (value.history?.some((scene) => scene.play === key))
      showSharedPlay("played");
    else if (state === "uncertain") return false;
    else if (refusal && refusal !== sharedPlay.notice) {
      showSharedPlay("rejected", refusal);
      return true;
    } else showSharedPlay("played");
    return false;
  }

  function withdrawSharedPlay(key) {
    if (sharedPlay?.key === key) sharedPlay = null;
    return sharedSession
      .command({ op: "cancel", key })
      .catch((error) => notice(error.message));
  }

  function sharedWorld(value) {
    const seated = (flags) =>
      humanAvatars.filter((_, index) => flags?.[index]).map((a) => a.id);
    return seatActors(
      { ...value.world, playerActorId: value.actor },
      seated(value.claimed),
      seated(value.present),
    );
  }

  // A stale action yields to the play already running, without pretending
  // that action happened or advancing past its unread dialogue.
  function resumeCurrentSharedPlay() {
    const world = getWorld();
    sharedPlay = null;
    sharedRefusal = null;
    setRestedChoice(null);
    setReviewing(false);
    setReviewBeat(null);
    selectCards(
      getSelected().filter((id) => availableCards(world).includes(id)),
      { keepOpen: true },
    );
    notice("");
    setLineSeq(sharedLineSeq);
    syncSharedLine();
  }

  async function submitSharedPlay(action) {
    const world = getWorld();
    if (sharedSending || ownSharedQueued()) {
      const who = nameOf(currentActor(world));
      return notice(`${who}'s last play is still waiting its turn.`, "queued");
    }
    const current = legalActions(world).find((entry) => entry.key === action.key);
    if (!current) {
      render();
      return;
    }
    const selected = getSelected();
    const selection = JSON.stringify(selected);
    const heldBefore = heldSelection();
    if (
      !sharedNextLine(
        sharedSession.state,
        world.actors[currentActor(world)].place,
        sharedLineSeq,
      )
    )
      sharedAdvanceRequested = true;
    sharedSending = true;
    sharedPlay = {
      key: crypto.randomUUID(),
      action: current,
      choice: selected.join("+"),
      label: playLabel(action, world),
      notice: sharedSession.state.notice || "",
    };
    showSharedPlay("sending");
    try {
      const hidden = hiddenFor(world, currentActor(world))?.id;
      const result = await sharedSession.play(
        current,
        sharedPlay.key,
        [...getEncountered()].filter(
          (id) => !cardIsCovered(id) && id !== hidden,
        ),
      );
      if (result.resumedPlay) {
        resumeCurrentSharedPlay();
        return;
      }
      setLastPlayAt(performance.now());
      if (!playQueue.pending && JSON.stringify(getSelected()) === selection) {
        keepHeldSelection(heldBefore, current);
        setReviewing(false);
        setReviewBeat(null);
        setLineSeq(sharedLineSeq);
      }
      if (sharedPlay) {
        sharedPlay.state = "accepted";
        trackSharedPlay(sharedSession.state);
      }
    } catch (error) {
      const uncertain = isUncertainRefusal(error);
      count(uncertain ? "error.network" : "error.rules_reject");
      showSharedPlay(
        uncertain ? "uncertain" : "rejected",
        error.message,
        error.code,
      );
    } finally {
      sharedSending = false;
      setRenderedHand("");
      render();
      restoreHandFocus();
    }
  }

  function syncSharedLine() {
    if (document.hidden) return;
    renderPlayers();
    if (!sharedSession || getReviewing() || isCovering()) return;
    if (!avatarKnown()) return;
    const world = getWorld();
    const room = world.actors[currentActor(world)].place;
    // The avatar's waking scene can speak while its surroundings stay covered.
    // Other room scenes wait for that viewer's place reveal.
    const state = readerState();
    if (document.querySelector("dialog[open], .world-menu:popover-open")) return;
    if (sharedLineSeq !== null && !sharedAdvanceRequested) return;
    const after = sharedLineSeq ?? sharedLineStart;
    const live =
      after === null
        ? sharedReadingLine(state, room, readingPosition())
        : sharedNextLine(state, room, after);
    if (!live && !selfKnown()) return;
    sharedLineStart ??= -Infinity;
    if (!live && after !== null) return;
    const entry = shownWorld().log.findLast(
      (entry) =>
        isSceneText(entry, true, currentActor(world)) &&
        entry.locationId === room &&
        (live?.seq
          ? entry.seq === live.seq
          : live
            ? entry.text === live.text && entry.speaker === live.speaker
            : entry.kind === "dialogue"),
    );
    if (!entry) return;
    // A line that was already in the room on open shows whole.
    if (after === null) completedSpeech.add(lineKey(entry, room));
    sharedLineSeq = entry.seq;
    sharedAdvanceRequested = false;
    rememberReading(entry);
    setLineSeq(entry.seq);
    setStoryStatus("ready");
    renderScene();
  }

  function adoptShared(value, { clockOnly = false } = {}) {
    if (!value.actor || !value.world?.actors?.[value.actor]) {
      leavePage(() => location.reload());
      return;
    }
    const key = clockOnly
      ? sharedWorldKey
      : JSON.stringify([value.actor, value.world, value.present, value.claimed]);
    if (key !== sharedWorldKey) {
      const prevWorld = getWorld();
      const previousActor = currentActor(prevWorld);
      const from = prevWorld.actors[previousActor].place;
      const before = lastSeq(prevWorld);
      const next = sharedWorld(value);
      const alreadyOpen = Boolean(sharedWorldKey);
      // A table that is already open shows the standoff beats it receives.
      const beats =
        alreadyOpen && !hasCombatRelease() && next.turn > prevWorld.turn
          ? combatBeats(prevWorld, next, {
              viewer: currentActor(prevWorld),
              place: from,
              sinceSeq: lastSeq(prevWorld),
            })
          : [];
      // The Talk that met the hidden avatar unlocks it: a beat says so.
      const found =
        alreadyOpen && unlockedSince(next, value.actor, lastSeq(prevWorld));
      const previousHeld = heldItem(prevWorld, previousActor);
      setWorld(next);
      const nextHeld = heldItem(next, currentActor(next));
      if (previousHeld !== nextHeld || previousActor !== currentActor(next)) {
        const filtered = getSelected().filter(
          (id) => id !== previousHeld && id !== nextHeld,
        );
        if (nextHeld) filtered.push(nextHeld);
        setSelected(filtered);
      }
      sharedWorldKey = key;
      if (found)
        showActionBeat({
          cards: [{ src: `./${found.image}` }],
          name: `${found.name} remembers you`,
          note: `${found.name}'s own world is in ☰ now.`,
          buttons: [
            { label: "Continue", id: "unlock-ok", run: () => clearActionBeat() },
          ],
        });
      selectCards(
        getSelected().filter((id) => availableCards(next).includes(id)),
      );
      setSelectionRevision(next.revision);
      setRenderedHand("");
      setPendingSpeaker(null);
      setCardsCooling(false);
      setStoryStatus(
        value.queue?.some((entry) => entry.status === "working")
          ? "pending"
          : "ready",
      );
      const moved = next.actors[currentActor(next)].place !== from;
      if (moved || value.actor !== previousActor) setQueuedChoice(false);
      if (moved) {
        cancelTravel();
        setReviewing(false);
        sharedLineSeq = null;
        sharedLineStart = before;
        sharedAdvanceRequested = false;
        setLineSeq(null);
      }
      const land = (done = () => {}) => {
        const current = getWorld();
        if (moved)
          travel(
            current.actors[currentActor(current)].place,
            render,
            () => {
              render();
              syncSharedLine();
              done();
            },
            beats.some((beat) => beat.kind === "defeat" && beat.viewerLost),
          );
        else {
          render();
          done();
        }
      };
      if (beats.length) presentCombat(beats, land);
      else if (!hasCombatRelease()) land();
      if (alreadyOpen) {
        queueDiscoveries();
      }
    } else if (!clockOnly) {
      renderActions();
      renderScene();
    }
    // A refusal shows once. A reload retires the one already on the table.
    const refused = trackSharedPlay(value);
    const serverNotice = value.notice || "";
    if (sharedNoticeSeen !== undefined && serverNotice !== sharedNoticeSeen) {
      if (
        serverNotice &&
        !refused &&
        !isStaleRefusal({ reason: serverNotice, code: value.notice_code })
      )
        notice(serverNotice);
    }
    sharedNoticeSeen = serverNotice;
    const nudge = value.nudge
      ? `${value.nudge}:${Math.floor(value.now / 10000)}`
      : "";
    if (nudge && nudge !== sharedNudgeKey)
      notice(`${nameOf(value.nudge)} would like your attention.`);
    sharedNudgeKey = nudge;
    syncSharedLine();
    queueMicrotask(() => playQueue.flush());
  }

  function start() {
    if (!sharedSession) return;
    setWorld(sharedWorld(sharedSession.state));
    sharedSession.subscribe(adoptShared, (message, recoveredFrom, authLost) => {
      if (authLost) elysiumPortrait.revoke();
      if (!recoveredFrom || playStatus.textContent === recoveredFrom) {
        notice(
          message === sharedRefusal?.reason || isStaleRefusal(message)
            ? ""
            : message,
        );
        if (message && message === sharedRefusal?.reason) renderActions();
      }
    });
    adoptShared(sharedSession.state);
    setInterval(syncSharedLine, 200);
  }

  return {
    readerState,
    ownSharedEntry,
    ownSharedQueued,
    withdrawSharedPlay,
    submitSharedPlay,
    syncSharedLine,
    start,
    hasPlace: () => hasSharedPlace(sharedSession.state),
    silentLines: (world) =>
      sharedSilentLines(
        sharedSession.state,
        world.actors[currentActor(world)].place,
      )
        .filter((line) => world.log.some((entry) => entry.seq < line.seq))
        .map((line) => ({ ...line, speaker: nameOf(line.actorId) })),
    dealUnread: (deal, completed) =>
      sharedDealUnread(
        sharedSession.state,
        deal,
        sharedLineSeq ?? -Infinity,
        completed,
      ),
    voiceReference: (line) => sharedVoiceReference(sharedSession?.state, line),
    getSharedPlay: () => sharedPlay,
    isSharedSending: () => sharedSending,
    getSharedRefusal: () => sharedRefusal,
    setSharedRefusal: (value) => {
      sharedRefusal = value;
    },
    getSharedLineSeq: () => sharedLineSeq,
    getSharedLineStart: () => sharedLineStart,
    isSharedAdvanceRequested: () => sharedAdvanceRequested,
    setSharedAdvanceRequested: (value) => {
      sharedAdvanceRequested = value;
    },
  };
}
