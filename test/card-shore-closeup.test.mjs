import { readFileSync } from "node:fs";
import { expect, it, vi } from "vitest";
import { portraitView } from "../v2/card-game/render/face-view.mjs";
import { pen, ribbons } from "../v2/card-game/render/surface-ink.mjs";
import { createPortrait } from "../v2/card-game/shore-actor-render.mjs";
import { advanceCompany } from "../v2/card-game/shore-company.mjs";
import { placement, projectFoot } from "../v2/card-game/shore-route.mjs";
import { writeShoreLights } from "../v2/card-game/shore-view.mjs";

vi.mock("../v2/card-game/depth-parallax-view.mjs", () => ({ renderDepth() {} }));

it("keeps signed depth and finite coordinates across the eye plane", () => {
  for (const depth of [0, -1e-7, 1e-7, 2]) {
    const foot = projectFoot({ x: 1, y: 0, z: -depth }, [0, 1, 0, 0], 800, 600, 1);
    expect(foot.depth).toBeCloseTo(depth, 10);
    expect([...foot.ray, foot.pixels, foot.left, foot.top].every(Number.isFinite)).toBe(true);
    expect(Math.abs(foot.ray[2])).toBeLessThanOrEqual(1e4);
    if (depth) expect(Math.sign(foot.ray[2])).toBe(Math.sign(depth));
  }
});

it("hides company at the near plane and restores it just beyond", () => {
  const figure = { dataset: {}, style: { setProperty() {} } };
  const actor = { id: "vale", figure, leaving: true, origin: { x: 0, y: 0, z: 0 } };
  const state = { site: {}, actors: [actor], traveler: actor.id };
  const rect = { left: 0, top: 0, width: 800, height: 600 };
  for (const depth of [-1, 0, .45, .451]) {
    advanceCompany(state, null, [0, 1, depth, 0], 1, 1, rect, { getBoundingClientRect: () => rect }, 0);
    expect(placement.get(figure)).toMatchObject({ offscreen: depth <= .45, presence: +(depth > .45) });
  }
});

it("fades someone past the edge of a two-person shot and keeps everyone else", () => {
  const rect = { left: 0, top: 0, width: 1000, height: 672 };
  const camera = [0, 1, 4, 0];
  const standing = Object.entries({ vale: -9, noor: -.5, edward: .5, birch: -1 }).map(([id, x]) => ({
    id, figure: { dataset: {}, style: { setProperty() {} } }, home: { x, y: 0, z: 0 },
  }));
  const seen = extra => {
    advanceCompany({ site: {}, actors: standing, traveler: "vale", ...extra }, null, camera, 1, 1, rect,
      { getBoundingClientRect: () => rect }, 0);
    return Object.fromEntries(standing.map(a => [a.id, placement.get(a.figure).presence]));
  };
  const pair = { kind: "pair", subject: "noor", partner: "edward" };
  const whole = { vale: 1, noor: 1, edward: 1, birch: 1 };
  expect(seen({})).toEqual(whole);
  expect(seen({ frame: pair })).toEqual({ ...whole, vale: 0 });
  expect(seen({ talk: { shot: { ...pair, kind: "both" } } })).toEqual({ ...whole, vale: 0 });
  expect(seen({ frame: { ...pair, partner: "vale" } })).toEqual(whole);
  const foot = projectFoot({ x: 0, y: 0, z: 0 }, camera, 1000, 672, 1);
  standing[0].home.x = -(500 / foot.pixels + .02);
  expect(seen({ frame: pair }).vale).toBe(0);
});

it("bounds portrait parallax on both sides of the camera", () => {
  const skin = new Float32Array(128);
  for (let i = 112; i < 128; i += 5) skin[i] = 1;
  const view = z => portraitView(skin, .25, [0, 0, z]);
  expect(view(-2)).toEqual(view(0));
  expect(view(20)).toEqual(view(1.5));
  expect(view(.5)).not.toEqual(view(0));
});

it("limits lights to eight slots and clears stale lights and realm coordinates", () => {
  const data = new Float32Array(140).fill(-1);
  const lights = Array.from({ length: 10 }, (_, i) => [i, 1, 2, 3]);
  writeShoreLights(data, lights, { id: "attic", site: { id: "attic", region: { id: "attic" } } });
  expect([...data.slice(64, 96)]).toEqual(lights.slice(0, 8).flat());
  expect(data[96]).toBe(-1);
  expect(data[136]).not.toBe(0);
  writeShoreLights(data, [], { id: "outside" });
  expect(data.slice(64, 96).every(x => x === 0)).toBe(true);
  expect([...data.slice(135)]).toEqual([-1, 0, 0, 0, -1]);
});

function recordingGL() {
  return new Proxy({ getUniformLocation: (_, name) => name }, {
    get(target, key) {
      if (/^[A-Z]/.test(key)) return key;
      return target[key] ??= vi.fn(() => true);
    },
  });
}

it("culls invalid depths and skips stroke capture for shades and fading actors", async () => {
  const gl = recordingGL();
  const bytes = readFileSync(new URL("../v2/card-game/assets/black-pond/vale.glb", import.meta.url));
  const actor = await createPortrait(gl, "vale", bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length),
    () => {}, { width: 360, height: 540 });
  const figure = { dataset: {} };
  const pose = { point: { x: 0, y: 0, z: 0 }, yaw: 0, presence: 1, projection: [1, 1, .5] };
  placement.set(figure, pose);
  const render = shade => actor({ name: "Ground Idle", turn: 0, time: 0, reduced: true, shade }, figure);
  for (const z of [0, -1, NaN, 1 / .45]) {
    pose.ray = [0, 0, z];
    expect(render(false)).toBeNull();
  }
  pose.ray = [0, 0, 1];
  render(true)[2].strokes();
  pose.presence = .94;
  render(false)[2].strokes();
  expect(gl.beginTransformFeedback).not.toHaveBeenCalled();
  pose.presence = .95;
  render(false)[2].strokes();
  expect(gl.beginTransformFeedback).toHaveBeenCalledOnce();
  actor.dispose();
});

function inkFixture() {
  const gl = recordingGL();
  const path = { id: "lock", kind: "hair", points: [0], width: 1, color: "#ffffff" };
  const ink = pen(gl)([{ material: 0, count: 257, paths: [path] }]);
  return { gl, ink, path };
}

it("drops clipped ink, rejects floating strokes and handles single points", () => {
  const { gl, path } = inkFixture();
  const [vert, frag] = gl.shaderSource.mock.calls.map(([, source]) => source.replace(/\s/g, ""));
  expect(vert).toContain("clipDrop=1000.");
  expect(vert).toMatch(/if\(b\.w<=\.1\).*?return;\}clipDrop=0\./);
  expect(frag).toContain("if(clipDrop>0.)discard;");
  expect(frag).toContain("if(delta<-0.06)discard;");
  expect(ribbons([path]).data.every(Number.isFinite)).toBe(true);
});

it("zeros both pose stores and releases sampler, feedback and unpack state on failure", () => {
  const { gl, ink } = inkFixture();
  const zeros = new Float32Array(2 * 256 * 4);
  expect(gl.bufferData).toHaveBeenCalledWith(gl.TRANSFORM_FEEDBACK_BUFFER, zeros, gl.DYNAMIC_COPY);
  expect(gl.texImage2D.mock.calls[0].at(-1)).toEqual(zeros);
  expect(gl.activeTexture).toHaveBeenLastCalledWith(gl.TEXTURE0);
  gl.drawArrays.mockImplementationOnce(() => { throw Error("draw"); });
  expect(() => ink.capture(1)).toThrow("draw");
  expect(gl.endTransformFeedback).toHaveBeenCalledOnce();
  expect(gl.disable).toHaveBeenCalledWith(gl.RASTERIZER_DISCARD);
  expect(gl.bindBufferBase).toHaveBeenLastCalledWith(gl.TRANSFORM_FEEDBACK_BUFFER, 0, null);
  gl.texSubImage2D.mockImplementationOnce(() => { throw Error("upload"); });
  expect(() => ink.capture(1)).toThrow("upload");
  expect(gl.bindSampler).toHaveBeenCalledWith(7, null);
  expect(gl.bindBuffer).toHaveBeenLastCalledWith(gl.PIXEL_UNPACK_BUFFER, null);
  expect(gl.activeTexture).toHaveBeenLastCalledWith(gl.TEXTURE0);
});

it("skips invalid scales and caps close-up pressure", () => {
  const { gl, ink } = inkFixture();
  const style = { weight: 1, frame: { width: 800, height: 600 } };
  ink.draw(style, -1, 600);
  ink.draw(style, 100, 0);
  expect(gl.drawElements).not.toHaveBeenCalled();
  ink.draw(style, 1e6, 600);
  expect(gl.uniform1f).toHaveBeenCalledWith("pressure", 1.35);
});
