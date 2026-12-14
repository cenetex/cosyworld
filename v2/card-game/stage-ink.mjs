import { link } from "./black-pond/ink/tracing.mjs";

const screen = `#version 300 es
precision highp float;
out vec2 uv;
void main(){
  uv=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
  gl_Position=vec4(2.*uv-1.,0.,1.);
}`;

const ink = `#version 300 es
precision highp float;
uniform highp sampler2D paint;
uniform float strength;
in vec2 uv;
out vec4 stroke;

float tone(vec2 p){
  return dot(texture(paint,p).rgb,vec3(.30,.56,.14));
}
float continuation(vec2 p,vec2 side){
  return tone(p+side)-tone(p-side);
}
void main(){
  vec2 px=1./vec2(textureSize(paint,0));
  vec2 corner=px*.64;
  vec2 other=vec2(corner.x,-corner.y);
  float a=tone(uv+corner)-tone(uv-corner);
  float b=tone(uv+other)-tone(uv-other);
  vec2 gradient=.5*vec2(a+b,a-b);
  float contrast=length(gradient);
  if(contrast<.036){stroke=vec4(0.);return;}

  vec2 normal=gradient/contrast;
  vec2 tangent=vec2(-normal.y,normal.x);
  vec2 along=1.8*px*tangent;
  vec2 across=1.05*px*normal;
  float left=continuation(uv-along,across);
  float right=continuation(uv+along,across);
  float taper=dot(smoothstep(vec2(.035),vec2(.18),vec2(left,right)),vec2(.5));
  float pressure=(.22+.78*taper)*(.86+.14*dot(normal,vec2(-.6,.8)));
  float width=.66+.68*pressure;
  float high=tone(uv+across*width);
  float low=tone(uv-across*width);
  vec3 color=texture(paint,uv).rgb;
  float center=dot(color,vec3(.30,.56,.14));
  float edge=smoothstep(.04,.31,contrast);
  float line=.86*smoothstep(.02,.22,high-center)*(.19+.81*edge)*pressure;
  float rim=.16*smoothstep(.1,.47,center-low)*(1.-smoothstep(.0,.15,line))*pressure;
  vec3 pigment=min(color,vec3(.075,.043,.11)+color*vec3(.16,.10,.19));
  vec3 gleam=mix(vec3(1.,.88,.69),color,.38);
  float cover=line+rim;
  stroke=vec4(mix(pigment,gleam,rim/max(.001,cover)),strength*cover*smoothstep(.036,.09,contrast));
}`;

export function inkSize(width, height, weak) {
  const ratio = Math.min(1, Math.sqrt((weak ? 160000 : 760000) / (width * height)));
  return [Math.max(1, Math.floor(width * ratio)), Math.max(1, Math.floor(height * ratio))];
}

export function stageInk(gl, weak) {
  let program, frame, texture, strength, width, height, w, h, failed;
  function draw(x, y, darkness = 0) {
    if (!gl || failed || darkness >= 1 || !x || !y) return;
    try {
      gl.bindVertexArray(null);
      gl.disable(gl.SCISSOR_TEST);
      gl.disable(gl.DEPTH_TEST);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindSampler(0, null);
      if (!program) {
        program = link(gl, screen, ink);
        strength = gl.getUniformLocation(program, "strength");
        frame = gl.createFramebuffer();
        texture = gl.createTexture();
        if (!frame || !texture) throw Error("Cannot create stage ink surface");
        gl.bindTexture(gl.TEXTURE_2D, texture);
        for (const axis of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
          gl.texParameteri(gl.TEXTURE_2D, axis, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      } else {
        gl.useProgram(program);
        gl.bindTexture(gl.TEXTURE_2D, texture);
      }
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, frame);
      if (width !== x || height !== y) {
        width = x;
        height = y;
        [w, h] = inkSize(width, height, weak);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        gl.framebufferTexture2D(gl.DRAW_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
        if (gl.checkFramebufferStatus(gl.DRAW_FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE)
          throw Error("Cannot sample stage colors");
      }
      gl.blitFramebuffer(0, 0, x, y, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.LINEAR);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, x, y);
      gl.uniform1f(strength, (weak ? .74 : 1) * (1 - darkness));
      gl.enable(gl.BLEND);
      gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    } catch (error) {
      failed = true;
      draw.dispose();
      console.warn("Skipping stage ink", error);
    } finally {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.disable(gl.BLEND);
      gl.bindTexture(gl.TEXTURE_2D, null);
      gl.useProgram(null);
    }
  }
  draw.dispose = () => {
    if (frame) gl.deleteFramebuffer(frame);
    if (texture) gl.deleteTexture(texture);
    if (program) gl.deleteProgram(program);
    frame = texture = program = strength = null;
    width = height = 0;
  };
  return draw;
}
