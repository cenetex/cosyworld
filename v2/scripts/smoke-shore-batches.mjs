import assert from "node:assert/strict";

export async function checkTerrainBatches(browser, origin) {
  const page = await browser.newPage();
  try {
    await page.route("**/terrain-test", (route) =>
      route.fulfill({
        contentType: "text/html",
        body: '<canvas id="shore-canvas" width="256" height="256"></canvas>',
      }),
    );
    await page.goto(new URL("/terrain-test", origin).href);
    const result = await page.evaluate(async () => {
      const { buildTerrain } = await import("./shore-terrain.mjs");
      const { default: create } = await import("./shore-gpu.mjs");
      const canvas = document.querySelector("canvas");
      const gpu = await create({ canvas });
      if (gpu._init() !== 1) throw Error("Shore initialization failed");
      const gl = canvas.getContext("webgl2");
      const data = (gpu.sceneData = new Float32Array(136));
      data.set([256, 256, 0, 1, 0, 1, 0, 0, 0.65, 0.65, 0.5, 1]);
      data.set([1, 1, 1], 132);
      const [{ vertices }] = buildTerrain(({ quad }) => {
        const panel = (x, end, z, y = 0.2) =>
          quad("#d68952", [
            [x, y, z],
            [end, y, z],
            [end, y + 1, z],
            [x, y + 1, z],
          ]);
        panel(-1, 1, -5);
        panel(-45, 0, -10);
        quad("#327675", [
          [0, 1, -5],
          [0, 1, -5],
          [0, 0, -5],
          [1, 0, -5],
        ]);
        for (let i = 0; i < 45; i++) {
          panel(36, 38, -4);
          panel(-1, 1, 5);
          panel(1, 2, -3, 2);
        }
      });
      const submit = () => {
        gpu._clear_terrain();
        gpu.vertices = vertices;
        if (!gpu._add_batch(vertices.length / 9, 0, 0))
          throw Error("Terrain upload failed");
      };
      const draw = gl.drawElements;
      const counts = [];
      let submitted = 0;
      gl.drawElements = function (mode, count, type, offset) {
        submitted += count;
        draw.call(this, mode, count, type, offset);
      };
      gpu.drawCast = () => {
        counts.push(submitted);
        submitted = 0;
      };
      const frame = () => {
        if (!gpu._frame(256, 256, 1, 1)) throw Error("Terrain frame failed");
      };
      submit();
      frame();
      frame();
      data[7] = Math.PI;
      frame();
      submit();
      frame();
      gpu._clear_terrain();
      return { counts, error: gl.getError() };
    });
    const full = 15 + 3 * 45 * 6;
    const front = 15 + 45 * 6;
    assert.equal(result.error, 0);
    assert.deepEqual(result.counts, [
      full + front,
      15,
      front,
      15,
      270,
      270,
      full + 270,
      270,
    ]);
  } finally {
    await page.close();
  }
}
