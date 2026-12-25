import { afterEach, expect, it, vi } from "vitest";
import { glState } from "../v2/card-game/render/tracing.mjs";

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
