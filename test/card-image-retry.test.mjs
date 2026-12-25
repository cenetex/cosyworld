import { describe, expect, it, vi } from "vitest";
import {
  createImageRetry,
  hasBrokenImage,
  isBrokenImage,
  sameImageSource,
  stripRetryParam,
  withRetryParam,
} from "../v2/card-game/image-retry.mjs";
import { keepFrames, morphFrame, sameFace } from "../v2/card-game/card-keep.mjs";

class FakeImg extends EventTarget {
  nodeName = "IMG";
  tagName = "IMG";
  nodeType = 1;
  childNodes = [];
  isConnected = true;
  complete = false;
  naturalWidth = 0;
  naturalHeight = 0;
  constructor(src) {
    super();
    this._src = src;
  }
  get src() { return this._src; }
  set src(v) { this._src = v; }
  get attributes() { return this._src ? [{ name: "src", value: this._src }] : []; }
  getAttribute(name) { return name === "src" ? this._src : null; }
  hasAttribute(name) { return name === "src" && Boolean(this._src); }
  setAttribute(name, value) { if (name === "src") this._src = value; }
  removeAttribute(name) { if (name === "src") this._src = null; }
}

describe("image retry URL and state helpers", () => {
  it("appends, compares, and strips retry parameters while keeping version hashes", () => {
    const base = "https://lonelyforest.com/card-game/assets/a.webp?v=abc123";
    const first = withRetryParam(base, 1);
    expect(first).toBe(`${base}&_r=1`);
    expect(withRetryParam(first, 2)).toBe(`${base}&_r=2`);
    expect(stripRetryParam(first)).toBe(base);
    expect(sameImageSource(first, base)).toBe(true);
    expect(sameImageSource("./assets/a.webp?v=1&_r=2", "./assets/a.webp?v=1")).toBe(true);
    expect(stripRetryParam("data:image/png;base64,AAA")).toBe("data:image/png;base64,AAA");
  });

  it("detects broken images without flagging loading, cleared, or loaded images", () => {
    const img = new FakeImg("/card-game/a.webp");
    expect(isBrokenImage(img)).toBe(false);
    img.complete = true;
    expect(isBrokenImage(img)).toBe(true);
    expect(hasBrokenImage(img)).toBe(true);
    img.removeAttribute("src");
    expect(isBrokenImage(img)).toBe(false);
    img.setAttribute("src", "/card-game/a.webp");
    img.naturalWidth = 100;
    expect(isBrokenImage(img)).toBe(false);
  });
});

describe("createImageRetry", () => {
  it("retries broken connected images with backoff, heals on online, and stops on load", () => {
    vi.useFakeTimers();
    try {
      const imgs = [];
      const doc = Object.assign(new EventTarget(), {
        visibilityState: "visible",
        querySelectorAll: () => imgs,
      });
      const win = Object.assign(new EventTarget(), {
        location: { origin: "https://lonelyforest.com" },
      });
      const retry = createImageRetry({
        doc,
        win,
        setTimer: setTimeout,
        clearTimer: clearTimeout,
        delays: [100, 200],
      });
      retry.install();
      const url = "https://lonelyforest.com/card-game/assets/informer.webp?v=h1";
      const img = new FakeImg(url);
      img.complete = true;
      imgs.push(img);
      const fire = (type) => {
        const ev = new Event(type);
        Object.defineProperty(ev, "target", { value: img });
        doc.dispatchEvent(ev);
      };
      fire("error");
      vi.advanceTimersByTime(100);
      expect(img.src).toBe(`${url}&_r=1`);
      fire("error");
      vi.advanceTimersByTime(200);
      expect(img.src).toBe(`${url}&_r=2`);
      fire("error");
      vi.advanceTimersByTime(1000);
      expect(img.src).toBe(`${url}&_r=2`);
      win.dispatchEvent(new Event("online"));
      expect(img.src).toBe(`${url}&_r=3`);
      img.naturalWidth = 512;
      fire("load");
      win.dispatchEvent(new Event("online"));
      expect(img.src).toBe(`${url}&_r=3`);
      retry.uninstall();
    } finally {
      vi.useRealTimers();
    }
  });

  it("ignores detached probes and cross-origin URLs", () => {
    const retry = createImageRetry({
      doc: new EventTarget(),
      win: { location: { origin: "https://lonelyforest.com" } },
      delays: [50],
    });
    const detached = new FakeImg("https://lonelyforest.com/card-game/probe.webp");
    detached.isConnected = false;
    detached.complete = true;
    expect(retry.schedule(detached)).toBe(false);
    const foreign = new FakeImg("https://example.org/other.webp");
    foreign.complete = true;
    expect(retry.schedule(foreign)).toBe(false);
  });
});

describe("card-keep broken image recovery", () => {
  it("does not animate the identified face when a traveler loses sight of it", () => {
    const frame = (sight) => ({
      dataset: {},
      querySelector: () => ({ dataset: { card: "informer", sight } }),
    });
    const sighted = frame(undefined), blind = frame("person");
    expect(keepFrames([sighted], [blind])).toEqual({ frames: [blind], faces: [], changed: [] });
    expect(keepFrames([blind], [sighted])).toEqual({ frames: [sighted], faces: [], changed: [] });
  });

  it("forces broken kept images to retry and preserves loaded retried images", () => {
    vi.stubGlobal("Node", { ELEMENT_NODE: 1 });
    try {
      const broken = new FakeImg("/card-game/assets/informer.webp?v=abc");
      broken.complete = true;
      const fresh = new FakeImg("/card-game/assets/informer.webp?v=abc");
      const wrap = (img) => ({
        nodeName: "DIV",
        nodeType: 1,
        dataset: {},
        childNodes: [img],
        attributes: [],
        cloneNode() {
          const copy = new FakeImg(img.src);
          return {
            removeAttribute() {},
            querySelectorAll: () => [copy],
            isEqualNode: (other) => copy.src === other.querySelectorAll("img")[0].src,
          };
        },
        querySelectorAll: (sel) => (sel === "img" ? [img] : []),
        querySelector: () => ({ dataset: { card: "informer" }, nodeName: "BUTTON", childNodes: [img] }),
      });
      const oldFrame = wrap(broken), newFrame = wrap(fresh);
      expect(sameFace(oldFrame, newFrame)).toBe(false);
      expect(keepFrames([oldFrame], [newFrame]).changed).toHaveLength(1);
      morphFrame(oldFrame, newFrame);
      expect(broken.src).toBe("/card-game/assets/informer.webp?v=abc&_r=1");
      broken.naturalWidth = 512;
      expect(sameFace(oldFrame, newFrame)).toBe(true);
      morphFrame(oldFrame, newFrame);
      expect(broken.src).toBe("/card-game/assets/informer.webp?v=abc&_r=1");
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("keeps a card whose live portrait was painted after it was drawn", () => {
    vi.stubGlobal("Node", { ELEMENT_NODE: 1 });
    try {
      const node = (nodeName, attrs = {}, childNodes = [], dataset = {}) => ({
        nodeName, nodeType: 1, dataset, childNodes, style: { getPropertyValue: () => "" },
        get attributes() { return Object.entries(attrs).map(([name, value]) => ({ name, value })); },
        hasAttribute: (name) => name in attrs,
        getAttribute: (name) => attrs[name] ?? null,
        setAttribute: (name, value) => { attrs[name] = value; },
        removeAttribute: (name) => { delete attrs[name]; },
        remove() { this.parent.childNodes.splice(this.parent.childNodes.indexOf(this), 1); },
        querySelectorAll(sel) {
          const all = this.childNodes.flatMap((child) => [child, ...child.querySelectorAll("*")]);
          return sel === "*" ? all : [];
        },
        querySelector() { return this.childNodes[0]; },
        cloneNode() {
          const copy = node(nodeName, { ...attrs }, childNodes.map((child) => child.cloneNode()), dataset);
          for (const child of copy.childNodes) child.parent = copy;
          return copy;
        },
        isEqualNode(other) { return JSON.stringify(this.look()) === JSON.stringify(other.look()); },
        look() { return [nodeName, attrs, childNodes.map((child) => child.look())]; },
      });
      const frame = (label, bust, state = {}) => {
        const art = node("SPAN", bust ? { "data-portrait-ready": "" } : {},
          [node("I"), ...(bust ? [bust] : [])]);
        return node("DIV", {}, [node("BUTTON", { label }, [art], { card: "vale", ...state })]);
      };
      const bust = node("CANVAS", {}, [], { castBust: "vale" });
      const was = frame("here", bust), same = frame("here"), moved = frame("there");
      expect(sameFace(was, same)).toBe(true);
      const { frames, changed } = keepFrames([was], [moved]);
      expect(frames[0]).toBe(was);
      expect(changed).toEqual([[was, moved]]);
      morphFrame(was, moved);
      const [button] = was.childNodes, [art] = button.childNodes;
      expect(button.getAttribute("label")).toBe("there");
      expect(art.childNodes.includes(bust)).toBe(true);
      expect(art.hasAttribute("data-portrait-ready")).toBe(true);
      expect(sameFace(frame("here", node("CANVAS")), same)).toBe(false);
      for (const state of [{ locked: "true" }, { unrevealed: "true" }, { sleeping: "true" }]) {
        const face = node("CANVAS", {}, [], { castBust: "vale" }), shown = frame("here", face);
        const [cover] = shown.childNodes[0].childNodes;
        face.parent = cover;
        morphFrame(shown, frame("covered", null, state));
        expect(cover.childNodes.includes(face)).toBe(false);
        expect(cover.hasAttribute("data-portrait-ready")).toBe(false);
      }
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
