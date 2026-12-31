import { createPlayAhead } from "./play-ahead.mjs";
import { afterPaint, onceSet, whenIdle } from "./after-paint.mjs";
import { createDrawSteps } from "./draw-steps.mjs";
import { lastTap } from "./early-tap.mjs"; import { loadedShore, loadShore, whenShore } from "./shore-late.mjs";
import { solarForm } from "./solar-forms.mjs";
import { accountStorage as localStorage, accountStorageKey } from "./account-reset-storage.mjs";
import { lockedStack, roomItemLead, syncStackFrame, tableHolder } from "./mystery-view.mjs";
import { completedInvitation, resolveEscape, transitionFoldHand, transitionHandTap } from "./hand-state.mjs";
import { createHandDock, followQuests, setStyle, sideQuest } from "./hand-dock.mjs";
import { createPackTable } from "./pack-table.mjs";
import { createStageView } from "./stage-view.mjs";
import { createBlindView, unknownSight } from "./blind-view.mjs";
import { createDialogueStack } from "./dialogue-stack.mjs";
import { createSharedTable } from "./shared-table.mjs";
import { witnessedChange } from "./ismene-scene.mjs";
import { createCombatTravel } from "./combat-travel.mjs";
import { CARD_BACK, createHandCards, trackCardHover, handCardBack, stackEdges } from "./hand-cards.mjs";
import { createActionPanel } from "./action-panel.mjs";
import { radioAudible, holdChoice, listenerDeal, heldItem, groupOn, packToggleBlock, expressionLabel, expressionOf, voiced, enableMotives, retiredSave, SAVE_SCHEMA, currentActor, cursedHere, places, people, things, nameOf, rootHolder, fateCardOf, fateName, riteCardOf, landedFateCard, play, encodeSave, decodeSave, legalActions, seedRun } from "./rules.mjs";
import { LISTENER, LISTENER_CARD, listenerTableCard } from "./listener-offer-view.mjs";
import { createFigureFramer } from "./figure-frame.mjs";
import { createDrawnPortraits, tableItemArt, tablePlaceArt, UNNAMED_ELYSIUM_RESIDENT } from "./card-art.mjs";
import {
  nameTitleWaker, onTitleWake, playNewWorldIntro, playTitleIntro, voiceTitle,
} from "./title-intro.mjs";
import { count, lineCounter, metWants, playCounter, startMetrics } from "./metrics.mjs";
import { imageUrl } from "./images.mjs";
import { cardLevel, levelTier } from "./rarity.mjs";
import { finishCardReveal, revealCard } from "./card-reveal.mjs";
import { turnPlan } from "./pack-opening.mjs";
import { releaseGhosts } from "./card-ghost.mjs";
import {
  EXIT_MAX,
  EXIT_MS,
  dissolveCards,
  dropCards,
  foldCards,
  leavingFrames,
} from "./card-exit.mjs";
import {
  TRAVEL_EASE,
  TRAVEL_MS,
  closeTiming,
  createHandMotions,
  handedOver,
  receivedGift,
  heldFrom,
  travelFrames,
} from "./card-travel.mjs";
import { keepFrames, morphFrame, placeFrames, syncTier } from "./card-keep.mjs";
import {
  SWAP_REDUCED_MS,
  fadeFaces,
  nearestFirst,
  swapTiming,
} from "./card-swap.mjs";
import {
  createCardEntries,
  questEntryKey,
  riseIn,
} from "./card-entry.mjs";
import {
  LOCKED_BACK,
  TAROT_BACK,
  createLockedBoxes,
  isLockedBox,
} from "./locked-box.mjs";
import {
  isStaleRefusal,
  handFocusId,
  roomCardOrder,
} from "./presentation.mjs";
import {
  isQuestId,
  isTarotKey,
  isTarotArtKey,
  levelCards,
  liveQuestCards,
  questVisible,
  handWithQuest,
  questId,
  tarotArtSeen,
  tarotArtKey,
} from "./quest-card.mjs";
import { besideOwners, previewRequest, notBehindOwners, questPile, createQuestTable } from "./quest-hand.mjs";
import { createLandingWorld, newRunSeed } from "./pack-landing.mjs";
import { beginPipJourney, createPipWorld, pipHeard } from "./pip-landing.mjs";
import { locationDaylight } from "./daylight.mjs";
import { asleepView, createSleepView } from "./sleep-view.mjs";
import { createReadView } from "./read-view.mjs";
import { installScaresToggle } from "./transitions.mjs";
import { installSettingsCards } from "./settings-screen.mjs";
import { newGameCard, settingsBeat, unsavedBeat } from "./settings-cards.mjs";
import { leavePage } from "./page-fade.mjs";
import { installToolbar, renderPlayers } from "./toolbar.mjs";
import { showWorldTier } from "./world-level.mjs";
import { worldLogoKey } from "./title-logo.mjs";
import { memoriesSection, innerLifeChain, innerLifeSection, personaSection } from "./inner-life.mjs";
import { characterSheet, renderCharacterSheet } from "./character-sheet.mjs";
import { combatBeats, deathAt } from "./combat-beats.mjs";
import { plainWaitEntry } from "./beats.mjs";
import { installCombatSpeed } from "./combat-view.mjs";
import { installSharedControls } from "./shared.mjs";
import { PLAYING_KEY } from "./avatar-world.mjs";
import { openTableSession } from "./table-session.mjs";
import { createNarrator, requestNarrative, silentLines, silentSpeakers } from "./narrative.mjs";
import { clearSignedWords, signedRequest } from "./signed-words.mjs";
import { rememberLocalUpgrades, wearLocalUpgrades } from "./local-upgrades.mjs";
import { carryUpgrades } from "./local-carry.mjs";
import { coveredText, coveredTextReader, markWaking } from "./speech-knowledge.mjs";
import { battleMusicDue } from "./music-cues.mjs";
import { dreamHandChoices, watchListenerTable } from "./listener-reading.mjs";
import { createTableAudio } from "./table-audio.mjs";
import { recedeBackdrop } from "./combat-backdrop.mjs";
import { createCharacterSpeech, createVoiceHistory, voicedLine as voicedSceneLine, voiceLineIdentity } from "./character-speech.mjs";
import { localRuntime } from "./local-service.mjs";
import { hostedVoices } from "./hosted-voices.mjs";
import { createLocalBackups, installBackupControls, localBackupUi } from "./local-saves.mjs";
import {
  attemptPlay, canAdoptSave, faultOf, loadFault, openSave,
  saveDiagnostic, sealSave, persistSave,
} from "./save-guard.mjs";
import {
  createSpeechSounds,
  createExchange,
  createPlayQueue,
  afterDeadline,
  waitForScene,
} from "./dialogue.mjs";
import { namedText } from "./card-names.mjs";
import { createPagedReveal } from "./speech-pages.mjs";
import { createSpeechText } from "./speech-text.mjs";
import { hiddenFor } from "./unlock-view.mjs";
import {
  currentScene, isSceneText, nextSpeaker, selectedHandItem, packBack, lampLitHere,
} from "./scene.mjs";
import {
  availableCards, gateBoxLabel, settledChoice, invitationPartner, shutBoxes,
  withCardLocks, sealedReason, LAMP_LOCK, unmet, metAway, metSince,
} from "./cards.mjs";
const $ = (id) => document.getElementById(id);
const {
  tableName, startingPack,
  startingPip, embedded,
  sharedWorldId,
  sharedSession,
  saveKey: SAVE_KEY,
} = await openTableSession(window.location.href);
const elysiumPortrait = createDrawnPortraits(sharedSession && sharedWorldId, render, SAVE_KEY, save);
// Local travelers wear the local passkey's cosmetic upgrades (#1873).
const freshWorld = () =>
  wearLocalUpgrades(
    enableMotives(startingPip ? createPipWorld() : createLandingWorld(startingPack)),
  );
let world = sharedSession
    ? { ...sharedSession.state.world, playerActorId: sharedSession.state.actor }
    : null,
  selected = [],
  expandedHolders = new Set(),
  saveBlocked = false,
  pipLeaving = false,
  pipTransition = 0,
  lineSeq = null,
  selectionRevision = 0,
  // The hand rests folded until a card is touched. Only a click outside
  // the card area or Escape folds it again, preserving the held item; a play,
  // changing the selection and deselecting never do.
  rowCollapsed = true;
// Name the save slot: table saves are keyed off the URL param, so a player
// landing through a different link silently lands in a different slot.
{
  const slotLabel = $("table-slot");
  if (slotLabel && tableName) {
    slotLabel.hidden = false;
    slotLabel.textContent = `Saving as table "${tableName}". Without the ?table= parameter this menu shows a different saved game.`;
  }
  if (slotLabel && startingPip) {
    slotLabel.hidden = false;
    slotLabel.textContent = "Your visit with Pip is saved at lonelyforest.com/pip.";
  }
}
// Beat captions keep their glyph as data; the table draws each one as line
// art in the toolbar's style so no glyph falls back to a colour emoji.
const beatIcons = {
  "➜": '<path d="M4 12h15M13 6l6 6-6 6"/>',
  "⚔": '<path d="M4 4l11 11M13 17l4-4M15 15l4 4M20 4 9 15M11 17l-4-4M9 15l-4 4"/>',
  "↳": '<path d="M7 4v8a3 3 0 0 0 3 3h9M15 11l4 4-4 4"/>',
  "⇄": '<path d="M4 8h15M15 4l4 4-4 4M20 16H5M9 12l-4 4 4 4"/>',
  "✦": '<path d="M12 3c.8 5 2 6.2 7 9-5 2.8-6.2 4-7 9-.8-5-2-6.2-7-9 5-2.8 6.2-4 7-9Z"/>',
  "✋": '<path d="M8 13V6.5a1.5 1.5 0 0 1 3 0V11M11 10.5V4.5a1.5 1.5 0 0 1 3 0v6M14 10.5V6a1.5 1.5 0 0 1 3 0v5M17 11V9a1.5 1.5 0 0 1 3 0v5a7 7 0 0 1-7 7h-.8a6 6 0 0 1-4.7-2.3l-3-3.9a1.6 1.6 0 0 1 2.4-2L8 15"/>',
  "◌": '<path d="M9 21v-9h6v9M7 21h10M12 12V9M12 7c-1.5-1.3 1.5-2.4 0-4"/>',
  "♪": '<path d="M5 17h14l-2-3v-4a5 5 0 0 0-10 0v4zM10 19.5a2 2 0 0 0 4 0"/>',
  "⌛": '<path d="M7 3h10M7 21h10M8 3c0 6 8 5 8 9s-8 3-8 9M16 3c0 6-8 5-8 9s8 3 8 9"/>',
  "⛽": '<path d="M12 3c-1.6 2.2-2.5 3.5-2.5 4.7a2.5 2.5 0 0 0 5 0C14.5 6.5 13.6 5.2 12 3ZM4 14h16l-2.5 6h-11ZM9 14a3 3 0 0 1 6 0"/>',
};
function beatIcon(glyph) {
  const holder = node("span", undefined, "beat-icon");
  holder.setAttribute("aria-hidden", "true");
  if (beatIcons[glyph])
    holder.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${beatIcons[glyph]}</svg>`;
  else holder.textContent = glyph;
  return holder;
}
function node(tag, text, className) {
  const el = document.createElement(tag);
  if (text !== undefined) el.textContent = text;
  if (className) el.className = className;
  return el;
}
// The action beat's state is declared before boot, which can block the save.
let actionPanel = null;
let stageView = null;
let dialogueStack = null;
let sharedTable = null;
let freshStart = null;
function blockSave(words) {
  unblockSave();
  saveBlocked = true;
  freshStart = { words, armed: false, at: 0, beat: null };
}
function unblockSave() {
  saveBlocked = false;
  if (freshStart && actionPanel?.getBorrowedBeat() === freshStart.beat)
    actionPanel?.clearBorrowedBeat();
  freshStart = null;
}
function freshStartBeat() {
  const card = newGameCard(freshStart.words),
    [action] = settingsBeat([card], card.id, freshStart.armed && `${card.id}:0`)
      .actions;
  return {
    cards: [{ src: imageUrl(card.art, "card"), lit: true }],
    name: card.name,
    info: card.info,
    buttons: [
      {
        label: action.label,
        id: `setting-${card.id}`,
        destructive: Boolean(action.armed),
        run() {
          const now = performance.now();
          if (freshStart.armed && now - freshStart.at < 400) return;
          if (freshStart.armed) return resetTable();
          Object.assign(freshStart, { armed: true, at: now, beat: null });
          actionPanel?.clearBorrowedBeat();
          renderActions();
        },
      },
    ],
  };
}
// A committed play rests its action beat until its reply is tapped away.
let restedChoice = null,
  restedRevision = null;
// What the dialogue box shows now (presentation.mjs).
let reviewing = false;
// A save from before the current schema is retired, not lifted: it reads as
// a fresh start that keeps the traveler's level and upgrades (legacy-saves.mjs).
const openLocalSave = (text) =>
  openSave(text, { read: decodeSave, schema: SAVE_SCHEMA });
const readableSave = (text) => retiredSave(text) || openLocalSave(text);
function reportSaveFault(fault, action) {
  const build = document.getElementById("build-info")?.textContent;
  console.warn("[save]", JSON.stringify(saveDiagnostic(fault, { world, action, build })));
  count(
    { transition: "error.rules_reject", storage: "error.storage" }[fault.kind] ||
      "error.other",
  );
}
const localBackups =
  localRuntime()?.backups && !sharedSession
    ? createLocalBackups({
        slot: SAVE_KEY, validate: readableSave,
        ...localBackupUi(SAVE_KEY, words => actionPanel && showUnsaved(words)),
      })
    : null;
// A table with no saved world, or a new visitor to a shared world, starts with
// its opening cards covered.
let openingTable = true;
// In-app browsers and WebViews can block storage outright. The table then
// plays a fresh world in this tab instead of refusing every card.
let storageBlocked = false, migratedRunSeed = false, saved = null, migratingSave = false;
try {
  await localBackups?.restore();
  try {
    saved = sharedSession ? null : localStorage.getItem(SAVE_KEY);
  } catch {
    storageBlocked = true;
  }
  const retired = saved && retiredSave(saved);
  if (retired) {
    migratingSave = true;
    world = carryUpgrades(freshWorld(), retired);
    rememberLocalUpgrades(world);
  } else if (saved) {
    openingTable = false;
    // A save from before run seeds takes one once, as a shared world does.
    const restored = openLocalSave(saved);
    migratingSave = migratedRunSeed = !restored.run;
    world = wearLocalUpgrades(
      enableMotives(seedRun(restored, newRunSeed())),
    );
  }
  world ??= freshWorld();
} catch (error) {
  openingTable = false;
  world ??= freshWorld();
  const fault = loadFault(error, saved);
  reportSaveFault(fault);
  blockSave(`${fault.message} It is kept until you start a new game.`);
}
selected = [heldItem(world, currentActor(world))].filter(Boolean);
const UNSAVED_NOTICE = "This browser could not save the world. Keep this tab open to keep playing.";
let unsaved = "";
const showUnsaved = (words) => actionPanel?.showActionBeat(unsavedBeat(words, imageUrl));
const SEEN_KEY = `${SAVE_KEY}.seen`;
// Keep the revision whose words were still on the way, or that fell silent:
// a reload asks again only for words it interrupted. Words that failed stay
// "…" and are never asked again (#1642). A completed reply clears the marker.
const WORDS_MARKER_KEY = `${SAVE_KEY}.words-failed`;
const READING_KEY = `${SAVE_KEY}.reading`;
function readingPosition() {
  try {
    const saved = JSON.parse(localStorage.getItem(READING_KEY));
    if (saved?.actor === currentActor(world) && saved.seed === world.run?.seed &&
        saved.room === world.actors[currentActor(world)].place && Number.isFinite(saved.seq) && saved.seq >= 0)
      return saved;
  } catch {}
  return null;
}
function rememberReading(line) {
  try {
    localStorage.setItem(READING_KEY, JSON.stringify({ room: line.locationId,
      actor: currentActor(world), seq: line.seq, seed: world.run?.seed }));
  } catch {}
}
function rememberWords(revision, pending = false, cast = null) {
  if (sharedSession) return;
  try {
    if (revision === null) localStorage.removeItem(WORDS_MARKER_KEY);
    else
      localStorage.setItem(
        WORDS_MARKER_KEY,
        cast ? JSON.stringify({ revision, pending, cast }) : `${revision}${pending ? ":pending" : ""}`,
      );
  } catch {
    /* This tab still plays; a reload shows the caption alone. */
  }
}
function pendingCast() {
  try {
    const saved = JSON.parse(localStorage.getItem(WORDS_MARKER_KEY));
    const cast = saved?.revision === world.revision && saved.pending && saved.cast;
    if (Array.isArray(cast?.speakers) && cast.speakers.length <= 3 &&
        cast.speakers.every((id) => typeof id === "string") && typeof cast.scenery === "boolean")
      return cast;
  } catch {}
  return null;
}
// "silent", "pending" or null for the current revision.
function wordsOnLoad() {
  if (pendingCast()) return "pending";
  try {
    const [revision, pending] = (
      localStorage.getItem(WORDS_MARKER_KEY) || ""
    ).split(":");
    if (revision !== String(world.revision)) return null;
    return pending ? "pending" : "silent";
  } catch {
    return null;
  }
}
let encountered = new Set(),
  discoveryDone = Promise.resolve(), seenAt = null;
// Cards just revealed whose figure or item has yet to fade into the scene.
const stageReveals = new Set();
const fresh = new Set();
// The level each card last showed, so a rise plays on the card itself.
const shownLevels = new Map();
const tarotLocks = createLockedBoxes({ retainAbsent: false });
const coveredCards = new Set();
let openingHeld = false;
// The held quest on show (none or one) and whether its card is chosen. A
// first quest glows (questFresh); seenEventSeq is the last event seen, to count
// the wants the rules met and show gifts once.
let shownQuests = [],
  seenEventSeq = null,
  questOpen = false,
  questFan = null,
  questFresh = false,
  avatarFan = null,
  roomFan = null,
  roomLocks = [],
  featuredRoomItem = null;
const visibleQuests = () => pipPrelude() ? [] :
  notBehindOwners(shownQuests.filter((quest) => questVisible(world, quest)), tableHand);
const foldQuest = () => visibleQuests()[0] ?? null;
const entryIdOf = (quest) => (quest.kind === "arcanum" ? quest.key : questId(quest));
const isResidentOffer = (id) => typeof id === "string" && id.startsWith("offer:");
const visibleListenerCard = () => !listenerCardHeld && !cardIsClosed(LISTENER) && listenerTableCard(world, currentActor(world));
const questTable = createQuestTable(text => visibleText(text));
const tableHand = () => {
  const ids = availableCards(world).filter((id) => !cardIsClosed(id));
  if (pipPrelude()) return questTable(world, currentActor(world), ids, { talksOnly: true });
  const table = questTable(world, currentActor(world), ids);
  const offered = visibleListenerCard();
  return offered ? [...table, offered] : table;
};
const questEntries = () => {
  const shown = visibleQuests(),
    quest = shown.find((q) => q.kind !== "arcanum" && !q.ritual);
  return [
    ...shown.filter((q) => q.kind === "arcanum" || q.ritual || q === quest).map(
      (q) => ({ id: entryIdOf(q), quest: q }),
    ),
    ...tableHand().map((entry) => previewRequest(entry, currentActor(world))),
  ];
};
const questEntry = (id) => questEntries().find((entry) => entry.id === id);
const pickedQuest = () => (questOpen && questEntry(questOpen)?.quest) || null;
const tarotKeys = () => questEntries().map((entry) => entry.id).filter(isTarotKey);
let questStack = questPile({ own: [], table: [], selected: [] });
const withheldTarot = (cards = levelCards(world)) =>
  listenerCardHeld ? (cards.find((card) => card.turnable) ?? cards.findLast((card) => card.face === "down"))?.index : undefined;
const cardArt = (id) => tableItemArt(world, id, cardIsClosed, elysiumPortrait.drawings);
const placeArt = (id) => tablePlaceArt(world, id, cardIsCovered, elysiumPortrait.drawings);
const pipPrelude = () => startingPip && !world.opening;
// The printed card says "Wants Lamp": a visitor with it in hand already knows
// Pip and the Lamp, so both are known cards from the first look.
const PIP_KNOWN = ["moth", "lamp"];
const cardIsCovered = (id) => {
  if (fateCardOf(world, id) || riteCardOf(world, id) || gateBoxLabel(world, id) || cursedHere(world, currentActor(world)).has(id) || metAway(world, id)) return false;
  const artSeen = isTarotKey(id) ? tarotArtSeen(world, id, encountered) : null;
  if (artSeen !== null) return !artSeen;
  return unmet(world, id) || (pipPrelude()
    ? !PIP_KNOWN.includes(id) || coveredCards.has(id)
    : !encountered.has(id) || coveredCards.has(id));
};
const unseenCards = () =>
  availableCards(world).filter((id) => !encountered.has(id) && !unmet(world, id));
const cardIsClosed = (id) => cardIsCovered(id) || isLockedBox(world, id);
const handCard = (id) => $("hand").querySelector(`.card[data-card="${id}"], .card[data-quest-id="${id}"]`);
const cardBack = (id) => handCardBack(world, id);
const rawName = (id) => fateName(fateCardOf(world, id)?.fate) ?? riteCardOf(world, id)?.name ?? elysiumPortrait.name(id) ?? solarForm(world, id)?.name ?? nameOf(id);
const { sightKind, sightText, sightKey } = createBlindView(() => world, rawName);
const visibleText = (text, line) => sightText(elysiumPortrait.text(coveredText(world, text, cardIsClosed, line)));
const readTableText = (covered) => {
  const read = elysiumPortrait.reader(coveredTextReader(world, cardIsCovered), covered);
  return (text, line) => sightText(read(text, line));
};
const displayName = (id) => unknownSight[sightKind(id)] ?? rawName(id);
const voidSpeaker = (id) => id && !sightKind(id) && !cardIsCovered(id) && elysiumPortrait.name(id);
const cardColours = (ids) =>
  ids.map((id) => ({
    id,
    name: displayName(id),
    person: Boolean(people[id]),
    color: levelTier(cardLevel(world, id)).color,
  }));
const sceneCards = () =>
  cardColours(availableCards(world).filter((id) => !cardIsClosed(id)))
    .filter(({ name }) => name !== UNNAMED_ELYSIUM_RESIDENT);
const namedSpan = (text) => {
  const span = document.createElement("span");
  span.append(...namedText(text, sceneCards()));
  return span;
};
// A card may still be covered after the viewer recognizes its subject.
const knownName = (id, unknown = "…") =>
  unknownSight[sightKind(id)] ?? (cardIsClosed(id) || hiddenFor(world, currentActor(world))?.id === id ? unknown : displayName(id));
// The new-world title turns the avatar face up.
const titleShowing = () => Boolean(document.querySelector(".title-intro"));
const avatarKnown = () => !coveredCards.has(currentActor(world));
const selfKnown = () =>
  avatarKnown() && !coveredCards.has(world.actors[currentActor(world)].place);
const shownHeld = () =>
  [heldItem(world, currentActor(world))].filter(
    (id) => id && availableCards(world).includes(id) && !cardIsCovered(id),
  );
function rememberCards() {
  try {
    localStorage.setItem(SEEN_KEY, JSON.stringify([...encountered]));
    localStorage.setItem(
      `${SEEN_KEY}.covered`,
      JSON.stringify([...coveredCards]),
    );
  } catch {}
}
function loadSeen(reset = false) {
  let saved = [],
    opening = reset;
  coveredCards.clear();
  let stored = null;
  try {
    stored = reset ? null : localStorage.getItem(SEEN_KEY);
  } catch {}
  opening ||= openingTable && stored === null;
  try {
    saved = JSON.parse(stored || "[]");
    const covered = reset
      ? []
      : JSON.parse(localStorage.getItem(`${SEEN_KEY}.covered`) || "[]");
    for (const id of Array.isArray(covered) ? covered : [])
      if ((people[id] || things[id] || places[id]) && (id !== currentActor(world) || titleShowing()))
        coveredCards.add(id);
  } catch {}
  encountered = new Set([
    ...(Array.isArray(saved) ? saved : []).filter(
      (id) => people[id] || things[id] || places[id] || isTarotArtKey(id),
    ),
    ...availableCards(world).filter((id) => !unmet(world, id)),
    ...levelCards(world).map((card) => card.key),
  ]);
  if (opening)
    for (const id of availableCards(world))
      if (id !== currentActor(world) || titleShowing()) coveredCards.add(id);
  if (startingPip)
    for (const id of pipPrelude() ? PIP_KNOWN : ["moth"]) {
      encountered.add(id);
      coveredCards.delete(id);
    }
  if (pipPrelude() && !pipHeard(world) && !saveBlocked) {
    selected = ["moth"];
    rowCollapsed = false;
  }
  fresh.clear();
  shownLevels.clear();
  stageView?.clearShownStageLevels();
  tarotLocks.clear();
  shownQuests = [];
  seenEventSeq = null;
  questFresh = false;
  selected = selected.filter((id) => !cardIsCovered(id));
  rememberCards();
}
loadSeen();
const saveCodec = { encode: encodeSave, read: decodeSave };
function save() {
  return persist(world);
}
function persist(next, reset = false) {
  if (sharedSession || (saveBlocked && !reset)) return false;
  if (storageBlocked) return reset;
  try {
    const mode = reset ? "reset" : migratingSave ? "migrate" : "play";
    saved = persistSave(localStorage, SAVE_KEY, next, saveCodec, saved, mode, { clearCache: clearSignedWords });
    migratingSave = false;
    rememberLocalUpgrades(next);
    void localBackups?.queue(saved);
    return true;
  } catch (error) {
    const fault = faultOf(error, "storage", "write");
    reportSaveFault(fault);
    const words = fault.kind === "storage" ? UNSAVED_NOTICE : fault.message;
    if (reset || unsaved !== words) showUnsaved(unsaved = words);
    return false;
  }
}
if (localBackups) {
  installBackupControls({
    slot: SAVE_KEY,
    backups: localBackups,
    getSave: () => sealSave(world, saveCodec),
    validate: readableSave,
  });
  window.addEventListener("pagehide", () => {
    void localBackups.flush();
  });
}
const seenCaptions = new Set();
let storyStatus = "ready",
  renderedHand = "",
  renderedHandRevision = null,
  renderedHandPlace = null,
  renderedHandState = null,
  renderedSight = "",
  speechKey = null,
  cardsCooling = false,
  // The beat stepped back to while reviewing, by beat key.
  reviewBeat = null,
  pendingSpeaker = null,
  sceneSpeakers = [];
const completedSpeech = new Set();
const entrances = new Map();
const exits = new Map();
let shownSceneLine = null;
// Speakers whose words did not come this turn show "…"; never saved or voiced.
let silence = { turn: -1, lines: [] };
// The sleeper keeps the sleeping art under the wake's dark (sleep-view.mjs).
function asleepWorld(w) {
  const id = sleepView.sleeper;
  return id ? asleepView(w, id) : w;
}
function shownWorld() {
  const lines = sharedSession
    ? sharedTable.silentLines(world)
    : silence.turn === world.turn
      ? silence.lines
      : [];
  if (!lines.length) return world;
  // Each "…" follows its own scene's words in the log.
  const log = [...world.log];
  for (const line of lines)
    log.splice(log.findLastIndex((entry) => entry.seq < line.seq) + 1, 0, line);
  return { ...world, log };
}
async function prepareScene() {
  await stageView.prepareStage();
  await discoveryDone;
}
function selectionBlocked() {
  return (
    saveBlocked || pipLeaving || holdingChoice || covering || drawSteps.handOwed ||
    Boolean(sharedSession && !sharedTable.hasPlace())
  );
}
let holdingChoice = false;
const localWordsPending = () => !sharedSession && storyStatus === "pending";
const playQueue = createPlayQueue({
  ready: (action) =>
    performance.now() >= swapEnd && !(action.kind === "move" && playAhead.holds(world, action)) &&
    (!sharedSession || (!sharedTable.isSharedSending() && !sharedTable.ownSharedQueued())) &&
    !selectionBlocked() &&
    !document.hidden &&
    !document.querySelector("dialog[open], .world-menu:popover-open"),
  play: (action, revision) => {
    if (action.sleep) selectCards([]);
    restedChoice = action.sleep ? null : dialogueStack.choiceKey();
    restedRevision = world.revision;
    count(playCounter(action));
    if (sharedSession) void sharedTable.submitSharedPlay(action);
    else performAction(action, revision);
  },
  changed: () => {
    // Refresh progress labels even when the hand's render key is unchanged.
    const handBefore = renderedHand;
    render();
    if (renderedHand === handBefore) renderActions();
  },
});
function dropQueuedPlay() {
  playQueue.clear();
}
// Strikes and journeys have the screen. The hand is locked through them but
// stays exactly where the player left it: only the player lowers it. The
// dialogue steps aside, so the fighters stay in view, and returns for the
// speech that follows.
function syncHandDrop() {
  const dock = document.querySelector(".play-dock"),
    dialogue = document.querySelector(".dialogue");
  handFocusOwed ||=
    covering && [dock, dialogue].some((part) => part.contains(document.activeElement));
  dock.dataset.covered = String(covering);
  dock.inert = covering;
  dialogue.dataset.dropped = String(covering);
  dialogue.inert = covering;
}
let lastHandFocus,
  handFocusOwed = false;
function updateCardCooldown() {
  syncHandDrop();
  $("hand").dataset.cooling = String(cardsCooling || Boolean(playQueue.pending));
  $("hand").setAttribute("aria-busy", String(selectionBlocked()));
  $("card-actions").setAttribute("aria-busy", String(selectionBlocked()));
  for (const button of document.querySelectorAll(
    "#hand button, #card-actions button",
  )) {
    if (freshStart && button.dataset.keepMenu) continue;
    button.disabled = selectionBlocked() && !button.dataset.blocked;
  }
  if (playQueue.pending) queueMicrotask(() => playQueue.flush());
  if (handFocusOwed && !covering) restoreHandFocus();
}
const exchange = createExchange({
  prepare: prepareScene,
  show: (line) => {
    pendingSpeaker = null;
    lineSeq = line.seq;
    rememberReading(line);
    // A player who stepped back stays there (#2017).
    renderScene();
  },
  transition: () =>
    reducedMotion.matches ? undefined : waitForScene([...exits.values()]),
  busy: (value) => {
    cardsCooling = value;
    updateCardCooldown();
    stageView?.syncPerformance();
    if (!value) {
      pendingSpeaker = null;
      renderScene();
      queueMicrotask(() => {
        if (unseenCards().length) queueDiscoveries();
      });
    }
  },
});
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
// Wide screens rest the hand as a small deck beside the dialogue; raising it
// slides both into the phone layering. Keep in step with style.css.
const wideLayout = matchMedia(
    "(min-width: 1100px) and (min-aspect-ratio: 3/2)",
  ),
  LAYOUT_MS = 280;
// The dialogue lies over the hand's foot on phones and tablets, and on wide
// screens once the hand is raised (style.css). With no beat yet the hand
// leaves no dialogue-shaped hole: its cards show whole.
function syncLayering() {
  document.body.dataset.dialogueOver = String(
    !document.querySelector(".dialogue[hidden]:not([data-dropped='true'], [data-cleared='true'])") &&
      (!wideLayout.matches || document.body.dataset.handExpanded === "true"),
  );
}
wideLayout.addEventListener("change", syncLayering);
const speechSounds = createSpeechSounds();
voiceTitle(speechSounds);
// Count one latency, silence or failure outcome per play.
let thinkingStartedAt = null;
function lineHeard(spoken) {
  if (thinkingStartedAt === null) return;
  count(
    spoken === null
      ? "voice.failed"
      : spoken
        ? lineCounter(performance.now() - thinkingStartedAt)
        : "voice.silent",
  );
  thinkingStartedAt = null;
}
let completedSpokenLine = null;
let voicedLine = false;
let listenerCardHeld = false;
function listenerCardPending() {
  const deal = listenerDeal(world, currentActor(world));
  if (!deal) return false;
  return sharedSession
    ? sharedTable.dealUnread(deal, (line) =>
        completedSpeech.has(lineKey(line, deal.locationId)),
      ) ||
      (characterSpeech.busy && shownSceneLine?.turn === deal.turn)
    : exchange.active;
}
function releaseListenerCard() {
  if (listenerCardHeld && !listenerCardPending())
    queueMicrotask(() => { if (listenerCardHeld) render(); });
}
function finishSpokenLine() {
  const line = completedSpokenLine;
  if (line && line.key === speechKey && line.seq === shownSceneLine?.seq &&
      !characterSpeech.busy && !exchange.read) {
    exchange.revealed(line.seq);
    if (exchange.read && exchange.waiting) dialogueStack.syncReplyStatus();
  }
  if (sharedSession) releaseListenerCard();
}
const characterSpeech = createCharacterSpeech({
  history: createVoiceHistory({
    getItem: (key) => localStorage.getItem(key),
    setItem: (key, value) => localStorage.setItem(key, value),
  }),
  scope: () => sharedSession
    ? `shared:${sharedWorldId}:${sharedSession.state.actor}`
    : `local:${SAVE_KEY}:${world.run?.seed ?? ""}`,
  changed: ({ state, message }) => {
    $("speech-row").dataset.voice = state;
    $("voice-retry").hidden = state !== "error";
    $("voice-status").textContent =
      state === "connect"
        ? "Sign in with your passkey to hear character voices."
        : state === "error"
          ? message
          : state === "loading"
            ? "Preparing this character's voice…"
            : "";
    queueMicrotask(() => {
      syncSpeechPlayback();
      finishSpokenLine();
    });
  },
});
let signedInSeen;
hostedVoices().subscribe(({ signed_in }) => {
  if (signedInSeen !== undefined && signed_in !== signedInSeen)
    characterSpeech.connectionChanged();
  signedInSeen = signed_in;
});
if (!localRuntime()) void hostedVoices().refresh();
let soundEnabled = true;
try {
  soundEnabled = localStorage.getItem("cosyworld.dialogue.sound") !== "off";
} catch {}
speechSounds.setEnabled(soundEnabled);
characterSpeech.setEnabled(soundEnabled);
const speechText = createSpeechText({
  row: $("speech-row"),
  text: $("dialogue-text"),
  hand: $("hand"),
  captions: $("beat-captions"),
  topbar: document.querySelector(".topbar"),
  setStyle,
  sceneCards: () => sceneCards(),
  repage: () => reveal.repage(),
  stopSounds: () => speechSounds.stop(),
});
const readView = createReadView({ opened: () => pauseSpeech(), closed: (book) => { lastHandFocus = book; document.activeElement?.blur(); restoreHandFocus(); } });
const sleepView = createSleepView({
  stage: $("stage"),
  speechRow: $("speech-row"),
  reducedMotion,
  render: () => render(),
  finishReveal: () => {
    if (reveal.complete) return;
    reveal.finish();
    speechSounds.stop();
  },
  showWake({ id, seq, woke, dream }) {
    // Give the explicit Wake result its own tap before the reply.
    if (reviewing || dream || woke !== "chose") return;
    const waited = world.log.some(
      (entry) =>
        entry.seq > seq && entry.actorId === id && plainWaitEntry(entry),
    );
    if (!waited) return;
    reviewing = true;
    reviewBeat = `a:${seq}`;
    syncSpeechPlayback();
  },
});
const reveal = createPagedReveal({
  paginate: speechText.paginate,
  reduced: () => reducedMotion.matches,
  sound: (...args) => {
    if (
      !document.hidden &&
      !shownSceneLine?.silent &&
      expressionOf(voiced(shownWorld(), args[0], people[args[0]])) === "speech" &&
      !(voicedLine && characterSpeech.speaks(args[0]))
    )
      speechSounds.syllable(...args);
  },
  frame: (value) => {
    characterSpeech.cadence(value);
    if (speechKey !== value.key) {
      speechKey = value.key;
      completedSpokenLine = null;
      const reference = sharedTable.voiceReference(shownSceneLine);
      voicedLine =
        voicedSceneLine(shownWorld(), shownSceneLine) &&
        (!sharedSession || Boolean(reference));
      if (!voicedLine) characterSpeech.clear();
      else
        characterSpeech.show(
          voiceLineIdentity(shownSceneLine),
          value.speaker,
          value.text,
          reference,
        );
      $("speech-announcement").textContent = "";
    }
    if (speechText.paint(value)) {
      dialogueStack.updateSpeechControls(value.pageComplete);
      queueMicrotask(() => value.complete && ownPlayInFlight() ? renderScene() : dialogueStack.syncPhase());
    }
    // Only the newest beat is announced, never one stepped back to.
    if (value.complete && dialogueStack.getAnnouncedBeat() !== value.key) {
      dialogueStack.setAnnouncedBeat(value.key);
      $("speech-announcement").textContent = [
        expressionLabel(
          { ...voiced(shownWorld(), value.speaker, people[value.speaker]), name: voidSpeaker(value.speaker) || visibleText(nameOf(value.speaker)) }, value.text),
        ...dialogueStack.getFrontCaptions(),
      ].join(" ");
    }
    if (value.complete) {
      dialogueStack.updateSpeechControls(true);
      completedSpeech.add(value.key);
      elysiumPortrait.observe(world, currentActor(world), shownSceneLine);
      sleepView.revealed(value.key);
      if (completedSpeech.size > 100)
        completedSpeech.delete(completedSpeech.values().next().value);
      completedSpokenLine = { ...value, seq: shownSceneLine?.seq };
      queueMicrotask(() => {
        finishSpokenLine();
        playQueue.flush();
      });
    }
    stageView?.syncPerformance();
  },
});
reducedMotion.addEventListener("change", () => {
  if (reducedMotion.matches) {
    actionPanel?.finishReveal();
    reveal.finish();
    dialogueStack.finishInscribing();
    speechSounds.stop();
    for (const motion of handMotions.values()) motion.finish();
  }
});
function syncSpeechPlayback() {
  const paused = document.hidden || Boolean(document.querySelector("dialog[open], .world-menu:popover-open"));
  reveal.pause(paused);
  characterSpeech.pause(paused);
  exchange.pause(paused || reviewing || characterSpeech.busy);
  stageView?.syncPerformance();
  return paused;
}
function pauseSpeech() {
  const paused = syncSpeechPlayback();
  actionPanel?.syncActionReveal();
  for (const animation of [
    ...$("cast").getAnimations({ subtree: true }),
    ...$("speech-row").getAnimations(),
  ]) {
    if (paused) animation.pause();
    else if (animation.playState === "paused") animation.play();
  }
  if (paused) speechSounds.stop();
  else queueMicrotask(() => playQueue.flush());
}
document.addEventListener("visibilitychange", pauseSpeech);
document.addEventListener("shared-dialog-change", pauseSpeech);
function unlockSpeech() {
  speechSounds.unlock();
  characterSpeech.unlock();
}
// A touch grants audio permission on pointerup, not pointerdown, so Android
// and iOS would otherwise stay silent until a second tap.
for (const type of ["pointerdown", "pointerup"])
  document.addEventListener(type, unlockSpeech, { capture: true });
document.addEventListener("keydown", unlockSpeech, {
  capture: true,
});
function updateSoundButton() {
  $("speech-sound").textContent = `Voices: ${soundEnabled ? "on" : "off"}`;
  $("speech-sound").setAttribute("aria-pressed", String(soundEnabled));
}
installScaresToggle($("scares-toggle"));
installCombatSpeed($("combat-speed"));
$("speech-sound").onclick = () => {
  soundEnabled = !soundEnabled;
  speechSounds.setEnabled(soundEnabled);
  characterSpeech.setEnabled(soundEnabled);
  sfx.setVoices(soundEnabled);
  if (soundEnabled) unlockSpeech();
  try {
    localStorage.setItem(
      "cosyworld.dialogue.sound",
      soundEnabled ? "on" : "off",
    );
  } catch {}
  updateSoundButton();
};
updateSoundButton();
$("voice-retry").onclick = () => characterSpeech.retry();
const {
  music, hum, sfx, holdMusicForTitle, musicHasStarted, syncMusicCue,
  ringHeard, humRoom, setCombatCue, setLossCue, clearCombatCues, playReading, listenerSound,
} = createTableAudio({
  audio: $("room-music"), toggle: $("music-toggle"), status: $("music-status"),
  volume: $("music-volume"), settings: $("settings-screen"), speech: $("speech-row"),
  getWorld: () => world, sharedSession, sharedWorldId, saveKey: SAVE_KEY, voicesEnabled: soundEnabled,
});
const syncListenerTable = watchListenerTable($("stage"), listenerSound, renderScene);
let leavingReading = false;
const leaveReading = () => { leavingReading = true; };
const narrator = createNarrator({
  getWorld: () => world,
  // Speech is handed no name the table shows as a closed box: the same
  // test the hand uses to turn a card face down, a locked box included.
  isCovered: cardIsClosed,
  early: true,
  limit: (context) => markWaking(world, context, (id) => coveredCards.has(id)),
  // Remembered words go back with the envelopes the service signed them with.
  request: signedRequest((context, signal, progress, feel) =>
    requestNarrative(elysiumPortrait.withIntroduction(context), signal, progress, feel),
  ),
  // Thoughts, persona and dreams come after the line, so they never delay it.
  // A level quest's dream waits on it (sleep-view.mjs).
  reflect: sleepView.reflect(
    signedRequest((context, signal) =>
      requestNarrative(context, signal, () => {}, null, "/card-game/reflections"),
    ),
  ),
  silent: () => {
    lineHeard(false);
    exchange.cancel();
  },
  replyChanged: () => dialogueStack?.syncReplyStatus(),
  started: (context) => {
    if (localRuntime()) characterSpeech.clear();
    sceneSpeakers = context.speakers.filter(
      (id) => world.actors[id]?.place === context.location,
    );
    silence = { turn: -1, lines: [] };
    pendingSpeaker = nextSpeaker(world, { speakers: sceneSpeakers });
    renderScene();
  },
  apply: (next, { pending = false, reflection = false, silent = [] } = {}) => {
    world = next;
    save();
    if (reflection) {
      render();
      return;
    }
    storyStatus = pending ? "pending" : "ready";
    if (!pending) {
      lineHeard(true);
      // A good reply can still leave one speaker "…": each counts (#2016).
      silent.forEach(() => count("voice.speaker_silent"));
      rememberWords(null);
      silence = { turn: world.turn, lines: silentLines(world, silent) };
    }
    loadTurnLines({ pending });
  },
  status: (value, error) => {
    sleepView.words(value);
    // Failed words show as "…".
    storyStatus = value === "failed" ? "ready" : value;
    if (value !== "pending" && playQueue.pending)
      queueMicrotask(() => playQueue.flush());
    if (value === "pending") {
      leavingReading = false;
      rememberWords(world.revision, true, narrator.pendingCast());
      if (listenerDeal(world, currentActor(world)))
        window.addEventListener("beforeunload", leaveReading);
    } else window.removeEventListener("beforeunload", leaveReading);
    if (value === "pending" && !exchange.active) exchange.begin();
    if (value === "failed") {
      if (error?.code === "mismatch") count("voice.mismatch");
      lineHeard(null);
      if (!leavingReading) rememberWords(world.revision);
      showFailedSilence();
      return;
    }
    renderScene();
  },
});
function loadTurnLines({ pending = false } = {}) {
  const lines = shownWorld().log.filter(
    (entry) =>
      isSceneText(entry, false, currentActor(world)) &&
      entry.turn === world.turn &&
      entry.locationId === world.actors[currentActor(world)].place &&
      // The dreamer says nothing on waking: the dream is the beat.
      !sleepView.hidesLine(entry),
  ).filter((entry, index, all) => !entry.silent || !all[index - 1]?.silent);
  if (!pending && lines.length && lines.every((entry) => entry.silent))
    return void (exchange.cancel(), render());
  const voiced = lines.filter((entry) => visibleText(entry.text, entry) === entry.text && voicedSceneLine(shownWorld(), entry));
  if (localRuntime() && voiced.length) {
    const line =
      voiced.find((entry) => entry.seq !== exchange.current?.seq) || voiced[0];
    characterSpeech.prefetch(line.actorId, line.text);
  }
  exchange.load(lines, { pending });
  render();
}
function showFailedSilence() {
  const place = world.actors[currentActor(world)].place;
  const speakers = sceneSpeakers.filter(
    (id) => people[id] && world.actors[id]?.place === place,
  );
  if (!speakers.length && openingWordsDue()) speakers.push(currentActor(world));
  silence = {
    turn: world.turn,
    lines: silentLines(world, silentSpeakers({ speakers }, world)),
  };
  if (hasCurrentWords()) {
    loadTurnLines();
    return;
  }
  // The "…" is a caption on the table, not an exchange: it never holds the
  // hand or the next play, so no tap is owed to read it.
  exchange.cancel();
  renderScene();
}
// The row keeps a held item after a play, so its slots can change under a
// finger. A second tap on a slot redrawn by that play must not become a new
// play. Choosing a card ends the pause.
let lastPlayAt = -Infinity;
const SETTLE_MS = 500;
const tappedTurn = new WeakMap();
const stillLegal = (action) =>
  legalActions(world, currentActor(world)).some((a) => a.key === action.key);
// A held item stays raised until it leaves the player's hands. An item that
// arrives in the player's hands through the play, such as the other side of a
// trade or a take, becomes the held item instead.
async function persistHeldChoice(item) {
  const refreshWords = localWordsPending();
  const choice = { item, revision: world.revision };
  holdingChoice = true;
  try {
    if (sharedSession)
      await sharedSession.command({ op: "hold", action: choice });
    else {
      const next = typeof structuredClone === "function" ? structuredClone(world) : JSON.parse(JSON.stringify(world));
      holdChoice(next, currentActor(next), choice);
      world = next;
      save();
      // Keep published words and continue only the remaining voices.
      if (refreshWords) narrator.continuePending();
    }
  } catch (error) {
    // Never resend an uncertain choice: fetch the committed state instead.
    if (sharedSession) await sharedSession.sync().catch(() => {});
    selected = selected.filter(
      (id) =>
        !world.items[id] || world.items[id].holder !== currentActor(world),
    );
    selected.push(...[heldItem(world, currentActor(world))].filter(Boolean));
    console.warn("[hold]", error.message);
  } finally {
    holdingChoice = false;
    selectionRevision = world.revision;
    queueDiscoveries();
    if (sharedSession) render();
  }
}
function heldSelection() {
  return { hands: handItems(), held: shownHeld() };
}
function handItems() {
  const actor = currentActor(world);
  return Object.keys(world.items).filter(
    (id) => world.items[id].holder === actor && selectedHandItem(world, [id]),
  );
}
// A thing the player's own play just put in their hands, until the hand's
// next redraw brings its card into view.
let receivedCard = null;
function keepHeldSelection(before, action = null) {
  const arrived = handItems().filter((id) => !before.hands.includes(id));
  const received =
    [action?.receive, action?.item].find((id) => arrived.includes(id)) ||
    arrived.at(-1);
  receivedCard = received ?? null;
  // A standoff locks the room and takes the held things out of the hand
  // (#1775), so a raised item leaves the selection with its card.
  const hand = availableCards(world),
    held = shownHeld(),
    swapped = held.join() !== before.held.join();
  selected = selected.filter((id) => hand.includes(id) && !(swapped && before.held.includes(id)));
  if (swapped) selected.push(...held.filter((id) => !selected.includes(id)));
  // The avatar's open stacks stay open after a deed, including a last gift.
  for (const id of expandedHolders) if (!hand.includes(id)) expandedHolders.delete(id);
  if (restedChoice !== null) restedChoice = dialogueStack.choiceKey();
}
const placeHere = () => world.actors[currentActor(world)].place;
const stackedPlace = (id) =>
  Boolean(places[id]) && id !== placeHere() && !isLockedBox(world, id);
const MOVES = ["move", "retreat", "sent-home"];
// Display only: the player's latest arrival, from the log or, once trimmed,
// the world's kept arrival, while it was here and still leads back.
function cameFrom() {
  const here = placeHere(),
    last =
      world.log.findLast(
        (e) =>
          !e.generated &&
          e.actorId === currentActor(world) &&
          e.fromLocationId &&
          e.fromLocationId !== e.locationId &&
          (MOVES.includes(e.verb) || (e.verb === "accompany" && e.accepted)),
      ) ?? world.arrival,
    from = last?.locationId === here ? last.fromLocationId : null;
  return from && !isLockedBox(world, from) && availableCards(world).includes(from)
    ? from
    : null;
}
const atHere = (id) =>
  id === placeHere() ||
  tableHolder(world, id) === placeHere();
function wayStack(id) {
  if (!stackedPlace(id)) return null;
  const back = cameFrom();
  if (id === back) return null;
  const ways = availableCards(world).filter(
      (place) => stackedPlace(place) && place !== back && !packTucked(place),
    ),
    open = roomFan === "ways",
    top = ways[0] === id;
  return {
    kind: "ways",
    open,
    top,
    under: top && !open ? ways.length - 1 : 0,
    shown: open || top || selected.includes(id),
  };
}
const isStackedLock = (id) => roomLocks.includes(id) && (roomLocks.length > 1 || pack.state !== "none");
const roomStack = (id) =>
  (pack.state === "none" && lockedStack(roomLocks, id, roomFan === "locks", expandedHolders.has(placeHere()))) || wayStack(id);
// Held things and quests fan beside their avatar.
function avatarStack(id) {
  const actor = currentActor(world);
  if (isResidentOffer(id) || isQuestId(id) || isTarotKey(id)) return questStack(id);
  if (!(things[id] && rootHolder(world, id) === actor)) return null;
  const chosen = selected.includes(id),
    rest = availableCards(world).filter(
      (item) =>
        things[item] &&
        rootHolder(world, item) === actor &&
        !packTucked(item) &&
        !selected.includes(item),
    ),
    open = avatarFan === "items",
    top = rest[0] === id;
  return {
    kind: "items",
    chosen,
    open,
    top,
    // The cards still folded under the top one; one alone hides none.
    under: top && !open ? rest.length - 1 : 0,
    shown: chosen || questOpen === `offer:${id}` || (expandedHolders.has(actor) && (open || top)),
  };
}
function syncHandStack(frame, id) {
  if (pack.has(id)) return;
  const part = roomStack(id) ?? avatarStack(id);
  if (!part) return;
  syncStackFrame(frame, part);
  if (part.kind === "quest") return stackEdges(frame, part.under, TAROT_BACK);
  stackEdges(frame, part.under, sightKind(id) ? CARD_BACK : part.kind === "locks" ? LOCKED_BACK : packBack(id, CARD_BACK));
}
// A chosen item moves to the front of the inventory, behind any landed curses.
function chosenFirst(cards) {
  const actor = currentActor(world);
  if (!expandedHolders.has(actor)) return cards;
  const chosen = cards.filter(
      (id) => !isQuestId(id) && !isTarotKey(id) && !isResidentOffer(id) && avatarStack(id)?.chosen,
    ),
    hand = cards.filter((id) => !chosen.includes(id));
  const curses = hand.filter((id) => landedFateCard(world, id)?.holder === actor);
  hand.splice(hand.indexOf(actor) + 1 + curses.length, 0, ...chosen);
  return hand;
}
// The cards of the player's last committed Wait and the table's revision
// after it: the same cards chosen again offer Sleep.
let lastWait = null;
function rememberWait(action, key) {
  stageView.frameCard(action.kind === "move" || action.kind === "accompany" || action.sleep ? null : [currentActor(world), action.target ?? action.item].filter(Boolean), true);
  lastWait =
    action.kind === "wait" && !action.sleep
      ? { key, revision: world.revision }
      : null;
}
function selectCards(cards, { keepOpen = false } = {}) {
  for (const id of selected)
    if (people[id] && !cards.includes(id)) expandedHolders.delete(id);
  // A second tap lowers just the chosen card and keeps its stack fanned (#2247).
  for (const id of expandedHolders)
    if (
      !keepOpen &&
      places[id] &&
      !cards.includes(id) &&
      !cards.some((card) => tableHolder(world, card) === id)
    )
      expandedHolders.delete(id);
  selected = cards;
  // Choosing other cards after a Wait brings back the plain Wait.
  if (lastWait && cards.join("+") !== lastWait.key) lastWait = null;
}
// Uncovering a card names it and remembers it. The new-world title's
// turn has already shown the avatar's face, so it uncovers that card without
// a second flip.
// `batch` turns it without a redraw, for a pack finishing at once: the
// caller redraws once and announces once.
function uncover(
  id,
  { flip = true, lid = null, fade = true, batch = false, announce = true } = {},
) {
  if (!cardIsCovered(id) || unmet(world, id) || isLockedBox(world, id)) return;
  const tarot = isTarotKey(id) && questEntry(id)?.quest;
  const art = tarot && ["up", "reward"].includes(tarot.face) && tarot.target;
  encountered.add(id);
  if (art) playReading([...encountered.add(tarotArtKey(art))]);
  coveredCards.delete(id);
  rememberCards();
  if (fade && !isTarotKey(id)) stageReveals.add(id);
  if (batch) return;
  render();
  const shown = handCard(id);
  if (shown && flip) turnCard(openingLid(shown, lid));
  if (announce)
    $("discovery-announcement").textContent = isTarotKey(id)
      ? art ? `New card: ${displayName(art)}.` : "New card."
      : `New card: ${displayName(id)}.`;
  if (openingHeld && openingWordsDue() && avatarKnown()) resumeScene();
  if (sharedSession) sharedTable.syncSharedLine();
}
// Every card turn plays its reveal, chime and flip at its tier
// (pack-opening.mjs turnPlan). A card turned from a pack, by a tap, by its
// speaker's line or by the rules opening its lock all take this one path.
function turnCard(button, { lid, tier = button.dataset.tier } = {}) {
  const plan = turnPlan(tier, { reduced: reducedMotion.matches }),
    id = button.dataset.card ?? button.dataset.questKey ?? "";
  sfx.cardTurn(plan, [...id].reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 7));
  return revealCard(button, { lid, tier });
}
let packPlace = null;
const {
  pack, packTucked, packSync, packHand, applyPackFrame, packPrompt: pendingPackPrompt, packTell,
  packSteppedAt, openPack, revealAllPack, skipPack,
  meetingCard, packDismiss,
} = createPackTable({
  hand: $("hand"), announcement: $("discovery-announcement"), reducedMotion, sfx,
  getWorld: () => world, getSelected: () => selected, isQuestOpen: () => Boolean(questOpen),
  isSaveBlocked: () => saveBlocked, isPipPrelude: pipPrelude, isTitleShowing: titleShowing,
  placeHere, questEntry, isResidentOffer, cardIsCovered,
  shownHeld, stackEdges, rememberCards, render, uncover,
  revealHandCard: (id) => revealHandCard(id),
  onOpenPack(next) {
    if (next.dropQueuedPlay) dropQueuedPlay();
    lastPlayAt = -Infinity;
    selectCards(next.selected);
    restedChoice = next.restedChoice;
    if (next.clearExpandedHolders) expandedHolders.clear();
    avatarFan = next.avatarFan;
    roomFan = next.roomFan;
    questOpen = next.questOpen;
    rowCollapsed = next.rowCollapsed;
    render();
  },
});
const packPrompt = () => exchange.active || sleepView.reading || document.body.dataset.cardSpread ? null : pendingPackPrompt();
function choose(id) {
  if (finishCardReveal(id) || selectionBlocked()) return;
  questFan = null;
  if (reviewing) dialogueStack.returnToLive();
  const fated = fateCardOf(world, id);
  if (fated) {
    dropQueuedPlay();
    questOpen = false;
    rowCollapsed = false;
    selectCards(selected.includes(id) ? [] : [id]);
    stageView.frameCard([...selected]);
    expandedHolders.add(fated.holder);
    lastPlayAt = -Infinity;
    selectionRevision = world.revision;
    render();
    handCard(id)?.focus({ preventScroll: true });
    revealHandCard(id);
    return;
  }
  const room = roomStack(id);
  const actor = currentActor(world);
  const meeting = meetingCard(id);
  const next = transitionHandTap(
    { selected, roomFan, avatarFan, questOpen, rowCollapsed, restedChoice, expandedHolders },
    {
      id, actor, placeHere: placeHere(), room, roomLocks,
      keepLampWay: (way, partner) => people[partner] && sealedReason(world, way) === LAMP_LOCK,
      packState: pack.state, packHas: pack.has(id), packTop: Boolean(pack.frameFor(id)?.top),
      packRunning: pack.running, meeting, isThing: Boolean(things[id]), choiceKey: dialogueStack.choiceKey(),
      isClosed: cardIsClosed(id), closedOf: cardIsClosed, isPlace: (card) => Boolean(places[card]),
      holder: tableHolder(world, id),
      part: expandedHolders.has(actor) ? avatarStack(id) : null, cameFrom: cameFrom(), atHere,
      selectedHandItem: (cards) => selectedHandItem(world, cards),
      invitationPartner: (cards, card) => invitationPartner(world, cards, card),
      settledChoice: (cards, card) => settledChoice(world, cards, card),
    },
  );
  selected = next.selected;
  roomFan = next.roomFan;
  avatarFan = next.avatarFan;
  questOpen = next.questOpen;
  rowCollapsed = next.rowCollapsed;
  restedChoice = next.restedChoice;
  expandedHolders.clear();
  for (const holderId of next.expandedHolders) expandedHolders.add(holderId);
  if (next.kind === "open_pack" || next.kind === "skip_pack") return next.kind === "open_pack" ? openPack() : skipPack();
  if (next.kind === "noop") return;
  if (next.kind === "wake_rested") return render();
  if (next.dropQueuedPlay) dropQueuedPlay();
  lastPlayAt = -Infinity;
  fresh.delete(id);
  if (meeting) uncover(id);
  if (next.selection !== null) selectCards(next.selection, { keepOpen: next.keepOpen });
  stageView.frameCard(selected.includes(id) ? [...selected.filter((card) => card !== id), id] : [...selected]);
  if (next.expandAfter) expandedHolders.add(next.expandAfter);
  if (world.items[id]?.holder === actor && !cardIsCovered(id)) {
    const current = heldItem(world, actor);
    const item = selected.includes(id) ? id : current === id ? null : current;
    if (item !== current) void persistHeldChoice(item);
  }
  selectionRevision = world.revision;
  render();
  handCard(id)?.focus({ preventScroll: true });
  const nextFrame =
    room?.kind === "locks" && room.under
      ? handCard(roomLocks.at(-1))?.parentElement
      : id === placeHere()
        ? $("hand").querySelector(`.card-frame[data-holder="${id}"]:not([hidden])`)
        : null;
  revealHandCard(id, { nextFrame });
}
function commitAction(action, revision, renderedAt = -Infinity) {
  if (["enter", "pay-ferry"].includes(action.phase) &&
      (world.revision !== revision || currentActor(world) !== action.actor)) return;
  if (selectionBlocked()) return;
  if (renderedAt >= lastPlayAt && performance.now() - lastPlayAt < SETTLE_MS) return;
  if (playQueue.pending?.action.key === action.key) return;
  if (questOpen && (["talk", "wake"].includes(action.kind) || (action.kind === "wait" && pickedQuest()?.unheard))) {
    questOpen = false;
    questFan = null;
    selectCards([action.target ?? placeHere()]);
  }
  restedChoice = dialogueStack.choiceKey();
  restedRevision = world.revision;
  tappedTurn.set(action, world.turn);
  playQueue.submit(action, revision);
}
function worldStuck() {
  const rest = legalActions(world, currentActor(world)).find(
    (a) => a.kind === "wait" && !a.sleep,
  );
  return Boolean(
    rest && attemptPlay(() => play(world, rest, world.revision), saveCodec).fault,
  );
}
function changeAtTable(before, after) {
  if (reviewing || sleepView.sleeper || sightKey()) return null;
  return witnessedChange(before, after, cardIsCovered);
}
const playAhead = createPlayAhead(undefined, () => playQueue.flush());
const asked = (action) => [world, action, currentActor(world), elysiumPortrait.ready(world)];
onceSet($("stage"), "data-shore", () => whenIdle(() => {
  speechSounds.prepare();
  if (!saveBlocked && !sharedSession) playAhead.warm(...asked(legalActions(world).find((action) => action.kind === "wait")));
}));
const preparePlay = (action) => playAhead.soon(() => !saveBlocked && !sharedSession && asked(action));
function performAction(action, revision) {
  if (saveBlocked || sharedSession) return;
  drawSteps.settle();
  if (revision !== world.revision) {
    if (tappedTurn.get(action) !== world.turn || !stillLegal(action)) {
      restedChoice = null;
      render();
      return;
    }
    revision = world.revision;
  }
  const result = attemptPlay(() => playAhead.take(...asked(action)) ?? play(world, action, revision, currentActor(world), elysiumPortrait.ready(world)), saveCodec);
  if (!result.ok) {
    if (result.fault) reportSaveFault(result.fault, action);
    else count("error.rules_reject");
    if (result.fault && worldStuck()) {
      blockSave("This world cannot take another turn. It is kept until you start a new game.");
      render();
      return;
    }
    restedChoice = null;
    if (result.fault) showUnsaved(result.error);
    render();
    return;
  }
  const tarot = action.kind === "accept" && (action.tarot !== undefined || action.holder);
  if (action.kind === "pack" || tarot) {
    world = result.state;
    if (tarot) {
      lastPlayAt = performance.now();
      restedChoice = null;
    }
    save();
    render();
    if (tarot) restoreHandFocus();
    return;
  }
  turning = true;
  reveal.finish();
  speechSounds.stop();
  narrator.invalidate();
  exchange.cancel();
  turning = false;
  storyStatus = "pending";
  thinkingStartedAt = performance.now();
  const from = world.actors[currentActor(world)].place;
  const heldBefore = heldSelection();
  const beats = combatBeats(world, result.state, { viewer: currentActor(world), place: from });
  const death = deathAt(world, result.state, from);
  const change = changeAtTable(world, result.state);
  if (beats.length || death || change) renderScene();
  cancelTravel();
  if (completedInvitation(world, result.state, currentActor(world), selected)) selectCards([]);
  world = result.state;
  reviewing = false;
  withCardLocks(world, () => settlePlay(action, from, heldBefore, { beats, death, change }));
}
function settlePlay(action, from, heldBefore, { beats, death, change }) {
  rememberWait(action, selected.join("+"));
  music.setRadio(radioAudible(world, currentActor(world)));
  music.setRoom(placeHere(), locationDaylight(world, placeHere())?.phase || "day");
  music.setStarted(musicHasStarted());
  music.unlock();
  hum.setStarted(musicHasStarted());
  humRoom();
  hum.unlock();
  exchange.begin();
  lastPlayAt = performance.now();
  keepHeldSelection(heldBefore, action);
  lineSeq = null;
  const saved = save();
  const { turn } = world, { place } = world.actors[currentActor(world)];
  const land = (done = () => {}) => {
    const landed = () => { render(); done(); };
    if (saved && change) presentChange(change, landed);
    else if (place !== from)
      travel(place, drawSteps.setOff, () => { drawSteps.inSteps(); done(); }, beats.some(beat => beat.kind === "defeat" && beat.viewerLost));
    else landed();
    queueDiscoveries();
  };
  if (beats.length) presentCombat(beats, land, death); else if (death) presentDeath(death, land); else land();
  if (place === from) narrator.changed(action);
  else afterPaint(() => turn === world.turn && narrator.changed(action));
  restoreHandFocus();
}
// A play leaves keyboard focus with the hand, never in the dialogue stack.
function restoreHandFocus() {
  const active = document.activeElement;
  handFocusOwed = false;
  if (
    active &&
    active !== document.body &&
    active.isConnected &&
    !active.disabled &&
    !$("card-actions").contains(active)
  )
    return;
  const frames = [...$("hand").querySelectorAll(".card-frame")].map((frame) => {
    const card = frame.querySelector(".card")?.dataset;
    const id = card?.card ?? card?.questId;
    return { id, holder: frame.dataset.holder, hidden: frame.hidden || !id };
  });
  const id = handFocusId(frames, [currentActor(world), lastHandFocus, ...selected, questOpen]);
  if (id) handCard(id)?.focus({ preventScroll: true });
  handFocusOwed = document.activeElement === document.body;
}
$("hand").addEventListener("focusin", (event) => {
  lastHandFocus = event.target.dataset.card ?? lastHandFocus;
});
$("card-actions").addEventListener("click", () =>
  queueMicrotask(() => {
    if (!actionPanel?.getBorrowedBeat() && document.activeElement === document.body)
      restoreHandFocus();
  }),
);

let covering = false, turning = false, trip = 0;
const drawSteps = createDrawSteps({
  hand: (finish) => withCardLocks(world, () => renderTable(finish)), scene: () => renderScene(), all: () => render(),
  walks: () => $("travel").hasAttribute("data-shore-walk") && !reducedMotion.matches,
  walking: () => $("stage").hasAttribute("data-shore-walking"),
  sign: () => JSON.stringify([world.revision, [...encountered], [...coveredCards], featuredRoomItem, listenerCardHeld, selected,
    rowCollapsed, questOpen, questFan, restedChoice, packPrompt()?.kind, document.body.dataset.handExpanded]),
});
const {
  combatHeld,
  hasCombatRelease,
  getTravelShown,
  presentCombat, presentDeath,
  presentChange,
  cancelTravel,
  travel,
  showItemView,
} = createCombatTravel({
  stage: $("stage"), backdrop: $("backdrop"), cast: $("cast"),
  speechRow: $("speech-row"),
  travelVeil: $("travel"),
  travelName: $("travel-name"),
  combatCaption: $("combat-caption"),
  combatAnnounce: $("combat-announcement"),
  itemView: $("item-view"),
  itemViewImage: $("item-view-image"),
  itemViewZoom: $("item-view-zoom"),
  reducedMotion,
  entrances,
  exits,
  music,
  sfx,
  setCombatCue,
  setLossCue,
  clearCombatCues,
  cardColours, sightKind, sightKey, sightText: (text) => readTableText(cardIsCovered)(text),
  canWalkExpedition: (from, to) => loadedShore()?.travelEvent(world, currentActor(world), from, to)?.verb === "expedition" && !cardIsClosed(to),
  cardFace: (id) => {
    const face = card(id).querySelector(".card").cloneNode(true);
    face.disabled = false;
    face.dataset.selected = "false";
    return face;
  },
  departHand: () => departHand(),
  dropFigure: (figure) => stageView.dropFigure(figure),
  syncHandDrop,
  updateCardCooldown,
  renderLog: () => renderLog(),
  pauseSpeech, fighterArt: (id) => cardIsCovered(id) || sightKind(id) ? null : tablePortrait(id),
  setCovering: (value) => { covering = value; }, handBack: () => { lastPlayAt = performance.now(); },
  bumpTrip: () => ++trip,
  getTrip: () => trip,
  clearSwapFrom: () => { swapFrom = null; },
  clearRenderedCast: () => stageView.clearRenderedCast(),
  uncover,
});
function queueDiscoveries() {
  const version = trip;
  discoveryDone = discoveryDone
    .catch(() => {})
    .then(() => {
      if (version !== trip || saveBlocked) return;
      const found = unseenCards();
      if (!found.length) return;
      for (const id of found) {
        encountered.add(id);
        coveredCards.add(id);
        fresh.add(id);
      }
      rememberCards();
      render();
    });
}

const { frameFigure, syncFigureFrame } = createFigureFramer(
  () => document.createElement("canvas"),
);
export function showActionBeat(beat) {
  actionPanel.showActionBeat(beat);
}
export function clearActionBeat(beat) {
  actionPanel.clearActionBeat(beat);
}
function renderActions() {
  actionPanel.renderActions();
}
function syncActionBeat() {
  dialogueStack?.syncActionBeat();
}

const handMotions = createHandMotions();
const handEntries = createCardEntries();
const entryKey = (frame) =>
  `${frame.querySelector(".card").dataset.card}@${frame.dataset.holder ?? ""}`;
// Cards leaving the hand fall as ghosts over it (card-exit.mjs). A world
// loaded in its place (another tab's save) shows none.
let quietExits = false;
// A scene change (a new place, the light here going out or coming on) swaps
// the hand in beats (card-swap.mjs). Travel starts it at the tap: the cards
// left behind fall as the veil comes down, and the rest of the swap plays
// when the hand redraws under it. Plays wait until it ends.
let renderedScene = null,
  swapFrom = null,
  swapEnd = 0;
const moveHandPart = handMotions.move;
const {
  updateCardSelection,
  openingLid,
  departHand,
  motionKey,
  dealHand,
  handExits,
  showQuests,
  tuckQuest,
  card,
  known,
  shownQuestCaption,
  drawnPortrait,
  tablePortrait,
  questArt,
  questView,
  questFrame,
  questShown,
  syncQuestFold,
  playLevelUps,
} = createHandCards({
  hand: $("hand"),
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
  getWorld: () => world,
  getSelected: () => selected,
  setSelected: (value) => { selected = value; },
  getQuestOpen: () => questOpen,
  setQuestOpen: (value) => { questOpen = value; },
  getQuestFresh: () => questFresh,
  setQuestFresh: (value) => { questFresh = value; },
  setRestedChoice: (value) => { restedChoice = value; },
  setRowCollapsed: (value) => { rowCollapsed = value; },
  setRoomFan: (value) => { roomFan = value; },
  setAvatarFan: (value) => { avatarFan = value; },
  getShownPhase: () => dialogueStack.getShownPhase(),
  getReviewing: () => reviewing,
  getFeaturedRoomItem: () => featuredRoomItem,
  getListenerCardHeld: () => listenerCardHeld,
  setSwapFrom: (value) => { swapFrom = value; },
  cardIsCovered,
  cardIsClosed,
  cardArt,
  placeArt,
  cardBack, sightKind, sightText,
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
  revealHandCard: (id) => revealHandCard(id),
  tableQuest: (owner) => tableHand().find(entry => (entry.beside ?? entry.owner) === owner),
  questEntry,
  entryIdOf,
  avatarStack,
  fanQuests: () => { questFan = questStack.group; },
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
  returnToLive: () => dialogueStack.returnToLive(),
  dreamReady: () => document.body.dataset.listenerReadingTable === "choice" && !playQueue.pending && (!sharedSession || !ownPlayInFlight()),
  commitAction,
  render: () => render(),
});
actionPanel = createActionPanel({
  actionBeat: $("action-beat"),
  cardActionsEl: $("card-actions"),
  selectionNameEl: $("selection-name"),
  playReadoutEl: $("play-readout"),
  playDock: document.querySelector(".play-dock"),
  settingsScreen: $("settings-screen"),
  reducedMotion,
  node,
  elysiumPortrait,
  pack,
  getWorld: () => world,
  getSelected: () => selected,
  getRowCollapsed: () => rowCollapsed,
  getQuestOpen: () => questOpen,
  setQuestOpen: (value) => { questOpen = value; },
  getReviewing: () => reviewing,
  getFreshStart: () => freshStart,
  freshStartBeat,
  getSharedRefusal: () => sharedTable.getSharedRefusal(),
  setSharedRefusal: (value) => sharedTable.setSharedRefusal(value),
  getLastWait: () => lastWait,
  setShownPhase: (value) => dialogueStack.setShownPhase(value),
  setLastPlayAt: (value) => { lastPlayAt = value; },
  presentPhase: () => dialogueStack.presentPhase(),
  syncLayering,
  syncActionBeat: () => syncActionBeat(),
  packPrompt,
  packSteppedAt,
  openPack,
  revealAllPack,
  skipPack,
  foldHand: () => foldHand(),
  questEntry,
  pickedQuest,
  shownQuestCaption,
  questArt,
  questView,
  cardIsCovered,
  cardIsClosed,
  known,
  visibleText, sightKind, sightText,
  displayName,
  placeArt,
  beatPortraitKey: (id) => dialogueStack.beatPortraitKey(id),
  releaseImages: (root) => dialogueStack.releaseImages(root),
  selectionBlocked,
  commitAction,
  preparePlay,
  showItemView,
  uncover,
  choiceKey: () => dialogueStack.choiceKey(),
  stow: (id) => choose(id),
});
// A line's reveal key, so a line read once stays whole.
const lineKey = (line, place) =>
  JSON.stringify([line.seq, line.entityId || line.actorId || place, line.text]);
stageView = createStageView({
  stage: $("stage"),
  backdrop: $("backdrop"),
  figures: $("stage-figures"),
  floor: $("floor-items"),
  cast: $("cast"),
  keystoneCoordinates: $("keystone-coordinates"),
  travelVeil: $("travel"),
  reducedMotion,
  startingPip,
  coveredCards,
  stageReveals,
  entrances,
  exits,
  elysiumPortrait,
  sleepView,
  sharedSession,
  node,
  frameFigure,
  releaseImages: (root) => dialogueStack.releaseImages(root),
  getWorld: () => world,
  getTrip: () => trip,
  getSelected: () => selected,
  getTravelShown,
  getFeaturedRoomItem: () => featuredRoomItem,
  getListenerCardHeld: () => listenerCardHeld,
  cardIsCovered,
  cardIsClosed,
  drawnPortrait, displayName, knownName, cardArt, placeHere, renderScene,
  getSpeechLevel: () => characterSpeech.speechLevel(Boolean(shownSceneLine && !shownSceneLine.silent && !$("dialogue-text").hidden)),
  getPerformance: () => ({ busy: cardsCooling || (localWordsPending() && narrator.awaitingReply),
    beat: dialogueStack?.getFrontBeat() ?? null,
    voice: $("speech-row").dataset.voice === "playing",
    complete: reveal.complete, revealing: !reveal.pageComplete && !$("dialogue-text").hidden && Boolean($("dialogue-text").textContent.trim()) }),
});
dialogueStack = createDialogueStack({
  dialogue: document.querySelector(".dialogue"),
  speechRow: $("speech-row"),
  beatBehind: $("beat-behind"),
  actionBeat: $("action-beat"),
  actionPanelEl: document.querySelector(".action-panel"),
  cardActions: $("card-actions"),
  actionBeatHeading: document.querySelector(".action-beat-heading"),
  speaker: $("speaker"),
  storyStatusEl: $("story-status"),
  speakerPortrait: $("speaker-portrait"),
  beatCaptions: $("beat-captions"),
  dialogueText: $("dialogue-text"),
  dialogueAdvance: $("dialogue-advance"),
  speechHint: $("speech-hint"),
  speechAnnouncement: $("speech-announcement"),
  liveLine: $("live-line"),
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
  getActionPanel: () => actionPanel,
  getWorld: () => world,
  getSelected: () => selected,
  getRowCollapsed: () => rowCollapsed,
  getQuestOpen: () => questOpen,
  getReviewing: () => reviewing,
  setReviewing: (value) => { reviewing = value; },
  getReviewBeat: () => reviewBeat,
  setReviewBeat: (value) => { reviewBeat = value; },
  getRestedChoice: () => restedChoice,
  setRestedChoice: (value) => { restedChoice = value; },
  getRestedRevision: () => restedRevision,
  getLineSeq: () => lineSeq,
  setLineSeq: (value) => { lineSeq = value; },
  getShownSceneLine: () => shownSceneLine,
  setShownSceneLine: (value) => { shownSceneLine = value; },
  setSpeechKey: (value) => { speechKey = value; },
  setCompletedSpokenLine: (value) => { completedSpokenLine = value; },
  localReplyPending: () => localWordsPending() && narrator.awaitingReply,
  setStoryStatus: (value) => { storyStatus = value; },
  getCombatHeld: () => combatHeld,
  getSharedLineSeq: () => sharedTable.getSharedLineSeq(),
  getSharedLineStart: () => sharedTable.getSharedLineStart(),
  isSharedAdvanceRequested: () => sharedTable.isSharedAdvanceRequested(),
  setSharedAdvanceRequested: (value) => sharedTable.setSharedAdvanceRequested(value),
  readerState: () => sharedTable.readerState(),
  ownPlayInFlight,
  syncLayering,
  syncSpeechPlayback,
  syncSharedLine: () => sharedTable.syncSharedLine(),
  finishSpokenLine,
  render: () => render(),
  renderScene: () => renderScene(),
  renderActions: () => renderActions(),
  packPrompt,
  cardIsCovered,
  known, sightKind, sightKey,
  displayName,
  voidSpeaker,
  tablePortrait,
  drawnPortrait,
  placeArt,
  cardArt,
  questArt,
  pipPrelude,
  pipReady: () => pipPrelude() && pipHeard(world) && !pipLeaving &&
    storyStatus !== "pending" && !exchange.preparing && !exchange.hasNext && !playQueue.pending,
  leaveToOpening,
  lineKey,
  sceneCards,
  onBeatChange: () => stageView.syncPerformance(),
});
sharedTable = createSharedTable({
  sharedSession,
  elysiumPortrait,
  playQueue,
  completedSpeech,
  getWorld: () => world,
  setWorld: (value) => { world = value; },
  getSelected: () => selected,
  setSelected: (value) => { selected = value; },
  getEncountered: () => encountered,
  getReviewing: () => reviewing,
  setReviewing: (value) => { reviewing = value; },
  setReviewBeat: (value) => { reviewBeat = value; },
  setRestedChoice: (value) => { restedChoice = value; },
  setLineSeq: (value) => { lineSeq = value; },
  setSelectionRevision: (value) => { selectionRevision = value; },
  setRenderedHand: (value) => { renderedHand = value; },
  setPendingSpeaker: (value) => { pendingSpeaker = value; },
  setCardsCooling: (value) => { cardsCooling = value; },
  setStoryStatus: (value) => { storyStatus = value; },
  setLastPlayAt: (value) => { lastPlayAt = value; },
  isCovering: () => covering,
  hasCombatRelease, getTravelShown,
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
  render: () => render(),
  renderActions: () => renderActions(),
  renderScene: () => renderScene(),
  restoreHandFocus,
  cancelTravel,
  travel,
  presentCombat, presentDeath, presentChange, changeAtTable,
  queueDiscoveries,
  showActionBeat,
  clearActionBeat,
});
function renderScene() {
  elysiumPortrait.sync(world);
  if (covering || turning) return;
  drawSteps.drawn("scene");
  withCardLocks(world, drawScene);
}
function drawScene() {
  releaseListenerCard();
  const visibleText = readTableText(cardIsCovered);
  sleepView.observe(world, currentActor(world));
  const view = asleepWorld(shownWorld());
  const scene = currentScene(view, null, {
    seq: lineSeq,
    hold: exchange.preparing,
    review: reviewing || Boolean(sharedSession),
    covered: cardIsCovered,
  });
  const resolvedBeat = exchange.preparing || scene.line?.turn !== world.turn;
  shownSceneLine = scene.line;
  stageView.renderStageScene({ view, scene, resolvedBeat, reviewing });
  dialogueStack.renderBeatStack({ view, scene, visibleText });
  stageView.syncPerformance();
}
let renderedSheet;
function renderLog(open = $("history-dialog").open) {
  const box = $("messages"), actor = currentActor(world);
  if (!open) {
    dialogueStack.releaseImages(box);
    box.replaceChildren();
    renderedSheet = undefined;
    return;
  }
  const visible = (id) => !sightKind(id) && !cardIsCovered(id);
  const sheet = characterSheet(world, { known: visible, withheldTarot: withheldTarot(), caption: (text) => sightText(elysiumPortrait.text(text)) });
  const inner = innerLifeChain(world, actor, readTableText());
  const key = JSON.stringify([sharedWorldId, world.run?.seed, sheet, inner]);
  if (renderedSheet === key) return;
  renderedSheet = key;
  renderCharacterSheet(box, sheet, {
    questArt, landscape: visible(placeHere()) ? $("backdrop").currentSrc : "",
    persona: personaSection(inner), dreams: innerLifeSection(inner),
    memories: selected => memoriesSection(inner, sheet.accomplishments, { selected, art: placeArt, itemArt: cardArt }),
  });
}
const clearHover = trackCardHover($("hand"), $("settings-hand")), earlyTap = lastTap($("stage"));
whenShore(({ bindStageCards }) => bindStageCards($("stage"), stageView.pickFrame, (id, landmark) =>
  !selectionBlocked() && !reviewing && !sleepView.sleeper && !pack.running &&
  $("stage").dataset.presentedRevision === String(world.revision) && !sightKind(id) &&
  handCard(id) && (!cardIsCovered(id) || (landmark && places[id])), id => {
  if (packTucked(id) || (pack.state === "closed" && roomLocks.includes(id))) openPack();
  dropQueuedPlay();
  expandedHolders.clear();
  restedChoice = avatarFan = null;
  roomFan = roomLocks.includes(id) ? "locks" : null;
  questOpen = rowCollapsed = false;
  selectCards([id], { keepOpen: true });
  const holder = tableHolder(world, id);
  if (holder) expandedHolders.add(holder);
  stageView.frameCard([id]);
  selectionRevision = world.revision;
  render();
  handCard(id)?.focus({ preventScroll: true });
  revealHandCard(id);
}, earlyTap()));
function render() { return withCardLocks(world, () => renderTable()); }
function renderTable(finish = renderScene) {
  elysiumPortrait.sync(world);
  if (questOpen && !questEntry(questOpen)) questOpen = false;
  clearHover();
  showWorldTier(world, worldLogoKey(location.href));
  renderPlayers();
  music.setStarted(musicHasStarted());
  syncMusicCue();
  recedeBackdrop($("stage"), "standoff", battleMusicDue(world, currentActor(world)), { instant: covering });
  hum.setStarted(musicHasStarted());
  ringHeard();
  music.setRadio(radioAudible(world, currentActor(world)));
  if (covering) return;
  drawSteps.drawn("hand");
  sleepView.observe(world, currentActor(world));
  readView.observe(world, currentActor(world));
  music.setRoom(placeHere(), locationDaylight(world, placeHere())?.phase || "day");
  humRoom();
  const focused = document.activeElement?.dataset.card ?? document.activeElement?.dataset.questId,
    scroll = $("hand").scrollLeft;
  $("hand").dataset.presentedRevision = String(world.revision);
  $("place-title").textContent = knownName(placeHere());
  const actor = currentActor(world);
  if (rowCollapsed) expandedHolders.clear();
  else for (const id of selected)
    if (!cardIsClosed(id) && (people[id] || id === placeHere())) expandedHolders.add(id);
  if (rowCollapsed || renderedHandPlace !== placeHere()) roomFan = null;
  if (!expandedHolders.has(actor)) {
    avatarFan = null;
    if (rowCollapsed || !isResidentOffer(questOpen)) questOpen = false;
  }
  const gift = receivedGift(world, seenEventSeq, actor);
  for (let i = metWants(world.log, seenEventSeq, actor); i > 0; i--) count("quest.met");
  seenEventSeq = world.eventSeq;
  const previousOffer = handCard(LISTENER_CARD), awaitingReading = listenerCardHeld;
  listenerCardHeld = listenerCardPending();
  const newOffer = !previousOffer && visibleListenerCard();
  const tarots = levelCards(world, currentActor(world), visibleText);
  const dreamChoices = dreamHandChoices(world, currentActor(world), tarots), dreamHand = dreamChoices.map(entryIdOf);
  const dreaming = dreamHand.length > 0;
  if (dreaming !== (document.body.dataset.cardSpread === "dream")) {
    quietExits = true;
    if (dreaming) document.body.dataset.cardSpread = "dream";
    else delete document.body.dataset.cardSpread;
  }
  syncListenerTable(world, currentActor(world), sharedWorldId ?? SAVE_KEY, dreamChoices);
  const withheld = withheldTarot(tarots), liveQuests = liveQuestCards(world, tarots, withheld);
  const dealtQuest = liveQuests.find(
    (quest) => questVisible(world, quest) && !shownQuests.some((shown) => shown.key === quest.key),
  );
  const turning = shownQuests.some((quest) => quest.turnable && quest.key === questOpen);
  const turned = turning && liveQuests.find((quest) => quest.reading && quest.face === "reward");
  const shownCards = [...$("hand").querySelectorAll(".card[data-card]")].map(
      (el) => ({ id: el.dataset.card, entry: el.dataset.questEntry }),
    ),
    heldSource = dealtQuest
      ? heldFrom(questEntryKey(dealtQuest), shownCards, selected, currentActor(world))
      : null;
  if (!shownQuests.length && liveQuests.length && renderedHand) questFresh = true;
  shownQuests = liveQuests;
  if (dealtQuest?.turnable) encountered.add(entryIdOf(dealtQuest));
  if (heldSource?.offer)
    $("hand").querySelector(`[data-card="${heldSource.id}"]`).parentElement.dataset.gone = "true";
  const transferred = previousOffer && dealtQuest?.turnable;
  const handed = heldSource?.handed || transferred || (awaitingReading && dealtQuest?.turnable);
  if (turned) {
    selected = [];
    questOpen = entryIdOf(turned);
    uncover(questOpen, { batch: true });
    restedChoice = null;
    questFresh = false;
    rowCollapsed = false;
    expandedHolders.add(currentActor(world));
    actionPanel.setHeldAt(performance.now());
  }
  for (const id of encountered)
    if (id.startsWith(`tarot:${currentActor(world)}:`) && !tarotKeys().includes(id))
      encountered.delete(id);
  const dealt = availableCards(world).filter((id) => !unmet(world, id)), plays = legalActions(world);
  const shut = new Set(shutBoxes(world).map((box) => box.id));
  roomLocks = dealt.filter((id) => shut.has(id) && !gateBoxLabel(world, id) && !cursedHere(world, currentActor(world)).has(id));
  if (roomFan === "locks" && roomLocks.length < 2) roomFan = null;
  if (seenAt?.place === placeHere()) for (const id of metSince(world, seenAt.turn)) encountered.delete(id);
  seenAt = { place: placeHere(), turn: world.turn };
  packSync([...dealt, ...tarotKeys()], shut, roomLocks);
  if (packPlace !== placeHere() && packPrompt()?.kind === "reveal") restedChoice = null;
  packPlace = placeHere();
  featuredRoomItem = roomItemLead(world, dealt, [pickedQuest(), ...liveQuests.filter((quest) => questVisible(world, quest))], plays, cardIsClosed, featuredRoomItem);
  const roomCards = pipPrelude() ? ["moth"] : roomCardOrder(dealt, cameFrom(), featuredRoomItem, atHere, stackedPlace, (id) => cursedHere(world, currentActor(world)).has(id));
  const quests = questEntries().map((entry) => entry.id).filter((id) => !isResidentOffer(id));
  questStack = questPile({
    actor: currentActor(world), own: quests.filter(id => !pack.has(id)), table: tableHand(),
    picked: questOpen, selected: rowCollapsed ? [] : selected, listener: LISTENER_CARD, dreams: dreamHand, fan: questFan,
  });
  questFan = questStack.fanned;
  if (questShown(foldQuest())) questFresh = false;
  const handCards = dreaming ? dreamHand : besideOwners(
    packHand(chosenFirst(handWithQuest(roomCards, world, quests))), tableHand(),
  );
  const handState = JSON.stringify([
    handCards, sightKey(),
    roomLocks,
    elysiumPortrait.key,
    [...encountered],
    [...coveredCards],
    plays.map((action) => action.key),
    pack.key(),
    sleepView.sleeper,
  ]);
  const handKey = JSON.stringify([
    world.revision,
    handState,
    selected,
    [...expandedHolders],
    [...fresh],
    saveBlocked,
    rowCollapsed,
    shownQuests.map((q) => q.key),
    questOpen, questFan, questFresh,
    avatarFan,
    roomFan,
  ]);
  if (handKey !== renderedHand) {
    if (document.body.dataset.handAway) quietExits = true;
    const opening = renderedHandPlace === null;
    const sameWorld =
        renderedHand &&
        renderedHandRevision === world.revision &&
        renderedHandState === handState,
      // An update in place keeps the hand scroll.
      stayed = renderedHandPlace === world.actors[currentActor(world)].place,
      samePlace = stayed,
      arriving = renderedHandPlace !== null && !stayed,
      resetArrival = opening || quietExits || !stayed,
      here = world.actors[currentActor(world)].place,
      scene = `${here}:${lampLitHere(world, here)}`,
      sceneChanged = !opening && !quietExits && renderedScene !== scene,
      sightChanged = renderedSight !== sightKey(),
      swapping = sceneChanged && !reducedMotion.matches,
      animate = (samePlace || swapping) && !sightChanged && !reducedMotion.matches,
      exits = !opening && !quietExits && !sightChanged && !reducedMotion.matches,
      before = new Map(),
      holders = new Map(),
      closing = { delay: 0, enter: 0 },
      swap = swapping
        ? (swapFrom ?? { at: performance.now(), left: 0, fallen: 0 })
        : null;
    quietExits = false;
    renderedScene = scene;
    swapFrom = null;
    const dealtBefore = new Set(), questBefore = new Map(), stacks = new Map();
    if (animate)
      for (const frame of $("hand").children) {
        const key = motionKey(frame);
        if (frame.dataset.want) dealtBefore.add(key);
        if (frame.hidden) continue;
        const rect = frame.getBoundingClientRect(),
          at = { left: rect.left, top: rect.top };
        if (frame.dataset.want) {
          if (sameWorld && sideQuest(frame)) {
            at.pose = getComputedStyle(frame).transform;
            at.width = frame.offsetWidth;
          }
          questBefore.set(frame.dataset.holder, at);
        } else holders.set(key, frame.dataset.holder);
        if (samePlace && frame.dataset.stack && frame.querySelector(".place-edge"))
          stacks.set(frame.dataset.stack, at);
        before.set(key, at);
      }
    handMotions.redraw(animate && samePlace && !sceneChanged);
    const wasExpanded = document.body.dataset.handExpanded;
    renderedHand = handKey;
    renderedSight = sightKey();
    renderedHandRevision = world.revision;
    renderedHandPlace = world.actors[currentActor(world)].place;
    renderedHandState = handState;
    if (sameWorld) {
      const shown = [...$("hand").children].filter((frame) => !frame.hidden);
      for (const frame of $("hand").children) updateCardSelection(frame, questBefore);
      foldCards(
        shown.filter((frame) => frame.hidden && frame.isConnected && !sideQuest(frame)),
        handExits(),
        reducedMotion.matches,
      );
    } else {
      const row = [...$("hand").children],
        drawn = handCards.map((id) => isQuestId(id) || isTarotKey(id) || isResidentOffer(id)
          ? questFrame(questEntry(id)) : card(id)),
        { frames, changed, faces } = keepFrames(row, drawn),
        folding = [],
        leaving = exits || (samePlace && !sightChanged)
          ? leavingFrames(row.filter((frame) => !frame.dataset.gone && !sideQuest(frame)), drawn, folding)
          : [];
      if (!exits) leaving.length = 0;
      if (samePlace && !sceneChanged && folding.length) foldCards(folding, handExits(), reducedMotion.matches);
      // Only departing cards fall. A reveal keeps its frame.
      if (swap) {
        const since = performance.now() - swap.at,
          { exits: steps, faceAt } = swapTiming(swap.left + leaving.length),
          wait = (ms) => Math.max(0, ms - since),
          late = steps.slice(swap.left).map(wait);
        dropCards(
          nearestFirst(leaving, row, currentActor(world)),
          handExits(),
          late,
        );
        // Exits the redraw starts late end late; entries wait for them.
        if (late.length)
          swap.fallen = Math.max(swap.fallen, since + late.at(-1) + EXIT_MS);
        // A face changed with the light fades; one that moves just moves.
        if (stayed && faces.length) fadeFaces(faces, handExits(), wait(faceAt));
      } else if (leaving.length) dissolveCards(leaving, handExits());
      Object.assign(closing, closeTiming(leaving.length, Boolean(swap)));
      for (const [was, now] of changed) syncTier(morphFrame(was, now, syncFigureFrame), now).querySelectorAll(":scope > .quest-fold").forEach(syncQuestFold);
      placeFrames($("hand"), frames);
      if (swap) swap.left += leaving.length;
    }
    handMotions.reconcile();
    renderActions();
    updateHandEdges();
    const recipient = gift && handCard(gift.targetId)?.parentElement;
    handMotions.showRecipient(world, gift, recipient, { reduced: reducedMotion.matches, reset: resetArrival });
    $("hand").scrollLeft = stayed ? scroll : 0;
    // Scroll the new card into view before measuring its slide from the previous holder.
    if (receivedCard) {
      revealHandCard(receivedCard, { instant: true });
      receivedCard = null;
    } else if (stayed && !sameWorld && selected.length === 1 &&
      $("hand").querySelector(`.want-frame[data-holder="${selected[0]}"]:not([hidden])`)) {
      // A neighbour can leave during Talk. Keep the newly heard request in reach.
      revealHandCard(selected[0], { instant: true });
    }
    // On wide screens the hand and dialogue move together or crossfade.
    const reshaped =
      wideLayout.matches &&
      wasExpanded !== undefined &&
      wasExpanded !== document.body.dataset.handExpanded;
    if (reshaped && reducedMotion.matches)
      for (const part of [".play-dock", ".dialogue"])
        document
          .querySelector(part)
          .animate({ opacity: [0, 1] }, { duration: LAYOUT_MS });
    if (!sameWorld) playLevelUps();
    if (arriving) revealHandCard(renderedHandPlace, { instant: true });
    // A scene change's new cards rise after the old ones fall and a beat.
    const entering = (count) => {
      const timing = swapTiming(swap.left, count, swap.fallen);
      swapEnd = swap.at + timing.end;
      afterDeadline(
        () => swapEnd,
        () => playQueue.flush(),
      );
      return Math.max(0, swap.at + timing.entryAt - performance.now());
    };
    if (sceneChanged && reducedMotion.matches)
      $("hand").animate({ opacity: [0, 1] }, { duration: SWAP_REDUCED_MS });
    // A card new to the view rises in; one seen moving keeps that move.
    const rising = handEntries.draw(
      [...$("hand").children]
        .filter((frame) => !frame.dataset.want)
        .map((frame) => ({
          key: entryKey(frame),
          element: frame,
          still:
            frame.hidden ||
            before.has(frame.querySelector(".card").dataset.card),
        })),
      // The hand a page, a resumed save or a new game opens on is dealt.
      { reduced: reducedMotion.matches, after: swap ? entering : closing.enter },
    );
    showQuests(opening || Boolean(handed));
    if (newOffer) $("discovery-announcement").textContent = `${newOffer.quest.caption}.`;
    if (turned) void turnCard(handCard(entryIdOf(turned)), { lid: imageUrl(TAROT_BACK, "card"), tier: "rare" });
    // Measure all destinations before moving any cards so the browser lays out the row once.
    const moves = [];
    if (animate)
      for (const frame of $("hand").children) {
        if (sideQuest(frame)) continue;
        const id = motionKey(frame),
          dealt = frame.dataset.want && !before.has(id) && !dealtBefore.has(id),
          from = dealt && before.get(heldSource?.id);
        if (frame.hidden && from) tuckQuest(frame, from);
        if (frame.hidden) continue;
        if (dealt) {
          if (from)
            moves.push({ id, frame, previous: from, next: frame.getBoundingClientRect(), flight: true });
          else riseIn(frame, { delay: closing.enter });
          continue;
        }
        const previous =
          before.get(id) || stacks.get(frame.dataset.stack) ||
          (frame.dataset.want && questBefore.get(frame.dataset.holder)) ||
          before.get(frame.dataset.holder);
        if (!previous || (!frame.dataset.want && rising.has(entryKey(frame))))
          continue;
        moves.push({
          id,
          frame,
          previous,
          next: frame.getBoundingClientRect(),
          flight: (transferred && frame.dataset.questId === dealtQuest.key) || handedOver(holders, id, frame.dataset.holder),
        });
      }
    // Cards going back from a pack settle a beat apart, the rarest last.
    const settling = pack.takeSettle();
    for (const { id, frame, previous, next, flight } of moves) {
      const dx = previous.left - next.left,
        dy = previous.top - next.top;
      if (flight)
        moveHandPart(`frame:${id}`, frame, travelFrames(previous, next), TRAVEL_MS, 0, TRAVEL_EASE, true);
      else if (Math.abs(dx) >= 1 || Math.abs(dy) >= 1 || !before.has(id))
        moveHandPart(
          `frame:${id}`,
          frame,
          {
            translate: [`${dx}px ${dy}px`, "0 0"],
            opacity: [before.has(id) ? 1 : 0.3, 1],
          },
          reshaped ? LAYOUT_MS : closing.duration,
          settling.get(id) ?? closing.delay,
        );
    }
    if (animate) followQuests($("hand"));
  }
  // Deal after a blackout. A shore crossing returns the existing hand itself.
  if (document.body.dataset.handAway && !covering && !$("stage").dataset.shoreMeeting && !$("stage").dataset.shoreVoyage &&
      !$("travel").matches(".travelling[data-shore-walk]")) {
    delete document.body.dataset.handAway;
    dealHand();
  }
  finish();
  renderLog();
  updateCardCooldown();
  if (turned)
    handCard(questOpen)?.focus({ preventScroll: true });
  else if (focused) {
    const frame = handCard(focused)?.closest(".card-frame");
    const top = frame?.hidden && frame.dataset.stack && $("hand").querySelector(
      `[data-stack="${frame.dataset.stack}"]:not([hidden]) > .card`,
    );
    (top || handCard(frame?.hidden ? frame.dataset.holder : focused))?.focus({ preventScroll: true });
  }
  syncHandFade();
}
const { revealHandCard, updateHandEdges, syncHandFade } = createHandDock({
  hand: $("hand"),
  dock: document.querySelector(".play-dock"),
  actions: $("card-actions"),
  wideLayout,
  reducedMotion,
  hasSelection: () => selected.length > 0 || Boolean(questOpen),
  restoreHandFocus,
});
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  const reading = document.querySelector('dialog[closedby="closerequest"][open]');
  if (reading && !document.querySelector("dialog:modal") && !("closedBy" in reading)) {
    e.preventDefault();
    if (reading.dispatchEvent(new Event("cancel", { cancelable: true }))) reading.close();
    return;
  }
  const action = resolveEscape({
    hasModal: Boolean(document.querySelector("dialog[open], .world-menu:popover-open")),
    abandonQuest: actionPanel.hasAbandonQuest(),
    actionBeatHidden: $("action-beat").hidden,
    hasOpenHand: Boolean(selected.length || expandedHolders.size || !rowCollapsed || questOpen || avatarFan || roomFan),
  });
  if (action === "cancel_abandon") return actionPanel.cancelAbandon();
  if (action === "fold_hand") foldHand();
});
// Outside taps fold the row and clear targets while keeping the held item.
// Dialogue, controls and dialogs handle their own taps.
document.addEventListener("click", (e) => {
  if (document.body.dataset.handAway) return;
  const within = selector => e.composedPath().some(el => el instanceof Element && el.matches(selector));
  if (rowCollapsed) {
    // A dock tap reopens a folded hand with a held item. Ignore the action that just played.
    if (selected.length && within(".play-dock") && !within("#card-actions")) {
      rowCollapsed = false;
      render();
    }
    return;
  }
  // A play rests its beat; a tap on the raised hand's empty space brings
  // the held cards' next plays back without changing the choice.
  if (restedChoice && within(".play-dock") && !within(".card-frame")) {
    restedChoice = null;
    renderActions();
  }
  if (!within(".play-dock, .card-frame, dialog, .topbar, .dialogue, .world-menu")) foldHand();
});
function foldHand() {
  questFan = null;
  stageView.frameCard(null);
  dropQueuedPlay();
  const next = transitionFoldHand(shownHeld());
  if (next.dismissPack) packDismiss();
  selected = next.selected;
  questOpen = next.questOpen;
  rowCollapsed = next.rowCollapsed;
  avatarFan = next.avatarFan;
  roomFan = next.roomFan;
  if (next.clearExpandedHolders) expandedHolders.clear();
  render();
}
$("history-button").onclick = () => {
  count("scrollback.open");
  renderLog(true);
  $("history-dialog").show();
  pauseSpeech();
  $("messages").scrollTop = 0;
};
startMetrics($("metrics-toggle"));
$("menu-button").onclick = () => settingsCards.open();
document
  .querySelectorAll("[data-close]")
  .forEach(
    (button) => (button.onclick = () => $(button.dataset.close).close()),
  );
document
  .querySelectorAll("dialog")
  .forEach((dialog) => dialog.addEventListener("close", pauseSpeech));
$("history-dialog").addEventListener("close", () => renderLog(false));
$("new-game").onclick = () => {
  $("menu-dialog").close();
  $("reset-dialog").showModal();
  pauseSpeech();
};
$("cancel-reset").onclick = () => $("reset-dialog").close();
function leaveToOpening() {
  const next = beginPipJourney(world.run?.seed, world);
  pipLeaving = true;
  const transition = ++pipTransition;
  selected = [];
  restedChoice = null;
  render();
  void leavePage(() => {
    if (transition === pipTransition) resetTable(next);
  }, { ms: 1600, remember: false });
}
function cancelPipTransition() {
  pipTransition++;
  pipLeaving = false;
}
$("confirm-reset").onclick = () => resetTable();
function resetTable(next = freshWorld()) {
  if (!persist(next, true)) {
    cancelPipTransition();
    $("reset-dialog").close();
    return;
  }
  interruptForSave();
  world = next;
  sleepView.reset(world, currentActor(world));
  rememberWords(null);
  loadSeen(true);
  completedSpeech.clear();
  seenCaptions.clear();
  reviewing = false;
  reviewBeat = null;
  renderedHand = "";
  renderedHandPlace = null;
  lineSeq = null;
  selected = shownHeld();
  expandedHolders.clear();
  rowCollapsed = true;
  unblockSave();
  if (startingPip) loadSeen(true);
  $("reset-dialog").close();
  playNewWorldIntro({ arrival: startingPip && Boolean(world.opening) });
  if (titleShowing() && !pipPrelude()) {
    coveredCards.add(currentActor(world));
    rememberCards();
  }
  holdMusicForTitle();
  nameTitleWaker(nameOf(currentActor(world)), currentActor(world));
  render();
  resumeScene();
}
function interruptForSave() {
  cancelPipTransition();
  playQueue.clear();
  releaseGhosts();
  cancelTravel();
  narrator.invalidate();
  exchange.cancel();
  reveal.cancel();
  speechKey = null;
  speechText.forget();
  speechSounds.stop();
}
window.addEventListener("storage", (event) => {
  if (sharedSession || event.key !== accountStorageKey(SAVE_KEY) || !event.newValue) return;
  try {
    if (localStorage.getItem(SAVE_KEY) !== event.newValue) return;
    const next = decodeSave(event.newValue);
    if (!canAdoptSave(world, next, saved, event.oldValue)) return;
    const previous = world, previousQuests = shownQuests;
    interruptForSave();
    world = enableMotives(next);
    saved = event.newValue;
    migratingSave = false;
    sleepView.reset(world, currentActor(world));
    loadSeen();
    if (currentActor(world) === currentActor(previous)) shownQuests = previousQuests;
    renderedHand = "";
    quietExits = true;
    lineSeq = null;
    selectCards(selected.filter((id) => availableCards(world).includes(id)));
    unblockSave();
    resumeScene({ otherTab: true });
  } catch {
    blockSave("The save changed in another tab.");
    render();
  }
});
pauseSpeech();
function hasCurrentWords() {
  return world.log.some(
    (entry) =>
      isSceneText(entry, false, currentActor(world)) &&
      entry.turn === world.turn &&
      entry.locationId === world.actors[currentActor(world)].place,
  );
}
function openingWordsDue() {
  return Boolean(
    !saveBlocked &&
      !sharedSession &&
      world.opening &&
      world.turn === 0 &&
      !hasCurrentWords(),
  );
}
// No line is scripted for a waking avatar (#1600): when the model gives no
// first words, the silent beat "…" shows, and stays "…" after a reload.
function showOpeningSilence() {
  if (!openingWordsDue()) return;
  silence = { turn: world.turn, lines: silentLines(world, [currentActor(world)]) };
  lineSeq = null;
  exchange.begin();
  render();
  exchange.load(silence.lines);
}
// A save written by another tab never starts a request here: that tab asks.
function resumeScene({ otherTab = false } = {}) {
  if (sharedSession) {
    render();
    sharedTable.syncSharedLine();
    return;
  }
  openingHeld = openingWordsDue() && !avatarKnown();
  if (openingHeld) {
    storyStatus = "ready";
    save();
    render();
    return;
  }
  if (openingWordsDue()) save();
  let words = wordsOnLoad();
  if (words === "pending" && !otherTab) {
    if (!saveBlocked && listenerDeal(world, currentActor(world))) {
      lineSeq = null;
      storyStatus = "pending";
      exchange.begin();
      render();
      narrator.changed(null, { remaining: pendingCast() || true });
      return;
    }
    rememberWords(world.revision);
    words = "silent";
  }
  if (openingWordsDue() && !otherTab && !words) {
    // A new game asks the dialogue model for Vale's first line, once.
    lineSeq = null;
    storyStatus = "pending";
    exchange.begin();
    render();
    narrator.changed();
    return;
  }
  if (words === "silent" && openingWordsDue()) {
    // Vale's first words failed, or a reload cut them off: he stays "…".
    render();
    showOpeningSilence();
    return;
  }
  if (!saveBlocked && hasCurrentWords()) {
    const saved = readingPosition();
    const lines = shownWorld().log.filter((entry) =>
      isSceneText(entry, false, currentActor(world)) && entry.turn === world.turn &&
      entry.locationId === world.actors[currentActor(world)].place && !sleepView.hidesLine(entry));
    const index = saved ? lines.findIndex((entry) => entry.seq >= saved.seq) : -1;
    const remaining = index >= 0 ? lines.slice(index) : [];
    const line = remaining[0] || lines.at(-1);
    // A line read, or begun, before the reload shows whole.
    if (line) completedSpeech.add(lineKey(line, line.locationId));
    lineSeq = null;
    exchange.begin();
    render();
    exchange.load(remaining.length ? remaining : line ? [line] : []);
  } else {
    if (!saveBlocked && pipPrelude() && pipHeard(world)) silence = { turn: world.turn, lines: silentLines(world, ["moth"]) };
    render();
  }
}
function ownPlayInFlight() {
  if (playQueue.pending) return true;
  if (!sharedSession) return storyStatus === "pending";
  return (
    ["waiting", "retry"].includes(sharedTable.ownSharedEntry()?.status) ||
    sharedTable.isSharedSending() ||
    ["sending", "accepted"].includes(sharedTable.getSharedPlay()?.state)
  );
}
installSharedControls({ session: sharedSession });
installToolbar({
  session: sharedSession,
  getWorld: () => world,
  allowShared: () => !localRuntime() && !embedded,
  // Leaving the world being played: nothing saves it again.
  stopSaving: () => {
    saveBlocked = true;
    playQueue.clear();
  },
  // ☰'s seat actions are a beat in front of the dialogue.
  actionBeat: { show: showActionBeat, clear: clearActionBeat },
});
const settingsCards = installSettingsCards({
  actionBeat: { show: showActionBeat, clear: clearActionBeat },
  // The play hand gives way to the settings and comes back dealt.
  playHand: {
    leave() {
      const row = [...$("hand").children].filter((f) => !f.hidden),
        leaving = nearestFirst(row, row, currentActor(world)).slice(
          0,
          EXIT_MAX,
        );
      if (reducedMotion.matches || !row.length) return 0;
      const { exits, entryAt } = swapTiming(leaving.length, 1);
      dropCards(leaving, handExits(), exits);
      return entryAt;
    },
    back: dealHand,
  },
  // Switching a pack is a play that passes no turn (pack-toggle.mjs).
  packs: {
    on: (id) => groupOn(world, id),
    block: (id) => packToggleBlock(world, id, currentActor(world)),
    play: (pack, enable) =>
      performAction({ kind: "pack", pack, enable }, world.revision),
  },
});
// The root page resumes whichever avatar was played last.
if (!tableName && !startingPack && !startingPip)
  try {
    localStorage.setItem(
      PLAYING_KEY,
      JSON.stringify(
        sharedSession
          ? { avatar: sharedSession.state.actor, world: sharedWorldId }
          : { avatar: "vale" },
      ),
    );
  } catch {}
if (localRuntime()) {
  for (const id of ["owned-worlds-button", "shared-worlds-button"]) {
    const button = $(id);
    if (button) button.hidden = true;
  }
}
sharedTable.start();
if (storageBlocked) showUnsaved((unsaved = UNSAVED_NOTICE));
// The title's Wake button names the avatar this world opens with.
nameTitleWaker(pipPrelude() ? "Pip" : nameOf(currentActor(world)), pipPrelude() ? "moth" : currentActor(world));
// Persist a legacy run's assigned identity before speech can be heard.
if (migratedRunSeed || (startingPip && openingTable)) save();
if (placeHere()?.startsWith("greek-")) await loadShore();
resumeScene();
// The title's turn (or Escape past it) is this avatar's reveal.
onTitleWake(() => {
  uncover(pipPrelude() ? "moth" : currentActor(world), { flip: false });
  if (!titleShowing()) return render();
  const gone = new MutationObserver(() => {
    if (titleShowing()) return;
    gone.disconnect();
    render();
  });
  gone.observe(document.documentElement, { childList: true });
});
if (!embedded && pipPrelude() && openingTable && !pipHeard(world)) {
  playTitleIntro({ cardOnly: true, storage: null });
  holdMusicForTitle();
}
