import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { valeModel } from "../v2/card-game/black-pond/vale.mjs";

function load(id) {
  const bytes = readFileSync(
    new URL(
      "../v2/card-game/assets/black-pond/" + id + ".glb",
      import.meta.url,
    ),
  );
  const uploads = [];
  const noop = () => {};
  const actor = valeModel(
    {
      createBuffer: () => ({}),
      createVertexArray: () => ({}),
      bindBuffer: noop,
      bufferData: noop,
      bindVertexArray: noop,
      enableVertexAttribArray: noop,
      vertexAttribPointer: noop,
      deleteBuffer: noop,
      deleteVertexArray: noop,
      bufferSubData: (_, offset, data) => uploads.push(data.slice()),
    },
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
  );
  return { actor, uploads };
}

it("skips unchanged face and grip regions during the walk cycle", () => {
  const { actor, uploads } = load("vale");
  for (let frame = 0; frame <= 28; ++frame) actor.pose(frame / 24, "Walk");
  expect(uploads).toHaveLength(4);
  actor.pose(1, "Pond Idle");
  expect(uploads).toHaveLength(6);
  actor.pose(1, "Pond Idle");
  expect(uploads).toHaveLength(6);
  actor.dispose();
});

it("shares clips while allowing independent facial motion and prop contact", () => {
  const a = load("vale"),
    b = load("mara");
  expect(a.actor.clips).toBe(b.actor.clips);
  const lamp = a.actor.pose(0);
  const pose = a.actor.skin.slice();
  expect(
    b.actor.pose(0, "Pond Idle", null, 1, {
      blink: 1,
      gaze: -0.8,
      gesture: 0.6,
      smile: 0.9,
    }),
  ).toEqual(lamp);
  expect(b.actor.skin).not.toEqual(pose);
  expect(a.actor.skin).toEqual(pose);
  expect(b.actor.pose(0)).toEqual(lamp);
  expect(b.actor.skin.slice(0, 21 * 16)).toEqual(pose.slice(0, 21 * 16));
  const released = b.actor.pose(0, "Ground Idle");
  const lift = b.actor.pose(0, "Ground Idle", null, 1, { perform: 1 });
  expect(lift).not.toEqual(released);
  a.actor.dispose();
  b.actor.dispose();
});
