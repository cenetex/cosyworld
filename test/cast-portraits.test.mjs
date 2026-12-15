import { afterEach, expect, it, vi } from "vitest";
import { copyCanvases } from "../v2/card-game/card-ghost.mjs";

vi.mock("../v2/card-game/shore-actor-render.mjs", () => ({ createPortrait: () => {} }));

const node = (dataset = {}) => ({
  attrs: {}, dataset, isConnected: true,
  getAttribute(name) { return this.attrs[name] ?? null; },
  setAttribute(name, value) { this.attrs[name] = value; },
  removeAttribute(name) { delete this.attrs[name]; },
  hasAttribute(name) { return name in this.attrs; },
  querySelector: () => null,
});
const settle = async () => { for (let i = 0; i < 20; i++) await new Promise((done) => setImmediate(done)); };

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("copies painted canvases into card ghosts", () => {
  const drawn = [];
  const src = { width: 32, height: 48 }, blank = { width: 0, height: 0 };
  const dst = { getContext: () => ({ drawImage: (image) => drawn.push(image) }) };
  const tree = (...canvases) => ({ querySelectorAll: () => canvases });
  copyCanvases(tree(src, blank), tree(dst, { getContext: () => { throw Error("blank"); } }));
  expect(dst).toMatchObject({ width: 32, height: 48 });
  expect(drawn).toEqual([src]);
});

it("paints the speaker bust without a hand card and retries a failed render", async () => {
  vi.useFakeTimers({ toFake: ["setTimeout"] });
  const speaker = node({ entity: "vale", kind: "avatar" }), figure = node();
  vi.stubGlobal("requestAnimationFrame", (draw) => draw());
  vi.stubGlobal("document", {
    hidden: false,
    getElementById: (id) => (id === "speaker-portrait" ? speaker : null),
    createElement: () => ({ getContext: () => null, addEventListener() {} }),
    addEventListener() {},
  });
  const { castPortraits, shareModel } = await import("../v2/card-game/cast-portraits.mjs");
  shareModel(figure, "vale", new ArrayBuffer(1));
  castPortraits([{ actor: { id: "vale", presence: "present" }, figure, state: {} }], false, "pond");
  await Promise.resolve();
  expect(speaker.hasAttribute("data-portrait-missing")).toBe(true);
  await settle();
  expect(speaker.hasAttribute("data-portrait-missing")).toBe(false);
  castPortraits([{ actor: { id: "vale", presence: "present" }, figure, state: {} }], false, "pond");
  await Promise.resolve();
  expect(speaker.hasAttribute("data-portrait-missing")).toBe(false);
  vi.spyOn(performance, "now").mockReturnValue(performance.now() + 5000);
  vi.advanceTimersByTime(2000);
  await Promise.resolve();
  expect(speaker.hasAttribute("data-portrait-missing")).toBe(true);
  await settle();
});
