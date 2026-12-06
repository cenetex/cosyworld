import { solarForm } from "./solar-forms.mjs";
import { accountStorage as localStorage, accountStorageKey } from "./account-reset-storage.mjs";
import { lockedStack, roomItemLead, syncStackFrame, tableHolder } from "./mystery-view.mjs";
import { playerGraveArt } from "./player-fate-art.mjs";
import { itemStateArt } from "./item-art.mjs";
import { resolveEscape, transitionFoldHand, transitionHandTap } from "./hand-state.mjs";
import { createHandDock, setStyle } from "./hand-dock.mjs";
import { createPackTable } from "./pack-table.mjs";
import { createStageScenery } from "./stage-scenery.mjs";
import { createCombatTravel } from "./combat-travel.mjs";
import { createHandCards } from "./hand-cards.mjs";
import { createActionPanel } from "./action-panel.mjs";
import { radioAudible, holdChoice, listenerDeal, heldItem, groupOn, packToggleBlock, expressionLabel, expressionOf, voiced, enableMotives, seatActors, retiredSave, SAVE_SCHEMA, packMedia, currentActor, places, placeText, people, things, nameOf, rootHolder, fateCardOf, fateName, play, encodeSave, decodeSave, legalActions, seedRun } from "./rules.mjs";
import { LISTENER, LISTENER_CARD, listenerTableCard } from "./listener-offer-view.mjs";
import { firstFoolBeat } from "./first-fool-view.mjs";
import { pondSignalBeat } from "./pond-signal-view.mjs";
import { createFigureFramer } from "./figure-frame.mjs";
import { createElysiumPortrait, UNNAMED_ELYSIUM_RESIDENT } from "./elysium-portrait.mjs";
import {
  nameTitleWaker,
  onTitleWake,
  playNewWorldIntro,
  playTitleIntro,
  voiceTitle,
} from "./title-intro.mjs";
import { count, lineCounter, metWants, playCounter, startMetrics } from "./metrics.mjs";
import { imageUrl } from "./images.mjs";
import coreLocations from "./assets/staging/core.json" with { type: "json" };
import greekLocations from "./assets/staging/greek.json" with { type: "json" };
import worldLocations from "./assets/staging/worlds.json" with { type: "json" };
import { createPreferredLocationsView } from "./preferred-locations-view.mjs";
import { cardLevel, levelTier } from "./rarity.mjs";
import { finishCardReveal, revealCard } from "./card-reveal.mjs";
import { turnPlan } from "./pack-opening.mjs";
import {
  fadeGhost,
  fixedGhost,
  pinGhost,
  releaseGhosts,
} from "./card-ghost.mjs";
import {
  STACK_CLEAR_MS,
  STACK_FADE_MS,
  STACK_LEAVE_MS,
  STACK_MS,
  STACK_NEARER,
  createBeatMotion,
} from "./beat-motion.mjs";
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
import { keepFrames, morphFrame, syncTier } from "./card-keep.mjs";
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
  TAROT_LOCKED_BACK,
  createLockedBoxes,
  isLockedBox,
} from "./locked-box.mjs";
import { fadeInRevealed, revealedStage } from "./stage-reveal.mjs";
import {
  phase,
  isStaleRefusal, isUncertainRefusal,
  revealedBeat,
  tapPrompt,
  handFocusId,
  holdDialogueChoice,
  roomCardOrder,
  showPendingSpeech,
  THINKING_GRACE_MS,
} from "./presentation.mjs";
import { transformPortrait } from "./card-level-up.mjs";
import { crossedPortraitTier } from "./rarity-portraits.mjs";
import {
  isQuestId,
  isTarotKey,
  isTarotArtKey,
  levelCards,
  questCards,
  questVisible,
  handWithQuest,
  questId,
  tarotArtSeen,
  tarotArtKey,
} from "./quest-card.mjs";
import { actionScene, questScreen } from "./quest-screen.mjs";
import { besideOwners, notBehindOwners, questStack, tableOwner, tableQuests } from "./quest-hand.mjs";
import { createLandingWorld, newRunSeed } from "./pack-landing.mjs";
import { beginPipJourney, createPipWorld, pipHeard } from "./pip-landing.mjs";
import { flipStagePortrait, portraitFraming } from "./portrait-facing.mjs";
import { isNight, locationDaylight } from "./daylight.mjs";
import { renderWeather } from "./weather-view.mjs";
import { renderStageLight } from "./stage-light-view.mjs";
import { renderCoordinateReadout } from "./coordinate-view.mjs";
import {
  UNPAINTED_NIGHT_TINT,
  gradeStrength,
  placeLight,
} from "./stage-light.mjs";
import { asleepView, createSleepView } from "./sleep-view.mjs";
import { createReadView } from "./read-view.mjs";
import { DREAMING_LABEL, DREAM_TIER, withDream } from "./dream-card.mjs";
import { paintGlimpse } from "./glimpse-card.mjs";
import {
  CHANGE_FADE_MS,
  CROSSFADE_MS,
  crossfadeImage,
  fadeLayer,
  hauntScene,
  installScaresToggle,
} from "./transitions.mjs";
import { installSettingsCards } from "./settings-screen.mjs";
import { newGameCard, settingsBeat } from "./settings-cards.mjs";
import { leavePage } from "./page-fade.mjs";
import { installToolbar, renderPlayers } from "./toolbar.mjs";
import { showWorldTier } from "./world-level.mjs";
import { worldLogoKey } from "./title-logo.mjs";
import { createMemoryProse, memoriesSection, innerLifeChain, innerLifeSection, personaSection } from "./inner-life.mjs";
import { characterSheet, characterSheetSection } from "./character-sheet.mjs";
import { combatBeats, lastSeq } from "./combat-beats.mjs";
import {
  beatSummary,
  plainWaitEntry,
  sceneBeats,
  withPending,
} from "./beats.mjs";
import {
  installCombatSpeed,
  renderStandingResolve,
} from "./combat-view.mjs";
import {
  installSharedControls,
  renderRoomStatus,
  sharedReadingLine,
  sharedDealUnread,
  sharedReadingState,
  sharedNextLine,
  sharedSilentLines,
  sharedSpeechState,
  sharedVoiceReference,
  hasSharedPlace,
  humanAvatars,
} from "./shared.mjs";
import { PLAYING_KEY } from "./avatar-world.mjs";
import { openTableSession } from "./table-session.mjs";
import { createNarrator, requestNarrative, silentLines, silentSpeakers, SILENT_TEXT } from "./narrative.mjs";
import { signedRequest } from "./signed-words.mjs";
import { rememberLocalUpgrades, wearLocalUpgrades } from "./scarves.mjs";
import { carryUpgrades } from "./local-carry.mjs";
import { coveredText, coveredTextReader, markWaking } from "./speech-knowledge.mjs";
import { battleMusicDue } from "./music-cues.mjs";
import { createTableAudio } from "./table-audio.mjs";
import { recedeBackdrop } from "./combat-backdrop.mjs";
import { createCharacterSpeech, createVoiceHistory, voicedLine as voicedSceneLine, voiceLineIdentity } from "./character-speech.mjs";
import { localRuntime } from "./local-service.mjs";
import { hostedVoices } from "./hosted-voices.mjs";
import { createLocalBackups, installBackupControls } from "./local-saves.mjs";
import {
  attemptPlay,
  faultOf,
  loadFault,
  openSave,
  saveDiagnostic,
  sealSave,
  writeSave,
} from "./save-guard.mjs";
import {
  createTextReveal,
  createRevealPainter,
  letterSpans,
  createSpeechSounds,
  createExchange,
  createPlayQueue,
  onlyWordsOwed,
  afterDeadline,
  waitForScene,
} from "./dialogue.mjs";
import { nameLetters, namedText } from "./card-names.mjs";
import { createPagedReveal } from "./speech-pages.mjs";
import { createSpeechText } from "./speech-text.mjs";
import { hiddenFor, unlockedSince } from "./unlock-view.mjs";
import {
  currentScene,
  isSceneText,
  sceneCast,
  nextSpeaker,
  sceneStaging,
  selectedHandItem,
  portrait,
  placeCardArt,
  locationVariant,
  stageOf,
  lampLitHere,
} from "./scene.mjs";
import {
  availableCards,
  cardPlay,
  playLabel,
  restPlays,
  gateBoxLabel,
  settledChoice,
  invitationPartner,
  sharedMeal,
  shutBoxes,
  unmet,
  metSince,
} from "./cards.mjs";
// The hand holds people, items and places, and the player's quest cards.
const $ = (id) => document.getElementById(id);
const {
  tableName,
  startingPack,
  startingPip,
  sharedWorldId,
  sharedSession,
  saveKey: SAVE_KEY,
} = await openTableSession(window.location.href);
const elysiumPortrait = createElysiumPortrait(sharedSession && sharedWorldId, render, SAVE_KEY);
// Local travelers wear the local passkey's cosmetic upgrades (#1873).
const freshWorld = () =>
  wearLocalUpgrades(
    enableMotives(startingPip ? createPipWorld() : createLandingWorld(startingPack)),
  );
let world = sharedSession
    ? { ...sharedSession.state.world, playerActorId: sharedSession.state.actor }
    : freshWorld(),
  selected = [],
  expandedHolders = new Set(),
  saveBlocked = false,
  pipLeaving = false,
  pipTransition = 0,
  pipTimer = null,
  lineSeq = null,
  selectionRevision = 0,
  dragging = [],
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
let shownPhase = null;
let reviewing = false;
// Since when only committed plays' words have kept the Thinking card.
let thinkingSince = null;
let thinkingGrace = null;
// Nothing floats over the stage. A failure the player must see (a refused
// play, an unsaved world, a lost connection, a nudge) reads on the action
// beat's status line; a pending play reads on its own button.
function notice(text, playStatus = "") {
  const line = $("play-status");
  line.textContent = elysiumPortrait.text(text);
  line.hidden = !text;
  line.dataset.playStatus = text ? playStatus : "";
  syncActionBeat();
}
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
        slot: SAVE_KEY,
        validate: readableSave,
        onError: notice,
      })
    : null;
// A table with no saved world, or a new visitor to a shared world, starts with
// its opening cards covered.
let openingTable = true;
// In-app browsers and WebViews can block storage outright. The table then
// plays a fresh world in this tab instead of refusing every card.
let storageBlocked = false,
  migratedRunSeed = false;
let saved = null;
try {
  await localBackups?.restore();
  try {
    saved = sharedSession ? null : localStorage.getItem(SAVE_KEY);
  } catch {
    storageBlocked = true;
  }
  const retired = saved && retiredSave(saved);
  if (retired) {
    // The old world is not opened: a fresh table carries only upgrades.
    world = carryUpgrades(world, retired);
    rememberLocalUpgrades(world);
  } else if (saved) {
    openingTable = false;
    // A save from before run seeds takes one once, as a shared world does.
    const restored = openLocalSave(saved);
    migratedRunSeed = !restored.run;
    world = wearLocalUpgrades(
      enableMotives(seedRun(restored, newRunSeed())),
    );
  }
} catch (error) {
  openingTable = false;
  const fault = loadFault(error, saved);
  reportSaveFault(fault);
  blockSave(`${fault.message} It is kept until you start a new game.`);
}
selected = [heldItem(world, currentActor(world))].filter(Boolean);
const UNSAVED_NOTICE =
  "This browser could not save the world. Keep this tab open to keep playing.";
if (storageBlocked) notice(UNSAVED_NOTICE);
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
const shownStageLevels = new Map();
const tarotLocks = createLockedBoxes({ retainAbsent: false });
const coveredCards = new Set();
let openingHeld = false;
// The held quest on show (none or one) and whether its card is chosen. A
// first quest glows (questFresh); seenEventSeq is the last event seen, to count
// the wants the rules met and show gifts once.
let shownQuests = [],
  seenEventSeq = null,
  questOpen = false,
  questFresh = false,
  avatarFan = null,
  roomFan = null,
  roomLocks = [],
  featuredRoomItem = null;
const visibleQuests = () =>
  notBehindOwners(shownQuests.filter((quest) => questVisible(world, quest)), tableHand);
const foldQuest = () => visibleQuests()[0] ?? null;
const entryIdOf = (quest) => (quest.kind === "arcanum" ? quest.key : questId());
const isResidentOffer = (id) => typeof id === "string" && id.startsWith("offer:");
const visibleListenerCard = () => !listenerCardHeld && !cardIsClosed(LISTENER) && listenerTableCard(world, currentActor(world));
const tableHand = () => {
  if (pipPrelude()) return [];
  const table = tableQuests(world, currentActor(world), availableCards(world).filter((id) => !cardIsClosed(id)));
  const offered = visibleListenerCard();
  return offered ? [...table, offered] : table;
};
const questEntries = () => {
  const shown = visibleQuests(),
    quest = shown.find((q) => q.kind !== "arcanum");
  return [
    ...[...shown.filter((q) => q.kind === "arcanum"), ...(quest ? [quest] : [])].map(
      (q) => ({ id: entryIdOf(q), quest: q }),
    ),
    ...tableHand().filter((table) => table.quest),
  ];
};
const questEntry = (id) => questEntries().find((entry) => entry.id === id);
const pickedQuest = () => (questOpen && questEntry(questOpen)?.quest) || null;
const tarotKeys = () => questEntries().map((entry) => entry.id).filter(isTarotKey);
const ownQuestIds = () => questEntries().map((entry) => entry.id).filter((id) => !isResidentOffer(id) && !pack.has(id));
const withheldTarot = (cards = levelCards(world)) =>
  listenerCardHeld ? (cards.find((card) => card.turnable) ?? cards.findLast((card) => card.face === "down"))?.index : undefined;
const cardArt = (id) => (fateCardOf(world, id) ? `./assets/fates/${fateCardOf(world, id).fate}.webp` : null) || playerGraveArt(world, id) || itemStateArt(world, id) || packMedia(id, "art") ||
  (things[id]?.art ? `./${things[id].art}` : `./assets/${id}-card.png`);
// A place card shows that place as you would find it there: the same
// painting the action beat shows, so a destination card shows where you are
// going (the ship's deck from its berth), lit for the hour and weather.
const placeArt = (id) => placeCardArt(world, id, cardIsCovered);
const pipPrelude = () => startingPip && !world.opening;
// The printed card says "Wants Lamp": a visitor with it in hand already knows
// Pip and the Lamp, so both are known cards from the first look.
const PIP_KNOWN = ["moth", "lamp"];
const cardIsCovered = (id) => {
  if (fateCardOf(world, id) || gateBoxLabel(world, id)) return false;
  const artSeen = isTarotKey(id) ? tarotArtSeen(world, id, encountered) : null;
  if (artSeen !== null) return !artSeen;
  return unmet(world, id) || (pipPrelude()
    ? !PIP_KNOWN.includes(id) || coveredCards.has(id)
    : !encountered.has(id) || coveredCards.has(id));
};
const unseenCards = () =>
  availableCards(world).filter((id) => !encountered.has(id) && !unmet(world, id));
const cardIsClosed = (id) => cardIsCovered(id) || isLockedBox(world, id);
const handCard = (id) =>
  $("hand").querySelector(`.card[data-card="${id}"], .card[data-quest-id="${id}"]`);
const CARD_BACK = "./assets/card-back.webp";
const cardBackImage = (src = CARD_BACK) => `url("${imageUrl(src, "card")}")`;
const cardBack = (id) => isLockedBox(world, id) ? LOCKED_BACK : CARD_BACK;
const visibleText = (text, line) => elysiumPortrait.text(coveredText(world, text, cardIsClosed, line));
const displayName = (id) => fateName(fateCardOf(world, id)?.fate) ?? elysiumPortrait.name(id) ?? solarForm(world, id)?.name ?? nameOf(id);
const voidSpeaker = (id) => id && !cardIsCovered(id) && elysiumPortrait.name(id);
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
// The screen names a card only once its player has uncovered it (#1575),
// and the world's hidden avatar only once this avatar has met it (#1936).
const knownName = (id, unknown = "…") =>
  cardIsClosed(id) || hiddenFor(world, currentActor(world))?.id === id
    ? unknown
    : displayName(id);
// The avatar lies face down only under the new-world title, which turns it.
const titleShowing = () => Boolean(document.querySelector(".title-intro"));
const avatarKnown = () => !coveredCards.has(currentActor(world));
const selfKnown = () =>
  avatarKnown() && !coveredCards.has(world.actors[currentActor(world)].place);
const shownHeld = () =>
  [heldItem(world, currentActor(world))].filter(
    (id) => id && availableCards(world).includes(id) && !cardIsCovered(id),
  );
const readerState = () => sharedReadingState(sharedSession.state, selfKnown());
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
  if (pipPrelude() && !saveBlocked) {
    selected = ["moth"];
    rowCollapsed = false;
  }
  fresh.clear();
  shownLevels.clear();
  shownStageLevels.clear();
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
  if (saveBlocked || sharedSession || storageBlocked) return false;
  try {
    const encoded = writeSave(localStorage, SAVE_KEY, world, saveCodec);
    rememberLocalUpgrades(world);
    void localBackups?.queue(encoded);
    return true;
  } catch (error) {
    const fault = faultOf(error, "storage", "write");
    reportSaveFault(fault);
    notice(fault.kind === "storage" ? UNSAVED_NOTICE : fault.message);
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
// Effect captions being written onto a card (inscribe()), with their pens.
const inscribing = new Map();
const seenCaptions = new Set();
let shownCaptions = { key: null, count: 0 };
// Each shared reader keeps their own place in the room’s dialogue.
let sharedLineSeq = null;
let sharedAdvanceRequested = false;
let sharedLineStart = null;
let storyStatus = "ready",
  renderedCast = "",
  renderedHand = "",
  renderedHandRevision = null,
  renderedHandPlace = null,
  renderedHandState = null,
  speechKey = null,
  cardsCooling = false,
  // The beat stepped back to while reviewing, by beat key.
  reviewBeat = null,
  announcedBeat = null,
  frontCaptions = [],
  pendingSpeaker = null,
  sceneSpeakers = [];
// Release the hand if words are still on the way after this. A new play
// replaces the request, and words that arrive still play.
const HAND_WAIT = 2500;
let handTimer = null;
async function releaseHand() {
  // A slow request can be replaced by a new play. Ready dialogue owns the
  // hand through scene preparation and the last speaker's reading pause.
  const version = trip;
  await prepareScene();
  if (
    version !== trip ||
    !cardsCooling ||
    storyStatus !== "pending" ||
    !exchange.preparing
  )
    return;
  cardsCooling = false;
  updateCardCooldown();
  renderScene();
}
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
    ? sharedSilentLines(
        sharedSession.state,
        world.actors[currentActor(world)].place,
      )
        .filter((line) => world.log.some((entry) => entry.seq < line.seq))
        .map((line) => ({ ...line, speaker: nameOf(line.actorId) }))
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
async function prepareStage() {
  await getTravelShown();
  await waitForScene(
    [
      ...[
        $("backdrop"),
        ...$("stage").querySelectorAll(".stage-figure, #cast img"),
      ].map((image) => image.decode()),
      ...entrances.values(),
      ...exits.values(),
    ],
    10000,
  );
}
async function prepareScene() {
  await prepareStage();
  await discoveryDone;
}
function selectionBlocked() {
  return (
    saveBlocked || pipLeaving || holdingChoice ||
    covering ||
    Boolean(sharedSession && !hasSharedPlace(sharedSession.state))
  );
}
// The player's latest shared play, from sending until the table settles it.
let sharedPlay = null;
let sharedSending = false;
let holdingChoice = false;
let sharedRefusal = null;
let sharedNoticeSeen;
function ownSharedEntry() {
  return sharedSession?.state.queue?.find(
    (entry) => entry.actor === currentActor(world),
  );
}
const ownSharedQueued = () => ["waiting", "retry"].includes(ownSharedEntry()?.status);
const localWordsPending = () => !sharedSession && storyStatus === "pending";
const onlyWordsPending = () => onlyWordsOwed(exchange, localWordsPending());
const playQueue = createPlayQueue({
  ready: () =>
    (!cardsCooling || onlyWordsPending()) &&
    performance.now() >= swapEnd &&
    ((!exchange.current && !queuedChoice) || onlyWordsPending()) &&
    reveal.complete &&
    (!sharedSession ||
      (!sharedSending && !ownSharedQueued())) &&
    !selectionBlocked() &&
    !document.hidden &&
    !document.querySelector("dialog[open], .world-menu:popover-open"),
  play: (action, revision) => {
    if (action.sleep) selectCards([]);
    restedChoice = action.sleep ? null : choiceKey();
    restedRevision = world.revision;
    count(playCounter(action));
    if (sharedSession) void submitSharedPlay(action);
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
  $("hand").dataset.cooling = String(cardsCooling);
  $("hand").setAttribute("aria-busy", String(selectionBlocked()));
  $("card-actions").setAttribute("aria-busy", String(selectionBlocked()));
  for (const button of document.querySelectorAll(
    "#hand button, #card-actions button",
  )) {
    if (freshStart && button.dataset.keepMenu) continue;
    button.disabled = selectionBlocked() && !button.dataset.blocked;
    if (button.dataset.card)
      button.draggable =
        !button.disabled && !cardIsCovered(button.dataset.card);
  }
  if (playQueue.pending) queueMicrotask(() => playQueue.flush());
  if (handFocusOwed && !covering) restoreHandFocus();
}
const exchange = createExchange({
  holdLast: () => queuedChoice || restedChoice !== null,
  prepare: prepareScene,
  show: (line) => {
    pendingSpeaker = null;
    const speakerId = line.entityId || line.actorId;
    if (people[speakerId] && cardIsCovered(speakerId))
      uncover(speakerId, { fade: false, flip: false });
    lineSeq = line.seq;
    rememberReading(line);
    // A player who stepped back stays there (#2017).
    renderScene();
  },
  transition: () =>
    reducedMotion.matches ? undefined : waitForScene([...exits.values()]),
  busy: (value) => {
    clearTimeout(handTimer);
    cardsCooling = value;
    updateCardCooldown();
    if (value && storyStatus === "pending")
      handTimer = setTimeout(releaseHand, HAND_WAIT);
    if (!value) {
      queuedChoice = false;
      pendingSpeaker = null;
      renderScene();
      queueMicrotask(() => {
        if (unseenCards().length) queueDiscoveries();
      });
    }
  },
});
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const {
  animate: animateStack,
  foldGhost,
  frontGhost,
  placePreviousBeat,
  playMotion,
  stackGhost,
} = createBeatMotion({
  front: $("speech-row"),
  behind: $("beat-behind"),
  panel: $("action-beat"),
  dialogue: document.querySelector(".dialogue"),
  reduced: () => reducedMotion.matches,
  setStyle,
});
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
    !document.querySelector(".dialogue").hidden &&
      (!wideLayout.matches || document.body.dataset.handExpanded === "true"),
  );
}
wideLayout.addEventListener("change", syncLayering);
const speechSounds = createSpeechSounds();
voiceTitle(speechSounds);
// Since when this play's Thinking card has waited for words (#2016): its
// outcome is counted once, as a latency bucket, silence or a failure.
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
    ? sharedDealUnread(sharedSession.state, deal, sharedLineSeq ?? -Infinity,
        (line) => completedSpeech.has(lineKey(line, deal.locationId))) ||
      (characterSpeech.busy && shownSceneLine?.turn === deal.turn)
    : exchange.active;
}
function releaseListenerCard() {
  if (listenerCardHeld && !listenerCardPending())
    queueMicrotask(() => { if (listenerCardHeld) render(); });
}
function finishSpokenLine() {
  const line = completedSpokenLine;
  if (
    line &&
    line.key === speechKey &&
    line.seq === shownSceneLine?.seq &&
    !characterSpeech.busy
  )
    exchange.revealed(line.seq);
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
function replyPending() {
  return sharedSession
    ? Boolean(shownSceneLine && storyStatus === "pending" &&
        !sharedNextLine(readerState(), shownSceneLine.locationId, shownSceneLine.seq))
    : exchange.waiting;
}
function updateSpeechControls(complete) {
  complete &&= inscribing.size === 0;
  const waiting = !reviewing && replyPending() && !reveal.morePages;
  const { frontIndex, liveIndex, pending } = stackView;
  const own = frontIndex === liveIndex && pending?.own;
  const cancel = own?.cancel && (thinkingArmed ? "Confirm" : own.committed ? "Stop waiting" : "Cancel");
  const sharedForward = sharedSession && shownSceneLine && !sharedAdvanceRequested &&
    (ownPlayInFlight() || sharedNextLine(readerState(), shownSceneLine.locationId, shownSceneLine.seq));
  const forward = reveal.morePages || (reviewing && (frontIndex < liveIndex || choiceInStack())) ||
    exchange.hasNext || sharedForward || queuedChoice || (restedChoice !== null && Boolean(exchange.current));
  const label = reviewing ? "Step forward to a later beat" : "Continue to the next beat";
  const dreamTap = sleepView.dreamTap;
  const cue = dreamTap !== null
    ? tapPrompt(dreamTap, dreamTap !== "Finish", dreamTap === "Continue" ? "Continue the dream" : dreamTap || "Dream")
    : cancel
      ? tapPrompt(cancel, true, cancel === "Cancel" ? "Cancel play" : cancel)
      : tapPrompt(forward && !waiting ? "Continue" : "", complete, forward ? label : "The latest beat");
  const button = $("dialogue-advance"), hint = $("speech-hint");
  button.dataset.revealing = String(dreamTap === null ? !complete && !cancel : dreamTap === "Finish");
  const waitingLine = dreamTap === null && complete && waiting && !cancel && $("story-status").hidden;
  if (dreamTap === "") button.setAttribute("aria-disabled", "true");
  else button.removeAttribute("aria-disabled");
  button.setAttribute("aria-label", waitingLine ? "Thinking about the next reply" : cue.label);
  hint.textContent = waitingLine ? "Thinking…" : cue.hint;
  hint.hidden = button.hidden || !hint.textContent;
}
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
    if (speechKey !== value.key) {
      speechKey = value.key;
      completedSpokenLine = null;
      const reference = sharedVoiceReference(sharedSession?.state, shownSceneLine);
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
      updateSpeechControls(value.pageComplete);
      // A read line lets a play in flight show its Thinking card.
      queueMicrotask(() =>
        value.complete && ownPlayInFlight() ? renderScene() : syncPhase(),
      );
    }
    // Only the newest beat is announced, never one stepped back to.
    if (value.complete && !reviewing && announcedBeat !== value.key) {
      announcedBeat = value.key;
      $("speech-announcement").textContent = [
        expressionLabel(
          { ...voiced(shownWorld(), value.speaker, people[value.speaker]), name: voidSpeaker(value.speaker) || visibleText(nameOf(value.speaker)) }, value.text),
        ...frontCaptions,
      ].join(" ");
    }
    if (value.complete) {
      updateSpeechControls(true);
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
  },
});
reducedMotion.addEventListener("change", () => {
  if (reducedMotion.matches) {
    actionPanel?.finishReveal();
    reveal.finish();
    finishInscribing();
    speechSounds.stop();
    for (const motion of handMotions.values()) motion.finish();
  }
});
function syncSpeechPlayback() {
  const paused =
    document.hidden ||
    Boolean(document.querySelector("dialog[open], .world-menu:popover-open"));
  reveal.pause(paused);
  characterSpeech.pause(paused);
  exchange.pause(paused || reviewing || characterSpeech.busy);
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
  ringHeard, humRoom, setCombatCue, setLossCue, clearCombatCues,
} = createTableAudio({
  audio: $("room-music"), toggle: $("music-toggle"), status: $("music-status"),
  volume: $("music-volume"), settings: $("settings-screen"),
  getWorld: () => world, sharedSession, sharedWorldId, saveKey: SAVE_KEY, voicesEnabled: soundEnabled,
});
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
  request: signedRequest((context, signal, progress) =>
    requestNarrative(elysiumPortrait.withIntroduction(context), signal, progress),
  ),
  // Thoughts, persona and dreams come after the line, so they never delay it.
  // A level quest's dream waits on it (sleep-view.mjs).
  reflect: sleepView.reflect(
    signedRequest((context, signal) =>
      requestNarrative(context, signal, () => {}, "/card-game/reflections"),
    ),
  ),
  silent: () => {
    lineHeard(false);
    exchange.cancel();
  },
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
  );
  const voiced = lines.filter(
    (entry) =>
      visibleText(entry.text, entry) === entry.text && voicedSceneLine(shownWorld(), entry),
  );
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
    render();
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
  // The completed play's beat rests until its reply is tapped away.
  if (restedChoice !== null) restedChoice = choiceKey();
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
const isStackedLock = (id) => roomLocks.length > 1 && roomLocks.includes(id);
const roomStack = (id) =>
  lockedStack(roomLocks, id, roomFan === "locks", expandedHolders.has(placeHere())) ?? wayStack(id);
// Held things and quests fan beside their avatar.
function avatarStack(id) {
  const actor = currentActor(world);
  if (isResidentOffer(id))
    return {
      kind: "quest",
      chosen: questOpen === id,
      open: false,
      top: true,
      under: 0,
      shown: id === LISTENER_CARD || questOpen === id || Boolean(questEntry(id)?.quest.atCall) ||
        expandedHolders.has(tableOwner(id, world, actor)),
    };
  if (isQuestId(id) || isTarotKey(id))
    return questStack(ownQuestIds(), id, {
      open: avatarFan === "quests", chosen: questOpen === id, expanded: expandedHolders.has(actor),
      extra: Math.max(0, visibleQuests().filter((q) => q.kind !== "arcanum").length - 1),
    });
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
    shown: expandedHolders.has(actor) ? chosen || open || top : chosen,
  };
}
function syncHandStack(frame, id) {
  const part = roomStack(id) ?? avatarStack(id);
  if (!part) return;
  syncStackFrame(frame, part);
  stackEdges(frame, part.under, part.kind === "locks" ? LOCKED_BACK : CARD_BACK);
}
function stackEdges(frame, count, back = CARD_BACK) {
  for (let i = Math.min(count, 3); i > 0; i--) {
    const edge = node("span", undefined, "place-edge");
    edge.style.setProperty("--i", String(i));
    edge.style.setProperty("--card-back", cardBackImage(back));
    frame.prepend(edge);
  }
}
// A chosen thing moves left, to the front of the avatar's items. The
// avatar's group is always avatar, items, then its quest.
function chosenFirst(cards) {
  const actor = currentActor(world);
  if (!expandedHolders.has(actor)) return cards;
  const chosen = cards.filter(
      (id) => !isQuestId(id) && !isTarotKey(id) && !isResidentOffer(id) && avatarStack(id)?.chosen,
    ),
    hand = cards.filter((id) => !chosen.includes(id));
  hand.splice(hand.indexOf(actor) + 1, 0, ...chosen);
  return hand;
}
// The cards of the player's last committed Wait and the table's revision
// after it: the same cards chosen again offer Sleep.
let lastWait = null;
function rememberWait(action, key) {
  lastWait =
    action.kind === "wait" && !action.sleep
      ? { key, revision: world.revision }
      : null;
}
function selectCards(cards, { keepOpen = false } = {}) {
  for (const id of selected)
    if (people[id] && !cards.includes(id)) expandedHolders.delete(id);
  // A place stays open, and raised, only while it is chosen or holds a
  // chosen thing. Tapping a chosen card again only lowers that card, so the
  // stack it lies in stays fanned (#2247).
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
  if (art) encountered.add(tarotArtKey(art));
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
  if (sharedSession) syncSharedLine();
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
  pack, packTucked, packSync, packHand, applyPackFrame, packPrompt, packTell,
  packSteppedAt, openPack, revealAllPack, skipPack,
  meetingCard, packDismiss,
} = createPackTable({
  hand: $("hand"), announcement: $("discovery-announcement"), reducedMotion, sfx,
  getWorld: () => world, getSelected: () => selected, isQuestOpen: () => Boolean(questOpen),
  isSaveBlocked: () => saveBlocked, isPipPrelude: pipPrelude, isTitleShowing: titleShowing,
  placeHere, questEntry, isResidentOffer, cardIsCovered,
  shownHeld, stackEdges, handCard, rememberCards, render, uncover,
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
function choose(id) {
  if (finishCardReveal(id) || selectionBlocked()) return;
  if (reviewing) returnToLive();
  queueChoice();
  const fated = fateCardOf(world, id);
  if (fated) {
    dropQueuedPlay();
    questOpen = false;
    rowCollapsed = false;
    selectCards(selected.includes(id) ? [] : [id]);
    expandedHolders.add(fated.holder);
    lastPlayAt = -Infinity;
    selectionRevision = world.revision;
    render();
    handCard(id)?.focus({ preventScroll: true });
    return;
  }
  const room = roomStack(id);
  const actor = currentActor(world);
  const meeting = meetingCard(id);
  const next = transitionHandTap(
    { selected, roomFan, avatarFan, questOpen, rowCollapsed, restedChoice, expandedHolders },
    {
      id, actor, placeHere: placeHere(), room, roomLocks,
      packState: pack.state, packHas: pack.has(id), packTop: Boolean(pack.frameFor(id)?.top),
      packRunning: pack.running, meeting, isThing: Boolean(things[id]), choiceKey: choiceKey(),
      isClosed: cardIsClosed(id), closedOf: cardIsClosed, isPlace: (card) => Boolean(places[card]),
      holder: tableHolder(world, id), isSharedMeal: sharedMeal(world, [...selected, id]),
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
function dragPlay(cards) {
  if (cards.some(cardIsClosed)) return null;
  const { action } = cardPlay(world, cards);
  if (!action) return null;
  return restPlays(
    world,
    [action],
    lastWait?.key === cards.join("+") && lastWait.revision === world.revision,
    cards,
  )[0];
}
function commit(cards, revision) {
  if (selectionBlocked()) return;
  const action = dragPlay(cards);
  if (!action) {
    $("play-readout").textContent = "That cannot be used here.";
    return;
  }
  commitAction(action, revision);
}
function commitAction(action, revision, renderedAt = -Infinity) {
  if (selectionBlocked()) return;
  queueChoice();
  if (renderedAt >= lastPlayAt && performance.now() - lastPlayAt < SETTLE_MS)
    return;
  // The same play chosen again keeps it; its Thinking card cancels it.
  if (playQueue.pending?.action.key === action.key) return;
  // A play leaves the hand where it is: raised stays raised. Its beat rests
  // at once; the Thinking card stands for it until its scene.
  restedChoice = choiceKey();
  restedRevision = world.revision;
  // A new play earns its own grace before the hand returns.
  thinkingSince = null;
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
function performAction(action, revision) {
  if (saveBlocked || sharedSession) return;
  if (revision !== world.revision) {
    if (tappedTurn.get(action) !== world.turn || !stillLegal(action)) {
      restedChoice = null;
      render();
      return;
    }
    revision = world.revision;
  }
  const result = attemptPlay(() => play(world, action, revision, currentActor(world), elysiumPortrait.ready(world)), saveCodec);
  if (!result.ok) {
    if (result.fault) reportSaveFault(result.fault, action);
    else count("error.rules_reject");
    if (result.fault && worldStuck()) {
      blockSave(
        "This world cannot take another turn. It is kept until you start a new game.",
      );
      render();
      return;
    }
    restedChoice = null;
    if (!isStaleRefusal(result)) notice(result.error);
    render();
    return;
  }
  const tarot = action.kind === "accept" && action.tarot !== undefined;
  if (action.kind === "pack" || tarot) {
    world = result.state;
    if (tarot) {
      lastPlayAt = performance.now();
      restedChoice = null;
      notice("");
    }
    save();
    render();
    if (tarot) restoreHandFocus();
    return;
  }
  reveal.finish();
  speechSounds.stop();
  cancelTravel();
  narrator.invalidate();
  exchange.cancel();
  storyStatus = "pending";
  thinkingStartedAt = performance.now();
  const from = world.actors[currentActor(world)].place;
  const heldBefore = heldSelection();
  const beats = combatBeats(world, result.state, {
    viewer: currentActor(world),
    place: from,
  });
  world = result.state;
  rememberWait(action, selected.join("+"));
  music.setRadio(radioAudible(world, currentActor(world)));
  music.setRoom(
    world.actors[currentActor(world)].place,
    locationDaylight(world, world.actors[currentActor(world)].place)?.phase ||
      "day",
  );
  music.setStarted(musicHasStarted());
  music.unlock();
  hum.setStarted(musicHasStarted());
  humRoom();
  hum.unlock();
  reviewing = false;
  dragging = [];
  $("stage").classList.remove("ready", "drag-over");
  exchange.begin();
  lastPlayAt = performance.now();
  keepHeldSelection(heldBefore, action);
  lineSeq = null;
  notice("");
  save();
  const land = (done = () => {}) => {
    const place = world.actors[currentActor(world)].place;
    if (place !== from)
      travel(
        place,
        render,
        () => {
          render();
          done();
        },
        beats.some((beat) => beat.kind === "defeat" && beat.viewerLost),
      );
    else {
      render();
      done();
    }
    queueDiscoveries();
  };
  if (beats.length) presentCombat(beats, land);
  else land();
  narrator.changed(action);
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
  const frames = [...$("hand").querySelectorAll(".card-frame")].map((frame) => ({
    id: frame.querySelector(".card")?.dataset.card,
    holder: frame.dataset.holder,
    hidden: frame.hidden || !frame.querySelector(".card")?.dataset.card,
  }));
  const id = handFocusId(frames, [currentActor(world), lastHandFocus, ...selected]);
  $("hand")
    .querySelector(`.card-frame:not([hidden]) .card[data-card="${id}"]`)
    ?.focus({ preventScroll: true });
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

let covering = false,
  trip = 0;
const {
  combatHeld,
  hasCombatRelease,
  getTravelShown,
  presentCombat,
  cancelTravel,
  travel,
  showItemView,
} = createCombatTravel({
  stage: $("stage"),
  backdrop: $("backdrop"),
  cast: $("cast"),
  speechRow: $("speech-row"),
  travelVeil: $("travel"),
  travelName: $("travel-name"),
  combatCaption: $("combat-caption"),
  combatAnnounce: $("combat-announcement"),
  itemView: $("item-view"),
  itemViewImage: $("item-view-image"),
  itemViewInscription: $("item-view-inscription"),
  itemViewZoom: $("item-view-zoom"),
  historyDialog: $("history-dialog"),
  messages: $("messages"),
  reducedMotion,
  entrances,
  exits,
  music,
  sfx,
  setCombatCue,
  setLossCue,
  clearCombatCues,
  cardColours,
  cardFace: (id) => {
    const face = card(id).querySelector(".card").cloneNode(true);
    face.disabled = false;
    face.dataset.selected = "false";
    return face;
  },
  departHand: () => departHand(),
  dropFigure: (figure) => dropFigure(figure),
  syncHandDrop,
  updateCardCooldown,
  renderLog: () => renderLog(),
  pauseSpeech,
  setCovering: (value) => { covering = value; },
  bumpTrip: () => ++trip,
  getTrip: () => trip,
  clearSwapFrom: () => { swapFrom = null; },
  clearRenderedCast: () => { renderedCast = ""; },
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

const choiceKey = () => `${selected.join("+")}:${questOpen}:${rowCollapsed}`;
let queuedChoice = false;
function queueChoice() {
  const live = shownSceneLine && !reviewing && (sharedSession
    ? !sharedAdvanceRequested && shownSceneLine.seq === sharedLineSeq
    : exchange.current?.seq === shownSceneLine.seq);
  queuedChoice = holdDialogueChoice({
    queued: queuedChoice && !onlyWordsPending(), live, complete: reveal.complete,
    speaking: characterSpeech.busy || (!sharedSession && !exchange.read),
    next: live && !onlyWordsPending() && (exchange.hasNext || replyPending() ||
      (sharedSession && sharedNextLine(readerState(), shownSceneLine.locationId, shownSceneLine.seq))),
  });
}
function lingeringWords(inFlight, fresh) {
  // A play still queued, sending or waiting at the table can be withdrawn;
  // its Thinking card stands until the rules take it.
  const committed =
    inFlight &&
    !playQueue.pending &&
    !sharedSending &&
    !["sending", "accepted"].includes(sharedPlay?.state) &&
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
  if (restedChoice !== choiceKey()) restedChoice = null;
  const packAsk = Boolean(packPrompt()), chosen = selected.length > 0 || questOpen || packAsk;
  if ((!rowCollapsed || packAsk) && chosen && restedChoice === null) queueChoice();
  if (!queuedChoice && restedChoice === null && exchange.read)
    queueMicrotask(() => exchange.settleLast());
  const inFlight = Boolean(stackView.pending) || Boolean(ownPlayInFlight());
  if (restedChoice !== null && restedRevision !== world.revision && !inFlight && !exchange.active)
    restedChoice = null;
  return phase({
    reviewing: reviewing && stackView.frontIndex < stackView.liveIndex,
    revealing: queuedChoice || !reveal.complete || exchange.hasNext || inscribing.size > 0,
    inFlight,
    lingering: lingeringWords(inFlight, chosen && restedChoice === null),
    raised: !rowCollapsed || packAsk,
    chosen,
    rested: restedChoice !== null,
  });
}
function syncPhase() {
  if (reviewing && actionPanel.hasAbandonQuest()) {
    actionPanel.clearAbandonQuest();
    renderActions();
  }
  actionPanel.syncActionReveal();
  if (presentPhase() !== shownPhase) renderActions();
  else syncActionBeat();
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
  stage: $("stage"),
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
  getWorld: () => world,
  getSelected: () => selected,
  setSelected: (value) => { selected = value; },
  getDragging: () => dragging,
  setDragging: (value) => { dragging = value; },
  getQuestOpen: () => questOpen,
  setQuestOpen: (value) => { questOpen = value; },
  getQuestFresh: () => questFresh,
  setQuestFresh: (value) => { questFresh = value; },
  setRestedChoice: (value) => { restedChoice = value; },
  setSelectionRevision: (value) => { selectionRevision = value; },
  setRowCollapsed: (value) => { rowCollapsed = value; },
  getRoomFan: () => roomFan,
  setRoomFan: (value) => { roomFan = value; },
  setAvatarFan: (value) => { avatarFan = value; },
  getShownPhase: () => shownPhase,
  getReviewing: () => reviewing,
  getQueuedChoice: () => queuedChoice,
  getFeaturedRoomItem: () => featuredRoomItem,
  getListenerCardHeld: () => listenerCardHeld,
  getSharedLineSeq: () => sharedLineSeq,
  setSwapFrom: (value) => { swapFrom = value; },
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
  returnToLive: () => returnToLive(),
  advanceFront: () => advanceFront(),
  commitAction,
  render: () => render(),
  renderActions: () => renderActions(),
});
actionPanel = createActionPanel({
  actionBeat: $("action-beat"),
  cardActionsEl: $("card-actions"),
  selectionNameEl: $("selection-name"),
  playStatusEl: $("play-status"),
  playReadoutEl: $("play-readout"),
  playDock: document.querySelector(".play-dock"),
  settingsScreen: $("settings-screen"),
  reducedMotion,
  node,
  elysiumPortrait,
  pack,
  getWorld: () => world,
  getSelected: () => selected,
  getDragging: () => dragging,
  getRowCollapsed: () => rowCollapsed,
  getQuestOpen: () => questOpen,
  setQuestOpen: (value) => { questOpen = value; },
  getReviewing: () => reviewing,
  getFreshStart: () => freshStart,
  freshStartBeat,
  getSharedRefusal: () => sharedRefusal,
  setSharedRefusal: (value) => { sharedRefusal = value; },
  getLastWait: () => lastWait,
  setShownPhase: (value) => { shownPhase = value; },
  setLastPlayAt: (value) => { lastPlayAt = value; },
  presentPhase,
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
  visibleText,
  displayName,
  placeArt,
  beatPortraitKey: (id) => beatPortraitKey(id),
  releaseImages: (root) => releaseImages(root),
  pipPrelude,
  selectionBlocked,
  commitAction,
  showItemView,
  uncover,
  notice,
  choiceKey,
});
const showPreferredLocations = createPreferredLocationsView(
  $("stage"),
  $("stage-figures"),
  $("cast"),
);
const { renderStage, renderHeldItem, renderFloorItems } = createStageScenery({
  stage: $("stage"), backdrop: $("backdrop"), figures: $("stage-figures"),
  floor: $("floor-items"), reducedMotion, startingPip, coveredCards,
  stageReveals, elysiumPortrait, getWorld: () => world, node,
  cardIsCovered, cardIsClosed, drawnPortrait, displayName, knownName, cardArt,
});
function dropFigure(figure) {
  // An image let go after it left the page is never freed (card-ghost.mjs).
  releaseImages(figure);
  figure.remove();
}
function leaveFigure(figure, remove = false) {
  if (exits.has(figure) || figure.dataset.settling) return;
  if (remove) figure.dataset.removing = "true";
  figure.setAttribute("aria-hidden", "true");
  if (reducedMotion.matches || $("travel").classList.contains("travelling")) {
    if (remove) dropFigure(figure);
    return;
  }
  const animation = figure.animate(
    [
      { opacity: 1, translate: "0 0" },
      {
        opacity: 0,
        translate: `${figure.style.getPropertyValue("--exit-x")} 0`,
      },
    ],
    { duration: 850, easing: "ease-in-out", fill: "forwards" },
  );
  const task = animation.finished
    .catch(() => {})
    .then(() => {
      if (exits.get(figure) !== task) return;
      if (remove) dropFigure(figure);
      animation.cancel();
      exits.delete(figure);
    });
  exits.set(figure, task);
}
function returnToLive() {
  reviewing = false;
  reviewBeat = null;
  lineSeq = sharedSession ? sharedLineSeq : (exchange.current?.seq ?? null);
  syncSpeechPlayback();
  syncSharedLine();
  renderScene();
  if (!$("dialogue-advance").hidden) $("dialogue-advance").focus();
}
function renderScene() {
  elysiumPortrait.sync(world);
  if (covering) return;
  releaseListenerCard();
  const visibleText = elysiumPortrait.reader(coveredTextReader(world, cardIsCovered), cardIsCovered);
  sleepView.observe(world, currentActor(world));
  const view = asleepWorld(shownWorld());
  const scene = currentScene(view, null, {
    seq: lineSeq,
    hold: exchange.preparing,
    review: reviewing || Boolean(sharedSession),
    covered: cardIsCovered,
  });
  renderStage(scene.locationId);
  renderCoordinateReadout($("keystone-coordinates"), world, currentActor(world), !reviewing && scene.locationId === placeHere() && !cardIsCovered(scene.locationId));
  const resolvedBeat = exchange.preparing || scene.line?.turn !== world.turn;
  scene.slots = revealedStage({ cast: sceneCast(world) }, cardIsCovered).cast;
  $("stage").dataset.placeCovered = String(cardIsCovered(scene.locationId));
  $("stage").dataset.presentedRevision = String(world.revision);
  shownSceneLine = scene.line;
  const img = $("backdrop");
  const background = imageUrl(scene.background);
  const stayed = img.dataset.place === scene.locationId;
  const phase = scene.daylight?.phase || "day";
  const nightfall = stayed && img.dataset.phase !== phase;
  img.dataset.place = scene.locationId;
  img.dataset.phase = phase;
  img.dataset.source = scene.background;
  $("stage").dataset.settled = String(stayed);
  const sleepLight = sleepView.light(view.turn);
  if (!sleepLight.hold)
    crossfadeImage(img, background, {
      duration:
        !stayed || sleepLight.cut || reducedMotion.matches
          ? 0
          : nightfall
            ? CROSSFADE_MS
            : CHANGE_FADE_MS,
    });
  img.alt = coveredCards.has(scene.locationId)
    ? ""
    : stageOf(world, scene.locationId).alt ||
      placeText(world, scene.locationId) ||
      nameOf(scene.locationId);
  if (scene.weather) img.alt += ` Weather: ${scene.weather.condition}.`;
  if (scene.daylight) img.alt += ` ${scene.daylight.description}`;
  img.dataset.locationVariant = scene.variant;
  $("stage").dataset.timeOfDay = scene.daylight?.phase || "day";
  // A painted night already carries its own dark; stage-light.json gives a
  // place its own share and lights, such as the attic's lamp. A place with
  // no night painting takes the full night grade, cooled.
  const authored = placeLight(scene.locationId);
  renderWeather($("stage"), scene.weather, { ease: stayed, ambience: sleepLight.hold ? null : authored.ambience });
  let overlay = $("location-overlay");
  if (scene.overlay && !overlay) {
    overlay = node("img", undefined, "backdrop location-overlay");
    overlay.id = "location-overlay";
    overlay.hidden = true;
    overlay.style.pointerEvents = "none";
    img.after(overlay);
  }
  if (overlay) {
    const overlaySource = imageUrl(scene.overlay);
    if (scene.overlay && overlay.getAttribute("src") !== overlaySource)
      overlay.src = overlaySource;
    fadeLayer(overlay, Boolean(scene.overlay), {
      duration: !stayed || reducedMotion.matches ? 0 : CHANGE_FADE_MS,
    });
    overlay.alt = scene.overlay
      ? placeText(world, scene.locationId) || nameOf(scene.locationId)
      : "";
  }
  const staging = sceneStaging(view, {
    through: view.log.length - 1,
    cast: scene.slots,
    line: resolvedBeat ? null : scene.line,
    activeSpeaker: resolvedBeat ? null : scene.activeSpeaker,
    review: true,
    currentState: true, floorCovered: cardIsClosed, floorLead: featuredRoomItem,
    listenerOffering: !listenerCardHeld,
    sharedPlays: sharedSession?.state.history,
    preferredCatalog: {
      ...coreLocations.places,
      ...greekLocations.places,
      ...worldLocations.places,
    },
  });
  renderFloorItems(staging.floorItems);
  $("cast").dataset.layout = staging.layout;
  $("cast").dataset.count = String(staging.actors.length);
  $("cast").dataset.shared = String(Boolean(sharedSession));
  $("cast").style.setProperty("--cast-count", String(staging.actors.length));
  const castKey = JSON.stringify(staging.actors.map(({ id }) => id));
  if (castKey !== renderedCast) {
    renderedCast = castKey;
    const existing = new Map(
      [...$("cast").children].map((el) => [el.dataset.avatar, el]),
    );
    const removed = [...existing.values()].filter(
      (figure) =>
        !staging.actors.some(({ id }) => id === figure.dataset.avatar),
    );
    $("cast").replaceChildren(
      ...staging.actors.map(({ id }) => {
        if (existing.has(id)) return existing.get(id);
        const figure = node("div", undefined, "portrait");
        figure.dataset.avatar = id;
        if (stageReveals.delete(id))
          fadeInRevealed(figure, { reduced: reducedMotion.matches });
        const body = node("div", undefined, "portrait-body");
        const image = node("img");
        image.alt = "";
        image.draggable = false;
        body.append(image);
        figure.append(body);
        return figure;
      }),
      ...removed,
    );
    for (const figure of removed) leaveFigure(figure, true);
  }
  staging.actors.forEach((actor, index) => {
    const { id } = actor;
    const sleeping = actor.pose === "sleep";
    const figure = $("cast").children[index];
    figure.setAttribute("aria-label", displayName(id));
    if (
      figure.dataset.removing ||
      (exits.has(figure) && actor.presence !== "departed")
    ) {
      // A returning actor keeps this figure after its earlier farewell.
      exits.delete(figure);
      delete figure.dataset.removing;
      delete figure.dataset.settling;
      for (const animation of figure.getAnimations()) animation.cancel();
    }
    figure.dataset.depth = actor.depth;
    figure.dataset.framing = portraitFraming(actor.cutout);
    figure.dataset.facing = actor.facing;
    figure.dataset.gaze = actor.gazeTargetId || "";
    figure.dataset.pose = actor.pose;
    figure.style.setProperty("--stage-x", `${actor.x}%`);
    figure.style.setProperty("--stage-size", `${actor.scale * 100}%`);
    figure.style.setProperty("--stage-floor", `${actor.floor}%`);
    figure.style.setProperty("--exit-x", actor.x < 50 ? "-28px" : "28px");
    figure.style.setProperty(
      "--lean",
      actor.facing === "right" ? ".35deg" : "-.35deg",
    );
    const image = figure.querySelector("img"), drawn = drawnPortrait(id, sleeping),
      source = drawn || imageUrl(actor.cutout), previous = image.getAttribute("src"),
      from = shownStageLevels.get(id);
    const level = cardLevel(view, id);
    shownStageLevels.set(id, level);
    image.decoding = "async";
    image.fetchPriority = "high";
    if (sleeping) frameFigure(image);
    if (previous !== source) image.src = source;
    if (previous !== source && !reviewing && (drawn || crossedPortraitTier(id, from, level)))
      void transformPortrait(image, previous, {
        reduced: reducedMotion.matches,
      });
    const threshold = solarForm(view, id)?.threshold;
    if (threshold && !figure.dataset.solarThreshold && !sleeping && !reviewing)
      void transformPortrait(image, imageUrl(`./${threshold}`), {
        reduced: reducedMotion.matches,
      });
    if (threshold) figure.dataset.solarThreshold = "true";
    else delete figure.dataset.solarThreshold;
    image.dataset.source = actor.cutout;
    image.dataset.flip = String(flipStagePortrait(actor.cutout, actor.facing));
    figure.dataset.flip = image.dataset.flip;
    // Everyone sees the same saved prop; target selection is presentation.
    const held = heldItem(world, id);
    renderHeldItem(
      figure,
      actor,
      sleeping || cardIsCovered(held) ? null : held,
    );
    figure.classList.toggle(
      "active",
      !sleeping && scene.activeSpeaker === id && !resolvedBeat,
    );
    const left = actor.presence === "departed";
    const wasLeft = figure.classList.contains("departed");
    figure.classList.toggle("departed", left);
    if (left && !wasLeft && !reviewing) leaveFigure(figure);
    figure.setAttribute("aria-hidden", String(left));
    const arrivalKey =
      actor.movement?.kind === "arrive"
        ? `${trip}:${world.turn}:${scene.locationId}`
        : "";
    const entering =
      arrivalKey && figure.dataset.arrival !== arrivalKey && !reviewing;
    figure.dataset.arrival = arrivalKey;
    if (!arrivalKey) figure.classList.remove("entering");
    if (entering) {
      figure.classList.add("entering");
      const version = trip;
      const task = waitForScene([getTravelShown(), image.decode()]).then(
        async () => {
          if (
            version !== trip ||
            !figure.isConnected ||
            figure.dataset.arrival !== arrivalKey
          )
            return;
          figure.classList.remove("entering");
          if (!reducedMotion.matches) {
            await figure
              .querySelector(".portrait-body")
              .animate(
                [
                  {
                    opacity: 0,
                    translate: actor.x < 50 ? "-24px 0" : "24px 0",
                  },
                  { opacity: 1, translate: "0 0" },
                ],
                {
                  duration: 850,
                  delay:
                    id !== currentActor(world) &&
                    !actor.movement.companions.includes(currentActor(world))
                      ? index * 420
                      : 0,
                  fill: "backwards",
                  easing: "ease-out",
                },
              )
              .finished.catch(() => {});
          }
        },
      );
      entrances.set(figure, task);
      void task.finally(() => {
        if (entrances.get(figure) === task) entrances.delete(figure);
      });
    }
  });
  showPreferredLocations(staging.actors, stageOf(world, placeHere()).focus, staging.paintedResident);
  renderStageLight($("stage"), {
    turn: sleepLight.turn,
    strength: gradeStrength({
      grade: authored.grade,
      painted: Boolean(scene.daylight),
      night: isNight({ turn: sleepLight.turn }),
    }),
    tint: scene.daylight ? null : UNPAINTED_NIGHT_TINT,
    lamp: lampLitHere(view, scene.locationId),
    pools: (authored.lights || []).filter((pool) => pool.item !== "lamp").map((pool) => ({
      ...pool,
      on: !pool.item || lampLitHere(view, scene.locationId),
    })),
    sky: authored,
    ease: stayed && !sleepLight.cut,
  });

  // A reveal off stage (a place card, someone elsewhere) fades nothing later.
  stageReveals.clear();
  hauntScene($("stage"), scene.locationId, {
    reduced: reducedMotion.matches,
    url: (source) => imageUrl(source),
  });
  renderStandingResolve($("cast"), world, scene.locationId);
  const sharedSpeech = sharedSession
    ? sharedSpeechState(sharedSession.state, scene.locationId)
    : null;
  if (sharedSpeech) storyStatus = sharedSpeech.status;
  const waitingSpeaker =
    sharedSpeech?.status === "pending"
      ? nextSpeaker(world, {
          actor: sharedSession.state.queue.find(
            (entry) => entry.status === "working",
          )?.actor,
        })
      : pendingSpeaker;
  const shared = Boolean(sharedSession);
  const viewer = currentActor(world);
  const liveThrough = sharedSession
    ? (sharedLineSeq ?? sharedLineStart ?? -Infinity)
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
    ((sharedSession ? queuedChoice && !sharedAdvanceRequested : exchange.current) && entry.seq > liveThrough);
  const scened = sceneBeats(view, {
    viewer,
    shared,
    held: combatHeld,
    hiddenSpeech,
    hiddenAction,
  });
  const last = scened.findLast((beat) => beat.line)?.line;
  const lineFirst = sharedSession
    ? moreToRead || (last?.seq === sharedLineSeq && !sharedAdvanceRequested)
    : Boolean(exchange.current) && (queuedChoice || !exchange.read || exchange.hasNext);
  const own = ownPlayInFlight();
  const pending = showPendingSpeech({
    shared,
    generating: (shared ? sharedSpeech.status : storyStatus) === "pending",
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
  const pendingCard = !dreaming?.front &&
    stack.pending && {
      ...revealedBeat(stack.pending, visibleText),
      // Its two taps cancel the player's own play.
      own: stack.pending.speakerId === viewer || !sharedSession ? own : null,
    };
  const liveIndex = pendingCard ? beats.length : beats.length - 1;
  let frontIndex = -1;
  if (reviewing) {
    frontIndex = beats.findIndex((beat) => beat.key === reviewBeat);
    if (frontIndex < 0 && lineSeq !== null)
      frontIndex = beats.findIndex((beat) => beat.line?.seq === lineSeq);
  }
  if (frontIndex < 0) frontIndex = dreamt.front >= 0 ? dreamt.front : liveIndex;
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
  releaseGhosts($("speech-row").parentElement);
  const stepping = direction === "forward" || direction === "back";
  const ghost = {
    behind:
      (direction === "forward" || (stepping && reducedMotion.matches)) &&
      !$("beat-behind").hidden
        ? stackGhost($("beat-behind"))
        : null,
    front: stepping && !$("speech-row").hidden ? frontGhost(direction) : null,
  };
  // The stack clearing fades out over 200 ms: the whole panel when nothing
  // else stays in it, else the front card.
  if (!front && !$("speech-row").hidden)
    fadeGhost(
      fixedGhost(
        document.querySelector(".action-panel").hidden
          ? document.querySelector(".dialogue")
          : $("speech-row"),
      ),
      {},
      STACK_CLEAR_MS,
    );
  stackRendered = {
    key: frontKey,
    speaker: front?.speakerId ?? null,
    place: scene.locationId,
  };
  const line = front?.line || null;
  shownSceneLine = line;
  elysiumPortrait.observe(world, viewer, line && completedSpeech.has(lineKey(line, scene.locationId)) ? line : null);
  const text = front?.silent && !reviewing ? SILENT_TEXT : line?.text || "";
  $("speaker").textContent = voidSpeaker(front?.speakerId) || visibleText(
    front ? line?.speaker || front.label ||
        (front.speakerId ? nameOf(front.speakerId) : "")
      : "",
  );
  const ownFront = behindLive ? null : front?.own || null;
  if (!ownFront?.cancel) disarmThinking(false);
  // The Thinking chip belongs to the Thinking card, never to a line.
  $("story-status").hidden = !front?.pending || behindLive;
  // A dream being written is the same card, "Dreaming…" (dream-card.mjs).
  $("story-status").lastElementChild.textContent = front?.dream
    ? DREAMING_LABEL
    : "Thinking…";
  $("story-status").dataset.armed = String(
    front?.dream ? front.armed : thinkingArmed,
  );
  $("story-status").setAttribute(
    "aria-label",
    front?.dream ? "Dreaming" : "Thinking about this scene",
  );
  $("speech-row").setAttribute("aria-busy", String(!$("story-status").hidden));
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
      (id) =>
        id !== hiddenActor &&
        !cardIsCovered(id),
    );
  const portraitId = (ownAction ? actionView?.actor : front?.speakerId) || null;
  const portraitBox = $("speaker-portrait");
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
  const captions = $("beat-captions");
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
  document.querySelector(".dialogue").dataset.behind = String(Boolean(behind));
  $("speech-row").hidden = !showFront;
  syncDialogueShown();
  if (front?.dream)
    $("speech-row").style.setProperty("--tier-color", DREAM_TIER.color);
  else $("speech-row").style.removeProperty("--tier-color");
  paintGlimpse($("speech-row").parentElement, front?.companion ?? null, {
    artOf: beatPortrait,
    nameOf: (id) => visibleText(nameOf(id)),
  });
  $("speech-row").dataset.beat = front?.dream
    ? "dream"
    : front?.line
      ? front.silent
        ? "silent"
        : "speech"
      : front?.pending
        ? "pending"
        : "action";
  $("dialogue-text").hidden = !text;
  $("dialogue-advance").hidden =
    !text && !front?.actions.length && !ownFront?.cancel && !sleepView.dreamTap;
  $("speech-hint").hidden = true;
  if (text) {
    const speaker = line.entityId || line.actorId || scene.locationId;
    const key = lineKey(line, scene.locationId);
    // A local line from an earlier turn that is still the latest beat was
    // already read; it stays whole instead of being written again.
    reveal.show(key, text, speaker, {
      instant:
        front.silent || completedSpeech.has(key) ||
        (!sharedSession && !reviewing && line.turn !== world.turn),
    });
  } else {
    reveal.cancel();
    completedSpokenLine = null;
    speechSounds.stop();
    characterSpeech.clear({
      keepPrefetch: Boolean(localRuntime() && exchange.preparing),
    });
    speechKey = null;
    speechText.forget();
    $("dialogue-text").replaceChildren();
    // An action beat is announced when it arrives live.
    const announce =
      !reviewing && front && !front.pending && front.actions.length
        ? `${visibleText(nameOf(front.speakerId))}: ${frontCaptions.join(" ")}`
        : "";
    if (announce && announcedBeat !== front.key) {
      announcedBeat = front.key;
      $("speech-announcement").textContent = announce;
    } else if (!announce) $("speech-announcement").textContent = "";
  }
  updateSpeechControls(reveal.pageComplete);
  const behindButton = $("beat-behind");
  behindButton.hidden = !behind;
  // A hidden card runs no animation, so its motion would never end.
  if (!behind) delete behindButton.dataset.motion;
  if (behind) {
    const summary = beatSummary(behind);
    summary.speaker = voidSpeaker(behind.speakerId) || visibleText(summary.speaker);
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
  const beat = Math.min(900, Math.max(300, text.length * 20)) / glyphs.length;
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
// A line's reveal key, so a line read once stays whole.
const lineKey = (line, place) =>
  JSON.stringify([line.seq, line.entityId || line.actorId || place, line.text]);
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
  face.dataset.kind = people[id] && !playerGraveArt(world, id) ? "avatar" : "scene";
  if (face.dataset.kind === "avatar") frameFigure(image);
  face.append(image);
}
function beatPortrait(id) {
  if (!id || cardIsCovered(id)) return "";
  return imageUrl(
    people[id] && !playerGraveArt(world, id)
      ? tablePortrait(id)
      : places[id]
        ? placeArt(id)
        : cardArt(id),
    "card",
  );
}
const beatPortraitKey = (id) => id && drawnPortrait(id) ? [id, elysiumPortrait.key] : beatPortrait(id);
let stackView = { beats: [], frontIndex: -1, liveIndex: -1, pending: null };
let stackRendered = { key: null, speaker: null, place: null };
// A ready or pending play, or words the player must see, are a beat in
// front of the dialogue. The spoken beat settles behind it and comes back
// forward when it leaves; reduced motion crossfades. The hand never moves.
function syncDialogueShown() {
  document.querySelector(".dialogue").hidden =
    $("speech-row").hidden && document.querySelector(".action-panel").hidden;
  syncLayering();
}
function choiceInStack() {
  return (
    !actionPanel?.getBorrowedBeat() &&
    shownPhase === "choosing" &&
    ($("card-actions").childElementCount > 0 ||
      !document.querySelector(".action-beat-heading").hidden)
  );
}
function choiceInFront() {
  return choiceInStack() && !reviewing && !$("action-beat").hidden;
}
function syncLiveBeat() {
  const { liveIndex, frontIndex } = stackView;
  // One live control, only while behind live, counting the newer beats.
  const newer = Math.max(0, liveIndex + Number(choiceInStack()) - frontIndex);
  const liveButton = $("live-line");
  liveButton.hidden = !reviewing || !newer;
  liveButton.dataset.live = String(liveButton.hidden);
  liveButton.querySelector(".beat-live-count").textContent = newer
    ? ` · ${newer}`
    : "";
  liveButton.title = newer
    ? `Return to live dialogue · ${newer} newer`
    : "Return to live dialogue";
  liveButton.setAttribute("aria-label", liveButton.title);
}
function showLiveChoice() {
  returnToLive();
  renderActions();
  if (choiceInStack())
    $("card-actions").querySelector("button:enabled")?.focus();
}
$("live-line").onclick = showLiveChoice;
document.querySelector(".dialogue").addEventListener(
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
function syncActionBeat() {
  const panel = document.querySelector(".action-panel"),
    front = $("speech-row"),
    show =
      Boolean(actionPanel?.getBorrowedBeat()) ||
      (shownPhase !== "revealing" && !reviewing &&
        (choiceInStack() || !$("play-status").hidden));
  // A notice before the first render (storage refused) only shows the beat.
  const drawn = Boolean(document.body.dataset.handExpanded);
  if (drawn) {
    syncLiveBeat();
    if (show && choiceInStack())
      $("dialogue-advance").setAttribute("aria-label", "Step back in dialogue");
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
  if (!show && restedChoice !== null) queueMicrotask(() => foldGhost(ghost));
  else fadeGhost(ghost, { transform: STACK_NEARER }, STACK_LEAVE_MS);
}
function stepBack() {
  finishInscribing();
  const { beats, frontIndex } = stackView;
  const beat =
    beats[Math.min(beats.length - 1, frontIndex - Number(!choiceInFront()))];
  if (!beat) return false;
  count("scrollback.open");
  reviewing = true;
  syncSpeechPlayback();
  reviewBeat = beat.key;
  if (beat.line) lineSeq = beat.line.seq;
  renderScene();
  return true;
}
function stepForward() {
  if (!reviewing) return false;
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
  reviewBeat = beat.key;
  if (beat.line) lineSeq = beat.line.seq;
  renderScene();
  return true;
}
// Tap the front card: finish the line, step toward live, or move the
// exchange on to its next speaker.
function advanceFront() {
  if (!$("dialogue-text").hidden && !reveal.pageComplete) {
    count("line.finish_early");
    reveal.finish();
    speechSounds.stop();
    return;
  }
  if (!$("dialogue-text").hidden && reveal.nextPage()) {
    updateSpeechControls(false);
    return;
  }
  if (stepForward()) return;
  if (exchange.current || (sharedSession && shownSceneLine)) {
    if (replyPending() || sharedAdvanceRequested) return;
    count("line.skip");
    characterSpeech.clear();
    syncSpeechPlayback();
    finishSpokenLine();
    if (sharedSession) {
      if (!sharedNextLine(readerState(), shownSceneLine.locationId, shownSceneLine.seq))
        queuedChoice = false;
      sharedAdvanceRequested = true;
      syncSharedLine();
      renderScene();
      queueMicrotask(() => playQueue.flush());
    } else exchange.advance();
    updateSpeechControls(reveal.pageComplete);
  }
}
$("speech-row").addEventListener(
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
$("beat-behind").onclick = stepBack;
// The portrait, name and words share the same advance control.
$("speech-row").addEventListener(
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
  if (target !== document.body && !target.closest?.(".dialogue, #hand")) return;
  const moved = event.key === "ArrowUp" ? stepBack() : stepForward();
  if (moved) event.preventDefault();
});
{
  const stackBox = document.querySelector(".dialogue");
  let wheelAt = 0;
  stackBox.addEventListener(
    "wheel",
    (event) => {
      // A sideways scroll of the hand never steps the stack.
      if (Math.abs(event.deltaY) < 4) return;
      if (Math.abs(event.deltaX) >= Math.abs(event.deltaY)) return;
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
  stackBox.addEventListener(
    "touchstart",
    (event) => {
      const point = event.touches[0];
      touch = point ? { x: point.clientX, y: point.clientY } : null;
    },
    { passive: true },
  );
  stackBox.addEventListener("touchend", (event) => {
    const point = event.changedTouches[0];
    if (!touch || !point) return;
    const dx = point.clientX - touch.x,
      dy = point.clientY - touch.y;
    touch = null;
    if (Math.abs(dy) < 32 || Math.abs(dy) < Math.abs(dx)) return;
    const moved = dy > 0 ? stepBack() : stepForward();
    if (moved && event.cancelable) event.preventDefault();
  });
}
const memoryProse = createMemoryProse(renderLog);
function renderLog(open = $("history-dialog").open) {
  const box = $("messages"), actor = currentActor(world);
  if (!open) {
    releaseImages(box);
    box.replaceChildren();
    memoryProse.close();
    return;
  }
  const visibleText = elysiumPortrait.reader(coveredTextReader(world, cardIsCovered));
  const sheet = characterSheet(world, { known: (id) => !cardIsCovered(id), withheldTarot: withheldTarot(), caption: elysiumPortrait.text });
  const inner = innerLifeChain(world, actor, visibleText, (id) => !cardIsCovered(id));
  const paragraphs = memoryProse.show(`${sharedWorldId ?? SAVE_KEY}:${world.run?.seed ?? ""}`, actor, inner.memories, visibleText, sharedSession ? sharedWorldId : undefined);
  if (!memoryProse.changed(JSON.stringify([sheet, inner, paragraphs]))) return;
  const focused = box.contains(document.activeElement) && document.activeElement.dataset.tarot;
  const scroll = box.scrollTop;
  box.replaceChildren(
    characterSheetSection(sheet, { viewCard: showItemView, questArt, persona: personaSection(inner) }),
    innerLifeSection(inner),
    memoriesSection(inner, paragraphs, () => { memoryProse.close(); renderLog(); }),
  );
  box.scrollTop = scroll;
  if (focused) box.querySelector(`[data-tarot="${focused}"]`)?.focus({ preventScroll: true });
}
const hoverCard = (event) => {
  if (event.pointerType !== "mouse") return;
  for (const card of document.querySelectorAll('.card[data-hovered="true"]'))
    delete card.dataset.hovered;
  const card = event.target.closest(".card");
  if (card) card.dataset.hovered = "true";
};
for (const id of ["hand", "settings-hand"]) {
  $(id)?.addEventListener("pointermove", hoverCard);
  $(id)?.addEventListener("pointerleave", () => {
    for (const card of $(id).querySelectorAll('.card[data-hovered="true"]'))
      delete card.dataset.hovered;
  });
}
function render() {
  elysiumPortrait.sync(world);
  if (questOpen && !questEntry(questOpen)) questOpen = false;
  for (const card of document.querySelectorAll('.card[data-hovered="true"]'))
    delete card.dataset.hovered;
  showWorldTier(world, worldLogoKey(location.href));
  renderPlayers();
  music.setStarted(musicHasStarted());
  syncMusicCue();
  recedeBackdrop(
    $("stage"),
    "standoff",
    battleMusicDue(world, currentActor(world)),
    { instant: covering },
  );
  hum.setStarted(musicHasStarted());
  ringHeard();
  music.setRadio(radioAudible(world, currentActor(world)));
  if (covering) return;
  sleepView.observe(world, currentActor(world));
  readView.observe(world, currentActor(world));
  music.setRoom(
    world.actors[currentActor(world)].place,
    locationDaylight(world, world.actors[currentActor(world)].place)?.phase ||
      "day",
  );
  humRoom();
  const focused = document.activeElement?.dataset.card,
    scroll = $("hand").scrollLeft;
  $("hand").dataset.presentedRevision = String(world.revision);
  $("place-title").textContent = knownName(placeHere());
  if (rowCollapsed) expandedHolders.clear();
  else
    for (const id of selected) {
      if (!cardIsClosed(id) && (people[id] || id === placeHere())) expandedHolders.add(id);
    }
  if (rowCollapsed || renderedHandPlace !== placeHere()) roomFan = null;
  if (!expandedHolders.has(currentActor(world))) {
    avatarFan = null;
    questOpen = false;
  }
  const gift = receivedGift(world, seenEventSeq, currentActor(world));
  for (let i = metWants(world.log, seenEventSeq, currentActor(world)); i > 0; i--)
    count("quest.met");
  seenEventSeq = world.eventSeq;
  const previousOffer = handCard(LISTENER_CARD);
  const awaitingReading = listenerCardHeld;
  listenerCardHeld = listenerCardPending();
  const newOffer = !previousOffer && visibleListenerCard();
  const tarots = levelCards(world);
  const withheld = withheldTarot(tarots);
  const liveQuests = [
    ...tarots.filter((card) => card.face !== "down"),
    ...tarots.filter((card) => card.face === "down" && card.index !== withheld),
    ...questCards(world),
  ];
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
  if (!shownQuests.length && liveQuests.length && renderedHand)
    questFresh = true;
  shownQuests = liveQuests;
  if (dealtQuest?.turnable) encountered.add(entryIdOf(dealtQuest));
  if (heldSource?.offer)
    $("hand").querySelector(`[data-card="${heldSource.id}"]`).parentElement.dataset.gone = "true";
  const transferred = previousOffer && dealtQuest?.turnable;
  const handed = heldSource?.handed || transferred || (awaitingReading && dealtQuest?.turnable);
  if (turned || handed) {
    selected = [];
    questOpen = entryIdOf(turned || dealtQuest);
    if (transferred) restedChoice = null;
    if (turned) {
      uncover(questOpen, { batch: true });
      restedChoice = null;
    }
    questFresh = false;
    rowCollapsed = false;
    expandedHolders.add(currentActor(world));
    actionPanel.setHeldAt(performance.now());
  }
  if (questShown(foldQuest())) questFresh = false;
  for (const id of encountered)
    if (id.startsWith(`tarot:${currentActor(world)}:`) && !tarotKeys().includes(id))
      encountered.delete(id);
  const dealt = availableCards(world).filter((id) => !unmet(world, id)), plays = legalActions(world);
  const shut = new Set(shutBoxes(world).map((box) => box.id));
  roomLocks = dealt.filter((id) => shut.has(id) && !gateBoxLabel(world, id));
  if (roomFan === "locks" && roomLocks.length < 2) roomFan = null;
  if (seenAt?.place === placeHere()) for (const id of metSince(world, seenAt.turn)) encountered.delete(id);
  seenAt = { place: placeHere(), turn: world.turn };
  packSync([...dealt, ...tarotKeys()], shut);
  if (packPlace !== placeHere() && packPrompt()?.kind === "reveal") restedChoice = null;
  packPlace = placeHere();
  featuredRoomItem = roomItemLead(world, dealt, [pickedQuest(), ...liveQuests.filter((quest) => questVisible(world, quest))], plays, cardIsClosed);
  const handCards = packHand(
    chosenFirst(
      besideOwners(
        handWithQuest(
          pipPrelude()
            ? ["moth"]
            : roomCardOrder(
                dealt,
                cameFrom(),
                featuredRoomItem,
                atHere,
                stackedPlace,
              ),
          world,
          questEntries().map((entry) => entry.id).filter((id) => !isResidentOffer(id)),
        ),
        tableHand(),
        world, pack.has,
      ),
    ),
  );
  const handState = JSON.stringify([
    handCards,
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
    questOpen,
    questFresh,
    avatarFan,
    roomFan,
  ]);
  if (handKey !== renderedHand) {
    // The hand a page or a new game opens on is already dealt.
    // A hand away after a loss lets the old cards go unseen.
    if (document.body.dataset.handAway) quietExits = true;
    const opening = renderedHandPlace === null;
    const sameWorld =
        renderedHand &&
        renderedHandRevision === world.revision &&
        renderedHandState === handState,
      // A redraw from a shared update or another tab is no arrival: the
      // hand keeps its scroll unless the player's avatar changed place,
      // and its cards still slide to their new places.
      stayed = renderedHandPlace === world.actors[currentActor(world)].place,
      samePlace = stayed,
      arriving = renderedHandPlace !== null && !stayed,
      resetArrival = opening || quietExits || !stayed,
      here = world.actors[currentActor(world)].place,
      scene = `${here}:${lampLitHere(world, here)}`,
      sceneChanged = !opening && !quietExits && renderedScene !== scene,
      swapping = sceneChanged && !reducedMotion.matches,
      animate = (samePlace || swapping) && !reducedMotion.matches,
      exits = !opening && !quietExits && !reducedMotion.matches,
      before = new Map(),
      holders = new Map(),
      closing = { delay: 0, enter: 0 },
      swap = swapping
        ? (swapFrom ?? { at: performance.now(), left: 0, fallen: 0 })
        : null;
    quietExits = false;
    renderedScene = scene;
    swapFrom = null;
    // Quest frames are keyed by their quest, not their place in the
    // stack, so a reorder moves each from its own last spot (#2295).
    const dealtBefore = new Set();
    let questBefore = null;
    if (animate)
      for (const frame of $("hand").children) {
        const key = motionKey(frame);
        if (frame.dataset.want) dealtBefore.add(key);
        if (frame.hidden) continue;
        const rect = frame.getBoundingClientRect(),
          at = { left: rect.left, top: rect.top };
        if (frame.dataset.want) questBefore = at;
        else holders.set(key, frame.dataset.holder);
        before.set(key, at);
      }
    handMotions.redraw(animate && samePlace && !sceneChanged);
    const wasExpanded = document.body.dataset.handExpanded;
    renderedHand = handKey;
    renderedHandRevision = world.revision;
    renderedHandPlace = world.actors[currentActor(world)].place;
    renderedHandState = handState;
    if (sameWorld) {
      const shown = [...$("hand").children].filter((frame) => !frame.hidden);
      for (const frame of $("hand").children) updateCardSelection(frame);
      foldCards(
        shown.filter((frame) => frame.hidden && frame.isConnected),
        handExits(),
        reducedMotion.matches,
      );
    } else {
      const row = [...$("hand").children],
        { frames, changed, faces } = keepFrames(
          row,
          handCards.map((id) =>
            isQuestId(id) || isTarotKey(id) || isResidentOffer(id)
              ? questFrame(questEntry(id) ?? { id })
              : card(id),
          ),
        ),
        leaving = exits
          ? leavingFrames(
              row.filter((frame) => !frame.dataset.gone),
              frames,
            )
          : [];
      // A card gone from view falls from where it lay, while the hand
      // redraws at once; a reveal keeps its card, so it never falls.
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
      $("hand").replaceChildren(...frames);
      if (swap) swap.left += leaving.length;
    }
    // Lean the new row before measuring it, so each card moves from where
    // it was to its fanned place.
    fanHand();
    handMotions.reconcile();
    const recipient = gift && handCard(gift.targetId)?.parentElement;
    handMotions.showRecipient(world, gift, recipient, { reduced: reducedMotion.matches, reset: resetArrival });
    $("hand").scrollLeft = stayed ? scroll : 0;
    // A thing taken or received by the player's own play is in their hand
    // at once: the row keeps its scroll, so the card would land out of view
    // beside its new holder. Scrolled now, before the row's moves are
    // measured, it slides from where it lay into view.
    if (receivedCard) {
      revealHandCard(receivedCard, { instant: true });
      receivedCard = null;
    }
    renderActions();
    // On wide screens raising or lowering the hand is one motion: the deck
    // grows from its corner into the row while the dialogue slides from
    // beside it to the middle (style.css). Reduced motion crossfades.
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
    // A new quest rises where the player can see its slot in the hand.
    if (dealtQuest && !opening) revealHandCard(entryIdOf(dealtQuest), { instant: true });
    if (newOffer) {
      revealHandCard(LISTENER, { instant: true, nextFrame: handCard(LISTENER_CARD)?.parentElement });
      $("discovery-announcement").textContent = `${newOffer.quest.caption}.`;
    }
    if (turned) void turnCard(handCard(entryIdOf(turned)), { lid: imageUrl(TAROT_LOCKED_BACK, "card"), tier: "rare" });
    // Every new place is measured before any card starts moving, so the
    // row is laid out once rather than once per card.
    const moves = [];
    if (animate)
      for (const frame of $("hand").children) {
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
          before.get(id) ||
          (frame.dataset.want && questBefore) ||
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
  }
  // After a loss the new hand is dealt in as the black lifts; the old one
  // never shows again.
  if (document.body.dataset.handAway && !covering) {
    delete document.body.dataset.handAway;
    dealHand();
  }
  renderScene();
  renderLog();
  updateCardCooldown();
  if (turned || handed)
    handCard(questOpen)?.focus({ preventScroll: true });
  else if (focused) {
    const frame = $("hand")
      .querySelector(`[data-card="${focused}"]`)
      ?.closest(".card-frame");
    const focusId = frame?.hidden ? frame.dataset.holder : focused;
    $("hand")
      .querySelector(`[data-card="${focusId}"]`)
      ?.focus({ preventScroll: true });
  }
  updateHandEdges();
}
const { revealHandCard, fanHand, updateHandEdges } = createHandDock({
  hand: $("hand"),
  dock: document.querySelector(".play-dock"),
  actions: $("card-actions"),
  wideLayout,
  reducedMotion,
  hasSelection: () => selected.length > 0,
  restoreHandFocus,
});
// The dialogue lies over the stage's foot, outside it, so it takes drops too.
for (const zone of [$("stage"), document.querySelector(".dialogue")]) {
  zone.addEventListener("dragover", (e) => {
    if (dragging.length) {
      e.preventDefault();
      $("stage").classList.add("drag-over");
    }
  });
  zone.addEventListener("dragleave", (e) => {
    if (!zone.contains(e.relatedTarget))
      $("stage").classList.remove("drag-over");
  });
  zone.addEventListener("drop", (e) => {
    e.preventDefault();
    const cards = [...dragging];
    dragging = [];
    $("stage").classList.remove("ready", "drag-over");
    if (cards.length) commit(cards, selectionRevision);
  });
}
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  const action = resolveEscape({
    hasModal: Boolean(document.querySelector("dialog[open], .world-menu:popover-open")),
    abandonQuest: actionPanel.hasAbandonQuest(),
    actionBeatHidden: $("action-beat").hidden,
    thinkingArmed,
    hasOpenHand: Boolean(selected.length || expandedHolders.size || !rowCollapsed || questOpen || avatarFan || roomFan),
  });
  if (action === "cancel_abandon") return actionPanel.cancelAbandon();
  if (action === "disarm_thinking") return disarmThinking();
  if (action === "fold_hand") {
    dropQueuedPlay();
    foldHand();
  }
});
// A click outside the cards and dialogue folds the row, keeping the held
// item but clearing targets: the action panel fades and the full dialogue card
// is back. A tap on the dialogue steps its beat and leaves the
// hand be, as do the toolbar, dialogs and buttons. Nothing else moves it.
document.addEventListener("click", (e) => {
  const path = e.composedPath(),
    within = (selector) =>
      path.some(
        (element) => element instanceof Element && element.matches(selector),
      );
  if (rowCollapsed) {
    // A folded row with a held item opens from any dock click; a resting
    // hand opens from a card. A play leaves the row as it is, so its own
    // button must not reopen it.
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
  if (
    within(".play-dock, .card-frame, dialog, .topbar, .dialogue, .world-menu")
  )
    return;
  foldHand();
});
function foldHand() {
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
  $("history-dialog").showModal();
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
let pipWatch = null;
const watchPip = () => { if (!pipWatch && pipPrelude()) pipWatch = setInterval(leaveWhenPipHeard, 300); };
watchPip();
function leaveWhenPipHeard() {
  if (!pipPrelude()) return (clearInterval(pipWatch), (pipWatch = null));
  if (pipLeaving || !pipHeard(world)) return;
  if (
    storyStatus === "pending" ||
    !reveal.complete ||
    exchange.current ||
    exchange.hasNext ||
    playQueue.pending
  )
    return;
  leaveToOpening();
}
function leaveToOpening() {
  const next = beginPipJourney(world.run?.seed, world);
  pipLeaving = true;
  const transition = ++pipTransition;
  selected = [];
  restedChoice = null;
  render();
  pipTimer = setTimeout(() => {
    if (transition !== pipTransition) return;
    void leavePage(() => {
      if (transition === pipTransition) resetTable(next);
    }, { ms: 1600, remember: false });
  }, 1800);
}
function cancelPipTransition() {
  pipTransition++;
  clearTimeout(pipTimer);
  pipLeaving = false;
}
$("confirm-reset").onclick = () => resetTable();
function resetTable(next = freshWorld()) {
  cancelPipTransition();
  playQueue.clear();
  releaseGhosts();
  // Archive the outgoing save: starting fresh must be reversible, because
  // a confirm click is not enough consent to destroy a whole run.
  try {
    const previous = localStorage.getItem(SAVE_KEY);
    if (previous) localStorage.setItem(`${SAVE_KEY}.bak`, previous);
  } catch {}
  cancelTravel();
  narrator.invalidate();
  exchange.cancel();
  reveal.cancel();
  speechSounds.stop();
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
  notice("");
  save();
  $("reset-dialog").close();
  playNewWorldIntro({ arrival: startingPip && Boolean(world.opening) });
  if (titleShowing() && !pipPrelude()) {
    coveredCards.add(currentActor(world));
    rememberCards();
  }
  holdMusicForTitle();
  nameTitleWaker(nameOf(currentActor(world)), currentActor(world));
  render();
  watchPip(); resumeScene();
}
window.addEventListener("storage", (event) => {
  if (sharedSession || event.key !== accountStorageKey(SAVE_KEY) || !event.newValue) return;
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
  try {
    const previous = world, previousQuests = shownQuests;
    world = enableMotives(decodeSave(event.newValue));
    sleepView.reset(world, currentActor(world));
    loadSeen();
    if (world.run && world.run.seed === previous.run?.seed &&
        currentActor(world) === currentActor(previous))
      shownQuests = previousQuests;
    renderedHand = "";
    quietExits = true;
    lineSeq = null;
    // Another tab's play is not this player's: the hand stays as it was,
    // less any card that has left the table.
    selectCards(selected.filter((id) => availableCards(world).includes(id)));
    unblockSave();
    notice("");
    resumeScene({ otherTab: true });
  } catch {
    blockSave("The save changed in another tab.");
    notice("");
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
  silence = {
    turn: world.turn,
    lines: silentLines(world, [currentActor(world)]),
  };
  lineSeq = null;
  exchange.begin();
  render();
  exchange.load(silence.lines);
}
// A save written by another tab never starts a request here: that tab asks.
function resumeScene({ otherTab = false } = {}) {
  if (sharedSession) {
    render();
    syncSharedLine();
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
  } else render();
}
// Until it resolves, the player's own play reads on its button as what their
// avatar is doing. Only a refusal or an unconfirmed send needs words. A
// refusal is its play's button label (refusalLabel) until the selection or
// the world changes.
function showSharedPlay(state, reason = "", code = null) {
  if (!sharedPlay) return;
  const play = sharedPlay,
    was = play.state;
  sharedPlay.state = state;
  if (state === "played" || state === "rejected") sharedPlay = null;
  if (state === "sending") sharedRefusal = null;
  // A play the server did not take wakes its rested beat: a refused one
  // says why there, and choosing its cards again offers it again.
  if (["rejected", "uncertain"].includes(state)) restedChoice = null;
  if (
    ["playing", "played"].includes(state) &&
    !["playing", "played"].includes(was)
  )
    rememberWait(play.action, play.choice);
  const shown = $("play-status").dataset.playStatus;
  if (state === "rejected" && !isStaleRefusal({ reason, code }))
    sharedRefusal = {
      reason,
      key: play.action.key,
      label: play.label,
      choice: selected.join("+"),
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
// The player's own play before its scene: queued here, or waiting or
// resuming at the shared table. Only a queued or waiting play can be
// withdrawn; a resuming one is committed, so cancelling only stops waiting
// for its line.
function ownPlayInFlight() {
  const queued = playQueue.pending;
  if (queued)
    return {
      cancel: () => {
        playQueue.clear();
        restedChoice = null;
      },
    };
  // A committed local play stays saved: cancel only stops waiting for words.
  if (!sharedSession)
    return storyStatus === "pending"
      ? { committed: true, cancel: stopWaiting }
      : null;
  const entry = ownSharedEntry();
  if (entry?.status === "waiting")
    return {
      cancel: () => {
        restedChoice = null;
        void withdrawSharedPlay(entry.id);
      },
    };
  if (entry?.status === "retry")
    return {
      committed: true,
      cancel: () => void withdrawSharedPlay(entry.id),
    };
  // Sent but not yet at the table: nothing to withdraw yet.
  if (sharedSending || ["sending", "accepted"].includes(sharedPlay?.state))
    return { cancel: null };
  return null;
}
function stopWaiting() {
  narrator.invalidate();
  exchange.cancel();
  storyStatus = "ready";
  rememberWords(null);
}
// The Thinking card cancels in two taps: the first asks, the second
// cancels. A pause, Escape or a tap elsewhere puts it back.
const THINKING_CONFIRM_MS = 3000;
let thinkingArmed = false,
  thinkingTimer = null;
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
function withdrawSharedPlay(key) {
  if (sharedPlay?.key === key) sharedPlay = null;
  return sharedSession
    .command({ op: "cancel", key })
    .catch((error) => notice(error.message));
}
let sharedWorldKey = "";
let sharedNudgeKey = "";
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
  sharedPlay = null;
  sharedRefusal = null;
  restedChoice = null;
  reviewing = false;
  reviewBeat = null;
  selectCards(selected.filter((id) => availableCards(world).includes(id)), { keepOpen: true });
  notice("");
  lineSeq = sharedLineSeq;
  syncSharedLine();
}
async function submitSharedPlay(action) {
  if (sharedSending || ownSharedQueued()) {
    const who = nameOf(currentActor(world));
    return notice(`${who}'s last play is still waiting its turn.`, "queued");
  }
  const current = legalActions(world).find((entry) => entry.key === action.key);
  if (!current) {
    render();
    return;
  }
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
      [...encountered].filter(
        (id) => !cardIsCovered(id) && id !== hidden,
      ),
    );
    if (result.resumedPlay) {
      resumeCurrentSharedPlay();
      return;
    }
    lastPlayAt = performance.now();
    if (!playQueue.pending && JSON.stringify(selected) === selection) {
      keepHeldSelection(heldBefore, current);
      reviewing = false;
      reviewBeat = null;
      lineSeq = sharedLineSeq;
    }
    if (sharedPlay) {
      sharedPlay.state = "accepted";
      trackSharedPlay(sharedSession.state);
    }
  } catch (error) {
    const uncertain = isUncertainRefusal(error);
    count(uncertain ? "error.network" : "error.rules_reject");
    showSharedPlay(uncertain ? "uncertain" : "rejected", error.message, error.code);
  } finally {
    sharedSending = false;
    renderedHand = "";
    render();
    restoreHandFocus();
  }
}
function syncSharedLine() {
  if (document.hidden) return;
  renderPlayers();
  if (!sharedSession || reviewing || covering) return;
  if (!avatarKnown()) return;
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
  lineSeq = entry.seq;
  storyStatus = "ready";
  renderScene();
}
function adoptShared(value, { clockOnly = false } = {}) {
  if (!value.actor || !value.world?.actors?.[value.actor]) {
    leavePage(() => location.reload());
    return;
  }
  const key = clockOnly ? sharedWorldKey : JSON.stringify([value.actor, value.world, value.present, value.claimed]);
  if (key !== sharedWorldKey) {
    const previousActor = currentActor(world);
    const from = world.actors[previousActor].place;
    const before = lastSeq(world);
    const next = sharedWorld(value);
    const alreadyOpen = Boolean(sharedWorldKey);
    // A table that is already open shows the standoff beats it receives.
    const beats =
      alreadyOpen && !hasCombatRelease() && next.turn > world.turn
        ? combatBeats(world, next, {
            viewer: currentActor(world),
            place: from,
            sinceSeq: lastSeq(world),
          })
        : [];
    // The Talk that met the hidden avatar unlocks it: a beat says so.
    const found =
      alreadyOpen && unlockedSince(next, value.actor, lastSeq(world));
    const previousHeld = heldItem(world, previousActor);
    world = next;
    const nextHeld = heldItem(world, currentActor(world));
    if (previousHeld !== nextHeld || previousActor !== currentActor(world)) {
      selected = selected.filter((id) => id !== previousHeld && id !== nextHeld);
      if (nextHeld) selected.push(nextHeld);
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
    selectCards(selected.filter((id) => availableCards(world).includes(id)));
    selectionRevision = world.revision;
    renderedHand = "";
    pendingSpeaker = null;
    cardsCooling = false;
    storyStatus = value.queue?.some((entry) => entry.status === "working")
      ? "pending"
      : "ready";
    const moved = world.actors[currentActor(world)].place !== from;
    if (moved || value.actor !== previousActor) queuedChoice = false;
    if (moved) {
      cancelTravel();
      reviewing = false;
      sharedLineSeq = null;
      sharedLineStart = before;
      sharedAdvanceRequested = false;
      lineSeq = null;
    }
    const land = (done = () => {}) => {
      if (moved)
        travel(
          world.actors[currentActor(world)].place,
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
    if (serverNotice && !refused && !isStaleRefusal({ reason: serverNotice, code: value.notice_code })) notice(serverNotice);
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
installSharedControls({
  session: sharedSession,
  saveSlot: SAVE_KEY,
  getSave: () => {
    if (saveBlocked) throw new Error("Open a valid saved game before sharing.");
    return sealSave(world, saveCodec);
  },
  getWorld: () => world,
  notice,
});
installToolbar({
  session: sharedSession,
  getWorld: () => world,
  allowShared: () => !localRuntime(),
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
if (sharedSession) {
  world = sharedWorld(sharedSession.state);
  sharedSession.subscribe(adoptShared, (message, recoveredFrom, authLost) => {
    if (authLost) elysiumPortrait.revoke();
    if (!recoveredFrom || $("play-status").textContent === recoveredFrom) {
      notice(message === sharedRefusal?.reason || isStaleRefusal(message) ? "" : message);
      if (message && message === sharedRefusal?.reason) renderActions();
    }
  });
  adoptShared(sharedSession.state);
  setInterval(syncSharedLine, 200);
}
// The title's Wake button names the avatar this world opens with.
nameTitleWaker(pipPrelude() ? "Pip" : nameOf(currentActor(world)), pipPrelude() ? "moth" : currentActor(world));
// Persist a legacy run's assigned identity before speech can be heard.
if (migratedRunSeed || (startingPip && openingTable)) save();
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
if (pipPrelude() && pipHeard(world)) leaveToOpening();
else if (pipPrelude() && openingTable) {
  playTitleIntro({ cardOnly: true, storage: null });
  holdMusicForTitle();
}
