import { expect, it, vi } from "vitest";
import { inkSize, stageInk } from "../v2/card-game/stage-ink.mjs";

vi.mock("../v2/card-game/black-pond/ink/tracing.mjs", () => ({ link: () => ({}) }));

function device() {
  const gl = {
    TEXTURE0: 0, TEXTURE4: 4, TEXTURE_2D: "2d", CULL_FACE: "cull", STENCIL_TEST: "stencil",
    getUniformLocation: (_, name) => name,
    createTexture: vi.fn(() => ({})),
    createFramebuffer: vi.fn(() => ({})),
    checkFramebufferStatus: vi.fn(() => "complete"),
    FRAMEBUFFER_COMPLETE: "complete",
    FRAMEBUFFER: "frame",
    DRAW_FRAMEBUFFER: "draw",
    READ_FRAMEBUFFER: "read",
  };
  for (const name of [
    "bindVertexArray", "disable", "activeTexture", "bindSampler", "uniform1i",
    "bindTexture", "texParameteri", "useProgram", "bindFramebuffer", "texImage2D",
    "framebufferTexture2D", "blitFramebuffer", "viewport", "uniform1f", "enable",
    "blendFuncSeparate", "drawArrays", "deleteTexture", "deleteFramebuffer", "deleteProgram", "colorMask",
  ]) gl[name] = vi.fn();
  return gl;
}

it("bounds the tracing buffer and preserves portrait and landscape framing", () => {
  expect(inkSize(320, 260, true)).toEqual([320, 260]);
  for (const [x, y] of [[1920, 1080], [1024, 2080], [1080, 1080]]) {
    for (const weak of [true, false]) {
      const [w, h] = inkSize(x, y, weak);
      expect(w * h).toBeLessThanOrEqual(weak ? 160000 : 760000);
      expect(w / h).toBeCloseTo(x / y, 2);
    }
  }
});

it("samples each fresh frame before drawing, reuses the surface and reallocates on resize", () => {
  const gl = device();
  const draw = stageInk(gl, false);
  draw(720, 480);
  draw(720, 480);
  draw(480, 720);
  expect(gl.createTexture).toHaveBeenCalledTimes(1);
  expect(gl.texImage2D).toHaveBeenCalledTimes(2);
  expect(gl.drawArrays).toHaveBeenCalledTimes(3);
  expect(gl.blitFramebuffer).toHaveBeenCalledTimes(3);
  expect(gl.viewport).toHaveBeenLastCalledWith(0, 0, 480, 720);
  expect(gl.colorMask).toHaveBeenCalledWith(true, true, true, true);
  for (const flag of ["cull", "stencil"]) expect(gl.disable).toHaveBeenCalledWith(flag);
  for (const [i, paint] of gl.drawArrays.mock.invocationCallOrder.entries()) {
    const copy = gl.blitFramebuffer.mock.invocationCallOrder[i];
    expect(copy).toBeLessThan(paint);
    const bound = gl.bindFramebuffer.mock.invocationCallOrder.findIndex(t => t > copy);
    expect(gl.bindFramebuffer.mock.invocationCallOrder[bound]).toBeLessThan(paint);
    expect(gl.bindFramebuffer.mock.calls[bound]).toEqual(["frame", null]);
  }
  draw.dispose();
  draw.dispose();
  expect(gl.deleteTexture).toHaveBeenCalledTimes(1);
  draw(480, 720);
  expect(gl.createTexture).toHaveBeenCalledTimes(2);
  expect(gl.texImage2D).toHaveBeenCalledTimes(3);
});

it("borrows the current cast mask and releases it for unmasked frames", () => {
  const gl = device();
  const draw = stageInk(gl, true);
  const cast = { mask: true };
  draw(480, 720, 0, cast);
  expect(gl.uniform1i).toHaveBeenCalledWith("masked", 1);
  expect(gl.uniform1i).toHaveBeenCalledWith("scene", 4);
  expect(gl.bindTexture).toHaveBeenCalledWith("2d", cast);
  expect(gl.activeTexture).toHaveBeenLastCalledWith(0);
  draw(480, 720);
  expect(gl.uniform1i).toHaveBeenCalledWith("masked", 0);
  expect(gl.uniform1i).toHaveBeenLastCalledWith("scene", 0);
  draw.dispose();
  expect(gl.deleteTexture).not.toHaveBeenCalledWith(cast);
  expect(gl.createTexture).toHaveBeenCalledTimes(1);
});

it("skips dark and empty scenes without allocating and dims with the trail", () => {
  const gl = device();
  const draw = stageInk(gl, true);
  draw(960, 640, 1);
  draw(0, 0, 0);
  expect(gl.createFramebuffer).not.toHaveBeenCalled();
  draw(960, 640);
  draw(960, 640, .75);
  draw(960, 640, 1);
  expect(gl.drawArrays).toHaveBeenCalledTimes(2);
  const [bright, dim] = gl.uniform1f.mock.calls.map(([, value]) => value);
  expect(dim).toBeCloseTo(bright / 4);
});

it("leaves the scene available when the extra framebuffer cannot be allocated", () => {
  const gl = device();
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  try {
    gl.checkFramebufferStatus.mockReturnValue("incomplete");
    const draw = stageInk(gl, false);
    draw(320, 480);
    draw(320, 480);
    expect(gl.bindFramebuffer).toHaveBeenLastCalledWith("frame", null);
    expect(gl.deleteFramebuffer).toHaveBeenCalledTimes(1);
    expect(gl.drawArrays).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledTimes(1);
  } finally {
    warn.mockRestore();
  }
});
