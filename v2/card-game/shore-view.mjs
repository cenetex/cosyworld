import { stageColors } from "./stage-palette.mjs";
import { reactionPartner, writeShoreFocus } from "./shore-focus.mjs";
import { starField } from "./star-field.mjs";
import {
  advance,
  groupClose,
  placement,
  playable,
  castLights,
  clearRoute,
  projectFoot,
  sceneRig,
  shoreFloor,
  shoreCamera,
} from "./shore-route.mjs";
import { createFightCamera } from "./combat-shots.mjs";
import { strikeStep } from "./shore-combat.mjs";
import { exposureOf } from "./rules.mjs";
import { findVistas, surveyScene } from "./vista.mjs";
import { viewfinder } from "./walk-shots.mjs";
import { hurryTrip, planTrip, tripAt, tripCourse, tripSteps } from "./walk-trip.mjs";
import { atBerth, filmVoyage, landfall, voyageFor } from "./voyage-shots.mjs";
import { carried } from "./realms/ocean.mjs";
import { stageLight } from "./stage-light-view.mjs";
import { stageWeather } from "./weather-view.mjs";
import { previewSign, realmPlaces, worldOrigin } from "./realm-routes.mjs";
import { seesLastStone } from "./landscape/last-stone.mjs";
import { stageInk } from "./stage-ink.mjs";
import { inkPainter, inkPainterChosen } from "./ink-painter.mjs";
import { dayMist, fogBetween, fogView } from "./black-fog.mjs";
import { inkShot } from "./ink-shots.mjs";
import { sculpted } from "./render/stage-figures.mjs";
import { cityGrade } from "./city-grades.mjs";
import { weakDevice } from "./depth-parallax.mjs";
import { renderDepth } from "./depth-parallax-view.mjs";
import { imageUrl } from "./images.mjs";
import { cardActions } from "./cards.mjs";

import { realmSite, crossing, offeredRoute, isCompany, travelEvent, realmWindow, belowWaterline } from "./realm-scenes.mjs";
import { breather, growRegion, landscapeCache } from "./shore-terrain.mjs";
import { backdrop as placePainting } from "./scene.mjs";
import { sceneLink, scenes, shorePlace } from "./shore-scenes.mjs";
import { openSky, outdoors, nightTilt, skyCamera } from "./night-camera.mjs";
import { wideFrame } from "./realms/pond-camera.mjs";
import { createTalk, facing, talkAxis, talkCamera, talkPair } from "./talk-shots.mjs";
import { cameraMove, cardCamera, closeUpPush } from "./card-camera.mjs";
import { covers, createShotDirector, createSightline, findShot } from "./shot-director.mjs";
import { conversationTarget } from "./shore-escort.mjs";
import { noticePassersby } from "./bystander-notice.mjs";
import { advanceCompany, advanceResidents, bodyOf, bystanders, companionEnds, companyCast, residentCast, meeting, fightMarks, fightRange, holdsConversation, releaseMeeting, sceneryFigure } from "./shore-company.mjs";
const key = "cosyworld.shore3d";
export { shorePlace };
export { shoreCamera };

async function materialImage(url) {
  try {
    const reply = await fetch(url);
    if (reply.ok) return await createImageBitmap(await reply.blob(), { premultiplyAlpha: "none" });
  } catch {}
  const img = new Image();
  img.src = url;
  await img.decode();
  return img;
}

export function shoreResolution(weak) {
  const levels = weak ? [0.62, 0.5] : [1, 0.8, 0.64, 0.5];
  let level = 0, slow = 0, stableMs = 0;
  return (elapsed, walking) => {
    if (elapsed <= 0) return levels[level];
    const limit = weak ? 110 : 65;
    slow = elapsed > limit ? slow + (elapsed > 4 * limit ? 4 : 1) : Math.max(0, slow - 1);
    stableMs = level && !walking && elapsed <= (weak ? 84 : 45)
      ? stableMs + elapsed : 0;
    if (slow >= 8) {
      level = Math.min(level + 1, levels.length - 1);
      slow = 0;
    } else if (stableMs >= 3000) {
      level--;
      stableMs = 0;
    }
    return levels[level];
  };
}

export function shorePace(floor = 250) {
  let drawn = 0, rest = 0;
  return {
    drew(now) {
      drawn = now;
    },
    rest(now) {
      if (drawn) rest = now - drawn > floor ? now - drawn : 0;
      drawn = 0;
      return rest;
    },
  };
}

export function shoreDensity(width, height, ratio, scale, supersample) {
  const boost = supersample && width > 600 ? 2 * scale - 1 : 0;
  const pixels = 1250000 + 1950000 * boost;
  const target = Math.max(ratio, 1.43 * boost);
  return scale * Math.min(target, supersample ? 2 : 1.5, Math.sqrt(pixels / (width * height)));
}

export function softwareRenderer(gl) {
  const info = gl?.getExtension?.("WEBGL_debug_renderer_info");
  return !!info && /swiftshader|llvmpipe|softpipe|basic render|software/iu.test(
    gl.getParameter(info.UNMASKED_RENDERER_WEBGL));
}

function warmLowSun(shade, { warmth, sky }) {
  const gold = Math.min(1, Math.max(0, (warmth - .1) / .26)) * Math.max(0, 1 - 1.5 * sky);
  shade[0] *= 1 + .2 * gold;
  shade[1] *= 1 - .04 * gold;
  shade[2] *= 1 - .24 * gold;
}

export function writeShoreLights(data, lights, state) {
  data.fill(0, 64, 96);
  for (let i = 0; i < Math.min(8, lights.length); i++) data.set(lights[i], 64 + 4 * i);
  if (realmPlaces.has(state.id)) data.set(worldOrigin(state.site), 136);
  else data.fill(0, 136, 139);
}

function initialChoice() {
  const mode = new URLSearchParams(location.search).get("shore");
  if (mode === "3d" || mode === "painted") return mode === "3d";
  try {
    return localStorage.getItem(key) !== "off";
  } catch {
    return true;
  }
}

export function createShoreView({
  stage,
  cast,
  backdrop,
  reducedMotion,
  cardIsCovered,
  cardIsClosed,
  getSelected,
  dropFigure,
  renderScene,
  getSpeechLevel = () => null,
}) {
  const button = document.getElementById("shore-toggle");
  const status = document.getElementById("shore-status");
  const canvas = document.getElementById("shore-canvas");
  let weak = weakDevice({
    deviceMemory: navigator.deviceMemory,
    hardwareConcurrency: navigator.hardwareConcurrency,
    saveData: navigator.connection?.saveData,
  });
  let enabled = initialChoice(),
    failed = false,
    pending = false,
    lost = false,
    gpu,
    models;
  let input,
    state,
    frame,
    last = 0,
    cost = 0,
    time = 0,
    start = 0,
    walk = false,
    voyage = null;
  const getPalette = () => stageLight(stage).outside;
  const data = new Float32Array(704);
  const shadows = data.subarray(16, 56);
  const water = data.subarray(56, 60);
  const air = data.subarray(60, 64);
  const crowd = data.subarray(96, 132);
  let rects, measured = 0;
  const measure = (now) => {
    if (rects && now - measured < 150) return rects;
    const dock = document.querySelector(".play-dock");
    measured = now;
    return rects = { stage: stage.getBoundingClientRect(), dock: dock?.getBoundingClientRect().top };
  };
  const remeasure = () => { rects = null; };
  let posed;
  const raiseFloor = cameraMove(260);
  let opening;
  function revealOpening() {
    clearTimeout(opening);
    stage.removeAttribute("data-shore-preparing");
  }
  let resolution = shoreResolution(weak);
  const pace = shorePace();

  function settings() {
    button.setAttribute("aria-pressed", String(enabled));
    button.textContent = "3D travel: " + (enabled ? "on" : "off");
    status.textContent = button.disabled
      ? ""
      : failed
        ? "The painted view is active. Turn 3D on again to retry."
        : "Walk with the cast on the shore, in Thebes and in the wilds. Turn 3D off to use the painted view.";
  }
  function releaseResidents() {
    for (const figure of cast.querySelectorAll("[data-shore-leaving]"))
      dropFigure(figure);
  }
  let temporaryProps;
  function showMeeting(cue) {
    if (temporaryProps !== cue?.props) {
      for (const [, prop] of temporaryProps ?? []) prop.remove();
      temporaryProps = cue?.props;
      for (const [owner, prop] of temporaryProps ?? [])
        owner.querySelector(".portrait-body").prepend(prop);
    }
    const body = document.body.dataset;
    if (cue) {
      if (stage.dataset.shoreMeeting !== cue.kind) {
        stage.dataset.shoreMeeting = cue.kind;
        body.handAway = "true";
      }
      if (cue.over && !stage.hasAttribute("data-combat") && !walk) delete body.handAway;
      else if (cue.kind === "talk") body.handAway = "true";
    } else if (stage.dataset.shoreMeeting) {
      delete stage.dataset.shoreMeeting;
      if (stage.dataset.shoreShot === "talk" && !state?.talk) delete stage.dataset.shoreShot;
      if (!stage.hasAttribute("data-combat") && !walk) delete body.handAway;
    }
  }
  function endVoyage() {
    if (voyage) delete document.body.dataset.handAway;
    voyage = null;
    delete stage.dataset.shoreVoyage;
  }
  function stop() {
    endVoyage();
    revealOpening();
    releaseResidents();
    if (gpu) {
      gpu.request = gpu.region = gpu.presented = null;
      gpu.ready = false;
    }
    cancelAnimationFrame(frame);
    frame = 0;
    last = 0;
    clearRoute(stage);
    walk?.finish?.();
    walk = false;
    fight.forget();
    delete stage.dataset.shoreShot;
    state = posed = framing = null;
    canvas.hidden = true;
    if (gpu?.rooms) {
      gpu.rooms.dispose();
      gpu.rooms = null;
    }
    if (!enabled && gpu?.scenery) {
      gpu.ink.dispose();
      gpu._release_scene();
      gpu.scenery = gpu.sampleLights = gpu.beacons = gpu.settled = null;
      canvas.width = canvas.height = 1;
    }
    if (gpu) gpu.landforms = gpu.prepared = null;
    delete stage.dataset.shore;
    delete stage.dataset.shoreCompany;
    showMeeting(null);
    stage.style.removeProperty("--shore-ground");
    delete canvas.dataset.terrain;
    delete stage.dataset.shoreWalking;
    delete stage.dataset.shoreDry;
    delete stage.dataset.shoreTarget;
    models?.update(null);
  }
  function fail() {
    failed = true;
    enabled = false;
    settings();
    stop();
    if (input) queueMicrotask(renderScene);
  }
  canvas.addEventListener("webglcontextlost", (event) => {
    event.preventDefault();
    lost = true;
    models?.dispose();
    gpu?.rooms?.dispose();
    models = gpu = null;
    modelLoading = false;
    fail();
  });

  canvas.addEventListener("webglcontextrestored", () => {
    lost = false;
    if (enabled) refresh();
  });
  function load() {
    if (pending || lost) return;
    pending = true;
    import("./shore-gpu.mjs")
      .then(({ default: create }) => create({ canvas }))
      .then((module) => {
        if (module._init() !== 1) throw Error("Cannot start WebGL 2");
        gpu = module;
        gpu.sceneData = data;
        if (!weak && softwareRenderer(canvas.getContext("webgl2"))) {
          weak = true;
          resolution = shoreResolution(weak);
        }
        gpu.ink = (inkPainterChosen() ? inkPainter : stageInk)(canvas.getContext("webgl2"), weak);
        pending = false;
        if (enabled) refresh();
      })
      .catch(() => {
        pending = false;
        fail();
      });
  }
  async function prepareItems(device) {
    if (device.rooms || device.pendingItems || !stage.querySelector('#floor-items .floor-item[data-covered="false"]')) return;
    device.pendingItems = true;
    try {
      const {sharedRooms, warmRooms} = await import("./realm-geometry.mjs");
      await warmRooms(canvas.getContext("webgl2"));
      if (device === gpu && state && !device.rooms) {
        device.rooms = sharedRooms(canvas.getContext("webgl2"));
        schedule();
      }
    } catch (error) {
      console.warn("Could not prepare 3D props", error);
    } finally {
      device.pendingItems = false;
    }
  }
  function approach(device, target, sign) {
    if (!target || !device.landforms || cardIsCovered(target) || reducedMotion.matches) return;
    const scene = state;
    const warm = async () => {
      if (state !== scene || gpu !== device || walk) return;
      try {
        const { world, traveler } = input, actor = world.actors?.[traveler];
        const visited = [...new Set([...actor?.visited ?? [], target])];
        const there = { ...world, actors: { ...world.actors, [traveler]: { ...actor, place: target, visited } } };
        const visit = { ...input, id: target, world: there, painting: placePainting(target, there, cardIsCovered),
          overlay: null, upgrade: null, resident: null };
        const next = realmSite(visit);
        if (!next) return;
        const local = next.region.describe(visit, cardIsCovered, cardIsClosed);
        if (!weak) {
          const trip = crossing(state, next, { verb: "move", actorId: traveler }, false);
          prepareAhead(device, next, local, realmWindow(visit, next, trip, cardIsCovered, cardIsClosed));
          return trip && !trip.route ? scout(device, next, trip, () => state === scene && gpu === device && !walk) : null;
        }
        if (!next.region.streamed) return;
        const realm = await import("./realm-geometry.mjs");
        if (state === scene && device === gpu) realm.prepareNeighbor(next, local, sign, device.landforms);
      } catch (error) {
        console.warn("Could not prepare adjoining scenery", error);
      }
    };
    if (window.requestIdleCallback) window.requestIdleCallback(warm);
    else setTimeout(warm, 80);
  }

  const landscapeKey = ({ region }, local, { trip, neighbors, roads, views }) => region.id + JSON.stringify([
    local, views, trip?.source, trip?.route?.a.id, trip?.route?.b.id, trip?.route?.link?.form,
    trip?.entering, trip?.leaving,
    roads.map(({ site, route, phase, unseen }) => [site.id, route.b.id, phase || 0, !!unseen]),
    neighbors.map(({ site, route, style, scenery }) => [site.id, route.b.id, style, scenery || 0]),
  ]);
  async function buildLandscape(device, site, local, terrain, fresh, ahead = {}) {
    const { trip, neighbors, roads } = terrain;
    const { region } = site;
    const cache = device.landforms ??= landscapeCache(weak ? 12 * 1024 * 1024 : undefined);
    const current = () => { if (!fresh()) throw Error("Scenery is out of date"); };
    const breathe = breather(current, ahead);
    const streamed = region.streamed || trip?.route || neighbors.length || seesLastStone(site) ||
      local.doors?.jocasta || (site.id === "behind-station" && (local.doors.parlour || local.doors.kitchen));
    let made;
    if (streamed) {
      const realm = await import("./realm-geometry.mjs");
      current();
      if (!device.rooms) realm.warmRooms(canvas.getContext("webgl2"));
      let count = neighbors.length;
      do {
        made = await realm.prepareRealm(site, local, trip, cache, neighbors.slice(0, count), roads, terrain.views, breathe);
        current();
        if (made.batches.length <= 16 && made.batches.every(b => b.vertices.length <= 200000 * 9)) break;
      } while (--count >= 0);
      made.share = realm.sharedRooms;
    } else {
      const build = await region.load();
      current();
      made = { batches: await growRegion(cache, region.id, local, build, breathe) };
    }
    made.layers = await Promise.all(
      made.batches.map(async ({ material, source: texture }) => {
        if (!material) return null;
        const source = texture ?? local.materials[material];
        if (!source) throw Error("Missing material " + material);
        return materialImage(imageUrl(source));
      }),
    );
    if (trip && outdoors(site.id, exposureOf(site.id))) made.vistas = await arrivalVistas(made, trip, site, breathe);
    current();
    return made;
  }
  async function arrivalVistas(made, trip, site, breathe) {
    const { width: w, height: h } = stage.getBoundingClientRect();
    if (!w || !h || reducedMotion.matches) return null;
    const path = trip.route ?? trip.trail ?? site.region, floor = shoreFloor(h), close = groupClose(w, h, floor);
    const [end, before] = [1, .97].map(q => trip.reverse ? 1 - q : q);
    const at = u => path.mark("vale", trip.leg, u, close), point = at(end);
    const rest = wideFrame(path.camera({ leg: trip.leg, u: end, departureSlot: 0, lastSlot: 0 }, w, h, floor), point.y, w, h);
    const splats = await surveyScene(made, point, breathe);
    return { id: site.id, w, h, shots: await findVistas(splats, { id: site.id, point, before: at(before),
      rest, view: viewfinder(w, h, floor) }, breathe) };
  }
  function filmable() {
    const { scenery, scouted } = gpu, own = walk.route ? scenery?.vistas : scouted;
    return scenery && { ...scenery, vistas: own?.id === state.id && (walk.route || own.from === walk.departure?.id) ? own : null };
  }
  async function scout(device, site, trip, wanted) {
    const from = trip.departure.id, { width: w, height: h } = stage.getBoundingClientRect(), known = device.scouted;
    if (!outdoors(site.id, exposureOf(site.id)) || known?.id === site.id && known.from === from && known.w === w && known.h === h) return;
    await device.loading;
    const made = await device.prepared?.work ?? device.scenery;
    const breathe = breather(() => { if (!wanted()) throw Error("The traveller has moved on"); }, { idle: true });
    const vistas = wanted() && made && await arrivalVistas(made, trip, site, breathe).catch(() => null);
    if (vistas && wanted()) device.scouted = { ...vistas, from };
  }
  function prepareAhead(device, site, local, terrain) {
    const key = landscapeKey(site, local, terrain);
    if (device.region === key || device.prepared?.key === key) return;
    const ahead = device.prepared = { key, idle: true };
    ahead.work = buildLandscape(device, site, local, terrain, () => device === gpu && device.prepared === ahead, ahead).catch(() => null);
  }
  const settled = () => realmWindow(input, state.site, null, cardIsCovered, cardIsClosed, weak ? 2 : 4);
  const keepsScenery = () => walk.route?.continuous && (walk.route.link?.form === "gangway" ||
    !state.terrain.neighbors.some(n => n.route.link?.form === "gangway" && n.route.b.id === state.id));
  const changesOnLanding = () => !!walk.route || state.terrain.roads.some(r => r.phase || r.scenery);

  async function prepareLandscape(device, site, local, terrain) {
    const key = landscapeKey(site, local, terrain);
    if (device.region === key) return;
    const request = (device.request = {});
    const fresh = () => device === gpu && device.request === request;
    device.region = key;
    const ahead = device.prepared?.key === key ? device.prepared : null;
    if (ahead) ahead.idle = false;
    else device.prepared = null;
    try {
      const made = await ahead?.work ?? await buildLandscape(device, site, local, terrain, fresh);
      if (!fresh()) return;
      if (device.prepared === ahead) device.prepared = null;
      const { batches, rooms, layers, sampleLights, beacons } = made;
      if (made.share) device.rooms ??= made.share(canvas.getContext("webgl2"));
      device.rooms?.mount(rooms ?? []);
      device.sampleLights = sampleLights;
      device.beacons = beacons;
      device.scenery = { batches, rooms, vistas: made.vistas };
      device._clear_terrain();
      for (let i = 0; i < batches.length; i++) {
        const { vertices } = batches[i],
          img = layers[i];
        device.vertices = vertices;
        device.landscape = img;
        if (
          !device._add_batch(
            vertices.length / 9,
            img?.naturalWidth ?? img?.width ?? 0,
            img?.naturalHeight ?? img?.height ?? 0,
          )
        )
          throw Error("Terrain batch failed");
      }
      device.ready = true;
      if (device.presented) {
        device.presented = null;
        updateModels();
      }
      device.request = null;
      if (walk && changesOnLanding() && !keepsScenery()) prepareAhead(device, state.site, state.local, settled());
      schedule();
    } catch (error) {
      if (fresh()) {
        console.warn("Could not prepare 3D scenery", error);
        fail();
      }
    } finally {
      device.vertices = device.landscape = null;
    }
  }
  function updateModels() {
    if (!state || !models || (gpu.request && gpu.presented)) return;
    models.update({
      company: state.company,
      staged: state.staged,
      traveler: state.traveler,
      actors: [...state.actors, ...state.residents].map((actor) => ({
        ...actor,
        walking: false,
        preview: actor.id === state.traveler ? state.preview : 0,
        selected: getSelected().includes(actor.id),
      })),
      place: state.id,
      night: state.night,
      getPalette,
      reduced: reducedMotion.matches,
    });
  }
  function schedule() {
    if (!frame && state && !document.hidden)
      frame = requestAnimationFrame(draw);
  }
  const regroup = 90;
  let framing, live = null;
  const fight = createFightCamera();
  const move = cameraMove(900);
  const tilt = nightTilt();
  const talks = createTalk();
  let axis = 0, landed = false, reactTimer;
  function converse(now) {
    const cue = state.meeting;
    const here = state.actors.filter(a => !a.leaving && placement.get(a.figure)?.point).map(a => a.id);
    const asleep = state.actors.filter(a => a.pose === "sleep").map(a => a.id);
    state.talk = talks.update({ perf: live, pair: talkPair(live, state.frame, here, asleep), asleep, now, reduced: state.reduced,
      blocked: !!walk || !state.company || stage.hasAttribute("data-combat") || (cue && cue.kind !== "talk") });
    clearTimeout(reactTimer);
    if (state.talk?.due != null) reactTimer = setTimeout(schedule, state.talk.due + 20);
  }
  function faceEachOther(yaw) {
    const { talk, actors } = state;
    const pair = talks.faced?.map(id => actors.find(a => a.id === id && !a.leaving));
    const { subject, partner } = state.frame ?? {};
    if (!pair?.every(Boolean) || (!talk && partner && ![subject, partner].every(id => talks.faced.includes(id)))) return;
    const points = pair.map(a => figureAt(a.id)?.head);
    if (!points.every(Boolean)) return;
    for (const actor of actors) {
      const pose = placement.get(actor.figure);
      if (!pose?.point || pose.walking || actor.leaving || actor.pose === "sleep") continue;
      const i = pair.indexOf(actor);
      if (i < 0 && !talk) continue;
      const from = { ...pose.point, y: pose.point.y + pose.metres };
      const target = i < 0 ? points[pair.findIndex(a => a.id === talk.shot.subject)] : points[1 - i];
      const turn = facing(from, target, axis);
      pose.restTurn = turn.body + yaw;
      pose.anchored = true;
      if (!talk) continue;
      const { id } = actor;
      pose.talk = { ...turn, pose: talk.poses[id], away: talk.away === id, mood: talks.mood(id), strength: talk.strength,
        role: id === talk.speaker && live?.typing ? "speak" : "react" };
      pose.keyLight = id === talk.shot.subject ? .87 : i < 0 ? 0 : .42;
    }
  }
  function figureAt(id) {
    const actor = id && state.actors.find(a => a.id === id && !a.leaving);
    const pose = actor && placement.get(actor.figure);
    const p = pose?.point && ((state.meeting ? pose.point : pose.home) ?? pose.point);
    return p ? { head: { ...p, y: p.y + pose.metres }, foot: p } : null;
  }
  const footing = id => {
    const pose = placement.get(state.actors.find(a => a.id === id && !a.leaving)?.figure);
    return pose?.point ?? pose?.home;
  };
  function inkFrame(w, h, floor) {
    if (!inkPainterChosen() || state.frame || state.meeting || state.talk) return null;
    const cast = state.actors.filter(a => !a.leaving).map(a => a.id);
    return inkShot({ ...state, cast }, figureAt, w, h, floor);
  }
  const director = createShotDirector(), sightline = createSightline();
  let cueTimer;
  function headOf(id, seated = false) {
    const actor = id && state.actors.find(a => a.id === id && !a.leaving);
    const pose = actor && placement.get(actor.figure);
    if (!pose?.point) return;
    const p = (state.meeting ? pose.point : pose.home) ?? pose.point;
    return { ...p, y: p.y + pose.metres * (seated && actor.rest === "Sleep" ? .48 : 1) };
  }
  const wideShot = (frame) => !frame || !["face", "pair", "both", "hands", "reaction", "speaker"].includes(frame.kind);
  function wantedShot(base, w, h, floor) {
    const ink = inkFrame(w, h, floor);
    state.inkShot = !!ink;
    const inkKey = w > 1.2 * h ? ink?.key : undefined;
    if (state.inkKey !== inkKey) { state.inkKey = inkKey; posed = null; }
    const size = [w, h, floor.toFixed(3)].join();
    if (ink) return { key: ink.key, kind: null, size, film: () => ink.camera };
    const shot = state.talk?.shot;
    const frame = shot ?? state.frame ?? state.line;
    if (wideShot(frame)) return { key: "wide", kind: null, wide: true, frame, size };
    const seated = frame.kind === "face" && state.site.id === "greek-harbor";
    const a = headOf(frame.subject, seated), b = headOf(reactionPartner(state, frame));
    if (!a || (frame.partner && !b)) {
      if (state.retryFrame !== frame) {
        state.retryFrame = frame;
        schedule();
      }
      return a ? null : { key: "wide", kind: null, wide: true, frame: null, size };
    }
    const side = frame.subject === state.traveler ? -1 : 1;
    const framed = { ...frame, side };
    const heads = [a, b].filter(Boolean);
    const talking = shot && frame.kind !== "both";
    const tracked = !!state.meeting && state.meeting.kind !== "talk" && frame.kind === "pair";
    const plain = () => cardCamera(base, framed, a, b, w, h, floor);
    return {
      key: [talking ? "talk" : "card", frame.kind === "both" ? "pair" : frame.kind, frame.subject, frame.partner].join(":"),
      kind: frame.kind === "both" ? "pair" : frame.kind, frame, size, live: tracked,
      sees: camera => !talking && covers(camera ?? base, { kind: frame.kind, ideal: projectFoot(a, plain(), w, h, floor).pixels, points: heads }, w, h, floor),
      film: from => talking
        ? talkCamera(base, shot, a, b, w, h, floor, shot.subject !== "moth" && !sculpted(shot.subject))
        : tracked ? plain() : findShot(framed, { base, a, b, w, h, floor, from,
          others: state.actors.filter(o => !o.leaving && o.id !== frame.subject && o.id !== frame.partner).map(o => headOf(o.id)).filter(Boolean),
          sight: sightline(gpu.scenery, heads) }),
    };
  }
  const urgent = () => !!state.talk || !!state.meeting ||
    (state.performance?.phase ?? "idle") !== "idle" && !!state.frame?.play;
  function compose(base, now, w, h, floor) {
    if (!state.continuous && director.air?.place !== state.id) director.forget();
    const wanted = wantedShot(base, w, h, floor);
    const shot = wanted ? director.direct(wanted, now, urgent()) : { ...director.air, cut: false };
    if (director.air) director.air.place = state.id;
    const frame = shot.frame;
    framing = frame ? { frame, w, h, floor, subject: frame.subject } : null;
    if (state.talk?.shot?.partner && !shot.wide) axis = talkAxis(base, headOf(state.talk.shot.subject), headOf(state.talk.shot.partner));
    state.airFrame = frame?.kind === "line" ? null : frame;
    state.cut = shot.cut;
    if (shot.cut || state.aired !== shot.key) posed = null;
    state.aired = shot.key;
    if (stage.dataset.airShot !== (shot.kind ?? undefined)) {
      if (shot.kind) stage.dataset.airShot = shot.kind;
      else delete stage.dataset.airShot;
    }
    const due = director.due;
    stage.toggleAttribute("data-shot-queued", due !== null);
    clearTimeout(cueTimer);
    if (due !== null && state.reduced) cueTimer = setTimeout(schedule, Math.max(0, due - now) + 20);
    const camera = shot.camera ?? base;
    camera[4] ??= 1;
    move(shot.key, camera, now, true);
    const push = !state.reduced && ["speaker", "reaction"].includes(shot.kind) && !!state.talk;
    state.movingLens = shot.cut || (push && now - shot.since < 4500);
    return push ? [...camera.slice(0, 4), camera[4] * closeUpPush((now - shot.since) / 1000), ...camera.slice(5)] : camera;
  }
  function setOut(w, h, floor, slots, steps) {
    const figures = bystanders(state, walk, groupClose(w, h, floor));
    walk.plan = { w, h, ...planTrip(walk, state.region, { w, h, floor, slots, figures }, filmable(), walk.visit, steps) };
    stage.dispatchEvent(new CustomEvent("shore-set-out", { detail: { ms: walk.plan.ms } }));
  }
  function frameScene(base, now, w, h, floor) {
    if (walk || voyage || (!state.company && stage.hasAttribute("data-combat"))) {
      framing = null;
      state.cut = false;
      state.airFrame = state.frame;
      director.forget();
      delete stage.dataset.airShot;
      stage.removeAttribute("data-shot-queued");
      base[4] ??= 1;
      return move(walk || null, base, now, !walk || state.reduced || !!walk.step.shot.cut);
    }
    if (landed) move(null, [...base.slice(0, 4), base[4] ?? 1, base[5] ?? 0], now, true);
    landed = false;
    if (state.meeting?.kind !== "fight") return compose(base, now, w, h, floor);
    base[4] ??= 1;
    base = move(null, base, now, true);
    framing = null;
    state.cut = false;
    state.airFrame = state.frame;
    director.forget();
    delete stage.dataset.airShot;
    const homes = new Map(), points = new Map();
    for (const { id, figure, leaving } of state.actors) {
      const pose = placement.get(figure);
      if (leaving || !pose?.point) continue;
      homes.set(id, pose.home ?? pose.point);
      points.set(id, pose.point);
    }
    const places = fightMarks(homes, state.meeting);
    for (const [id, place] of places ?? []) place.body = bodyOf(id);
    return places && fight.film(state.meeting, now, { places, points, w, h, floor, set: gpu.scenery }) || base;
  }
  function sail(now) {
    if (stage.hasAttribute("data-combat")) voyage.skip = true;
    if (voyage.start == null) {
      voyage.start = now;
      if (voyage.kind === "out") prepareAhead(gpu, state.site, state.site.region.describe(input, cardIsCovered, cardIsClosed), settled());
    }
    if (!voyage.skip) document.body.dataset.handAway = "true";
    stage.dataset.shoreVoyage = voyage.kind;
    const film = filmVoyage(voyage, state.id, now);
    if (!film.done) return film;
    const { kind, dock, skip } = voyage;
    endVoyage();
    posed = null;
    if (kind !== "out") return null;
    voyage = { kind: "sea", dock, skip };
    refresh();
  }
  function present() {
    const { width: w, height: h } = canvas;
    if (!gpu._frame(w, h, data[3], +(data[59]>0))) return fail();
    if (!stage.matches('[data-blind], [data-place-covered="true"], [data-sleep]:not([data-sleep="dim"], [data-sleep="lift"])'))
      gpu.ink(w, h, gpu.darkness, data[15] < 0 ? null : models?.castPaint, gpu.grade, gpu.fog);
    return true;
  }
  function draw(now) {
    frame = 0;
    if (!state || document.hidden) return;
    if (!gpu.ready || (!walk && stage.dataset.shore === state.id && stage.hasAttribute("data-rite"))) return;
    const reduced = reducedMotion.matches;
    const elapsed = last ? now - last : 0;
    const rest = pace.rest(now);
    if (!reduced && elapsed && elapsed < Math.max(walk ? 14 : weak ? 64 : 31, cost > 100 ? 2 * cost : 0, 2 * rest))
      return schedule();
    if (gpu.request) {
      try {
        if (gpu.presented && present() && !reduced) {
          last = now;
          schedule();
        }
      } catch (error) {
        console.warn("Could not draw 3D scenery", error);
        fail();
      }
      return;
    }
    const scale = resolution(reduced ? 0 : elapsed, walk);
    if (!reduced) time += Math.min(elapsed, 100) / 1000;
    last = now;
    const t0 = performance.now();
    const { stage: rect, dock: dockTop } = measure(t0);
    const { width, height } = rect;
    if (!width || !height) return;
    const density = shoreDensity(width, height, devicePixelRatio, scale, !weak);
    const w = Math.round(width * density),
      h = Math.round(height * density);
    const { region, style, site } = state;
    const film = voyage && sail(now);
    if (film === undefined) return;
    state.voyage = !!film;
    state.deck = gpu.rooms?.motion?.(time, film?.drift);
    const view = walk || site;
    const dock = document.querySelector(".play-dock");
    const clear = dock && dockTop !== undefined && document.body.dataset.handAway !== "true" && dock.dataset.covered !== "true"
      ? (dockTop - rect.top) / height - 0.03 : director.floor(height) ?? 1;
    const goal = Math.max(0.5, Math.min(shoreFloor(height), clear));
    const steady = director.level(goal, now, height,
      { snap: !!walk || stage.hasAttribute("data-combat"), busy: !!state.frame || urgent() });
    const [level] = raiseFloor(steady, [steady], now, reduced || !walk);
    const slots = { departureSlot: walk?.departureSlot,
      lastSlot: state.actors.reduce((last, actor) => actor.leaving ? last : Math.max(last, actor.slot ?? 0), 0) };
    if (walk && (walk.plan?.w !== width || walk.plan.h !== height)) {
      const footed = walk.footed, frame = { w: width, h: height, floor: goal };
      if (footed?.width !== width || footed.height !== height || footed.goal !== goal) {
        walk.course = tripCourse(walk, region, frame, gpu.scenery,
          bystanders(state, walk, groupClose(width, height, goal)), companionEnds(state, walk, groupClose(width, height, goal)));
        walk.footed = { width, height, goal, steps: tripSteps(walk, region, frame, gpu.scenery) };
      }
      if (!footed && !reduced && !start) return schedule();
      setOut(width, height, goal, slots, walk.footed.steps);
    }
    if (walk && !start) start = now;
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const step = walk && (walk.step = tripAt(walk, walk.plan, reduced ? Infinity : now - start));
    const t = step ? step.blend : 1;
    const path = walk?.course ?? walk?.route ?? region;
    const shot = { leg: view.leg, u: step ? step.u : view.u, ...slots };
    const still = step
      ? step.shot.camera(step.k, path.mark("vale", shot.leg, shot.u, groupClose(width, height, level)), step.s)
      : wideFrame(path.camera(shot, width, height, level), path.mark("vale", shot.leg, shot.u).y, width, height);
    const base = film ? film.camera(still) : still;
    if (!walk && framing?.subject && (framing.w !== width || framing.h !== height)) {
      if (state.company) advanceCompany(state, null, base, level, t, rect, cast, now);
      else advance(state, null, base, level, t, rect, cast);
    }
    const moving = state.movingLens;
    converse(now);
    const viewCamera = frameScene(base, now, width, height, level);
    const mark = path.mark("vale", shot.leg, shot.u);
    const idle = !walk && (!state.meeting || state.meeting.kind === "talk") && (!!film || !!director.air?.wide && !state.inkShot) && !stage.hasAttribute("data-combat");
    const gaze = tilt(idle && state.night && openSky(state.id, stage.dataset.exposure), now, reduced || state.cut || !!(step && step.shot.cut)) * (film?.rest ?? 1);
    const camera = skyCamera(viewCamera, mark, width, height, level, gaze, walk?.departure?.id ?? state.id);
    if (gaze > 0 && gaze < 1) state.movingLens = true;
    if (film) state.movingLens = true;
    if (moving && !state.movingLens) posed = null;
    const talking = state.talk || (state.meeting?.kind === "talk" && state.frame?.kind === "pair");
    const approach = state.performance?.phase === "approach" && !!state.frame?.subject;
    const fighting = state.meeting?.kind === "fight";
    if (fighting || talking || approach) {
      const name = fighting ? "fight" : talking ? "talk" : "approach";
      if (stage.dataset.shoreShot !== name) stage.dataset.shoreShot = name;
    } else if (stage.dataset.shoreShot) {
      delete stage.dataset.shoreShot;
      posed = null;
    }
    const floorMark = projectFoot(mark, camera, width, height, level);
    if (
      walk || state.deck || state.movingLens || state.meeting || state.talk || state.actors.some(a => a.arrival || a.exit) ||
      posed !== state ||
      Math.abs(level - (state.level ?? level)) > 0.001 ||
      width !== state.width ||
      height !== state.height
    ) {
      if (state.company) {
        advanceCompany(state, walk, camera, level, t, rect, cast, now);
        if (state.actors.some(a => a.gone)) {
          for (const a of state.actors) if (a.gone) dropFigure(a.figure);
          state.actors = state.actors.filter(a => !a.gone);
          updateModels();
        }
      } else advance(state, walk, camera, level, t, rect, cast);
      showMeeting(state.company ? state.meeting : null);
      if (!walk && !fighting) {
        faceEachOther(camera[3]);
        const subject = framing?.subject;
        const kind = framing?.frame.kind;
        const line = kind === "line";
        for (const {id, figure} of state.actors) {
          const pose = placement.get(figure);
          if (!pose || pose.walking || pose.offscreen) continue;
          const lead = id === subject;
          const partner = id === framing?.frame.partner;
          if (lead) pose.keyLight = line ? .52 : .87;
          if (partner) pose.keyLight = .42;
          if (lead && !line && !state.talk && !framing.frame.partner && !state.meeting) {
            pose.restTurn = id === state.traveler ? -.045 : -.485;
            pose.anchored = false;
          }
        }
      }
      if (!walk || step.done) {
        const top = floorMark.top;
        stage.style.setProperty("--shore-ground", top.toFixed(2) + "px");
      }
      advanceResidents(state, camera, level, t, rect);
      noticePassersby(state);
      posed = state;
      state.width = width;
      state.height = height;
      state.level = level;
    }
    try {
      const light = stageLight(stage);
      const palette = state.palette = light.outside;
      state.colorAt(palette, light.hour);
      const lamplight = gpu.sampleLights?.(camera, walk ? t : 1, light.hour, time) ?? style.lights;
      const lights = film && state.deck ? carried(state.deck, lamplight) : lamplight;
      const atmosphere = path.link?.form === "mirror" && path.a.id === "pond" ? walk.source : style;
      water.set(atmosphere.water ?? palette.water);
      air.set(atmosphere.air ?? palette.air);
      data[12] = palette.sky;
      data.set(region.pack === "hub" ? [1, 1, 1] : palette.shade, 132);
      if (walk?.route && path.kind !== "mirror") {
        const from = walk.palette ?? palette;
        const fade = t * t * (3 - 2 * t);
        const blend = (source, index) => source.forEach((v, i) => {
          data[index + i] = v + (data[index + i] - v) * fade;
        });
        blend(walk.source.air ?? from.air, 60);
        blend(walk.source.water ?? from.water, 56);
        blend(path.a.region.pack === "hub" ? [1, 1, 1] : from.shade, 132);
        data[12] = from.sky + (palette.sky - from.sky) * fade;
      }
      air[3] = Math.min(.75, air[3] * (1.8 + 1.8 * data[12]));
      if (region.pack !== "hub") warmLowSun(data.subarray(132, 135), palette);
      if (state.low || (region.streamed && (!walk || walk.route?.a.region.streamed))) water[3] = -1;
      models?.step(now, { lights, shadows, water, air });
      const combat = stage.hasAttribute("data-combat");
      castLights(shadows, state, !state.company && combat, crowd);
      data.set(state.tint, 696);
      if (walk?.tint) {
        const from = walk.tint;
        for (let i = 0; i < 3; i++) data[696 + i] += (from[i] - state.tint[i]) * (1 - t);
      }
      writeShoreFocus(data, walk ? state : { ...state, frame: state.airFrame }, combat && !state.company ? canvas.getBoundingClientRect() : rect,
        combat, walk ? t : null, gaze, walk?.pool);
      data[0] = w;
      data[1] = h;
      data[2] = time;
      data[3] = weak || scale < 0.65 ? 1 : 3;
      for (let i = 0; i < 4; i++) data[4 + i] = camera[i];
      data.set(floorMark.projection, 8);
      data[11] = 1;
      data[13] = +state.lamp;
      data[14] = Number(stage.dataset.hour || 0);
      data[15] = +!!region.signal?.(state.id, cardIsClosed);
      if (path.link?.form === "mirror" && !reduced) {
        const depth = path.mark("vale", shot.leg, shot.u).z - path.link.z;
        data[15] = Math.max(-1, Math.min(1, depth / 6)) - 2;
      }
      const lamps = state.night ? lights.map(at => at.with(3, at[3] * 2.2)) : lights;
      writeShoreLights(data, lamps, state);
      data[135] = Number(state.company && !state.staged && state.night);
      data.set(state.astro, 140);
      data[139] = walk ? t : film ? film.plank : 1;
      gpu.presented = state;
      gpu.darkness = input.trailDarkness;
      const weather = stageWeather(stage);
      const here = { id: state.id, hour: light.hour, mist: dayMist[stage.dataset.exposure] ?? 0,
        sky: stage.dataset.exposure !== "underground", tidal: /^greek-/.test(state.id),
        rain: stage.hasAttribute("data-indoors") ? 0 : weather.rain, slant: weather.slant };
      if (walk) walk.leaving ??= gpu.settled ?? here;
      else gpu.settled = here;
      const leaving = walk ? walk.leaving : here;
      stage.toggleAttribute("data-shore-dry", !!walk && t < .5 && here.rain > 0 && !leaving.rain);
      gpu.grade = cityGrade(state.id, leaving.id, t, state.night);
      gpu.fog = fogView({
        ...fogBetween(leaving, here, t), time, camera, projection: floorMark.projection, air: palette.air,
        lights: [shadows.subarray(12, 16), ...lamps], beacons: gpu.beacons?.(walk ? t : 1),
        star: footing(state.traveler), origin: data.subarray(136, 139),
      });
      const blend = !leaving.rain ? Math.max(0, 2 * t - 1) : !here.rain ? Math.min(1, 2 * t) : t;
      gpu.fog.rain = [
        leaving.rain + (here.rain - leaving.rain) * blend,
        leaving.slant + (here.slant - leaving.slant) * blend,
        data[137], Number(data[59] >= 0),
      ];
      if (!present()) return;
      state.camera = camera;
      if (canvas.dataset.terrain !== region.id)
        canvas.dataset.terrain = region.id;
    } catch (error) {
      console.warn("Could not draw 3D scenery", error);
      fail();
      return;
    }
    canvas.hidden = false;
    if (stage.dataset.shore !== state.id) stage.dataset.shore = state.id;
    if (stage.hasAttribute("data-shore-preparing") && models &&
        state.actors.every(({figure}) => !figure.hasAttribute("data-shore-pending")))
      revealOpening();
    if (walk && step.done) {
      state.continuous = true;
      land();
    }
    cost = performance.now() - t0;
    pace.drew(now);
    if (!reduced) schedule();
  }
  function land() {
    releaseResidents();
    if (state.company) state.actors = state.actors.filter(a => !a.leaving);
    walk.finish?.();
    landed = !!walk.step?.shot.vista;
    const changed = changesOnLanding(), keep = keepsScenery();
    if (walk.trail) state.region = state.site.region;
    walk = false;
    if (changed) {
      state.company = isCompany(state.site);
      stage.toggleAttribute("data-shore-company", state.company);
      posed = null;
      state.terrain = settled();
      state.low = belowWaterline(state.terrain);
      if (!keep) prepareLandscape(gpu, state.site, state.local, state.terrain);
    }
    state.departure = null;
    state.residents = residentCast(state, state, input, scenes, cardIsClosed);
    posed = null;
    updateModels();
    stage.removeAttribute("data-shore-walking");
  }
  stage.addEventListener("click", () => {
    if (voyage) voyage.skip = true;
    if (walk && !reducedMotion.matches) hurryTrip(walk, start ? performance.now() - start : 0);
  });
  stage.addEventListener("shore-land", () => {
    if (!walk) return;
    land();
    schedule();
  });
  const arrivals = new Map();
  function visitTo(id) {
    const key = [state.seed, state.traveler, id].join("/"), count = arrivals.get(key) ?? 0;
    arrivals.set(key, count + 1);
    return !state.visited.includes(id) ? 0 : count < 3 ? 1 : 2;
  }
  const homesOf = (actors, at) => actors.map(a => ({ ...a, home: at(a), slot: 0 })).filter(a => a.home);
  const active = () => enabled && !!realmSite(input);
  function refresh() {
    try {
      showScene();
    } catch (error) {
      console.warn("Could not show 3D scenery", error);
      fail();
    }
  }
  function showScene() {
    if (!input) return;
    const { id, painting, depth, world, actors, traveler, night, lamp } = input;
    if (!active()) {
      stop();
      renderDepth(stage, backdrop, depth, painting);
      return;
    }
    const site = realmSite(input);
    const { region } = site;
    renderDepth(stage, backdrop, null, painting);
    if (!gpu) {
      if (!pending && !lost && region.pack === "greek-drama" && !reducedMotion.matches) {
        stage.setAttribute("data-shore-preparing", "");
        opening = setTimeout(revealOpening, 1700);
      }
      load();
      return;
    }
    const selected = getSelected();
    const target = offeredRoute(id, selected, cardIsClosed, () => cardActions(world, selected));
    const canWalk = state?.actors.some(
          actor => actor.id === traveler && (actor.figure.dataset.shoreModel === traveler ||
            !!models?.hasModel(traveler)),
        );
    const outgoing = canWalk && target;
    const localLink = outgoing && sceneLink(id, target);
    if (outgoing) stage.dataset.shoreTarget = target;
    else delete stage.dataset.shoreTarget;
    const preview = outgoing ? previewSign(site, target, localLink) : 0;
    const moved = state && state.id !== id;
    if (!state || moved || state.reduced !== reducedMotion.matches) {
      start = 0;
      walk?.finish?.();
      const journey = moved && canWalk && state.traveler === traveler && world.turn === state.turn + 1 &&
        travelEvent(world, traveler, state.id, id);
      walk = crossing(state, site, journey, reducedMotion.matches || stage.hasAttribute("data-combat"));
      stage.toggleAttribute("data-shore-dry", !!walk && gpu?.settled?.rain === 0);
      if (walk) {
        walk.visit = visitTo(id);
        walk.tint = state.tint;
        walk.pool = state.pool;
      }
      if (walk) walk.origins = new Map(state.actors.map(a => [a.id, placement.get(a.figure)?.point]));
      if (walk?.route) {
        move.shift(walk.route.shift);
        walk.palette = state.palette;
        walk.haze = state.haze;
        walk.paint = state.paint;
      }
    }
    const ship = world.transports?.[id];
    const berthed = ship && { id, sea: ship.phase === "sea", dock: ship.dock };
    const still = reducedMotion.matches || stage.hasAttribute("data-combat");
    if (moved || still) endVoyage();
    const setting = !moved && state && berthed && voyageFor(state, berthed, still);
    if (setting) voyage = setting;
    const staged = !!state?.staged && !moved && !walk;
    const company = isCompany(site) || !!walk?.route || staged;
    if (!walk && (!company || moved || reducedMotion.matches)) releaseResidents();
    stage.toggleAttribute("data-shore-company", company);
    const shown = voyage ? atBerth(input, voyage) : input;
    const style = region.describe(shown, cardIsCovered, cardIsClosed);
    const terrain = realmWindow(shown, site, walk, cardIsCovered, cardIsClosed, weak ? 2 : 4);
    if (!landfall(voyage, terrain)) endVoyage();
    const fighters = new Set((world.standoffs ?? []).filter(s => s.location === id).flatMap(s => Object.keys(s.resolve ?? {})));
    const visible = staged
      ? [...homesOf(actors(), a => state.actors.find(b => b.figure === a.figure)?.home), ...state.actors.filter(a => a.scenery)] : company
      ? companyCast(state, actors(), site, traveler, walk, reducedMotion.matches, world)
      : actors().map(a => ({ ...a, fighting: fighters.has(a.id) }));
    let encounter;
    if (!walk && !reducedMotion.matches && state && state.seed === world.run?.seed && !moved) {
      const partner = conversationTarget(state, world, id, traveler);
      if (company && partner) {
        encounter = meeting(visible, traveler, partner, "talk", performance.now());
        if (!holdsConversation(live))
          releaseMeeting(encounter, performance.now(), 1750);
      }
      else if (state.turn === world.turn || state.meeting?.turn === world.turn ||
          state.meeting?.kind === "fight") encounter = state.meeting;
    }
    if (moved || walk) {
      talks.forget();
      fight.forget();
    }
    const previous = state;
    state = {
      id,
      turn: world.turn,
      astro: input.astro ?? starField(world, traveler),
      seed: world.run?.seed,
      sea: berthed?.sea,
      company, staged,
      meeting: encounter,
      beat: !moved && previous?.beat,
      talk: !moved ? previous?.talk : null,
      ...stageColors(id, night),
      performance: live,
      frame: input.frame, continuous: !!state && !moved,
      line: !walk && !encounter && input.speaker && visible.some(a => a.id === input.speaker)
        ? state?.line?.subject === input.speaker && !moved ? state.line
          : { kind: "line", subject: input.speaker }
        : null,
      region: walk?.trail ?? region,
      site,
      style, local: style, terrain, low: belowWaterline(terrain), departureHaze: walk?.haze, departurePaint: walk?.paint,
      preview,
      actors: visible, departure: walk?.departure,
      traveler,
      visited: world.actors?.[traveler]?.visited ?? [],
      night,
      lamp,
      reduced: reducedMotion.matches,
    };
    state.residents = residentCast(previous, state, input, scenes, cardIsClosed);
    stage.toggleAttribute("data-shore-walking", !!walk);
    gpu.loading = prepareLandscape(gpu, site, style, terrain);
    if (!walk && (!weak || !terrain.neighbors.some(c => c.site.id === outgoing) && terrain.trip?.route.a.id !== outgoing))
      approach(gpu, outgoing, preview);
    if (!region.streamed && !walk?.route) prepareItems(gpu);
    if (!models && !modelLoading) {
      modelLoading = true;
      import("./shore-actors.mjs")
        .then(({ createShoreActors }) => {
          if (!gpu) return;
          models = createShoreActors(
            stage,
            schedule,
            canvas.getContext("webgl2"),
            getSpeechLevel,
          );
          models.setPerformance?.(live);
          gpu.drawCast = mirror => {
            if (!mirror) gpu.rooms?.draw(gpu.presented, stage, data, canvas.width, canvas.height, time);
            models.render(mirror, data, time);
          };
          updateModels();
        })
        .catch(() => {
          modelLoading = false;
          models = null;
          if (enabled && state) fail();
        });
    }
    updateModels();
    if (reducedMotion.matches) return schedule();
    if (!last || moved || !walk) {
      cancelAnimationFrame(frame);
      last = 0;
      draw(performance.now());
    } else schedule();
  }
  let modelLoading = false;
  function stillFight(beat) {
    if (!state?.company || walk || beat.kind !== "attack") return;
    const { actorId, targetId } = beat, current = state.meeting;
    if (current?.kind === "fight" && current.seq === beat.seq) return;
    const cue = meeting(state.actors, actorId, targetId, "fight", performance.now(), Infinity, beat);
    if (cue) state.meeting = Object.assign(cue, { ground: state.region.ground, seq: beat.seq, frozen: true, gap: cue.gap - strikeStep(cue.weapon) });
  }
  stage.addEventListener("shore-stage", ({ detail }) => {
    if (!state || !models || walk || state.company) return;
    const ids = new Set(detail.beats.flatMap(b => [b.actorId, b.targetId, b.coveredId, b.loserId]).filter(Boolean));
    const rooted = [...ids].filter(id => !state.actors.some(a => a.id === id)).flatMap(id => {
      const home = state.region.rooted?.(state.id, id);
      if (!home) return [];
      const figure = sceneryFigure(id);
      placement.set(figure, { point: home, home });
      return [{ id, figure, home, slot: 0, pose: "listen", facing: "right", scenery: true }];
    });
    ids.forEach(id => rooted.some(a => a.id === id) && ids.delete(id));
    if (![...ids].every(id => state.actors.some(a => a.id === id && !a.leaving && a.pose !== "sleep" &&
      a.figure.dataset.shoreModel && placement.get(a.figure)?.point))) return;
    state.actors = [...homesOf(state.actors, a => placement.get(a.figure)?.point), ...rooted];
    state.company = state.staged = true;
    stage.setAttribute("data-shore-company", "");
    posed = null;
    updateModels();
  });
  function unstage() {
    if (!state?.staged) return;
    state.company = state.staged = false;
    state.actors = state.actors.filter(a => !a.scenery);
    stage.removeAttribute("data-shore-company");
    updateModels();
  }
  stage.addEventListener("shore-approach", ({ detail }) => {
    if (!state?.company || walk || reducedMotion.matches) return;
    const { beat, scale } = detail;
    if (!["attack", "threaten", "intercept"].includes(beat.kind)) return;
    const { actorId, targetId } = beat;
    const current = state.meeting;
    const paired = current?.kind === "fight" && current.back === Infinity &&
      [actorId, targetId].every(id => id === current.first || id === current.second);
    if (paired && (beat.kind !== "attack" || current.gap === fightRange(state.actors, beat))) return;
    const cue = meeting(state.actors, actorId, targetId, "fight", performance.now(), 1 / scale, beat);
    if (!cue) return;
    cue.ground = state.region.ground;
    if (current?.kind === "fight" && current.back === Infinity) Object.assign(cue, { regroup: true, duration: regroup * scale });
    state.meeting = cue;
    detail.duration = cue.duration;
    schedule();
  });
  stage.addEventListener("standoff", ({ detail }) => {
    if (state) {
      state.beat = detail?.beat;
      schedule();
    }
    if (detail && reducedMotion.matches) stillFight(detail.beat);
    if (!detail && !stage.hasAttribute("data-combat")) unstage();
    const cue = state?.meeting;
    if (cue?.kind !== "fight") return;
    if (detail?.phase === "telegraph") {
      delete document.body.dataset.handAway;
      cue.start = performance.now() - cue.duration;
      cue.strike = null;
    }
    if (detail) cue.act = { beat: detail.beat, phase: detail.phase, at: performance.now(), scale: detail.blend, timing: detail.timing };
    if (detail?.phase === "strike" && detail.blend)
      cue.strike = { actor: detail.beat.actorId, start: performance.now(),
        scale: detail.blend, timing: detail.timing };
    if (!detail && !stage.hasAttribute("data-combat")) {
      state.meeting = posed = null;
      state.fought = true;
      fight.forget();
    }
    schedule();
  });
  stage.addEventListener("shore-escort", ({ detail }) => {
    if (!gpu?.ready || gpu.request || walk || !state || state.id !== detail.from ||
        reducedMotion.matches || stage.hasAttribute("data-combat") ||
        cardIsClosed(detail.to) || state.traveler !== detail.viewer ||
        ![detail.viewer, detail.companion].every(id => state.actors.some(a =>
          a.id === id && a.figure.dataset.shoreModel === id))) return;
    const link = sceneLink(state.id, detail.to);
    if (!link) return;
    const { tint, pool } = state;
    state = { ...state, id: detail.to, ...stageColors(detail.to, state.night), site: scenes.get(detail.to) };
    start = 0;
    const crossing = { ...link, tint, pool, visit: visitTo(detail.to), companion: detail.companion, from: new Set([detail.companion]), finish: detail.finish };
    walk = crossing;
    delete stage.dataset.shoreTarget;
    stage.setAttribute("data-shore-walking", "");
    schedule();
    detail.cancel = () => {
      if (walk !== crossing) return;
      walk = false;
      posed = null;
      clearRoute(stage);
      stage.removeAttribute("data-shore-walking");
      schedule();
    };
  });
  button.onclick = () => {
    enabled = !enabled;
    failed = false;
    try {
      localStorage.setItem(key, enabled ? "on" : "off");
    } catch {}
    settings();
    renderScene();
  };
  settings();
  const resize = new ResizeObserver(() => { remeasure(); schedule(); });
  addEventListener("resize", remeasure);
  addEventListener("scroll", remeasure, { capture: true, passive: true });
  resize.observe(stage);
  resize.observe(cast);
  reducedMotion.addEventListener("change", refresh);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      cancelAnimationFrame(frame);
      frame = 0;
      last = 0;
    } else schedule();
  });
  return {
    active,
    pickFrame: () => !walk && !voyage && state?.camera && !input.blocked ? state : null,
    owns(id, place) {
      return enabled && realmPlaces.has(place) &&
        !!sceneRig(id, isCompany(scenes.get(place)));
    },
    wide: (id, painting, overlay) => enabled && scenes.get(id)?.region.pack === "greek-drama" &&
      shorePlace({ id, painting, overlay }),
    handoff({ actorId, targetId, itemId, receiveId, turn, verb }, tradePreview) {
      if (!state?.company || walk || reducedMotion.matches) return false;
      const cue = meeting(state.actors, actorId, targetId, verb, performance.now());
      if (!cue) return false;
      const to = state.actors.find(a => a.id === targetId).figure;
      const fromFigure = state.actors.find(a => a.id === actorId).figure;
      const props = [];
      const items = verb === "talk" ? [] : [[to, itemId]];
      if (verb === "trade") items.push([fromFigure, receiveId]);
      for (const [owner, id] of items) {
        const prop = owner.querySelector('.portrait-held-item[data-covered="false"]');
        if (prop?.dataset.item === id) continue;
        const preview = verb === "trade" && tradePreview(id);
        if (!preview) return false;
        props.push([owner, preview]);
      }
      state.meeting = { ...cue, turn, itemId, receiveId, to, fromFigure, props };
      return true;
    },
    setPerformance(perf) {
      const wasTalking = holdsConversation(live);
      live = perf ?? null;
      models?.setPerformance?.(live);
      if (!state) return;
      state.performance = live;
      const cue = state.meeting;
      if (cue?.kind === "talk") {
        if (holdsConversation(perf)) {
          cue.over = false;
          if (performance.now() < cue.back) cue.back = Infinity;
        } else if (wasTalking) {
          cue.over = true;
          releaseMeeting(cue, performance.now(), 900);
        }
      }
      schedule();
    },
    render(next) {
      input = next;
      refresh();
    },
  };
}
