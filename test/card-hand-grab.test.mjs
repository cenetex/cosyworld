import { expect, it, vi } from "vitest";
import { dragToScroll } from "../v2/card-game/hand-drag.mjs";
import {
  grabCards,
  leanFor,
  lockDirection,
  MAX_LEAN,
  springStep,
} from "../v2/card-game/hand-grab.mjs";

function mountHand({ reduced = false, plays = null, pins = null, roof = null } = {}) {
  const listeners = {};
  const on = (name, fn) => (listeners[name] ??= []).push(fn);
  const frames = [];
  const view = {
    clicks: [],
    keys: [],
    addEventListener: (name, fn, capture) => {
      if (capture && name === "click") view.clicks.push(fn);
      if (capture && name === "keydown") view.keys.push(fn);
    },
    timers: [],
    setTimeout: (fn) => view.timers.push(fn),
    navigator: { vibrate: vi.fn() },
    requestAnimationFrame: (fn) => frames.push(fn),
    cancelAnimationFrame: vi.fn(),
    getSelection: () => ({ removeAllRanges: vi.fn() }),
    document: { body: { dataset: {} } },
  };
  const frame = { dataset: {} };
  const card = {
    dataset: { card: "lamp" },
    disabled: false,
    isConnected: true,
    closest: (selector) => (selector === ".card-frame" ? frame : card),
  };
  const ghosts = [];
  const lift = vi.fn(() => {
    const ghost = { dataset: {}, style: { left: "100px", top: "560px", height: "200px" } };
    ghosts.push(ghost);
    return ghost;
  });
  const drop = vi.fn();
  const hand = {
    clientWidth: 400,
    scrollWidth: 1200,
    scrollLeft: 300,
    style: { setProperty: vi.fn(), removeProperty: vi.fn() },
    contains: () => true,
    getAttribute: () => null,
    setPointerCapture: vi.fn(),
    querySelectorAll: () => (frame.dataset.grabbed ? [frame] : []),
    getBoundingClientRect: () => ({ top: 560 }),
    addEventListener: on,
  };
  const onPlay = vi.fn(() => plays);
  const onPin = vi.fn(() => pins);
  const onUnpin = vi.fn();
  const grab = grabCards(hand, {
    reducedMotion: { matches: reduced }, view, lift, drop, onPlay, onPin, onUnpin, ceiling: () => roof,
  });
  dragToScroll(hand, { reducedMotion: { matches: true }, view, yieldTo: grab.owns });
  const at = (type, x, y, extra = {}) =>
    (listeners[type] ?? []).forEach((fn) =>
      fn({
        type,
        target: card,
        pointerId: 1,
        pointerType: "mouse",
        button: 0,
        buttons: 1,
        clientX: x,
        clientY: y,
        timeStamp: 0,
        ...extra,
      }),
    );
  const click = () => {
    const event = { stopPropagation: vi.fn(), preventDefault: vi.fn() };
    view.clicks.forEach((fn) => fn(event));
    return event.stopPropagation.mock.calls.length > 0;
  };
  const flush = () => view.timers.splice(0).forEach((fn) => fn());
  return { hand, frame, card, at, click, frames, ghosts, lift, drop, grab, view, onPlay, onPin, onUnpin, flush };
}

it("locks a press to a grab when it goes up and to a scroll when it goes sideways", () => {
  expect(lockDirection(2, -5)).toBe(null);
  expect(lockDirection(3, -10)).toBe("grab");
  expect(lockDirection(-12, -4)).toBe("scroll");
  expect(lockDirection(2, 12)).toBe("down");
});

it("springs toward the pointer and leans with its speed, never past the limit", () => {
  const body = { x: 0, y: 0, vx: 0, vy: 0 };
  for (let i = 0; i < 120; i += 1) springStep(body, { x: 50, y: -200 }, 1 / 60);
  expect(Math.abs(body.x - 50)).toBeLessThan(1);
  expect(Math.abs(body.y + 200)).toBeLessThan(1);
  expect(leanFor(300)).toBeGreaterThan(0);
  expect(leanFor(-99999)).toBe(-MAX_LEAN);
});

it("lifts a card pulled up, leaves its place faint, and does not scroll the hand", () => {
  const { hand, frame, at, ghosts, grab } = mountHand({ reduced: true });
  at("pointerdown", 200, 600);
  at("pointermove", 201, 596);
  expect(ghosts).toHaveLength(0);
  at("pointermove", 202, 580);
  expect(ghosts).toHaveLength(1);
  expect(grab.holding()).toBe(true);
  expect(frame.dataset.grabbed).toBe("true");
  expect(hand.setPointerCapture).toHaveBeenCalledWith(1);
  at("pointermove", 260, 400);
  expect(ghosts[0].style.translate).toBe("60px -200px");
  expect(hand.scrollLeft).toBe(300);
});

it("puts a held card back on release and swallows the click, so nothing plays", () => {
  const { frame, at, click, drop, grab } = mountHand({ reduced: true });
  at("pointerdown", 200, 600);
  at("pointermove", 200, 560);
  at("pointerup", 200, 300);
  expect(grab.holding()).toBe(false);
  expect(drop).toHaveBeenCalledTimes(1);
  expect(frame.dataset.grabbed).toBe(undefined);
  expect(click()).toBe(true);
  expect(click()).toBe(false);
});

it("keeps a sideways drag a scroll and a short press a tap", () => {
  const { hand, at, ghosts } = mountHand();
  at("pointerdown", 200, 600);
  at("pointermove", 150, 598);
  at("pointermove", 100, 560);
  expect(ghosts).toHaveLength(0);
  expect(hand.scrollLeft).toBe(400);
  at("pointerup", 100, 560);
  at("pointerdown", 200, 600);
  at("pointermove", 202, 598);
  at("pointerup", 202, 598);
  expect(ghosts).toHaveLength(0);

});

it("follows on a spring and settles home when let go, unless motion is reduced", () => {
  const { at, frames, ghosts, drop } = mountHand();
  at("pointerdown", 200, 600);
  at("pointermove", 200, 560);
  at("pointermove", 300, 520);
  frames.shift()(16);
  frames.shift()(32);
  const [ghost] = ghosts;
  expect(ghost.style.translate).not.toBe("100px -80px");
  let settled;
  ghost.animate = vi.fn(() => ({ finished: { then: (done) => (settled = done) } }));
  at("pointerup", 300, 520);
  expect(ghost.animate).toHaveBeenCalledTimes(1);
  expect(ghost.style.translate).toBe("0px 0px");
  expect(drop).not.toHaveBeenCalled();
  settled();
  expect(drop).toHaveBeenCalledWith(ghost);
});

it("puts a held card back on Escape and on a cancelled pointer", () => {
  const { at, view, grab, drop } = mountHand({ reduced: true });
  at("pointerdown", 200, 600);
  at("pointermove", 200, 560);
  const key = { key: "Escape", stopPropagation: vi.fn(), preventDefault: vi.fn() };
  view.keys.forEach((fn) => fn(key));
  expect(grab.holding()).toBe(false);
  expect(key.stopPropagation).toHaveBeenCalled();
  at("pointerdown", 200, 600);
  at("pointermove", 200, 560);
  at("pointercancel", 200, 560);
  expect(grab.holding()).toBe(false);
  expect(drop).toHaveBeenCalledTimes(2);
});

it("plays a card let go above the play line, the same as tapping it and its bar", () => {
  const { at, ghosts, onPlay, drop, flush, view, card } = mountHand({ reduced: true, plays: true });
  at("pointerdown", 200, 640);
  at("pointermove", 200, 600);
  expect(ghosts[0].dataset.grab).toBe("held");
  expect(view.document.body.dataset.cardGrab).toBe("held");
  at("pointermove", 200, 300);
  expect(ghosts[0].dataset.grab).toBe("armed");
  expect(view.document.body.dataset.cardGrab).toBe("armed");
  at("pointerup", 200, 300);
  expect(onPlay).not.toHaveBeenCalled();
  flush();
  expect(onPlay).toHaveBeenCalledWith(card);
  expect(drop).toHaveBeenCalledTimes(1);
});

it("plays a quick flick up from low in the hand", () => {
  const { at, onPlay, flush } = mountHand({ reduced: true, plays: true });
  at("pointerdown", 200, 640, { timeStamp: 0 });
  at("pointermove", 200, 620, { timeStamp: 20 });
  at("pointermove", 200, 560, { timeStamp: 60 });
  at("pointerup", 200, 560, { timeStamp: 70 });
  flush();
  expect(onPlay).toHaveBeenCalledTimes(1);
  const slow = mountHand({ reduced: true, plays: true });
  slow.at("pointerdown", 200, 640, { timeStamp: 0 });
  slow.at("pointermove", 200, 620, { timeStamp: 200 });
  slow.at("pointermove", 200, 560, { timeStamp: 900 });
  slow.at("pointerup", 200, 560, { timeStamp: 1000 });
  slow.flush();
  expect(slow.onPlay).not.toHaveBeenCalled();
});

it.each([
  [490, 70, "pin", 1, 0],
  [490, 1200, "pin", 1, 0],
  [560, 1200, "held", 0, 0],
  [300, 1200, "armed", 0, 1],
])("respects the release zone at y=%i after %i ms", (y, timeStamp, zone, pins, plays) => {
  const { at, view, flush, onPlay, onPin } = mountHand({ reduced: true, plays: true });
  at("pointerdown", 200, 640, { pointerType: "touch", timeStamp: 0 });
  at("pointermove", 200, 620, { pointerType: "touch", timeStamp: 20 });
  at("pointermove", 200, y, { pointerType: "touch", timeStamp: 60 });
  expect(view.document.body.dataset.cardGrab).toBe(zone);
  at("pointerup", 200, y, { pointerType: "touch", timeStamp });
  flush();
  expect(onPin).toHaveBeenCalledTimes(pins);
  expect(onPlay).toHaveBeenCalledTimes(plays);
});

it("sends a refused play home with a shake, and never plays a cancelled pointer", () => {
  const { at, card, flush, onPlay } = mountHand({ plays: false });
  card.animate = vi.fn();
  at("pointerdown", 200, 640);
  at("pointermove", 200, 600);
  at("pointermove", 200, 300);
  at("pointercancel", 200, 300);
  flush();
  expect(onPlay).not.toHaveBeenCalled();
  at("pointerdown", 200, 640);
  at("pointermove", 200, 600);
  at("pointermove", 200, 300);
  at("pointerup", 200, 300);
  flush();
  expect(onPlay).toHaveBeenCalledTimes(1);
  expect(card.animate).toHaveBeenCalledTimes(1);
});

it("keeps a card ready when it is let go in the band between the hand and the play line", () => {
  const spot = { getBoundingClientRect: () => ({ left: 300, top: 200, width: 60, height: 80 }) };
  const { at, ghosts, onPin, onPlay, drop, flush, view, card } = mountHand({ pins: spot });
  at("pointerdown", 200, 640);
  at("pointermove", 200, 600);
  at("pointermove", 200, 420);
  expect(ghosts[0].dataset.grab).toBe("pin");
  expect(view.document.body.dataset.cardGrab).toBe("pin");
  let tucked;
  ghosts[0].animate = vi.fn(() => ({ finished: { then: (done) => (tucked = done) } }));
  at("pointerup", 200, 420);
  flush();
  expect(onPin).toHaveBeenCalledWith(card);
  expect(onPlay).not.toHaveBeenCalled();
  expect(ghosts[0].style.opacity).toBe(0);
  tucked();
  expect(drop).toHaveBeenCalledTimes(1);
});

it("moves the play line above the bar when the bar is showing", () => {
  const { at, ghosts } = mountHand({ roof: 250 });
  at("pointerdown", 200, 640);
  at("pointermove", 200, 600);
  at("pointermove", 200, 300);
  expect(ghosts[0].dataset.grab).toBe("pin");
  at("pointermove", 200, 200);
  expect(ghosts[0].dataset.grab).toBe("armed");
});

it("puts a kept card back in the hand when it is pulled down", () => {
  const { at, card, onUnpin, click, ghosts } = mountHand();
  at("pointerdown", 200, 600);
  at("pointermove", 200, 620);
  expect(onUnpin).not.toHaveBeenCalled();
  card.dataset.selected = "true";
  at("pointerdown", 200, 600);
  at("pointermove", 200, 620);
  expect(onUnpin).toHaveBeenCalledWith(card);
  at("pointerup", 200, 620);
  expect(click()).toBe(true);
  expect(ghosts).toHaveLength(0);
});
