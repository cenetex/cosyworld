import { imageUrl } from "./images.mjs";
import { moodOf } from "./mood.mjs";

const lampPalms = [[16.4, 36.5, 0], [16.5, 32.5, 0]];
const poses = {
  happy: {
    delay: 150,
    blend: 120,
    hands: [
      [54.67, 51.61, 0],
      [55.28, 48.48, -2],
    ],
  },
  sad: {
    delay: 220,
    blend: 156,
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
  sleep: { delay: 300, blend: 168 },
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

function finishBlend(figure, state) {
  const blend = state.blend;
  if (!blend) return;
  state.blend = undefined;
  blend.outgoing.remove();
  for (const animation of blend.animations) animation.cancel();
  delete figure.dataset.pipBlending;
}

function hideFrame(figure, state) {
  finishBlend(figure, state);
  state.image?.remove();
  state.shown = undefined;
  delete figure.dataset.pipFrame;
  figure.style.removeProperty("--pip-hand-x");
  figure.style.removeProperty("--pip-hand-y");
  figure.style.removeProperty("--pip-hand-angle");
}

function createKeyframe(figure) {
  const image = figure.ownerDocument.createElement("img");
  image.className = "pip-keyframe";
  image.alt = "";
  image.draggable = false;
  return image;
}

function gripStyle([x, y, angle], mirrored) {
  return {
    left: `${mirrored ? 100 - x : x}%`,
    top: `${y}%`,
    transform: `rotate(${mirrored ? -angle : angle}deg)`,
  };
}

function blendFrames(figure, state, outgoing, hands, request, mirrored) {
  const options = {
    duration: request.duration,
    easing: "ease-in-out",
    fill: "both",
  };
  figure.dataset.pipBlending = "true";
  const animations = [
    outgoing.animate([{ opacity: 1 }, { opacity: 0 }], options),
    state.image.animate([{ opacity: 0 }, { opacity: 1 }], options),
  ];
  const held = figure.querySelector(".portrait-held-item");
  if (held && hands && !figure.querySelector(".greek-model")) {
    animations.push(
      held.animate(
        [
          gripStyle(hands[2 - request.key], mirrored),
          gripStyle(hands[request.key - 1], mirrored),
        ],
        options,
      ),
    );
  }
  const blend = { outgoing, animations };
  state.blend = blend;
  void Promise.allSettled(
    animations.map((animation) => animation.finished),
  ).then(() => {
    if (state.blend === blend) finishBlend(figure, state);
  });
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
    const shown = state.shown;
    const mirrored = figure.dataset.facing === "right";
    const flip = String(mirrored);
    const hands = request.pose === "happy" && figure.querySelector('.portrait-held-item[data-item="lamp"]')
      ? lampPalms : poses[request.pose].hands;
    if (shown?.pose === request.pose && shown.key === request.key && shown.hands === hands) {
      if (request.duration === 0 || state.image.dataset.flip !== flip)
        finishBlend(figure, state);
      state.image.dataset.flip = flip;
      return;
    }
    finishBlend(figure, state);
    const outgoing =
      request.duration > 0 &&
      shown?.pose === request.pose &&
      state.image?.isConnected &&
      state.image.dataset.flip === flip
        ? state.image
        : null;
    if (outgoing || !state.image) state.image = createKeyframe(figure);
    state.image.src = asset.url;
    state.image.dataset.flip = flip;
    if (!state.image.isConnected) body.append(state.image);
    if (hands) {
      const [x, y, angle] = hands[request.key - 1];
      figure.style.setProperty("--pip-hand-x", `${x}%`);
      figure.style.setProperty("--pip-hand-y", `${y}%`);
      figure.style.setProperty("--pip-hand-angle", `${angle}deg`);
    }
    state.shown = { ...request, hands };
    figure.dataset.pipFrame = `${request.pose}-${request.key}`;
    if (outgoing)
      blendFrames(figure, state, outgoing, hands, request, mirrored);
  };
  if (asset.ready) draw();
  else {
    if (state.shown?.pose !== request.pose) hideFrame(figure, state);
    void asset.loaded.then((ready) => {
      if (ready) draw();
      else if (
        (state.combat === undefined ? state.stage : state.combat) === request
      )
        hideFrame(figure, state);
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
  if (state.stageTarget === pose && (animate || state.stage?.key !== 1)) {
    if (!animate && state.stage?.duration)
      state.stage = { ...state.stage, duration: 0 };
    return paint(figure, state);
  }
  clearTimeout(state.timer);
  const duration = animate && pose ? poses[pose].blend : 0;
  const final = pose ? { pose, key: 2, duration } : undefined;
  const recovery =
    !pose && state.stage?.key === 2 && state.combat === undefined;
  const transition = animate && (pose || (recovery && state.stage.pose));
  state.stageTarget = pose;
  const recovering = transition && !pose;
  state.stage = transition
    ? { pose: transition, key: 1, duration: recovering ? 104 : 0 }
    : final;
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
      ready ? (pose ? poses[pose].delay - duration : 140) : 0,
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

export function renderPipCombatFrame(figure, pose, key, duration) {
  if (figure?.dataset.avatar !== "moth") return;
  const state = stateFor(figure);
  const source = figure.querySelector(".portrait-body > img")?.dataset.source;
  const ordinary =
    /^(?:\.\/)?assets\/(?:moth\.png|combat\/moth-(?:attack|hit|guard)\.webp)$/u.test(
      source || "",
    );
  state.combat = pose && ordinary ? { pose, key, duration } : null;
  paint(figure, state);
}

export function clearPipCombatFrame(figure) {
  const state = states.get(figure);
  if (state?.combat === undefined) return;
  state.combat = undefined;
  paint(figure, state);
}
