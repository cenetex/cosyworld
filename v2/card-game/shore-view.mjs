import { weakDevice } from "./depth-parallax.mjs";
import { renderDepth } from "./depth-parallax-view.mjs";
import { cardActions } from "./cards.mjs";

const paintings = {
  pond: "./assets/pond.png",
  station: "./assets/station.png",
  "behind-station": "./assets/shared/places/behind-station.webp",
};
const key = "cosyworld.shore3d";

export function shorePlace({ id, painting, blocked, overlay }) {
  return (
    !blocked &&
    !overlay &&
    Object.hasOwn(paintings, id) &&
    paintings[id] === painting
  );
}

const stops = { pond: 0, station: 1, "behind-station": 2 };
const cameras = [
  [0, 2.44, 10.86, -0.025],
  [-2.92, 2.81, 7.2, -0.24],
  [-5.46, 2.21, 2.12, 0.113],
  [-7.26, 2.56, 3.28, -0.14],
  [-10.04, 2.6, 2.04, -0.077],
  [-10.56, 2.18, -0.27, 0.009],
];

export function shoreCamera(position) {
  const f = position <= 1 ? position * 2 : 2 + (position - 1) * 3;
  const index = Math.min(cameras.length - 2, Math.floor(f));
  return cameras[index].map(
    (v, i) => v + (cameras[index + 1][i] - v) * (f - index),
  );
}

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
    gpu,
    models;
  let input,
    state,
    frame,
    last = 0,
    time = 0,
    position = 0,
    start = 0,
    from = 0,
    walk = false;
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
    walk = false;
    state = null;
    canvas.hidden = true;
    delete stage.dataset.shore;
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
    gpu = null;
    fail();
  });

  function load() {
    if (pending) return;
    pending = true;
    import("./shore-gpu.mjs")
      .then(({ default: create }) => create({ canvas }))
      .then((module) => {
        if (module._init() !== 1) throw Error("Cannot start WebGL 2");
        gpu = module;
        pending = false;
        if (enabled) refresh();
      })
      .catch(() => {
        pending = false;
        fail();
      });
  }
  function updateModels() {
    if (!state || !models) return;
    models.update({
      actors: state.actors.map((actor) => ({
        ...actor,
        walking: walk && (actor.id === state.traveler || actor.pose === "walk"),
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
    const { width, height, top } = stage.getBoundingClientRect();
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
    const t = reduced
      ? 1
      : Math.min(1, Math.max(0, (now - start) / (walk ? 1050 : 310)));
    position = from + (state.aim - from) * t * t * (3 - 2 * t);
    const camera = shoreCamera(position);
    const feet = state.actors
      .filter(({ figure }) => figure.getAttribute("aria-hidden") !== "true")
      .map(({ figure }) => figure.getBoundingClientRect().bottom);
    const floor = feet.length
      ? Math.min(...feet)
      : cast.getBoundingClientRect().bottom;
    try {
      gpu._frame(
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
        (floor - top) / height,
      );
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
    if (!enabled || !shorePlace(input)) {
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
    const aim = stops[id] + preview * (id === "pond" ? 0.035 : 0.07);
    const moved = state && state.id !== id;
    if (!state) position = aim;
    if (
      !state ||
      moved ||
      state.aim !== aim ||
      state.reduced !== reducedMotion.matches
    ) {
      from = position;
      start = performance.now();
      walk = Boolean(
        moved &&
          !reducedMotion.matches &&
          Math.abs(stops[state.id] - stops[id]) === 1,
      );
    }
    state = {
      id,
      aim,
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
    if (!models && !modelLoading) {
      modelLoading = true;
      import("./shore-actors.mjs")
        .then(({ createShoreActors }) => {
          models = createShoreActors(stage);
          updateModels();
        })
        .catch(() => {
          models = null;
        });
    }
    updateModels();
    if (reducedMotion.matches || !last || moved) {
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
