import { readFileSync } from "node:fs";
import { expect, it, vi } from "vitest";
import { pen } from "../v2/card-game/black-pond/ink/surface-ink.mjs";
import { createPortrait } from "../v2/card-game/shore-actor-render.mjs";

vi.mock("../v2/card-game/depth-parallax-view.mjs", () => ({ renderDepth() {} }));

function mockGL({ floatRT = true } = {}) {
  const state = {
    DRAW_FRAMEBUFFER_BINDING: "scene", VIEWPORT: [0, 0, 800, 600], COLOR_WRITEMASK: [true, false, true, true],
    CURRENT_PROGRAM: "caller", UNPACK_ALIGNMENT: 1,
  };
  const base = {
    getUniformLocation: (_, name) => name,
    getParameter: (key) => state[key] ?? null,
    getExtension: vi.fn(() => (floatRT ? {} : null)),
    checkFramebufferStatus: () => "FRAMEBUFFER_COMPLETE",
    createFramebuffer: vi.fn(() => "capture"),
    isEnabled: (flag) => flag === "BLEND",
  };
  return new Proxy(base, {
    get(target, key) {
      if (/^[A-Z]/.test(key)) return key;
      return target[key] ??= vi.fn(() => true);
    },
  });
}

const inked = (gl) => pen(gl)([{ material: 0, count: 257, paths: [{ id: "lock", kind: "hair", points: [0], width: 1, color: "#ffffff" }] }]);

it("captures poses by drawing into the pose framebuffer and restores state", () => {
  const gl = mockGL(), ink = inked(gl);
  expect(gl.framebufferTexture2D).toHaveBeenCalledWith("FRAMEBUFFER", "COLOR_ATTACHMENT0", "TEXTURE_2D", expect.anything(), 0);
  ink.capture(1);
  expect(gl.texSubImage2D).not.toHaveBeenCalled();
  expect(gl.bindBuffer).not.toHaveBeenCalledWith("PIXEL_UNPACK_BUFFER", expect.anything());
  expect(gl.drawArrays).toHaveBeenLastCalledWith("POINTS", 0, 257);
  expect(gl.bindFramebuffer).toHaveBeenCalledWith("DRAW_FRAMEBUFFER", "capture");
  expect(gl.viewport).toHaveBeenCalledWith(0, 0, 256, 2);
  expect(gl.bindFramebuffer).toHaveBeenLastCalledWith("DRAW_FRAMEBUFFER", "scene");
  expect(gl.viewport).toHaveBeenLastCalledWith(0, 0, 800, 600);
  expect(gl.colorMask).toHaveBeenLastCalledWith(true, false, true, true);
  expect(gl.useProgram).toHaveBeenLastCalledWith("caller");
  expect(gl.enable).toHaveBeenLastCalledWith("BLEND");
  for (const flag of ["SCISSOR_TEST", "DEPTH_TEST", "CULL_FACE"]) expect(gl.disable).toHaveBeenCalledWith(flag);
  ink.dispose();
  expect(gl.deleteFramebuffer).toHaveBeenCalledWith("capture");
});

it("falls back to an aligned unpack upload without float render targets", () => {
  const gl = mockGL({ floatRT: false }), ink = inked(gl);
  ink.capture(1);
  expect(gl.createFramebuffer).not.toHaveBeenCalled();
  expect(gl.texSubImage2D).toHaveBeenCalledOnce();
  expect(gl.pixelStorei.mock.calls).toEqual([["UNPACK_ALIGNMENT", 4], ["UNPACK_ALIGNMENT", 1]]);
  expect(gl.bindBuffer).toHaveBeenLastCalledWith("PIXEL_UNPACK_BUFFER", null);
});

it("rejects card-bust strokes in front of the surface or over empty background", () => {
  const gl = mockGL();
  inked(gl);
  const frag = gl.shaderSource.mock.calls[1][1].replace(/\s/g, "");
  expect(frag).toMatch(/if\(perspective\)\{[^}]*\}if\(delta<-0\.06\)discard;/);
  expect(frag).toContain("if(depth>=1.||cover<=0.)discard;");
});

it("draws the card floor shadow without writing depth", async () => {
  const gl = mockGL();
  const bytes = readFileSync(new URL("../v2/card-game/assets/black-pond/vale.glb", import.meta.url));
  const actor = await createPortrait(gl, "vale", bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length),
    () => {}, { width: 360, height: 540 });
  actor({ name: "Ground Idle", turn: 0, time: 0, reduced: true });
  const order = (fn, ...args) => fn.mock.invocationCallOrder[fn.mock.calls.findIndex((c) => args.every((a, i) => c[i] === a))];
  const shadow = order(gl.drawArrays, "TRIANGLES", 0, 3);
  expect(order(gl.depthMask, false)).toBe(shadow - 1);
  expect(order(gl.depthMask, true)).toBe(shadow + 1);
  const frag = gl.shaderSource.mock.calls.map(([, s]) => s).find((s) => s.includes("floorPoint"));
  expect(frag.replace(/\s/g, "")).toContain("if(pixel.a<.001)discard;return;");
  actor.dispose();
});
