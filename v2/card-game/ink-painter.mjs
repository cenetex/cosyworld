import { link } from "./render/tracing.mjs";
import { stageInk } from "./stage-ink.mjs";

// The ink painter: paints the whole frame as one ink painting from the scene's
// own depth and object ids, so figures and land share one brush. Lines come
// from depth edges, creases and object edges; tone comes from the light;
// distance dissolves into mist; the ground is left as blank space; figures
// keep a quieter cel colour. On by default on .dev; ?ink=1 or ?ink=0 overrides.
export function inkPainterChosen(address = globalThis.location) {
  const asked = new URLSearchParams(address?.search || "").get("ink");
  if (asked === "1" || asked === "on") return true;
  if (asked === "0" || asked === "off") return false;
  return address?.hostname === "cosyworld.fly.dev";
}

const screen = `#version 300 es
precision highp float;
out vec2 uv;
void main(){
  uv=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
  gl_Position=vec4(2.*uv-1.,0.,1.);
}`;

const paint = `#version 300 es
precision highp float;
uniform highp sampler2D frame, scene, depth;
uniform bool night;
uniform float fade;
uniform vec2 size;
in vec2 uv;
out vec4 color;

const vec3 PAPER=vec3(.945,.905,.815), INK=vec3(.07,.062,.058);
const vec3 DARK=vec3(.025,.027,.036), MOON=vec3(.52,.57,.67), LAMP=vec3(1.,.8,.5);

ivec2 at(vec2 p){return ivec2(clamp(p,vec2(0.),size-1.));}
float metres(vec2 p){
  float z=texelFetch(depth,at(p),0).r;
  return z>=.99999?1000.:.1/max(.000001,1.-z);
}
float logDepth(vec2 p){return log(min(metres(p),243.));}
float tag(vec2 p){return texelFetch(scene,at(p),0).a;}
vec3 shown(vec2 p){return texelFetch(frame,at(p),0).rgb;}
float tone(vec3 c){return dot(c,vec3(.28,.58,.14));}
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float noise(vec2 p){
  vec2 i=floor(p),f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
// Tone bands with crisp edges, as a brush lays flat washes.
float band(float x,float levels,float soft){
  float f=x*levels,k=floor(f);
  return clamp((k+smoothstep(.5-soft,.5+soft,f-k))/levels,0.,1.);
}
// The frame's average brightness, from a fixed grid of samples.
float exposure(){
  float sum=0.;
  for(int y=0;y<4;y++)for(int x=0;x<6;x++)
    sum+=tone(shown(size*vec2((float(x)+.5)/6.,(float(y)+.5)/4.)));
  return sum/24.;
}
// The scene's own hue at a given strength, kept apart from its value.
vec3 hue(vec3 c,float amount){
  float t=max(tone(c),.03);
  return mix(vec3(1.),clamp(c/t,0.,2.2),amount);
}

void main(){
  vec2 pc=gl_FragCoord.xy;
  vec3 seen=shown(pc);
  float id=tag(pc);
  float m=metres(pc);
  bool sky=m>=999.;
  float figure=smoothstep(.7,.9,id);
  float ground=step(.5,id)*(1.-step(.62,id));
  float near=smoothstep(60.,4.,m);
  // The far backdrop (painted sky and hills) is washed smoothly, never banded or lined.
  float backdrop=sky?1.:(1.-figure)*max(step(id,.3),smoothstep(150.,240.,m));
  float soft=mix(.08,.3,smoothstep(20.,80.,m));

  // Crisp lines: the near side of a depth edge, any change of object, strong creases.
  float radius=mix(1.,1.6,near);
  float here=logDepth(pc);
  float jump=0.,change=0.,mean=0.;
  bool mine=id>.7;
  for(int i=0;i<8;i++){
    float a=float(i)*.785398;
    vec2 q=pc+radius*vec2(cos(a),sin(a));
    float there=logDepth(q);
    jump=max(jump,there-here);
    float other=tag(q);
    // A change of object counts only at a figure's edge; elsewhere a material
    // change on one surface leaves no line.
    if(mine||other>.7)change=max(change,abs(other-id));
    mean+=there;
  }
  float crease=abs(mean/8.-here);
  float outline=max(smoothstep(.06,.09,jump),smoothstep(.035,.05,change));
  float fold=.35*smoothstep(.008,.014,crease)*(1.-outline)*(1.-ground)*(1.-figure);
  float line=max(outline,fold)*(.82+.18*noise(pc*.02+here));
  line*=1.-backdrop;

  // Figures keep their own lines, only the strongest ones.
  if(figure>.5){
    float gx=tone(shown(pc+vec2(1,0)))-tone(shown(pc-vec2(1,0)));
    float gy=tone(shown(pc+vec2(0,1)))-tone(shown(pc-vec2(0,1)));
    line=max(line,.35*smoothstep(.2,.4,length(vec2(gx,gy))));
  }

  // Light without texture: a small blur everywhere, a wide one on the ground.
  float light=tone(seen);
  vec3 tint=seen;
  if(figure<.5){
    float r=ground>.5?11.:backdrop>.5?7.:2.5,sum=light;
    vec3 csum=seen;
    for(int i=0;i<8;i++){
      float a=float(i)*.785398+.39;
      vec3 c=shown(pc+r*vec2(cos(a),sin(a)));
      sum+=tone(c);
      csum+=c;
    }
    light=sum/9.;
    tint=csum/9.;
  }

  vec3 painted;
  if(!night){
    // Tone follows the frame's own brightness, so white stone keeps its shading.
    float mid=exposure(),low=.45*mid,high=min(1.,1.35*mid+.05);
    float value=clamp((light-low)/max(.1,high-low),0.,1.);
    float ink=pow(band(1.-value,4.,ground>.5?.22:soft),1.2);
    // Pale tones stay a light wash on walls; on the ground they are blank paper.
    ink*=mix(.45*(1.-ground),1.,smoothstep(.2,.35,ink));
    ink=mix(ink,.35*(1.-value),backdrop);
    ink*=1.-.85*smoothstep(25.,90.,m);
    ink*=mix(1.,.35,ground);
    if(sky)ink=.25*ink;
    painted=mix(PAPER,INK,clamp(ink,0.,1.));
    // Colour comes back as a glaze over the ink tones, thinning with distance.
    float glaze=.5*(1.-.6*smoothstep(25.,90.,m))*(1.-.75*ground);
    painted*=hue(tint,glaze);
    line*=1.-.7*smoothstep(30.,120.,m);
    painted*=1.+.035*(noise(pc*vec2(.17,1.6))-.5);
  } else {
    float lit0=smoothstep(.06,.55,light);
    float value=band(lit0,4.,ground>.5?.22:soft);
    value*=smoothstep(.1,.2,value);
    value=mix(value,lit0*.8,backdrop);
    // Only a bright warm light is the Lamp; warm wood and cloth keep their own hue.
    float lamp=smoothstep(.02,.15,tint.r-tint.b)*smoothstep(.35,.6,light);
    vec3 lit=mix(MOON*hue(tint,.45),LAMP,lamp);
    painted=mix(DARK,lit*.95,value);
    painted=mix(painted,seen,smoothstep(.8,.95,tone(seen))*lamp);
    line*=smoothstep(.05,.25,value)+figure;
  }

  vec3 cel=mix(vec3(tone(seen)),seen,.88);
  painted=mix(painted,cel,figure);
  painted=mix(painted,INK,.94*clamp(line,0.,1.));
  color=vec4(painted,fade);
}`;

export function inkPainter(gl, weak) {
  const fallback = stageInk(gl, weak);
  if (!gl) return fallback;
  // Note the scene's own colour and depth targets as the renderer makes them.
  const sizes = new WeakMap(), targets = new Map();
  let bound = null, frame = null;
  const watch = (name, before) => {
    const real = gl[name].bind(gl);
    gl[name] = (...args) => {
      try { before(...args); } catch {}
      return real(...args);
    };
  };
  watch("bindTexture", (target, value) => { if (target === gl.TEXTURE_2D) bound = value; });
  watch("bindFramebuffer", (target, value) => {
    if (target === gl.FRAMEBUFFER || target === gl.DRAW_FRAMEBUFFER) frame = value;
  });
  watch("texStorage2D", (target, levels, format, width, height) => {
    if (bound) sizes.set(bound, { width, height });
  });
  watch("texImage2D", (target, level, format, width, height) => {
    if (bound && level === 0 && typeof height === "number") sizes.set(bound, { width, height });
  });
  watch("framebufferTexture2D", (target, attachment, kind, value) => {
    if (!frame) return;
    const slot = attachment === gl.COLOR_ATTACHMENT0 ? "color"
      : attachment === gl.DEPTH_ATTACHMENT || attachment === gl.DEPTH_STENCIL_ATTACHMENT ? "depth" : null;
    if (!slot) return;
    const entry = targets.get(frame) ?? {};
    entry[slot] = value;
    targets.set(frame, entry);
  });
  watch("deleteFramebuffer", (value) => { targets.delete(value); });
  // The renderer can reuse one framebuffer and swap its attachments between
  // passes, so a colour and depth pair is noted whenever something is drawn.
  const pairs = new Map();
  const note = () => {
    const entry = frame && targets.get(frame);
    if (entry?.color && entry.depth) pairs.set(entry.depth, { color: entry.color, depth: entry.depth });
  };
  for (const name of ["drawArrays", "drawElements", "drawArraysInstanced", "drawElementsInstanced"]) watch(name, note);
  watch("deleteTexture", (value) => {
    for (const [key, pair] of pairs) if (pair.color === value || pair.depth === value) pairs.delete(key);
  });

  let program, copy, copyFrame, sampler, uniforms, width = 0, height = 0, failed = false;
  // window.cosyworldInk says what the painter is doing, for checking on .dev.
  const status = globalThis.cosyworldInk = { on: true, state: "waiting for the scene", reason: "" };
  const report = (state, reason = "") => {
    if (status.state === state && status.reason === reason) return;
    status.state = state;
    status.reason = reason;
    console.info(`Ink painter: ${state}${reason ? ` (${reason})` : ""}`);
  };
  function sceneTarget(x, y) {
    for (const entry of pairs.values()) {
      const c = entry.color && sizes.get(entry.color), d = entry.depth && sizes.get(entry.depth);
      if (c && d && c.width === x && c.height === y && d.width === x && d.height === y) return entry;
    }
    return null;
  }
  function draw(x, y, darkness = 0, castPaint = null, night = false) {
    if (failed || darkness >= 1 || !x || !y) return fallback(x, y, darkness, castPaint);
    const target = sceneTarget(x, y);
    if (!target) {
      const seen = [...pairs.values()].map(({ color }) => sizes.get(color)).filter(Boolean)
        .map(({ width, height }) => `${width}x${height}`).join(", ");
      report("using stage ink", `no ${x}x${y} scene target; saw ${seen || "none"}`);
      return fallback(x, y, darkness, castPaint);
    }
    try {
      for (let i = 0; i < 8 && gl.getError() !== gl.NO_ERROR; i++);
      gl.bindVertexArray(null);
      for (const off of [gl.SCISSOR_TEST, gl.DEPTH_TEST, gl.CULL_FACE, gl.STENCIL_TEST]) gl.disable(off);
      gl.colorMask(true, true, true, true);
      if (!program) {
        program = link(gl, screen, paint);
        uniforms = Object.fromEntries(["frame", "scene", "depth", "night", "fade", "size"]
          .map(name => [name, gl.getUniformLocation(program, name)]));
        copy = gl.createTexture();
        copyFrame = gl.createFramebuffer();
        sampler = gl.createSampler();
        if (!copy || !copyFrame || !sampler) throw Error("Cannot create the ink painter's surfaces");
        for (const [key, value] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST],
          [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
          [gl.TEXTURE_COMPARE_MODE, gl.NONE]]) gl.samplerParameteri(sampler, key, value);
      }
      gl.useProgram(program);
      if (width !== x || height !== y) {
        width = x;
        height = y;
        gl.bindTexture(gl.TEXTURE_2D, copy);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, x, y, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, copyFrame);
        gl.framebufferTexture2D(gl.DRAW_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, copy, 0);
        if (gl.checkFramebufferStatus(gl.DRAW_FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE)
          throw Error("Cannot copy the frame for the ink painter");
      }
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, copyFrame);
      gl.blitFramebuffer(0, 0, x, y, 0, 0, x, y, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, x, y);
      [[0, copy, "frame"], [1, target.color, "scene"], [2, target.depth, "depth"]].forEach(([unit, texture, name]) => {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.bindSampler(unit, sampler);
        gl.uniform1i(uniforms[name], unit);
      });
      gl.uniform1i(uniforms.night, Number(!!night));
      gl.uniform1f(uniforms.fade, 1 - darkness);
      gl.uniform2f(uniforms.size, x, y);
      gl.enable(gl.BLEND);
      gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      const error = gl.getError();
      if (error !== gl.NO_ERROR) throw Error(`WebGL error ${error} while painting`);
      report("painting");
    } catch (error) {
      failed = true;
      report("failed", String(error?.message || error));
      console.warn("Falling back from the ink painter", error);
    } finally {
      gl.disable(gl.BLEND);
      for (const unit of [2, 1, 0]) {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindSampler(unit, null);
        gl.bindTexture(gl.TEXTURE_2D, null);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.useProgram(null);
    }
    if (failed) return fallback(x, y, darkness, castPaint);
  }
  draw.dispose = () => {
    fallback.dispose();
    if (copy) gl.deleteTexture(copy);
    if (copyFrame) gl.deleteFramebuffer(copyFrame);
    if (sampler) gl.deleteSampler(sampler);
    if (program) gl.deleteProgram(program);
    copy = copyFrame = sampler = program = null;
    width = height = 0;
  };
  return draw;
}
