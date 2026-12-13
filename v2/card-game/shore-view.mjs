import {
  advance,
  cameraBeat,
  castLights,
  clearRoute,
  frameCamera,
  progress,
  projectFoot,
  footfall,
  shoreFloor,
  shoreCamera,
  travelMs,
} from "./shore-route.mjs";
import { weakDevice } from "./depth-parallax.mjs";
import { renderDepth } from "./depth-parallax-view.mjs";
import { imageUrl } from "./images.mjs";
import { cardActions } from "./cards.mjs";

const paintings = {
  pond: "./assets/pond.png",
  station: "./assets/station.png",
  "behind-station": "./assets/shared/places/behind-station.webp",
};
const ship = "./assets/greek-drama/pond-ship-overlay.png";
const key = "cosyworld.shore3d";

export function shorePlace({ id, painting, blocked, overlay }) {
  return (
    !blocked &&
    (!overlay || (id === "pond" && overlay === ship)) &&
    Object.hasOwn(paintings, id) &&
    paintings[id] === painting
  );
}

const stops = { pond: 0, station: 1, "behind-station": 2 };
export { shoreCamera };

function initialChoice() {
  const mode = new URLSearchParams(location.search).get("shore");
  if (mode === "3d" || mode === "painted") return mode === "3d";
  try {
    return localStorage.getItem(key) === "on";
  } catch {
    return false;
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
}) {
  const button = document.getElementById("shore-toggle");
  const status = document.getElementById("shore-status");
  const canvas = document.getElementById("shore-canvas");
  const weak = weakDevice({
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
    time = 0,
    start = 0,
    walk = false;
  const shadows = new Float32Array(40);
  let posed;
  let scale = weak ? 0.62 : 1,
    slow = 0;

  function settings() {
    button.setAttribute("aria-pressed", String(enabled));
    button.textContent = "3D shore: " + (enabled ? "on" : "off");
    status.textContent = failed
      ? "The painted view is active. Turn 3D on again to retry."
      : "Explore Black Pond and the Station in 3D. Other places keep their paintings.";
  }
  function stop() {
    cancelAnimationFrame(frame);
    frame = 0;
    last = 0;
    clearRoute(stage);
    walk = false;
    state = posed = null;
    canvas.hidden = true;
    delete stage.dataset.shore;
    stage.style.removeProperty("--shore-ground");
    delete canvas.dataset.painted;
    delete stage.dataset.shoreWalking;
    delete stage.dataset.shoreTarget;
    models?.update(null);
  }
  function fail() {
    failed = true;
    enabled = false;
    settings();
    stop();
    if (input) renderDepth(stage, backdrop, input.depth, input.painting);
  }
  canvas.addEventListener("webglcontextlost", (event) => {
    event.preventDefault();
    lost = true;
    models?.dispose();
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
        gpu.castLights = shadows;
        gpu.pictures = new Map();
        pending = false;
        if (enabled) refresh();
      })
      .catch(() => {
        pending = false;
        fail();
      });
  }
  async function prepareLandscape(device, slot, { painting, overlay }) {
    if (device.pictures.has(slot)) return;
    device.pictures.set(slot, false);
    try {
      const layers = await Promise.all(
        [painting, overlay].filter(Boolean).map(async (url) => {
          const img = new Image();
          img.src = imageUrl(url);
          await img.decode();
          return img;
        }),
      );
      if (device !== gpu) return;
      const [base, ship] = layers;
      const w = base.naturalWidth,
        h = base.naturalHeight;
      let surface = base;
      if (ship) {
        surface = new OffscreenCanvas(w, h);
        const brush = surface.getContext("2d");
        brush.drawImage(base, 0, 0, w, h);
        brush.drawImage(ship, 0, 0, w, h);
      }
      device.landscape = surface;
      if (!device._paint(slot, w, h)) throw Error("Cannot bind the landscape");
      device.pictures.set(slot, true);
      schedule();
    } catch {
      device.pictures.delete(slot);
      if (device === gpu && slot === state?.picture) {
        if (overlay) fail();
        else schedule();
      }
    } finally {
      device.landscape = null;
    }
  }
  function updateModels() {
    if (!state || !models) return;
    models.update({
      actors: state.actors.map((actor) => ({
        ...actor,
        walking: false,
        preview: actor.id === state.traveler ? state.preview : 0,
        selected: getSelected().includes(actor.id),
      })),
      place: state.id,
      night: state.night,
      reduced: reducedMotion.matches,
    });
  }
  function schedule() {
    if (!frame && state && !document.hidden)
      frame = requestAnimationFrame(draw);
  }
  function draw(now) {
    frame = 0;
    if (!state || document.hidden) return;
    if (canvas.hidden && gpu.pictures.get(state.picture) === false) return;
    const reduced = reducedMotion.matches;
    const elapsed = last ? now - last : 0;
    if (!reduced && elapsed && elapsed < (walk ? 14 : weak ? 64 : 31))
      return schedule();
    if (!reduced && elapsed > 0)
      slow = elapsed > (weak ? 110 : 65) ? slow + 1 : Math.max(0, slow - 1);
    if (slow >= 8 && scale > 0.5) {
      scale = Math.max(0.5, scale * 0.8);
      slow = 0;
    }
    if (!reduced) time += Math.min(elapsed, 100) / 1000;
    last = now;
    const rect = stage.getBoundingClientRect();
    const { width, height } = rect;
    if (!width || !height) return;
    const density =
      scale *
      Math.min(devicePixelRatio, 1.5, Math.sqrt(1250000 / (width * height)));
    const w = Math.round(width * density),
      h = Math.round(height * density);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const t = reduced ? 1 : Math.min(1, Math.max(0, (now - start) / travelMs));
    if (walk) walk.u = progress(t, walk.reverse);
    const view = walk || {
      leg: Number(state.stop === 2),
      u: Number(state.stop > 0),
    };
    const level = shoreFloor(height);
    const shot = { leg: view.leg, u: cameraBeat(view.leg, view.u) };
    const camera = frameCamera(
      shoreCamera(shot.leg + shot.u),
      width,
      height,
      level,
      shot,
    );
    if (
      walk ||
      posed !== state ||
      width !== state.width ||
      height !== state.height
    ) {
      advance(state, walk, camera, level, t, rect, cast);
      if (!walk || t >= 1) {
        const { top } = projectFoot(
          footfall(shot.leg, shot.u),
          camera,
          width,
          height,
          level,
        );
        stage.style.setProperty("--shore-ground", top.toFixed(2) + "px");
      }
      posed = state;
      state.width = width;
      state.height = height;
    }
    try {
      const visible = models?.step(now, {
        station: state.station,
        back: state.back,
        shadows,
      });
      const passes = visible ? (view.leg === 0 && view.u < 0.85 ? 2 : 1) : 0;
      castLights(shadows, state, stage.hasAttribute("data-combat"));
      const stop = shot.leg + Math.round(shot.u);
      const picture = stop === state.stop ? state.picture : walk.picture;
      const distance = Math.abs(shot.u - Math.round(shot.u));
      const anchor =
        distance > 0 && distance < 0.25
          ? frameCamera(shoreCamera(stop), width, height, level, {
              leg: shot.leg,
              u: stop - shot.leg,
            })
          : camera;
      const result = gpu._frame(
        w,
        h,
        time,
        weak || scale < 0.65 ? 1 : 3,
        ...camera,
        +state.night,
        +state.lamp,
        +state.station,
        state.preview,
        state.mirror,
        +state.back,
        stage.dataset.hour || 0,
        level,
        passes,
        picture,
        distance,
        ...anchor,
      );
      if (!result) return fail();
      if (result > 1) {
        if (canvas.dataset.painted !== String(result - 1))
          canvas.dataset.painted = String(result - 1);
      } else if (canvas.dataset.painted) delete canvas.dataset.painted;
    } catch {
      fail();
      return;
    }
    canvas.hidden = false;
    if (stage.dataset.shore !== state.id) stage.dataset.shore = state.id;
    if (walk && t >= 1) {
      walk = false;
      updateModels();
    }
    stage.toggleAttribute("data-shore-walking", walk);
    if (!reduced) schedule();
  }
  function refresh() {
    if (!input) return;
    const { id, painting, depth, world, actors, traveler, night, lamp } = input;
    if (
      !enabled ||
      !shorePlace(input) ||
      (input.overlay && typeof OffscreenCanvas !== "function")
    ) {
      stop();
      renderDepth(stage, backdrop, depth, painting);
      return;
    }
    renderDepth(stage, backdrop, null, painting);
    if (!gpu) {
      load();
      return;
    }
    const selected = getSelected();
    const action =
      selected.some((k) => Object.hasOwn(stops, k)) &&
      !selected.some(cardIsClosed)
        ? cardActions(world, selected).actions[0]
        : null;
    const target =
      action?.kind === "move"
        ? action.target
        : action?.kind === "accompany"
          ? action.destination
          : null;
    const destination = Object.hasOwn(stops, target) ? target : null;
    if (destination) stage.dataset.shoreTarget = destination;
    else delete stage.dataset.shoreTarget;
    const preview = destination ? Math.sign(stops[destination] - stops[id]) : 0;
    const moved = state && state.id !== id;

    if (!state || moved || state.reduced !== reducedMotion.matches) {
      start = performance.now();
      walk =
        moved &&
        !reducedMotion.matches &&
        Math.abs(stops[state.id] - stops[id]) === 1 &&
        !stage.hasAttribute("data-combat")
          ? {
              leg: Math.min(stops[state.id], stops[id]),
              reverse: stops[state.id] > stops[id],
              picture: state.picture,
              from: new Set(state.actors.map(({ id }) => id)),
            }
          : false;
    }
    state = {
      id,
      stop: stops[id],
      picture: input.overlay ? 4 : stops[id] + 1,
      preview,
      actors: actors(),
      traveler,
      night,
      lamp,
      reduced: reducedMotion.matches,
      station: id !== "pond" || !cardIsCovered("station"),
      back: id === "behind-station" || !cardIsCovered("behind-station"),
      mirror: cardIsCovered("attic")
        ? 0
        : id === "pond" && !cardIsClosed("attic")
          ? 2
          : 1,
    };
    prepareLandscape(gpu, state.picture, input);
    if (!models && !modelLoading) {
      modelLoading = true;
      import("./shore-actors.mjs")
        .then(({ createShoreActors }) => {
          if (!gpu) return;
          models = createShoreActors(
            stage,
            schedule,
            canvas.getContext("webgl2"),
          );
          gpu.drawCast = models.render;
          updateModels();
        })
        .catch(() => {
          models = null;
        });
    }
    updateModels();
    if (reducedMotion.matches || !last || moved || !walk) {
      cancelAnimationFrame(frame);
      last = 0;
      draw(performance.now());
    } else schedule();
  }
  let modelLoading = false;
  button.onclick = () => {
    enabled = !enabled;
    failed = false;
    try {
      localStorage.setItem(key, enabled ? "on" : "off");
    } catch {}
    settings();
    refresh();
  };
  settings();
  const resize = new ResizeObserver(schedule);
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
  return (next) => {
    input = next;
    refresh();
  };
}
