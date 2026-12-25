import { afterEach, expect, it, vi } from "vitest";
import { glState, link, prelink } from "../v2/card-game/render/tracing.mjs";
import { pen } from "../v2/card-game/render/surface-ink.mjs";

afterEach(() => vi.unstubAllGlobals());

it("follows state as it is set and asks WebGL only once for it", () => {
  class Context {}
  vi.stubGlobal("WebGL2RenderingContext", Context);
  const gl = new Context();
  for (const name of ["useProgram", "bindFramebuffer", "deleteFramebuffer", "viewport", "colorMask",
    "depthMask", "depthFunc", "clearDepth", "pixelStorei", "enable", "disable", "deleteTexture"])
    gl[name] = () => {};
  Object.assign(gl, {
    CURRENT_PROGRAM: "program", FRAMEBUFFER_BINDING: "framebuffer", VIEWPORT: "viewport",
    READ_FRAMEBUFFER: "read", DRAW_FRAMEBUFFER: "draw", BLEND: "blend", canvas: {},
    getParameter: vi.fn(() => "before"), isEnabled: vi.fn(() => false),
  });
  const state = glState(gl);
  expect([state.get("program"), state.get("program"), state.enabled("blend")]).toEqual(["before", "before", false]);
  gl.useProgram("scene");
  gl.bindFramebuffer("draw", "surface");
  gl.bindFramebuffer("read", "other");
  gl.viewport(0, 0, 4, 5);
  gl.enable("blend");
  expect([state.get("program"), state.get("framebuffer"), state.get("viewport"), state.enabled("blend")])
    .toEqual(["scene", "surface", [0, 0, 4, 5], true]);
  gl.deleteFramebuffer("surface");
  expect(state.get("framebuffer")).toBe(null);
  const paint = {};
  expect(state.live(paint)).toBe(true);
  gl.deleteTexture(paint);
  expect(state.live(paint)).toBe(false);
  expect(gl.getParameter.mock.calls.filter(([key]) => key === "program")).toHaveLength(1);
  expect(gl.isEnabled).toHaveBeenCalledTimes(1);
  expect(glState(gl)).toBe(state);
});

it("skips only a repeated empty bind on the same unit", () => {
  class Context {}
  vi.stubGlobal("WebGL2RenderingContext", Context);
  const gl = new Context(), bound = vi.fn();
  for (const name of ["useProgram", "bindFramebuffer", "deleteFramebuffer", "viewport", "colorMask", "depthMask",
    "depthFunc", "clearDepth", "pixelStorei", "enable", "disable", "deleteTexture", "activeTexture", "bindSampler"])
    gl[name] = () => {};
  let lose;
  Object.assign(gl, { getParameter: () => 0, bindTexture: bound,
    canvas: { addEventListener: (_, call) => { lose = call; } } });
  glState(gl);
  const paint = {};
  gl.bindTexture(1, null);
  gl.bindTexture(1, null);
  expect(bound).toHaveBeenCalledTimes(1);
  gl.activeTexture(3);
  gl.bindTexture(1, null);
  gl.bindTexture(1, paint);
  gl.bindTexture(1, paint);
  gl.bindTexture(1, null);
  expect(bound).toHaveBeenCalledTimes(5);
  lose();
  gl.bindTexture(1, null);
  expect(bound).toHaveBeenCalledTimes(6);
});

const recorder = (own = {}) => {
  let made = 0;
  const calls = [], canvas = { width: 40, height: 60, addEventListener() {} };
  return new Proxy({ canvas, calls, ...own }, { get: (t, k) => {
    if (k in t) return t[k];
    if (/^[A-Z0-9_]+$/.test(k)) return k;
    return (...args) => {
      calls.push([k, ...args]);
      if (k === "getProgramParameter" || k === "getExtension") return true;
      return /^create/.test(k) ? { id: ++made } : k === "getParameter" ? 0 : undefined;
    };
  } });
};
const count = (gl, name) => gl.calls.filter(([k]) => k === name).length;

it("uses a program that was started early once and reads its status late", () => {
  const gl = recorder();
  prelink(gl, ["v", "a"], ["v", "b"]);
  prelink(gl, ["v", "a"]);
  expect([count(gl, "linkProgram"), count(gl, "getProgramParameter")]).toEqual([2, 0]);
  const first = link(gl, "v", "a");
  expect([count(gl, "linkProgram"), count(gl, "getProgramParameter")]).toEqual([2, 1]);
  expect(link(gl, "v", "a")).not.toBe(first);
  expect(count(gl, "linkProgram")).toBe(3);
});

<<<<<<< HEAD
it("binds the stroke poses for a portrait after the scene has cleared their unit", () => {
=======
it.each([
  ["a portrait", { frame: { width: 40, height: 60 } }],
  ["a scene", { perspective: true, headPixels: 80 }],
])("binds the stroke poses for %s after the scene has cleared their unit", (_, view) => {
>>>>>>> claude/scene-ink
  const gl = recorder();
  const path = { id: "brow", kind: "face", points: [0, 1, 2], width: 2, color: "#102030" };
  const ink = pen(gl)([{ material: 0, vao: {}, count: 3, paths: [path] }]);
  const poses = gl.calls.filter(([k, , texture]) => k === "bindTexture" && texture).at(-1)[2];
  gl.calls.length = 0;
<<<<<<< HEAD
  ink.draw({ frame: { width: 40, height: 60 }, weight: 1, glow: 0, pencil: false }, 50, 60);
=======
  ink.draw({ ...view, weight: 1, glow: 0, pencil: false }, 50, 60);
>>>>>>> claude/scene-ink
  const drawn = gl.calls.findIndex(([k]) => k === "drawElements");
  const units = gl.calls.map(([k, ...args]) => k === "bindTexture" ? args[1] : undefined);
  expect(units.slice(0, drawn).filter(t => t !== undefined)).toEqual([poses]);
  expect(units.slice(drawn).filter(t => t !== undefined)).toEqual([null]);
});
