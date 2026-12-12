import { afterEach, expect, it, vi } from "vitest";
import { createHandDock } from "../v2/card-game/hand-dock.mjs";

afterEach(() => vi.unstubAllGlobals());

function mountDock() {
  vi.stubGlobal("ResizeObserver", class {
    constructor(callback) { this.callback = callback; }
    observe(element) { element.resize = this.callback; }
  });
  vi.stubGlobal("requestAnimationFrame", (fn) => fn());
  vi.stubGlobal("document", { activeElement: null });
  vi.stubGlobal("innerWidth", 1100);
  vi.stubGlobal("getComputedStyle", () => ({
    paddingLeft: "20px", paddingRight: "20px", scrollPaddingLeft: "20px",
    getPropertyValue: () => "20px",
  }));
  const style = () => ({
    setProperty(name, value) { this[name] = value; },
    getPropertyValue(name) { return this[name]; },
  });
  const root = { style: style() };
  const frame = () => ({
    offsetWidth: 160, offsetHeight: 240, offsetLeft: 520,
    style: style(), dataset: {}, querySelector: () => null,
  });
  const card = { dataset: { card: "lamp" }, matches: () => true, closest: frame };
  const action = { focus: vi.fn() };
  const hand = {
    children: [frame(), frame()], dataset: {}, offsetLeft: 0,
    clientWidth: 560, scrollWidth: 960, scrollLeft: 0,
    querySelector: (selector) => selector.includes('[data-card="lamp"]') ? card : null,
    addEventListener(name, listener) { this[name] = listener; },
    contains: (element) => element === card, scrollTo: vi.fn(),
  };
  const actions = {
    contains: (element) => element === action,
    firstElementChild: { disabled: true }, querySelector: () => action,
    addEventListener(name, listener) { this[name] = listener; },
  };
  const dock = createHandDock({
    hand, actions, root, dock: {}, wideLayout: { matches: true }, hasSelection: () => true,
    restoreHandFocus: () => { document.activeElement = card; },
  });
  return { dock, hand, actions, root, card, action, frame };
}

it("reserves no room for tucked requests in the resting hand", () => {
  const { dock, root, hand } = mountDock();
  dock.updateHandEdges();
  const width = root.style["--resting-hand-fit"];
  hand.children[1].querySelector = selector => selector.includes("quest-fold") ? { offsetWidth: 80 } : null;
  dock.updateHandEdges();
  expect(root.style["--resting-hand-fit"]).toBe(width);
});

it("keeps crowded hands scrollable with room for each name", () => {
  const { dock, root, hand, frame } = mountDock();
  dock.updateHandEdges();
  expect(root.style["--resting-fan-overlap"]).toBeUndefined();
  hand.children.push(...Array.from({ length: 16 }, frame));
  dock.updateHandEdges();
  expect(root.style["--resting-hand-fit"]).toBe("560px");
  expect(root.style["--resting-fan-overlap"]).toBe("64px");
});

it("overlaps the left neighbour of a small quest and keeps its owner anchored", () => {
  const { dock, hand, frame } = mountDock();
  const request = frame();
  request.dataset.want = "item";
  request.offsetHeight = 120;
  request.offsetWidth = 80;
  hand.children.splice(1, 0, request);
  hand.children.push(frame());
  dock.fanHand();
  expect(hand.children[0].style["--next-frame-overlap"]).toBe("var(--quest-overlap)");
  expect(request.style["--frame-overlap"]).toBe("var(--quest-overlap)");
  expect(hand.children[2].style["--frame-overlap"]).toBe("0px");
  expect(hand.children[3].style["--frame-overlap"]).toBeUndefined();
  hand.children[0].querySelector = selector => selector.includes("fate-card") ? {} : null;
  dock.fanHand();
  expect(request.style["--frame-overlap"]).toBe("0px");
});

it("keeps a selected card visible after resizing while the caption has focus", () => {
  const { hand, card, action } = mountDock();
  hand.focusin({ target: card });
  document.activeElement = action;
  hand.resize();
  expect(hand.scrollTo).toHaveBeenCalledWith({ left: 140, behavior: "instant" });
  expect(document.activeElement).toBe(action);
});

it("allows native Tab when an action cannot take focus and reveals the card on return", () => {
  const { hand, actions, card, action } = mountDock();
  const tab = { key: "Tab", target: card, preventDefault: vi.fn() };
  document.activeElement = card;
  hand.keydown(tab);
  expect(tab.preventDefault).not.toHaveBeenCalled();
  action.focus.mockImplementation(() => { document.activeElement = action; });
  hand.keydown(tab);
  expect(tab.preventDefault).toHaveBeenCalledOnce();
  actions.keydown({ ...tab, shiftKey: true, target: action });
  expect(document.activeElement).toBe(card);
  expect(hand.scrollTo).toHaveBeenCalledWith({ left: 140, behavior: "instant" });
});

it("shows a partial quest when the full pair cannot fit, keeping the owner on screen", () => {
  const { dock, hand, frame } = mountDock();
  hand.clientWidth = 320;
  const nextFrame = { ...frame(), offsetLeft: 750 };
  dock.revealHandCard("lamp", { nextFrame, instant: true });
  expect(hand.scrollTo).toHaveBeenCalledWith({ left: 500, behavior: "instant" });
});

it("keeps a tappable slice of the quest on the left when the hand scrolls back", () => {
  const { dock, hand, frame } = mountDock();
  hand.clientWidth = 320;
  hand.scrollLeft = 580;
  dock.revealHandCard("lamp", { nextFrame: { ...frame(), offsetLeft: 360 }, instant: true });
  expect(hand.scrollTo).toHaveBeenCalledWith({ left: 428, behavior: "instant" });
});
