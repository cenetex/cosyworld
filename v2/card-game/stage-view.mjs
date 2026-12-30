import { starField } from "./star-field.mjs";
import { castPortraits } from "./cast-portraits.mjs";
import coreLocations from "./assets/staging/core.json" with { type: "json" };
import greekLocations from "./assets/staging/greek.json" with { type: "json" };
import worldLocations from "./assets/staging/worlds.json" with { type: "json" };
import { inkRegion, stageRole, storyPortrait } from "./greek-stage.mjs";
import { transformPortrait } from "./card-level-up.mjs";
import { renderStandingResolve } from "./combat-view.mjs";
import { renderCoordinateReadout } from "./coordinate-view.mjs";
import { nightLightDescription, sceneLightPhase, sceneLightTurn } from "./daylight.mjs";
import { waitForScene } from "./dialogue.mjs";
import { renderGraveMarks } from "./grave-remembrance.mjs";
import { imageUrl } from "./images.mjs";
import { showShade } from "./player-fate-art.mjs";
import { flipStagePortrait, portraitFraming } from "./portrait-facing.mjs";
import { pipStagePose, renderPipStagePose } from "./pip-paperdoll.mjs";
import { createPreferredLocationsView } from "./preferred-locations-view.mjs";
import { crossedPortraitTier } from "./rarity-portraits.mjs";
import { cardLevel } from "./rarity.mjs";
import { LISTENER, currentActor, knownActors, fateTraits, heldItem, nameOf, nightTrailDarkness, packOf, placeLightSource, placeText } from "./rules.mjs";
import { lampLitHere, listenerInDream, placeTierPainting, sceneStaging, stageOf, visibleStageCast } from "./scene.mjs";
import { solarForm } from "./solar-forms.mjs";
import { createStageGestures } from "./stage-gestures.mjs";
import { renderStageLight } from "./stage-light-view.mjs";
import {
  UNPAINTED_NIGHT_TINT,
  gradeStrength,
  placeLight,
} from "./stage-light.mjs";
import { fadeInRevealed } from "./stage-reveal.mjs";
import { createStageScenery } from "./stage-scenery.mjs";
import {
  CHANGE_FADE_MS,
  CROSSFADE_MS,
  crossfadeImage,
  fadeLayer,
  hauntScene,
} from "./transitions.mjs";
import * as cardCamera from "./card-camera.mjs";
import * as liveExpression from "./live-expression.mjs";
import { tableHolder } from "./mystery-view.mjs";
import { createBurial } from "./rites-view.mjs";
import { actorFates } from "./shore-wear.mjs";
import { actorProps, stageProps } from "./shore-gear.mjs";
import { flatOnStage } from "./shore-route.mjs";
import { createLateShore } from "./shore-late.mjs";
import { renderWeather } from "./weather-view.mjs";

export function frameShot(world, viewer, ids, play, cardIsClosed) {
  const list = (Array.isArray(ids) ? ids : ids ? [ids] : []).filter(id => id && !cardIsClosed(id));
  if (!list.length) return null;
  const focus = cardCamera.selectionShot
    ? cardCamera.selectionShot(world, viewer, list, id => tableHolder(world, id), play)
    : cardCamera.cardShot(world, viewer, list.at(-1), tableHolder(world, list.at(-1)), play);
  if (!focus || (focus.subject && cardIsClosed(focus.subject))) return null;
  if (focus.partner && cardIsClosed(focus.partner)) return { kind: "face", subject: focus.subject };
  return focus;
}

export function fallbackDerivePerformance({ busy, beat, revealing, voice, holdUntil = 0, now = 0 }) {
  const silent = Boolean(beat?.silent);
  const phase = (revealing || voice) && !silent ? "speaking"
    : silent || now < holdUntil ? "hold"
      : busy ? "approach" : "idle";
  return {
    phase, speaker: beat?.speaker ?? null, listener: beat?.listener ?? null,
    typing: phase === "speaking" && Boolean(revealing), silent,
    mood: silent ? "still" : phase === "speaking" ? "speaking" : "neutral", holdUntil,
  };
}

export function createPerformanceSync({ read, apply, clock = () => performance.now(), later = setTimeout, scene = () => false }) {
  let holdUntil = 0, wasRevealing = false, timer = null, applied = null, spoke = null, released = null;
  const settle = (now) => {
    holdUntil = now + 900;
    clearTimeout(timer);
    timer = later(sync, 920);
  };
  function sync() {
    const state = read(), now = clock(), line = state.beat?.key ?? null;
    if (state.revealing && line !== null) spoke = line;
    const holding = !state.revealing && line !== null && line === spoke && line !== released && scene(state);
    if (holding) { holdUntil = Infinity; clearTimeout(timer); }
    else if (holdUntil === Infinity || (wasRevealing && !state.revealing)) settle(now);
    wasRevealing = Boolean(state.revealing);
    const args = { ...state, holdUntil, now };
    const perf = liveExpression.derivePerformance ? liveExpression.derivePerformance(args) : fallbackDerivePerformance(args);
    const key = JSON.stringify({ ...perf, holdUntil: 0 });
    if (key !== applied) apply(perf);
    applied = key;
    return perf;
  }
  sync.release = () => {
    if (holdUntil !== Infinity) return;
    released = spoke;
    holdUntil = 0;
    sync();
  };
  return sync;
}

export function createStageView({
  stage,
  backdrop,
  figures,
  floor,
  cast,
  keystoneCoordinates,
  travelVeil,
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
  releaseImages,
  getWorld,
  getTrip,
  getSelected,
  getTravelShown,
  getFeaturedRoomItem,
  getListenerCardHeld,
  cardIsCovered,
  cardIsClosed,
  drawnPortrait,
  displayName,
  knownName,
  cardArt,
  placeHere,
  renderScene,
  getSpeechLevel = () => null,
  getPerformance = () => ({}),
}) {
  const shore = createLateShore({
    renderScene,
    stage, cast, backdrop, reducedMotion, cardIsCovered, cardIsClosed, getSelected, dropFigure, getSpeechLevel,
  });
  const burial = createBurial(stage, reducedMotion, renderScene);
  const gestures = createStageGestures(cast, reducedMotion, cardIsClosed);
  let shot, latestPerformance = null;
  function frameCard(ids, play = false) {
    const world = getWorld(), viewer = currentActor(world);
    const focus = frameShot(world, viewer, ids, play, cardIsClosed);
    shot = focus && { ...focus, play, viewer, place: placeHere(), seed: world.run?.seed };
  }
  const lineShown = () => !stage.hasAttribute("data-combat") && !document.querySelector(".dialogue:is([hidden], [data-dropped=\"true\"])");
  const scenePair = (beat) => Boolean(beat?.text && !beat.silent && lineShown());
  function setPerformance(perf) {
    latestPerformance = perf ?? null;
    stage.dataset.performancePhase = latestPerformance?.phase || "idle";
    const cutscene = ["speaking", "hold"].includes(perf?.phase) && (perf.holdUntil === Infinity || !perf.silent) && lineShown();
    if (stage.hasAttribute("data-cutscene") !== cutscene) {
      stage.toggleAttribute("data-cutscene", cutscene);
      document.dispatchEvent(new Event("cosy:scene-change"));
    }
    shore.setPerformance?.(latestPerformance);
  }
  const syncPerformance = createPerformanceSync({ read: getPerformance, apply: setPerformance,
    scene: (state) => scenePair(state.beat) });
  document.addEventListener("cosy:scene-next", () => syncPerformance.release());
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") syncPerformance.release();
  });
  const flatArt = (id, sleeping) => flatOnStage(id, drawnPortrait(id, sleeping));
  let renderedCast = "";
  const shownStageLevels = new Map();
  const showPreferredLocations = createPreferredLocationsView(
    stage,
    figures,
    cast,
  );
  const { renderStage, renderResident, renderHeldItem, renderFloorItems, tradePreview } = createStageScenery({
    stage,
    backdrop,
    figures,
    floor,
    reducedMotion,
    startingPip,
    coveredCards,
    stageReveals,
    elysiumPortrait,
    getWorld,
    node,
    cardIsCovered,
    cardIsClosed,
    drawnPortrait,
    displayName,
    knownName,
    cardArt,
  });

  async function prepareStage() {
    await getTravelShown();
    await waitForScene(
      [
        ...[
          backdrop,
          ...stage.querySelectorAll(".stage-figure, #cast img"),
        ].map((image) => image.decode()),
        ...entrances.values(),
        ...exits.values(),
      ],
      10000,
    );
  }

  function dropFigure(figure) {
    // An image let go after it left the page is never freed (card-ghost.mjs).
    releaseImages(figure);
    figure.remove();
  }

  function leaveFigure(figure, remove = false) {
    if (exits.has(figure) || figure.dataset.settling) return;
    if (remove) figure.dataset.removing = "true";
    figure.setAttribute("aria-hidden", "true");
    if (remove && (figure.hasAttribute("data-shore-extra") &&
        travelVeil.matches(".travelling[data-shore-walk]") ||
        (stage.hasAttribute("data-shore-company") || travelVeil.matches(".travelling[data-shore-walk]")) && figure.dataset.shoreModel &&
        !cardIsCovered(figure.dataset.avatar)) && !reducedMotion.matches &&
        !stage.matches('[data-blind], [data-place-covered="true"], [data-sleep]:not([data-sleep="dim"], [data-sleep="lift"])')) {
      figure.dataset.shoreLeaving = "";
      return;
    }
    if (reducedMotion.matches || travelVeil.classList.contains("travelling")) {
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

  function renderStageScene({ view, scene, resolvedBeat, reviewing }) {
    const world = getWorld();
    const trip = getTrip();
    renderStage(scene.locationId);
    renderCoordinateReadout(
      keystoneCoordinates,
      world,
      currentActor(world),
      !reviewing && scene.locationId === placeHere() && !cardIsCovered(scene.locationId),
    );
    const tableReading = document.body.dataset.listenerReadingTable === "history";
    const dreamReader = sleepView.reading || tableReading ? LISTENER : listenerInDream(world);
    const senses = fateTraits(world, currentActor(world)).senses ?? [];
    const blind = !dreamReader && senses.includes("blind");
    stage.toggleAttribute("data-blind", blind);
    stage.setAttribute("aria-label", blind ? "Current scene, obscured by blindness" : "Current scene");
    cast.setAttribute("aria-hidden", String(blind));
    stage.dataset.placeCovered = String(cardIsCovered(scene.locationId));
    stage.dataset.presentedRevision = String(world.revision);
    const img = backdrop;
    const id = scene.locationId;
    const { drawings } = elysiumPortrait;
    const upgrade = !cardIsCovered(id) &&
      (drawings.grave(view, id) ?? placeTierPainting(view, id, cardIsCovered, drawings.tier(view, id)));
    const painting = upgrade || scene.background;
    const wide = !world.controlledActors && !blind && !dreamReader &&
      !cardIsCovered(id) && shore.wide(id, painting, scene.overlay);
    const paintedReview = reviewing && !(wide && id === placeHere() && stage.dataset.shore === id);
    const seats = wide && !paintedReview ? Infinity : undefined;
    scene.slots = visibleStageCast(world, dreamReader, cardIsCovered, seats);
    const background = imageUrl(painting);
    const stayed = img.dataset.place === scene.locationId;
    const phase = scene.daylight?.phase || "day";
    const nightfall = stayed && img.dataset.phase !== phase;
    img.dataset.place = scene.locationId;
    img.dataset.phase = phase;
    img.dataset.source = painting;
    stage.dataset.settled = String(stayed);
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
    if (scene.daylight && !cardIsCovered(id)) img.alt += ` ${scene.daylight.description}`;
    img.dataset.locationVariant = scene.variant;
    const source = cardIsCovered(id) ? null : placeLightSource(view, id);
    stage.dataset.timeOfDay = sceneLightPhase(id, sleepLight.turn);
    const night = stage.dataset.timeOfDay === "night";
    const lightText = cardIsCovered(id) ? "" : nightLightDescription(view, id);
    if (lightText) img.alt += ` ${lightText}`;
    const trailDarkness = id === view.actors[currentActor(view)]?.place && !cardIsCovered(id)
      ? nightTrailDarkness(view) : 0;
    if (trailDarkness === 1) img.alt += " Darkness covers the path.";
    else if (trailDarkness > 0) img.alt += trailDarkness >= 0.65
      ? " Only a small circle of lamplight reaches the path."
      : " The path grows dark beyond the lamplight.";
    if (blind) img.alt = "";
    const authored = placeLight(scene.locationId);
    renderWeather(stage, scene.weather, {
      ease: stayed,
      indoors: Boolean(source?.interior),
      ambience: blind || sleepLight.hold ? null : authored.ambience,
    });
    renderGraveMarks(
      figures, blind || reviewing || dreamReader || sleepLight.hold ? null : view,
      id, painting, cardIsClosed,
    );
    let overlay = document.getElementById("location-overlay");
    if (scene.overlay && !overlay) {
      overlay = node("img", undefined, "backdrop location-overlay");
      overlay.id = "location-overlay";
      overlay.hidden = true;
      overlay.style.pointerEvents = "none";
      (stage.depthView?.canvas || img).after(overlay);
    }
    if (overlay) {
      const overlaySource = imageUrl(scene.overlay);
      if (scene.overlay && overlay.getAttribute("src") !== overlaySource)
        overlay.src = overlaySource;
      fadeLayer(overlay, Boolean(scene.overlay), {
        duration: !stayed || reducedMotion.matches ? 0 : CHANGE_FADE_MS,
      });
      overlay.alt = scene.overlay && !blind
        ? placeText(world, scene.locationId) || nameOf(scene.locationId)
        : "";
    }
    const finishGesture = gestures(
      world, scene, currentActor(world),
      blind || dreamReader || reviewing || sleepLight.hold || stage.dataset.combat === "true",
      resolvedBeat,
    );
    const onFloor = (who) => shore.owns(who, id);
    const staging = sceneStaging(view, {
      dream: Boolean(dreamReader),
      through: view.log.length - 1,
      cast: scene.slots,
      seats,
      line: resolvedBeat ? null : scene.line,
      activeSpeaker: resolvedBeat ? null : scene.activeSpeaker,
      review: true,
      currentState: true,
      floorCovered: cardIsClosed,
      floorLead: getFeaturedRoomItem(),
      listenerOffering: !getListenerCardHeld(),
      sharedPlays: sharedSession?.state.history,
      homeOnFloor: onFloor,
      preferredCatalog: {
        ...coreLocations.places,
        ...greekLocations.places,
        ...worldLocations.places,
      },
    });
    const anchored = renderResident(view, id, onFloor);
    renderFloorItems(staging.floorItems);
    cast.dataset.layout = staging.layout;
    cast.dataset.count = String(staging.actors.length);
    cast.dataset.shared = String(Boolean(sharedSession));
    cast.style.setProperty("--cast-count", String(staging.actors.length));
    const castKey = JSON.stringify(staging.actors.map(({ id, key = id }) => key));
    if (castKey !== renderedCast) {
      renderedCast = castKey;
      const existing = new Map(
        [...cast.children].map((el) => [el.dataset.avatar, el]),
      );
      const removed = [...existing.values()].filter(
        (figure) =>
          !staging.actors.some(({ id, key = id }) => key === figure.dataset.avatar),
      );
      cast.replaceChildren(
        ...staging.actors.map(({ id, key = id }) => {
          if (existing.has(key)) return existing.get(key);
          const figure = node("div", undefined, "portrait");
          figure.dataset.avatar = key;
          if (stageReveals.delete(id) && !wide)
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
      for (const figure of removed) {
        const successor = world.became?.[figure.dataset.avatar];
        if (stage.dataset.shore && successor && scene.slots.includes(successor))
          dropFigure(figure);
        else leaveFigure(figure, true);
      }
    }
    const models = [];
    const pack = packOf(scene.locationId)?.id;
    const region = inkRegion(scene.locationId, pack);
    if (anchored && region) {
      anchored.actor = stageRole(anchored.actor, view, id);
      models.push(anchored);
    }
    const roles = staging.actors.map(actor => stageRole(actor, view, scene.locationId));
    roles.forEach((actor, index) => {
      const { id } = actor;
      const sleeping = actor.pose === "sleep";
      const figure = cast.children[index];
      figure.toggleAttribute("data-dream-listener", id === dreamReader);
      figure.setAttribute("aria-label", displayName(id));
      if (
        figure.dataset.removing ||
        (exits.has(figure) && actor.presence !== "departed")
      ) {
        // A returning actor keeps this figure after its earlier farewell.
        exits.delete(figure);
        delete figure.dataset.removing;
        delete figure.dataset.shoreLeaving;
        figure.querySelector("[data-shore-still]")?.remove();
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
      const image = figure.querySelector("img"),
        drawn = drawnPortrait(id, sleeping),
        source = drawn || imageUrl(actor.cutout),
        previous = image.getAttribute("src"),
        from = shownStageLevels.get(id),
        guardingHere =
          !sleeping &&
          (world.standoffs || []).some(
            (c) => c.location === scene.locationId && c.guarding?.[id],
          ),
        keepGuardArt = guardingHere && figure.dataset.combatArt === "guard";
      const level = cardLevel(view, id);
      shownStageLevels.set(id, level);
      showShade(image, view, id);
      if (actor.body) image.dataset.shade = "spectral";
      image.decoding = "async";
      image.fetchPriority = "high";
      if (sleeping) frameFigure(image);
      if (!keepGuardArt && previous !== source) image.src = source;
      if (
        !keepGuardArt &&
        previous !== source &&
        !reviewing &&
        (drawn || crossedPortraitTier(id, from, level))
      )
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
      if (!keepGuardArt) {
        image.dataset.source = actor.cutout;
        image.dataset.flip = String(flipStagePortrait(actor.cutout, actor.facing));
        figure.dataset.flip = image.dataset.flip;
      }
      // Everyone sees the same saved prop; target selection is presentation.
      const held = heldItem(world, id);
      renderHeldItem(
        figure,
        actor,
        sleeping || cardIsCovered(held) ? null : held,
        wide,
      );
      const mood = drawn ? null : pipStagePose(view, actor);
      if (region && !cardIsCovered(id)) {
        const preview = figure.querySelector('.portrait-held-item[data-covered="false"]');
        models.push({
          actor, image, figure,
          state: {
            drawn: Boolean(drawn), mood,
            held: sleeping ? null : held,
            prop: preview?.dataset.item,
            lit: preview?.dataset.lit === "true",
            shade: Boolean(image.dataset.shade),
            fates: actorFates(view, id),
            combat: guardingHere || Boolean(figure.dataset.combatArt),
          },
        });
      }
      renderPipStagePose(
        figure,
        mood,
        from !== undefined && !reviewing && !reducedMotion.matches,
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
      const walking = travelVeil.matches(".travelling[data-shore-walk]") ||
        (stage.dataset.shore && (stayed || stage.dataset.shore === scene.locationId) &&
          figure.dataset.grounded);
      if (!arrivalKey || walking || wide) figure.classList.remove("entering");
      if (entering && !walking && !wide) {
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
    showPreferredLocations(
      staging.actors,
      stageOf(world, placeHere()).focus,
      staging.paintedResident,
    );
    finishGesture?.(event => shore.handoff(event, tradePreview));
    const underground = scene.weather?.exposure === "underground";
    const painted = !upgrade && (Boolean(scene.daylight) || underground);
    const lamp = !cardIsCovered("lamp") && lampLitHere(view, id);
    renderStageLight(stage, {
      turn: sceneLightTurn(id, sleepLight.turn),
      place: id,
      interior: Boolean(source?.interior),
      underground,
      trailDarkness,
      strength: gradeStrength({
        grade: authored.grade,
        painted, night, source,
      }),
      tint: painted || source ? null : UNPAINTED_NIGHT_TINT,
      ambient: Boolean(source),
      windows: source?.interior && !upgrade ? authored.windows : undefined,
      lamp,
      pools: source ? (authored.lights || [])
        .filter((pool) => !pool.item)
        .map((pool) => ({ ...pool, on: true })) : [],
      sky: authored,
      ease: stayed && !sleepLight.cut,
    });

    if (shot && (shot.place !== id || shot.seed !== world.run?.seed || shot.viewer !== currentActor(world) ||
        paintedReview || blind || dreamReader || sleepLight.hold || cardIsCovered(id) ||
        (shot.subject && (cardIsClosed(shot.subject) || world.actors[shot.subject]?.place !== id)))) shot = null;
    const frame = region && !stage.hasAttribute("data-combat") ? shot : null;
    if (frame) stage.dataset.cardShot = frame.kind;
    else delete stage.dataset.cardShot;
    if (frame?.subject) frame.left ??= [...cast.children].find(el =>
      el.dataset.avatar === frame.subject)?.dataset.facing === "right";
    for (const figure of cast.children) {
      const lead = !!frame?.subject && figure.dataset.avatar === frame.subject;
      const other = !!frame?.partner && figure.dataset.avatar === frame.partner;
      figure.toggleAttribute("data-card-subject", lead);
      figure.toggleAttribute("data-card-partner", other);
      figure.toggleAttribute("data-card-left", lead ? frame.left : other && !frame.left);
    }
    for (const prop of floor.children)
      prop.toggleAttribute("data-card-detail", !!frame?.item && prop.dataset.item === frame.item);
    const speaking = !resolvedBeat && !reviewing && !blind && !dreamReader && !sleepLight.hold &&
      !reducedMotion.matches && !stage.hasAttribute("data-combat") && !trailDarkness &&
      scene.activeSpeaker && !cardIsClosed(scene.activeSpeaker) ? scene.activeSpeaker : null;
    const astro = starField(world, currentActor(world));
    shore.render({
      id, painting, world, night, trailDarkness, astro, traveler: currentActor(world),
      upgrade, resident: staging.paintedResident,
      oak: id === "forest-oak" && !cardIsCovered("oak") && view.actors.oak?.place === id,
      frame,
      speaker: !frame || world.actors[speaking]?.place === id ? speaking : null,
      depth: upgrade ? null : authored.depth, overlay: scene.overlay,
      blocked: blind || paintedReview || dreamReader || sleepLight.hold || cardIsCovered(id) ||
        stage.matches('[data-sleep]:not([data-sleep="dim"], [data-sleep="lift"])'),
      lamp: stage.dataset.portableLight === "true",
      residentFigure: () => node("div"),
      residents(locationId) {
        const cast = knownActors(world, locationId).filter(who =>
          who !== currentActor(world) && !cardIsClosed(who) &&
          (!world.controlledActors?.includes(who) || world.presentActors?.includes(who)));
        if (!cast.length) return [];
        return sceneStaging(world, {
          locationId, cast, currentState: true, line: null, floorCovered: cardIsClosed,
          seats: world.controlledActors ? 5 : 2, homeOnFloor: () => true,
        }).actors.flatMap(raw => {
          const actor = stageRole(raw, world, locationId);
          if (storyPortrait(actor) || flatArt(actor.id, actor.pose === "sleep")) return [];
          const held = heldItem(world, actor.id);
          return { ...actor, held, fates: actorFates(world, actor.id),
            props: actorProps(world, actor.id, held).filter(p => !cardIsCovered(p.item)) };
        });
      },
      actors: () => roles.flatMap((actor, index) => {
        const { id, pose, facing } = actor;
        if (actor.body || flatArt(id, pose === "sleep") || cardIsCovered(id)) return [];
        const figure = cast.children[index];
        const lamp = figure.querySelector('.portrait-held-item[data-item="lamp"]');
        const held = heldItem(view, id);
        const gear = pose === "sleep" ? { props: [] } : stageProps(view, id, held, cardIsCovered);
        return { id, pose, facing, figure, rest: actor.rest, illustrated: storyPortrait(actor),
          role: actor.role, fates: actorFates(view, id), held, ...gear,
          lamp: !!lamp && lamp.dataset.covered !== "true",
          lit: lamp?.dataset.lit === "true" };
      }),
    });
    const travel = shore.active();
    const funeral = world.packs?.["greek-drama"]?.flags ?? {};
    const performed = funeral["greek-burial-performed"] ? "buried" : funeral["greek-polynices-veiled"] ? "cloth" :
      funeral["greek-polynices-anointed"] ? "oil" : "body";
    const rite = burial(painting, currentActor(world), world.run?.seed, roles,
      id !== "greek-polynices-hollow" || stage.hasAttribute("data-shore-walking") || reviewing || blind || dreamReader || sleepLight.hold ||
      cardIsCovered(id) || cardIsCovered(currentActor(world)) || trailDarkness >= 1 ||
      stage.matches('[data-combat="true"], [data-sleep]') ||
      roles.some(a => cardIsCovered(a.id) || a.pose === "sleep" || flatArt(a.id, false)), night, travel && performed);
    const obscured = blind || dreamReader || sleepLight.hold || cardIsCovered(scene.locationId) ||
      trailDarkness >= 1 || stage.dataset.combat === "true";
    castPortraits(models, rite || reviewing || obscured, id);
    setPerformance(latestPerformance);
    // A reveal off stage (a place card, someone elsewhere) fades nothing later.
    stageReveals.clear();
    hauntScene(stage, scene.locationId, {
      reduced: reducedMotion.matches,
      url: (source) => imageUrl(source),
    });
    renderStandingResolve(cast, world, scene.locationId);
  }

  return {
    prepareStage, frameCard, setPerformance, syncPerformance, pickFrame: shore.pickFrame,
    dropFigure,
    renderStageScene,
    clearRenderedCast() {
      shot = null;
      renderedCast = "";
    },
    clearShownStageLevels() {
      shownStageLevels.clear();
    },
  };
}
