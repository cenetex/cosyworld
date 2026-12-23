import { afterEach, expect, it, vi } from "vitest";
import { copyCanvases } from "../v2/card-game/card-ghost.mjs";

const portrait = vi.hoisted(() => ({ create: () => {} }));
vi.mock("../v2/card-game/shore-actor-render.mjs", () => ({ createPortrait: (...args) => portrait.create(...args) }));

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

it("paints busts into an offscreen frame on the shared scene context and restores its state", async () => {
  const calls = [], webgl = [];
  const constants = Object.fromEntries(["FRAMEBUFFER", "READ_FRAMEBUFFER", "DRAW_FRAMEBUFFER", "DRAW_FRAMEBUFFER_BINDING",
    "READ_FRAMEBUFFER_BINDING", "VIEWPORT", "SCISSOR_BOX", "TEXTURE_BINDING_2D", "RENDERBUFFER_BINDING", "SCISSOR_TEST",
    "DEPTH_TEST", "BLEND", "CULL_FACE", "STENCIL_TEST", "DEPTH_WRITEMASK", "DEPTH_FUNC", "DEPTH_CLEAR_VALUE",
    "COLOR_WRITEMASK", "ACTIVE_TEXTURE", "COLOR_CLEAR_VALUE", "BLEND_SRC_RGB", "BLEND_DST_RGB", "BLEND_SRC_ALPHA", "BLEND_DST_ALPHA", "TEXTURE0", "LESS", "TEXTURE_2D", "RENDERBUFFER", "RGBA", "UNSIGNED_BYTE"].map((name) => [name, name]));
  const state = {
    DRAW_FRAMEBUFFER_BINDING: "scene", READ_FRAMEBUFFER_BINDING: "scene", VIEWPORT: [0, 0, 900, 600], SCISSOR_BOX: [0, 0, 900, 600],
    DEPTH_WRITEMASK: false, DEPTH_FUNC: "GREATER", DEPTH_CLEAR_VALUE: 0, COLOR_WRITEMASK: [true, true, true, false], ACTIVE_TEXTURE: "TEXTURE0",
    COLOR_CLEAR_VALUE: [.1, .2, .3, .4], BLEND_SRC_RGB: "ONE", BLEND_DST_RGB: "ZERO", BLEND_SRC_ALPHA: "ONE", BLEND_DST_ALPHA: "ONE",
  };
  const base = {
    ...constants, FRAMEBUFFER_COMPLETE: 1, canvas: { addEventListener() {} },
    getParameter: (name) => state[name] ?? null, isEnabled: (flag) => flag === "CULL_FACE", isContextLost: () => false, getError: () => 0,
    isFramebuffer: (frame) => frame === "frame", checkFramebufferStatus: () => 1,
    createFramebuffer: () => "frame", createTexture: () => "color", createRenderbuffer: () => "depth",
  };
  const gl = new Proxy(base, { get: (t, k) => (k in t ? t[k] : (...args) => calls.push([k, ...args])) });
  const context = () => ({
    createRadialGradient: () => ({ addColorStop() {} }), fillRect() {}, drawImage() {},
    createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }), putImageData() {},
  });
  const speaker = { ...node({ entity: "vale", kind: "avatar" }), append: vi.fn() }, figure = node();
  vi.stubGlobal("requestAnimationFrame", (draw) => draw());
  vi.stubGlobal("document", {
    hidden: false,
    getElementById: (id) => (id === "speaker-portrait" ? speaker : null),
    createElement: () => ({ dataset: {}, setAttribute() {}, getContext: (kind) => (kind === "2d" ? context() : webgl.push(kind) && null), addEventListener() {} }),
    addEventListener() {},
  });
  const draw = Object.assign(vi.fn(), { dispose: vi.fn() });
  portrait.create = vi.fn(() => draw);
  const { castPortraits, shareContext, shareModel } = await import("../v2/card-game/cast-portraits.mjs");
  shareContext(gl);
  shareModel(figure, "vale", new ArrayBuffer(2));
  castPortraits([{ actor: { id: "vale", presence: "present" }, figure, state: {} }], false, "greek-harbor");
  await settle();
  const [shared, role, , , frame] = portrait.create.mock.calls[0];
  expect(shared === gl && role).toBe("vale");
  expect(frame).toMatchObject({ framebuffer: "frame", width: 540, height: 810 });
  expect(calls).toContainEqual(["disable", "CULL_FACE"]);
  expect(calls).toContainEqual(["depthFunc", "LESS"]);
  expect(calls).toContainEqual(["depthMask", true]);
  expect(calls).toContainEqual(["clearDepth", 1]);
  expect(calls).toContainEqual(["enable", "CULL_FACE"]);
  expect(calls).toContainEqual(["depthFunc", "GREATER"]);
  for (const unit of [4, 5, 6, 7]) expect(calls).toContainEqual(["bindSampler", unit, null]);
  expect(calls).toContainEqual(["clearColor", .1, .2, .3, .4]);
  expect(calls).toContainEqual(["blendFuncSeparate", "ONE", "ZERO", "ONE", "ONE"]);
  expect(calls).toContainEqual(["readPixels", 0, 0, 540, 810, gl.RGBA, gl.UNSIGNED_BYTE, expect.any(Uint8Array)]);
  expect(calls.filter(([name]) => name === "bindFramebuffer").slice(-2)).toEqual([
    ["bindFramebuffer", "READ_FRAMEBUFFER", "scene"], ["bindFramebuffer", "DRAW_FRAMEBUFFER", "scene"]]);
  expect(calls.filter(([name]) => name === "viewport").at(-1)).toEqual(["viewport", 0, 0, 900, 600]);
  expect(speaker.hasAttribute("data-portrait-ready")).toBe(true);
  expect(draw.dispose).toHaveBeenCalled();
  expect(webgl).toEqual([]);
  shareContext();
  expect(calls).toContainEqual(["deleteFramebuffer", "frame"]);
});

it("repaints a bust when a curse lands or lifts", async () => {
  const speaker = { ...node({ entity: "nell", kind: "avatar" }), append: vi.fn() }, figure = node();
  const context = () => ({
    createRadialGradient: () => ({ addColorStop() {} }), fillRect() {}, drawImage() {},
    createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }), putImageData() {},
  });
  const gl = new Proxy({ canvas: { addEventListener() {} }, FRAMEBUFFER_COMPLETE: 1 }, {
    get: (t, k) => t[k] ?? (k === "isContextLost" ? () => false : k === "getError" ? () => 0
      : k === "checkFramebufferStatus" ? () => 1 : k === "getParameter" ? () => [0, 0, 0, 0] : () => ({})),
  });
  vi.stubGlobal("requestAnimationFrame", (draw) => draw());
  vi.stubGlobal("document", {
    hidden: false,
    getElementById: (id) => (id === "speaker-portrait" ? speaker : null),
    createElement: () => ({ dataset: {}, setAttribute() {}, getContext: (kind) => (kind === "2d" ? context() : null), addEventListener() {} }),
    addEventListener() {},
  });
  const painted = [];
  portrait.create = () => Object.assign(({ fates }) => painted.push(fates), { dispose() {} });
  const { castPortraits, shareContext, shareModel } = await import("../v2/card-game/cast-portraits.mjs");
  shareContext(gl);
  shareModel(figure, "nell", new ArrayBuffer(3));
  const show = async (fates) => {
    castPortraits([{ actor: { id: "nell", presence: "present" }, figure, state: { fates } }], false, "pond");
    await settle();
  };
  const free = {}, mute = { mute: true }, both = { mute: true, blind: true };
  for (const fates of [free, mute, both]) {
    speaker.append.mockClear();
    await show(fates);
    expect(painted.at(-1)).toBe(fates);
    expect(speaker.append).toHaveBeenCalledOnce();
  }
  await show(free);
  expect(speaker.append).toHaveBeenCalledTimes(2);
  expect(painted).toEqual([free, mute, both]);
  shareContext();
});
