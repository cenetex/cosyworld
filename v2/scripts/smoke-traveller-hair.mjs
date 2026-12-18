import assert from "node:assert/strict";
import { chromium } from "playwright";
import { hairPaint } from "../card-game/render/hair-paint.mjs";

const browser = await chromium.launch({
  args:
    process.platform === "darwin"
      ? ["--enable-gpu", "--use-angle=metal"]
      : ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage();
  const samples = await page.evaluate((hair) => {
    const canvas = document.createElement("canvas");
    canvas.width = 1;
    canvas.height = 160;
    const gl = canvas.getContext("webgl2", { antialias: false });
    const program = gl.createProgram();
    function attach(kind, source) {
      const shader = gl.createShader(kind);
      gl.shaderSource(
        shader,
        "#version 300 es\nprecision highp float;\n" + source,
      );
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
        throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program, shader);
    }
    attach(
      gl.VERTEX_SHADER,
      `
      void main(){
        vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);
        gl_Position=vec4(p,0.,1.);
      }`,
    );
    attach(
      gl.FRAGMENT_SHADER,
      `
      uniform float dusk, turn;
      uniform int quality;
      uniform vec3 albedo;
      out vec4 pixel;
      vec3 hairShell=vec3(0.);
      void main(){
        vec3 paper=vec3(-11.,gl_FragCoord.y*.1-4.,0.);
        vec3 N=vec3(-.6,0.,.8);
        vec4 fibers=vec4(sin(turn),-cos(turn),0.,.73);
        float ndl=.69,edge=0.,dry=0.,rake=0.;
        vec2 fleck=vec2(0.);
        vec3 c;
        ${hair}
        pixel=vec4(c,1.);
      }`,
    );
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS))
      throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    const uniform = (name) => gl.getUniformLocation(program, name);
    function stroke(color, dusk = 0, turn = 0, quality = 2) {
      gl.uniform3fv(uniform("albedo"), color);
      gl.uniform1f(uniform("dusk"), dusk);
      gl.uniform1f(uniform("turn"), turn);
      gl.uniform1i(uniform("quality"), quality);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      const pixels = new Uint8Array(canvas.height * 4);
      gl.readPixels(0, 0, 1, canvas.height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      if (gl.getError() !== 0) throw Error("Could not sample painted hair");
      return [...pixels];
    }
    const dark = [0.14, 0.11, 0.16];
    return {
      warm: stroke(dark),
      cool: stroke(dark, 1),
      moved: stroke(dark, 0, 0.001),
      simple: stroke(dark, 0, 0, 0),
      copper: stroke([0.64, 0.31, 0.14]),
      ivory: stroke([0.87, 0.82, 0.74]),
      replay: stroke(dark),
    };
  }, hairPaint);
  const { warm, cool, moved, simple, copper, ivory, replay } = samples;
  assert.deepEqual(warm, replay);
  assert.ok(
    warm.every((v, i) => Math.abs(v - moved[i]) <= 3),
    "small camera turns must preserve stroke continuity",
  );
  const peak = (rgba, k) => Math.max(...rgba.filter((_, i) => i % 4 === k));
  assert.ok(
    peak(warm, 0) > peak(cool, 0) && peak(warm, 2) < peak(cool, 2),
    "blue rim responds to moonlight",
  );
  assert.ok(
    peak(warm, 2) > peak(simple, 2) + 3,
    "material detail adds the soft lilac sheen",
  );
  assert.ok(
    copper[0] > copper[2] && ivory[1] > copper[1] && copper[1] > warm[1],
    "tips retain the selected dye",
  );
  console.log(
    "Painted hair colour, stroke continuity and detail checks passed",
  );
} finally {
  await browser.close();
}
