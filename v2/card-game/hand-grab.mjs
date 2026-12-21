import { fixedGhost, releaseGhost } from "./card-ghost.mjs";
export const LOCK = 8;
export const SPRING = 260;
export const DAMPING = 24;
export const MAX_LEAN = 15;
export const LEAN_PER_SPEED = 0.02;
export const SETTLE_MS = 260;
export const SETTLE_EASING = "cubic-bezier(.34,1.56,.64,1)";
export const LIFT_SCALE = 1.06;
export const PLAY_LIFT = 1.15;
export const FLICK_SPEED = 0.7;
export const FLICK_TRAVEL = 40;
export const FLICK_MS = 90;
export const LEAVE_MS = 180;
export const SHAKE_MS = 160;
const HELD_SHADOW = "0 22px 44px #000a, 0 6px 14px #0007";
const ARMED_SHADOW = "0 26px 52px #000a, 0 0 22px 4px #ffd98a88";

export function flicked(samples, startY) {
  const [t1, y1] = samples.at(-1);
  const [t0, y0] = samples.find(([t]) => t1 - t <= FLICK_MS) ?? samples[0];
  const speed = t1 > t0 ? (y1 - y0) / (t1 - t0) : 0;
  return speed <= -FLICK_SPEED && startY - y1 >= FLICK_TRAVEL;
}
export function lockDirection(dx, dy, lock = LOCK) {
  if (Math.hypot(dx, dy) < lock) return null;
  if (-dy >= Math.abs(dx)) return "grab";
  return Math.abs(dx) > Math.abs(dy) ? "scroll" : "down";
}
export function springStep(body, target, seconds) {
  const dt = Math.min(seconds, 1 / 30);
  for (const axis of ["x", "y"]) {
    const pull = SPRING * (target[axis] - body[axis]) - DAMPING * body[`v${axis}`];
    body[`v${axis}`] += pull * dt;
    body[axis] += body[`v${axis}`] * dt;
  }
  return body;
}
export const leanFor = (speed) =>
  Math.max(-MAX_LEAN, Math.min(MAX_LEAN, speed * LEAN_PER_SPEED));

const grabbable = (hand, target) => {
  const card = target?.closest?.(".card[data-card]");
  if (!card || !hand.contains(card) || card.disabled) return null;
  if (hand.getAttribute?.("aria-busy") === "true") return null;
  return card;
};

export function grabCards(hand, {
  reducedMotion,
  view = globalThis,
  lift = fixedGhost,
  drop = releaseGhost,
  onGrab = () => {},
  onLetGo = () => {},
  onPlay = () => false,
  onPin = () => null,
  onUnpin = () => {},
  ceiling = () => null,
} = {}) {
  let press = null,
    held = null,
    swallowClick = false,
    unpinned = null;
  const owns = (pointerId) => Boolean(held && held.pointerId === pointerId);

  function place() {
    const { ghost, body, lean } = held;
    ghost.style.translate = `${body.x}px ${body.y}px`;
    ghost.style.rotate = `${lean}deg`;
  }
  function follow(now) {
    if (!held) return;
    const seconds = held.last === null ? 1 / 60 : (now - held.last) / 1000;
    held.last = now;
    const before = held.body.x;
    springStep(held.body, held.target, seconds);
    const speed = seconds > 0 ? (held.body.x - before) / seconds : 0;
    held.lean += (leanFor(speed) - held.lean) * Math.min(1, seconds * 12);
    place();
    held.frame = view.requestAnimationFrame(follow);
  }
  function grab(e) {
    const { card, x, y, time } = press;
    press = null;
    const ghost = lift(card);
    ghost.dataset.grab = "held";
    const frame = card.closest(".card-frame");
    if (frame) frame.dataset.grabbed = "true";
    hand.setPointerCapture?.(e.pointerId);
    view.getSelection?.()?.removeAllRanges();
    held = {
      pointerId: e.pointerId,
      card,
      id: card.dataset.card,
      ghost,
      start: { x, y },
      body: { x: 0, y: 0, vx: 0, vy: 0 },
      target: { x: 0, y: 0 },
      lean: 0,
      last: null,
      frame: 0,
    };
    Object.assign(ghost.style, {
      scale: String(LIFT_SCALE),
      zIndex: "900",
      boxShadow: HELD_SHADOW,
    });
    const top = hand.getBoundingClientRect?.().top,
      height = parseFloat(ghost.style.height) || 0;
    held.center = (parseFloat(ghost.style.top) || 0) + height / 2;
    const roof = ceiling();
    held.handTop = Number.isFinite(top) ? top : -Infinity;
    held.line = Number.isFinite(top)
      ? Math.max(64, Math.min(top - height * PLAY_LIFT, Number.isFinite(roof) ? roof - 8 : Infinity))
      : -Infinity;
    held.samples = [[time, y]];
    held.zone = "held";
    held.touch = e.pointerType === "touch";
    const page = view.document?.body;
    if (page) {
      page.dataset.cardGrab = "held";
      page.style?.setProperty?.("--card-play-line", `${held.line}px`);
      page.style?.setProperty?.("--card-hand-top", `${held.handTop}px`);
    }
    onGrab(card);
    move(e);
    if (!reducedMotion?.matches) held.frame = view.requestAnimationFrame(follow);
  }
  function move(e) {
    held.target = { x: e.clientX - held.start.x, y: (e.clientY ?? 0) - held.start.y };
    held.samples.push([e.timeStamp ?? 0, e.clientY ?? 0]);
    if (held.samples.length > 12) held.samples.shift();
    const middle = held.center + held.target.y;
    const zone = middle < held.line ? "armed" : middle < held.handTop ? "pin" : "held";
    if (zone !== held.zone) {
      held.zone = zone;
      held.ghost.dataset.grab = zone;
      held.ghost.style.boxShadow = zone === "armed" ? ARMED_SHADOW : HELD_SHADOW;
      if (view.document?.body) view.document.body.dataset.cardGrab = zone;
      if (zone !== "held" && held.touch) view.navigator?.vibrate?.(8);
    }
    if (reducedMotion?.matches) {
      Object.assign(held.body, held.target);
      place();
    }
  }
  function letGo(release = false) {
    const { ghost, card, id, frame, zone, samples, start, touch } = held;
    const pin = release && zone === "pin";
    const play = release && !pin && (zone === "armed" || flicked(samples, start.y));
    held = null;
    view.cancelAnimationFrame(frame);
    if (view.document?.body) delete view.document.body.dataset.cardGrab;
    swallowClick = true;
    view.setTimeout(() => (swallowClick = false), 0);
    const clear = () => {
      drop(ghost);
      for (const slot of hand.querySelectorAll?.('.card-frame[data-grabbed="true"]') ?? [])
        delete slot.dataset.grabbed;
      onLetGo(card);
    };
    const name = view.CSS?.escape?.(id) ?? id;
    const homeCard = () => (card.isConnected ? card : hand.querySelector?.(`.card[data-card="${name}"]`));
    const still = reducedMotion?.matches || !ghost.animate;
    const goHome = (refused) => {
      const home = homeCard();
      if (refused && !reducedMotion?.matches) home?.animate?.(
        { translate: ["0 0", "-4px 0", "4px 0", "-4px 0", "4px 0", "0 0"] },
        { duration: SHAKE_MS },
      );
      if (still) return clear();
      ghost.dataset.grab = "settling";
      const from = { translate: ghost.style.translate, rotate: ghost.style.rotate, scale: ghost.style.scale };
      let to = { translate: "0px 0px", rotate: "0deg", scale: "1" };
      if (!home) to = { ...from, opacity: 0 };
      else if (home !== card) {
        const box = home.getBoundingClientRect();
        to.translate = `${box.left - parseFloat(ghost.style.left)}px ${box.top - parseFloat(ghost.style.top)}px`;
      }
      Object.assign(ghost.style, to);
      const settle = ghost.animate([from, to], { duration: SETTLE_MS, easing: SETTLE_EASING });
      settle.finished.then(clear, clear);
    };
    const leave = () => {
      if (touch) view.navigator?.vibrate?.(15);
      if (still) return clear();
      ghost.dataset.grab = "played";
      const from = { translate: ghost.style.translate, opacity: 1 };
      const [x, y] = ghost.style.translate.split(" ").map(parseFloat);
      const to = { translate: `${x || 0}px ${(y || 0) - 48}px`, opacity: 0 };
      Object.assign(ghost.style, to);
      const away = ghost.animate([from, to], { duration: LEAVE_MS, easing: "ease-out" });
      away.finished.then(clear, clear);
    };
    const tuck = (spot) => {
      if (still) return clear();
      ghost.dataset.grab = "pinned";
      const box = spot.getBoundingClientRect(),
        width = parseFloat(ghost.style.width) || 1,
        height = parseFloat(ghost.style.height) || 1,
        size = Math.max(0.2, Math.min(1, box.height / height));
      const from = { translate: ghost.style.translate, rotate: ghost.style.rotate, scale: ghost.style.scale, opacity: 1 };
      const to = {
        translate: `${box.left + box.width / 2 - parseFloat(ghost.style.left) - width / 2}px ${box.top + box.height / 2 - parseFloat(ghost.style.top) - height / 2}px`,
        rotate: "0deg",
        scale: String(size),
        opacity: 0,
      };
      Object.assign(ghost.style, to);
      const away = ghost.animate([from, to], { duration: SETTLE_MS, easing: "cubic-bezier(.22,.61,.36,1)" });
      away.finished.then(clear, clear);
    };
    if (pin) return view.setTimeout(() => {
      const spot = onPin(card);
      return spot ? tuck(spot) : goHome(false);
    }, 0);
    if (!play) return goHome(false);
    view.setTimeout(() => (onPlay(card) ? leave() : goHome(true)), 0);
  }

  hand.addEventListener("pointerdown", (e) => {
    press = null;
    if (held || (e.pointerType === "mouse" && e.button !== 0)) return;
    const card = grabbable(hand, e.target);
    if (card) press = { id: e.pointerId, card, x: e.clientX, y: e.clientY ?? 0, time: e.timeStamp ?? 0 };
  });
  hand.addEventListener("pointermove", (e) => {
    if (owns(e.pointerId)) return move(e);
    if (!press || e.pointerId !== press.id) return;
    if (e.pointerType !== "touch" && !(e.buttons & 1)) {
      press = null;
      return;
    }
    const way = lockDirection(e.clientX - press.x, (e.clientY ?? 0) - press.y);
    if (way === "grab") grab(e);
    else if (way === "down" && press.card.dataset.selected === "true") {
      unpinned = press.id;
      onUnpin(press.card);
      press = null;
    } else if (way) press = null;
  });
  const end = (e) => {
    if (press?.id === e.pointerId) press = null;
    if (unpinned === e.pointerId) {
      unpinned = null;
      swallowClick = true;
      view.setTimeout(() => (swallowClick = false), 0);
    }
    if (!owns(e.pointerId)) return;
    const release = e.type === "pointerup";
    if (release) held.samples.push([e.timeStamp ?? 0, e.clientY ?? held.samples.at(-1)[1]]);
    letGo(release);
  };
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"])
    hand.addEventListener(type, end);
  view.addEventListener?.(
    "keydown",
    (e) => {
      if (e.key !== "Escape" || !held) return;
      e.stopPropagation();
      e.preventDefault();
      letGo();
    },
    true,
  );
  view.addEventListener?.(
    "click",
    (e) => {
      if (!swallowClick) return;
      swallowClick = false;
      e.stopPropagation();
      e.preventDefault();
    },
    true,
  );
  return { holding: () => Boolean(held), owns };
}
