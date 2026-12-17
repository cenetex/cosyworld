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
      const data = (gpu.sceneData = new Float32Array(700));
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
      gl.drawElements = draw;
      gpu.drawCast = () => {};
      data[7] = 0;
      const plate = buildTerrain(({ quad }) => quad("#ff0000", [
        [-2, .3, -3], [2, .3, -3], [2, 3, -3], [-2, 3, -3],
      ]))[0].vertices;
      const pixels = new Uint8Array(64 * 64 * 4);
      const phases = [];
      for (const tag of [0, 64, 128, 192]) {
        for (let i = 8; i < plate.length; i += 9) plate[i] = tag;
        gpu.vertices = plate;
        if (!gpu._add_batch(plate.length / 9, 0, 0)) throw Error("Visibility upload failed");
        const coverage = [];
        for (const t of [0, .13, .25, .5, .75, .87, 1]) {
          data[139] = t;
          if (!gpu._frame(256, 256, 1, 0)) throw Error("Visibility frame failed");
          gl.readPixels(96, 96, 64, 64, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
          let red = 0;
          for (let i = 0; i < pixels.length; i += 4)
            if (pixels[i] > pixels[i + 1] + 90) red++;
          coverage.push(Math.round(red / 409.6));
        }
        phases.push(coverage);
        gpu._clear_terrain();
      }
      const { effects, theban } = await import("./shore-materials.mjs");
      for (const effect of [effects.sky, theban.hills.effect]) {
        const foreground = buildTerrain(({ quad }) => {
          quad("#00ffff", [[-20, 0, -24], [20, 0, -24], [20, 9, -24], [-20, 9, -24]], undefined, 1, effect);
          quad("#ff0000", [[-12, .1, -30], [12, .1, -30], [12, 12, -30], [-12, 12, -30]]);
        })[0].vertices;
        gpu.vertices = foreground;
        if (!gpu._add_batch(foreground.length / 9, 0, 0)) throw Error("Horizon upload failed");
        if (!gpu._frame(256, 256, 1, 0)) throw Error("Horizon frame failed");
        gl.readPixels(128, 128, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
        if (pixels[0] < pixels[1] + 90) throw Error("Painted horizon obscures the foreground");
        gpu._clear_terrain();
      }
      const { painter } = await import("./black-pond/ink/pond-paint.mjs");
      const ink = painter(gl, true);
      data[139] = 1;
      gpu.vertices = plate;
      if (!gpu._add_batch(plate.length / 9, 0, 0)) throw Error("Sky upload failed");
      const horizons = [0, .5, 1].map((skyMix) => {
        gpu.drawCast = () => ink.render([], [0, 1, 0, 0, .65, .5, .5], 256, 256, {
          realm: 5, skyFrom: -1, skyTo: 5, skyMix,
        });
        if (!gpu._frame(256, 256, 1, 0)) throw Error("Sky frame failed");
        gl.readPixels(96, 172, 64, 64, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
        return pixels.slice();
      });
      ink.dispose();
      const [start, middle, end] = horizons;
      let span = 0, errorSum = 0;
      for (let i = 0; i < start.length; i += 4) {
        span += Math.abs(start[i] - end[i]);
        errorSum += Math.abs(middle[i] - (start[i] + end[i]) / 2);
      }
      gpu._clear_terrain();
      data[59] = -1;
      gpu.vertices = buildTerrain(({ quad }) => quad("#ff3300", [
        [-2, .3, -3], [2, .3, -3], [2, 1.55, -3], [-2, 1.55, -3],
      ]))[0].vertices;
      if (!gpu._add_batch(gpu.vertices.length / 9, 0, 0)) throw Error("Backdrop upload failed");
      gpu.drawCast = () => {
        gl.enable(gl.SCISSOR_TEST);
        gl.scissor(72, 111, 32, 32);
        gl.clearColor(.6, .3, .2, 1);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.disable(gl.SCISSOR_TEST);
      };
      const washes = [1, 3].map(mode => {
        data[3] = mode;
        function sample(strength, depth = 1.6, mirror = 0) {
          data[15] = mirror;
          data.set([.45, .75, depth, .72, .55, .75, depth, mode === 1 ? 0 : .72], 688);
          data.set([.38, .6, .89, strength], 696);
          if (!gpu._frame(256, 256, mode, 0)) throw Error("Backdrop frame failed");
          return [[88, 128], [128, 128], [128, 216]].map(([x,y]) => {
            gl.readPixels(x, y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
            return Array.from(pixels.subarray(0, 3));
          });
        }
        return { off: sample(0), on: sample(1), front: sample(1, 5),
          mirror: sample(0, 1.6, -2), crossing: sample(1, 1.6, -2) };
      });
      return { counts, phases, washes, error: gl.getError(), span: span / 4096, skyError: errorSum / 4096 };
    });
    const full = 15 + 3 * 45 * 6;
    const front = 15 + 45 * 6;
    assert.ok(result.span > 20, "sky endpoints must be visibly different");
    assert.ok(result.skyError < 3, "sky pixels must blend smoothly at mid-crossing");
    assert.equal(result.error, 0);
    for (const { off, on, front, mirror, crossing } of result.washes) {
      assert.deepEqual(on[0], off[0], "the actor stays crisp");
      assert.ok(off[1][0] - on[1][0] > 10, "the wash softens bright scenery behind the actor");
      assert.deepEqual(on[2], off[2], "the sky keeps its own color");
      assert.deepEqual(front, off, "foreground scenery stays untouched");
      assert.deepEqual(crossing, mirror, "the mirror keeps its own treatment");
    }
    assert.deepEqual(result.phases, [
      [10, 10, 10, 10, 10, 10, 10],
      [10, 10, 10, 10, 5, 1, 0],
      [0, 1, 5, 10, 10, 10, 10],
      [0, 5, 10, 10, 10, 5, 0],
    ]);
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
