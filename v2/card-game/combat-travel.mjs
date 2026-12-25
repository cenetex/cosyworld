import { showChange } from "./ismene-scene.mjs";
import { TAP_GUARD_MS } from "./card-travel.mjs";
import { createCombatView } from "./combat-view.mjs";
import { settle } from "./figure-settle.mjs";
import { count } from "./metrics.mjs";
import { CUE_TRACKS, HUSH } from "./music-cues.mjs";
import { nameOf, things } from "./rules.mjs";

export function createCombatTravel({
  stage,
  backdrop,
  cast,
  speechRow,
  travelVeil,
  travelName,
  combatCaption,
  combatAnnounce,
  itemView,
  itemViewImage,
  itemViewZoom,
  reducedMotion,
  entrances,
  exits,
  music,
  sfx,
  setCombatCue,
  setLossCue,
  clearCombatCues,
  cardColours,
  sightKind = () => null,
  sightText = (text) => text,
  fighterArt,
  sightKey = () => "",
  canWalkExpedition = () => false,
  cardFace,
  departHand,
  dropFigure,
  syncHandDrop,
  updateCardCooldown,
  renderLog,
  pauseSpeech,
  setCovering,
  handBack,
  bumpTrip,
  getTrip,
  clearSwapFrom,
  clearRenderedCast,
  uncover,
}) {
  // Standoff beats play over the scene the player saw before the play. The new
  // world is drawn only after the last beat (and any loss screen) is done.
  let combatView = null,
    combatRun = 0,
    combatRelease = null;
  const combatHeld = new Set();
  function combatStage() {
    return (combatView ??= createCombatView({
      stage,
      caption: combatCaption,
      announce: combatAnnounce,
      veil: travelVeil,
      // The loss screen's full-art cards: the hand's card faces, inert.
      cardColours,
      sightText,
      fighterArt,
      cardFace,
      reducedMotion,
      revealLine: (seq) => {
        if (combatHeld.delete(seq)) renderLog();
      },
      sound: (name, seed) => name && sfx.fight(name, seed),
    }));
  }
  function endCombat() {
    combatRun++;
    delete document.body.dataset.handAway;
    delete stage.dataset.fight;
    clearCombatCues();
    combatView?.cleanup();
    travelVeil.classList.remove("fainting");
    combatHeld.clear();
    const release = combatRelease;
    combatRelease = null;
    release?.();
  }
  async function presentCombat(beats, land, death = null) {
    if (beats.some((beat) => beat.kind === "defeat" && beat.viewerLost))
      count("defeat");
    const mine = ++combatRun;
    const view = combatStage();
    for (const beat of beats) combatHeld.add(beat.seq);
    stage.dataset.fight = "true";
    setCombatCue(true);
    music.cue("battle");
    setCovering(true);
    travelShown = new Promise((resolve) => {
      combatRelease = resolve;
    });
    updateCardCooldown();
    try {
      await view.play(beats);
    } catch (error) {
      console.warn("Could not present the fight", error);
    }
    if (mine !== combatRun) return;
    const defeat = beats.find(
      (beat) => beat.kind === "defeat" && beat.viewerLost,
    );
    if (defeat || death) {
      delete stage.dataset.fight;
      // The hand stays away until the new place's hand is dealt (render).
      document.body.dataset.handAway = "true";
      if (!(await showLoss(view, mine, () => death ? view.defeat(null, death) : view.defeat(defeat)))) return;
    }
    await finishLoss(view, mine, Boolean(defeat || death), land);
  }
  // The loss screen's song comes in on the black after three beats of
  // silence (music-cues.mjs). Leaving the loss screen fades it out fully
  // before the lift onto the next scene and its room song.
  async function showLoss(view, mine, screen) {
    setLossCue(true);
    music.cue("battle-loss");
    await screen();
    if (mine !== combatRun) return false;
    music.cue(HUSH);
    if (music.cueSounding)
      await new Promise((done) =>
        setTimeout(done, CUE_TRACKS["battle-loss"].fadeOut * 1000),
      );
    setLossCue(false);
    return true;
  }
  // Dying is a loss screen with no fight before it: the black, the dead
  // player's own card and "You have died.", then the lift onto the fog.
  async function presentDeath(summary, land) {
    const mine = ++combatRun;
    const view = combatStage();
    setCovering(true);
    travelShown = new Promise((resolve) => {
      combatRelease = resolve;
    });
    updateCardCooldown();
    document.body.dataset.handAway = "true";
    if (!(await showLoss(view, mine, () => view.defeat(null, summary)))) return;
    await finishLoss(view, mine, true, land);
  }
  async function finishLoss(view, mine, lost, land) {
    if (mine !== combatRun) return;
    await view.release();
    if (mine !== combatRun) return;
    const release = combatRelease;
    combatRelease = null;
    combatView.cleanup();
    delete stage.dataset.fight;
    combatHeld.clear();
    handBack();
    setCovering(false);
    setCombatCue(false);
    renderLog();
    // The black lifts slowly onto wherever the rules put the player; the
    // travel veil (already down) takes over from it.
    travelVeil.classList.toggle("waking", lost);
    land(release);
    travelVeil.classList.remove("fainting");
  }

  const TRAVEL_HOLD = 700,
    TRAVEL_WAIT = 4000,
    LOAD_WAIT = 13000,
    WALK_SPARE = 1500;
  let travelShown = Promise.resolve(),
    revealTravel = () => {};
  let changing;
  function walkLimit(stop, wait) {
    let timer = setTimeout(stop, wait);
    const setOut = ({ detail }) => {
      clearTimeout(timer);
      timer = setTimeout(stop, detail.ms + WALK_SPARE);
    };
    stage.addEventListener("shore-set-out", setOut);
    return () => {
      clearTimeout(timer);
      stage.removeEventListener("shore-set-out", setOut);
    };
  }
  async function finishEscort(escort, signal) {
    let release;
    let resolve;
    const promise = new Promise(done => { resolve = done; });
    const detail = { ...escort, finish: resolve };
    stage.dispatchEvent(new CustomEvent("shore-escort", { detail }));
    if (!detail.cancel) return;
    document.body.dataset.handAway = "true";
    const stop = () => {
      detail.cancel();
      delete document.body.dataset.handAway;
      resolve();
    };
    try {
      signal.addEventListener("abort", stop, { once: true });
      release = walkLimit(stop, LOAD_WAIT);
      await promise;
    } finally {
      release?.();
      signal.removeEventListener("abort", stop);
    }
  }
  async function presentChange(change, landed) {
    const mine = bumpTrip();
    changing = new AbortController();
    travelShown = new Promise(resolve => { revealTravel = resolve; });
    setCovering(true);
    syncHandDrop();
    try {
      if (change.escort && !reducedMotion.matches) {
        await finishEscort(change.escort, changing.signal);
        if (mine !== getTrip()) return;
      }
      stage.setAttribute("data-transforming", "");
      if (change.gift) uncover("greek-colonus-keeper", { batch: true, fade: false });
      uncover(change.seer, { batch: true, fade: false });
      await showChange(change, backdrop, reducedMotion, sfx, changing.signal);
    } catch (error) {
      console.warn("Could not present the transformation", error);
    } finally {
      if (mine === getTrip()) {
        stage.removeAttribute("data-transforming");
        changing = null;
        setCovering(false);
        revealTravel();
        if (change.escort) delete document.body.dataset.handAway;
        landed();
        if (change.escort && stage.dataset.shore && !reducedMotion.matches)
          stage.animate([{ opacity: 0 }, { opacity: 1 }], {
            delay: 80, duration: 320, fill: "backwards",
          });
      }
    }
  }
  function cancelTravel() {
    changing?.abort();
    changing = null;
    stage.removeAttribute("data-transforming");
    endCombat();
    bumpTrip();
    clearSwapFrom();
    setCovering(false);
    syncHandDrop();
    revealTravel();
    travelShown = Promise.resolve();
    travelVeil.classList.remove("travelling");
    // Figures mid-entrance or mid-farewell settle rather than cut
    // (figure-settle.mjs); one leaving the stage fades out, then goes.
    const reduced = reducedMotion.matches;
    for (const figure of cast.children) {
      const hidden = figure.classList.contains("entering"),
        body = figure.querySelector(".portrait-body");
      figure.classList.remove("entering");
      if (hidden || body.getAnimations().length)
        settle(body, { hidden, reduced });
    }
    entrances.clear();
    for (const figure of exits.keys()) {
      const leaving = Boolean(figure.dataset.removing);
      if (leaving) figure.dataset.settling = "true";
      settle(figure, { leaving, reduced }).finished.then(
        () => {
          if (leaving && figure.dataset.settling) dropFigure(figure);
        },
        () => {},
      );
    }
    exits.clear();
    clearRenderedCast();
    for (const animation of speechRow.getAnimations()) animation.cancel();
  }
  // Cards met at the new place are unveiled once the veil has fully lifted.
  // After a loss the veil is already black and lifts slowly, wordless: the
  // loss screen said where the player comes to.
  async function travel(place, arrive, landed, lost = false) {
    count("travel");
    travelVeil.toggleAttribute("data-shore-walk", !lost && !sightKey() &&
      (stage.dataset.shoreTarget === place || (!reducedMotion.matches && canWalkExpedition(stage.dataset.shore, place))));
    travelVeil.classList.toggle("waking", lost);
    travelName.textContent = sightKey() ? "Unknown path" : nameOf(place);
    if (reducedMotion.matches) {
      arrive();
      landed();
      return;
    }
    const mine = bumpTrip();
    travelShown = new Promise((resolve) => {
      revealTravel = resolve;
    });
    departHand();
    const crossingShore = travelVeil.hasAttribute("data-shore-walk");
    if (crossingShore) document.body.dataset.handAway = "true";
    setCovering(true);
    syncHandDrop();
    travelVeil.classList.add("travelling");
    // The browser may start a CSS transition on a later frame. Wait for its
    // completion so each scene change stays covered at every rendering speed.
    await Promise.allSettled(travelVeil.getAnimations().map((a) => a.finished));
    if (mine !== getTrip()) return;
    setCovering(false);
    arrive();
    const walking = () => stage.hasAttribute("data-shore-walking");
    const crossing = walking();
    let release, observer;
    const hold = new Promise(resolve => {
      if (!crossing) return setTimeout(resolve, TRAVEL_HOLD);
      observer = new MutationObserver(() => {
        if (!walking()) resolve();
      });
      observer.observe(stage, { attributeFilter: ["data-shore-walking"] });
    });
    const images = [backdrop, ...stage.querySelectorAll(".stage-figure, #cast img")];
    await Promise.race([
      Promise.all([hold, ...images.map(img => img.decode().catch(() => {}))]),
      new Promise(resolve => { release = walkLimit(resolve, crossing ? LOAD_WAIT : TRAVEL_WAIT); }),
    ]);
    release();
    observer?.disconnect();
    if (mine !== getTrip()) return;
    if (crossing && walking()) stage.dispatchEvent(new Event("shore-land"));
    if (crossing) await new Promise(resolve => { setTimeout(resolve, TAP_GUARD_MS); });
    if (mine !== getTrip()) return;
    if (crossingShore) delete document.body.dataset.handAway;
    travelVeil.classList.remove("travelling");
    await Promise.allSettled(travelVeil.getAnimations().map((a) => a.finished));
    if (mine !== getTrip()) return;
    revealTravel();
    landed();
  }
  function showItemView(
    id,
    source = `./${things[id].view}`,
  ) {
    if (sightKind(id)) return;
    itemView.dataset.zoomed = "false";
    itemViewZoom.textContent = "Enlarge";
    itemView.setAttribute("aria-label", nameOf(id));
    itemViewImage.src = source;
    itemViewImage.alt = nameOf(id);
    itemView.onclose = () => itemViewImage.removeAttribute("src");
    itemView.show();
    pauseSpeech();
  }
  itemView.addEventListener("click", (event) => {
    if (![itemViewImage, itemViewZoom].includes(event.target))
      return itemView.close();
    const zoomed = itemView.dataset.zoomed !== "true",
      { width, height } = itemViewImage.getBoundingClientRect(),
      offsetX = event.target === itemViewImage ? event.offsetX : width / 2,
      offsetY = event.target === itemViewImage ? event.offsetY : height / 2;
    itemView.dataset.zoomed = String(zoomed);
    itemViewZoom.textContent = zoomed ? "Fit" : "Enlarge";
    if (zoomed)
      itemView.scrollTo(
        (offsetX / width) * itemViewImage.offsetWidth -
          itemView.clientWidth / 2,
        (offsetY / height) * itemViewImage.offsetHeight -
          itemView.clientHeight / 2,
      );
  });

  return {
    combatHeld,
    hasCombatRelease: () => Boolean(combatRelease),
    getTravelShown: () => travelShown,
    endCombat,
    presentCombat,
    presentDeath,
    presentChange,
    cancelTravel,
    travel,
    showItemView,
  };
}
