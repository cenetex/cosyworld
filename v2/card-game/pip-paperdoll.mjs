import { imageUrl } from "./images.mjs";
import { moodOf } from "./mood.mjs";

const poses = {
  happy: {
    delay: 150,
    hands: [
      [54.67, 51.61, 0],
      [55.28, 48.48, -2],
    ],
  },
  sad: {
    delay: 220,
    hands: [
      [56.41, 56.99, 4],
      [58.33, 61.5, 10],
    ],
  },
  strike: {
    hands: [
      [55.26, 40.1, -15],
      [59.53, 53.82, -10],
    ],
  },
  hit: {
    hands: [
      [85.61, 44.1, 24],
      [55.35, 47.74, 8],
    ],
  },
  brace: {
    hands: [
      [53.31, 42.93, 8],
      [46.19, 42.58, -7],
    ],
  },
  sleep: { delay: 300 },
};

function frameFile(pose, key) {
  return `assets/pip-paperdoll/${pose}-${key}.webp`;
}

export const pipFrameAssets = Object.keys(poses).flatMap((pose) => [
  frameFile(pose, 1),
  frameFile(pose, 2),
]);

const states = new WeakMap();
const art = new Map();

function loadFrame(pose, key) {
  const url = imageUrl(frameFile(pose, key));
  if (!art.has(url)) {
    const image = new Image();
    const asset = { url, ready: false };
    image.src = url;
    asset.loaded = image.decode().then(
      () => (asset.ready = true),
      () => false,
    );
    art.set(url, asset);
  }
  return art.get(url);
}

function stateFor(figure) {
  if (!states.has(figure)) states.set(figure, {});
  return states.get(figure);
}

function hideFrame(figure, state) {
  state.image?.remove();
  delete figure.dataset.pipFrame;
  figure.style.removeProperty("--pip-hand-x");
  figure.style.removeProperty("--pip-hand-y");
  figure.style.removeProperty("--pip-hand-angle");
}

function paint(figure, state) {
  const request = state.combat === undefined ? state.stage : state.combat;
  if (!request) return hideFrame(figure, state);
  const asset = loadFrame(request.pose, request.key);
  const draw = () => {
    if ((state.combat === undefined ? state.stage : state.combat) !== request)
      return;
    const body = figure.querySelector(".portrait-body");
    if (!body || !figure.isConnected) return;
    if (!state.image) {
      state.image = figure.ownerDocument.createElement("img");
      state.image.className = "pip-keyframe";
      state.image.alt = "";
      state.image.draggable = false;
    }
    if (state.image.getAttribute("src") !== asset.url)
      state.image.src = asset.url;
    state.image.dataset.flip = String(figure.dataset.facing === "right");
    if (!state.image.isConnected) body.append(state.image);
    const hands = poses[request.pose].hands;
    if (hands) {
      const [x, y, angle] = hands[request.key - 1];
      figure.style.setProperty("--pip-hand-x", `${x}%`);
      figure.style.setProperty("--pip-hand-y", `${y}%`);
      figure.style.setProperty("--pip-hand-angle", `${angle}deg`);
    }
    figure.dataset.pipFrame = `${request.pose}-${request.key}`;
  };
  if (asset.ready) draw();
  else {
    hideFrame(figure, state);
    void asset.loaded.then((ready) => {
      if (ready) draw();
    });
  }
}

export function pipStagePose(world, actor) {
  if (actor.id !== "moth") return null;
  if (
    actor.pose === "sleep" &&
    world.actors.moth?.sleeping &&
    actor.cutout === "./assets/sleep/moth-sleeping.webp"
  )
    return "sleep";
  return actor.cutout === "./assets/moth.png" ? moodOf(world, actor.id) : null;
}

export function renderPipStagePose(figure, pose, animate) {
  if (figure.dataset.avatar !== "moth") return;
  const state = stateFor(figure);
  if (state.stageTarget === pose && (animate || state.stage?.key !== 1))
    return paint(figure, state);
  clearTimeout(state.timer);
  const final = pose ? { pose, key: 2 } : undefined;
  const recovery =
    !pose && state.stage?.key === 2 && state.combat === undefined;
  const transition = animate && (pose || (recovery && state.stage.pose));
  state.stageTarget = pose;
  state.stage = transition ? { pose: transition, key: 1 } : final;
  paint(figure, state);
  if (!transition) return;
  const first = state.stage;
  if (final) loadFrame(pose, 2);
  void loadFrame(transition, 1).loaded.then((ready) => {
    if (state.stage !== first) return;
    state.timer = setTimeout(
      () => {
        state.stage = final;
        paint(figure, state);
      },
      ready ? (pose ? poses[pose].delay : 140) : 0,
    );
  });
}

export function preloadPipCombat() {
  return Promise.all(
    ["strike", "hit", "brace"].flatMap((pose) => [
      loadFrame(pose, 1).loaded,
      loadFrame(pose, 2).loaded,
    ]),
  );
}

export function renderPipCombatFrame(figure, pose, key) {
  if (figure?.dataset.avatar !== "moth") return;
  const state = stateFor(figure);
  const source = figure.querySelector(".portrait-body > img")?.dataset.source;
  const ordinary =
    /^(?:\.\/)?assets\/(?:moth\.png|combat\/moth-(?:attack|hit|guard)\.webp)$/u.test(
      source || "",
    );
  state.combat = pose && ordinary ? { pose, key } : null;
  paint(figure, state);
}

export function clearPipCombatFrame(figure) {
  const state = states.get(figure);
  if (state?.combat === undefined) return;
  state.combat = undefined;
  paint(figure, state);
}
