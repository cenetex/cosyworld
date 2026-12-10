import { imageUrl } from "./images.mjs";
import { moodOf } from "./mood.mjs";

const poses = {
  happy: { delay: 150, hands: [[21, 33, 0], [21, 33, 0]] },
  sad: { delay: 220, hands: [[23, 37, 0], [25, 44, 0]] },
  strike: { hands: [[34, 44, 0], [14, 40, 0]] },
  hit: { hands: [[24, 36, 0], [28, 40, 0]] },
  brace: { hands: [[36, 39, 0], [35, 36, 0]] },
  sleep: { delay: 300 },
};

function frameFile(pose, key) {
  return `assets/pip-paperdoll/${pose}-${key}.webp`;
}

export const pipFrameAssets = Object.keys(poses).flatMap((pose) =>
  [frameFile(pose, 1), frameFile(pose, 2)],
);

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
    void asset.loaded.then((ready) => { if (ready) draw(); });
  }
}

export function pipStagePose(world, actor) {
  if (actor.id !== "moth") return null;
  if (actor.pose === "sleep" && world.actors.moth?.sleeping &&
      actor.cutout === "./assets/sleep/moth-sleeping.webp") return "sleep";
  return actor.cutout === "./assets/moth.png" ? moodOf(world, actor.id) : null;
}

export function renderPipStagePose(figure, pose, animate) {
  if (figure.dataset.avatar !== "moth") return;
  const state = stateFor(figure);
  if (state.stage?.pose === pose && (animate || state.stage.key === 2))
    return paint(figure, state);
  clearTimeout(state.timer);
  state.stage = pose ? { pose, key: animate ? 1 : 2 } : undefined;
  paint(figure, state);
  if (!pose || !animate) return;
  const first = state.stage;
  const finish = loadFrame(pose, 2);
  void loadFrame(pose, 1).loaded.then((ready) => {
    if (state.stage !== first) return;
    state.timer = setTimeout(() => {
      state.stage = { pose, key: 2 };
      paint(figure, state);
    }, ready ? poses[pose].delay : 0);
  });
  void finish.loaded;
}

export function preloadPipCombat() {
  return Promise.all(["strike", "hit", "brace"].flatMap((pose) =>
    [loadFrame(pose, 1).loaded, loadFrame(pose, 2).loaded],
  ));
}

export function renderPipCombatFrame(figure, pose, key) {
  if (figure?.dataset.avatar !== "moth") return;
  const state = stateFor(figure);
  const source = figure.querySelector(".portrait-body > img")?.dataset.source;
  const ordinary = /^\.?(?:\/)?assets\/(?:moth\.png|combat\/moth-(?:attack|hit|guard)\.webp)$/u.test(source || "");
  state.combat = pose && ordinary ? { pose, key } : null;
  paint(figure, state);
}

export function clearPipCombatFrame(figure) {
  const state = states.get(figure);
  if (state?.combat === undefined) return;
  state.combat = undefined;
  paint(figure, state);
}
