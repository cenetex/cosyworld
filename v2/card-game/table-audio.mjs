import { accountStorage } from "./account-reset-storage.mjs";
import { DAYLIGHT_TURNS } from "./daylight.mjs";
import { createHum } from "./hum.mjs";
import { HUSH, battleMusicDue, courtHushDue, createMusicCues, funeralMusicDue, locationMusicCue } from "./music-cues.mjs";
import { createRoomMusic } from "./music.mjs";
import { createQuestMusic } from "./quest-music.mjs";
import { isTarotArtKey } from "./quest-card.mjs";
import { createRadioPlayer } from "./radio-player.mjs";
import { currentActor, exits as placeExits } from "./rules.mjs";
import { createSfx } from "./sfx.mjs";
import { createTarotReading } from "./tarot-reading.mjs";
import { titleMusicHold } from "./title-intro.mjs";

export function createTableAudio({
  audio, toggle, status, volume, settings, speech,
  getWorld, sharedSession, sharedWorldId, saveKey, voicesEnabled,
  storage = accountStorage,
}) {
  let musicEnabled = true,
    musicVolume = 0.3;
  const musicPlayed = () =>
    sharedSession ? sharedSession.state.music_started === true : getWorld().turn > 0;
  const musicWorldId = () =>
    sharedSession
      ? `shared:${sharedWorldId}:${sharedSession.state.actor}`
      : `local:${saveKey}:${getWorld().run?.seed ?? ""}`;
  // No room music under the new-world title or while its song fades: the
  // title's own gesture would otherwise start it beneath the song. Then the
  // rules above apply.
  let titleHolding = false;
  function holdMusicForTitle() {
    const hold = titleMusicHold();
    if (!hold) return;
    titleHolding = true;
    hold.then(() => {
      if (titleMusicHold()) return;
      titleHolding = false;
      music.setStarted(musicHasStarted());
      hum.setStarted(musicHasStarted());
    });
  }
  holdMusicForTitle();
  const musicHasStarted = () => !titleHolding && musicPlayed();
  try {
    const saved = JSON.parse(storage.getItem("cosyworld.room-music"));
    if (typeof saved?.enabled === "boolean") musicEnabled = saved.enabled;
    if (Number.isFinite(saved?.volume))
      musicVolume = Math.max(0, Math.min(1, saved.volume));
  } catch {}
  const questMusic = createQuestMusic();
  const music = createRoomMusic({
    audio,
    cues: createMusicCues({
      completed(name) {
        questMusic.completed(name);
        syncMusicCue();
      },
    }),
    radio: createRadioPlayer(),
    changed: ({ enabled, started, title, playing, failed, radio }) => {
      toggle.textContent = `Music: ${enabled ? "on" : "off"}`;
      toggle.setAttribute("aria-pressed", String(enabled));
      status.textContent = !enabled
        ? "Music paused"
        : !started
          ? "Play your first card to start music."
          : failed
            ? radio ? "RatiRadio is off the air." : "Music is taking a moment. Switch it off and on to retry."
            : playing
              ? title
              : "Tap or press a key to start music.";
    },
  });
  // The battle song plays while the player's room holds an open battle. While a
  // fight's beats play, and from a loss screen until the player's next move,
  // presentCombat sets the cue instead.
  let combatCue = false,
    lossCue = false,
    revealed = null;
  const reading = createTarotReading({ ended: () => syncMusicCue() });
  const fighting = () => combatCue || lossCue || battleMusicDue(getWorld(), currentActor(getWorld()));
  function syncMusicCue() {
    const world = getWorld(),
      actor = currentActor(world),
      scope = `${musicWorldId()}:${actor}`;
    questMusic.watch(world, actor, scope);
    if (fighting()) reading.stop();
    if (!combatCue && !lossCue)
      music.cue(
        battleMusicDue(world, actor)
          ? "battle"
          : reading.sounding || courtHushDue(world, actor)
            ? HUSH
            : funeralMusicDue(world, actor)
            ? "funeral"
            : questMusic.current ?? locationMusicCue(world, actor),
        scope,
      );
  }
  // The island's drone follows the same switch and volume as the music.
  const hum = createHum();
  // The bell and later world effects use the same switch and volume.
  const sfx = createSfx();
  const setAll = (method, ...args) => {
    music[method](...args);
    hum[method](...args);
    sfx[method](...args);
    reading[method](...args);
  };
  let tableVerse = false, pendingVerse = null;
  const listenerSound = {
    prepare: sfx.prepareChimes,
    shuffle: () => sfx.card("slide"),
    chime: (tier) => fighting() ? 0 : sfx.chime(tier),
    spread(ids, onStart) {
      pendingVerse = null;
      if (!musicEnabled || fighting()) return;
      tableVerse = reading.spread(ids, onStart);
      if (tableVerse) syncMusicCue();
      else pendingVerse = [ids, onStart];
    },
    end() {
      pendingVerse = null;
      if (!tableVerse) return;
      tableVerse = false;
      reading.stop();
      syncMusicCue();
    },
  };
  function playReading(seen) {
    const first = !revealed;
    revealed = seen.filter(isTarotArtKey).map((key) => key.slice("tarot-art:".length));
    if (first)
      queueMicrotask(() => {
        const cards = revealed;
        revealed = null;
        if (!musicEnabled || fighting()) return;
        reading.reveal(cards);
        syncMusicCue();
      });
  }
  if (speech && globalThis.MutationObserver)
    new MutationObserver(() => reading.setDucked(speech.dataset.voice === "playing"))
      .observe(speech, { attributes: true, attributeFilter: ["data-voice"] });
  setAll("setEnabled", musicEnabled);
  setAll("setVolume", musicVolume);
  setAll("setHidden", document.hidden);
  music.setStarted(musicHasStarted());
  hum.setStarted(musicHasStarted());
  sfx.setVoices(voicesEnabled);
  function ringHeard() {
    const world = getWorld(),
      place = world.actors[currentActor(world)].place;
    sfx.watch(world.log, place, placeExits(world, place));
    sfx.stars(world, currentActor(world));
    sfx.journey(world, currentActor(world), musicWorldId(), titleHolding || combatCue || lossCue);
  }
  function humRoom() {
    const world = getWorld(),
      place = world.actors[currentActor(world)].place;
    // The saved world clock, so unlit places such as the thicket darken too.
    hum.setRoom(place, {
      night: Math.floor((world.turn || 0) / DAYLIGHT_TURNS) % 2 === 1,
    });
  }
  volume.value = String(Math.round(musicVolume * 100));
  function saveMusicSettings() {
    try {
      storage.setItem(
        "cosyworld.room-music",
        JSON.stringify({ enabled: musicEnabled, volume: musicVolume }),
      );
    } catch {}
  }
  toggle.onclick = () => {
    musicEnabled = !musicEnabled;
    setAll("setEnabled", musicEnabled);
    if (musicEnabled) music.unlock();
    saveMusicSettings();
  };
  volume.oninput = (event) => {
    musicVolume = Number(event.target.value) / 100;
    setAll("setVolume", musicVolume);
    saveMusicSettings();
  };
  const resumeVerse = () => {
    if (pendingVerse) listenerSound.spread(...pendingVerse);
  };
  document.addEventListener("click", resumeVerse);
  document.addEventListener("keyup", (event) => {
    if (![" ", "Enter", "Escape"].includes(event.key)) resumeVerse();
  });
  const unlockAudio = () => setAll("unlock");
  for (const type of ["pointerdown", "pointerup"])
    document.addEventListener(type, unlockAudio, { capture: true });
  document.addEventListener("keydown", unlockAudio, { capture: true });
  // Settings fades the scene's sound out and holds the song's place
  // (settings-screen.mjs); a hidden tab silences it too.
  function hideAudio() {
    const quiet = settings.open;
    music.setHidden(document.hidden);
    music.setQuiet(quiet);
    hum.setHidden(document.hidden || quiet);
    sfx.setHidden(document.hidden || quiet);
    reading.setHidden(document.hidden || quiet);
  }
  document.addEventListener("visibilitychange", hideAudio);
  document.addEventListener("shared-dialog-change", hideAudio);
  window.addEventListener("pagehide", () => setAll("setHidden", true));
  window.addEventListener("pageshow", hideAudio);
  return {
    music, hum, sfx, holdMusicForTitle, musicHasStarted, syncMusicCue, ringHeard, humRoom, playReading, listenerSound,
    setCombatCue(active) {
      combatCue = active;
      if (active) reading.stop();
    },
    setLossCue(active) { lossCue = active; },
    clearCombatCues() {
      combatCue = false;
      if (lossCue) {
        lossCue = false;
        syncMusicCue();
      }
    },
  };
}
