import { fixedGhost, releaseGhost } from "./card-ghost.mjs";
export const LOCK = 8;
export const SPRING = 260;
export const DAMPING = 24;
export const MAX_LEAN = 15;
export const LEAN_PER_SPEED = 0.02;
export const SETTLE_MS = 260;
export const SETTLE_EASING = "cubic-bezier(.34,1.56,.64,1)";
export const LIFT_SCALE = 1.06;
export function lockDirection(dx, dy, lock = LOCK) {
  if (Math.hypot(dx, dy) < lock) return null;
  if (-dy >= Math.abs(dx)) return "grab";
  return Math.abs(dx) > Math.abs(dy) ? "scroll" : "none";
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
} = {}) {
  let press = null,
    held = null,
    swallowClick = false;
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
    const { card, x, y } = press;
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
      boxShadow: "0 22px 44px #000a, 0 6px 14px #0007",
    });
    if (view.document?.body) view.document.body.dataset.cardGrab = "held";
    onGrab(card);
    move(e);
    if (!reducedMotion?.matches) held.frame = view.requestAnimationFrame(follow);
  }
  function move(e) {
    held.target = { x: e.clientX - held.start.x, y: (e.clientY ?? 0) - held.start.y };
    if (reducedMotion?.matches) {
      Object.assign(held.body, held.target);
      place();
    }
  }
  function letGo() {
    const { ghost, card, id, frame } = held;
    held = null;
    view.cancelAnimationFrame(frame);
    if (view.document?.body) delete view.document.body.dataset.cardGrab;
    swallowClick = true;
    view.setTimeout(() => (swallowClick = false), 0);
    const name = view.CSS?.escape?.(id) ?? id;
    const home = card.isConnected ? card : hand.querySelector?.(`.card[data-card="${name}"]`);
    const back = () => {
      drop(ghost);
      for (const slot of hand.querySelectorAll?.('.card-frame[data-grabbed="true"]') ?? [])
        delete slot.dataset.grabbed;
      onLetGo(card);
    };
    if (reducedMotion?.matches || !ghost.animate) return back();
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
    settle.finished.then(back, back);
  }

  hand.addEventListener("pointerdown", (e) => {
    press = null;
    if (held || (e.pointerType === "mouse" && e.button !== 0)) return;
    const card = grabbable(hand, e.target);
    if (card) press = { id: e.pointerId, card, x: e.clientX, y: e.clientY ?? 0 };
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
    else if (way) press = null;
  });
  const end = (e) => {
    if (press?.id === e.pointerId) press = null;
    if (owns(e.pointerId)) letGo();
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
