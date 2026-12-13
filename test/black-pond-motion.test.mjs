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
