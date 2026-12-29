import { link, prelink } from "./render/tracing.mjs";
import { createShoreRain, rainImpacts } from "./shore-rain.mjs";
import { stageInk } from "./stage-ink.mjs";
import { cityGrade } from "./city-grades.mjs";
import { blackFog, fogUniforms, setFog } from "./black-fog.mjs";

const plain = cityGrade("");

// The ink painter: keeps the engine's own hues and adds line, air and grain.
// Lines are a darker shade of the colour under them, boldest on figures and
// near; far land and the sky change in lightness, and in hue by city.
// On by default; ?ink=0 turns it off; ?ink=lines shows only the lines, as the
// mask for the colour check (v2/scripts/ink-colour-check.mjs).
export function inkLinesOnly(address = globalThis.location) {
  return new URLSearchParams(address?.search || "").get("ink") === "lines";
}

export function inkPainterChosen(address = globalThis.location) {
  const asked = new URLSearchParams(address?.search || "").get("ink");
  return asked !== "0" && asked !== "off";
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
uniform bool lines;
uniform float fade;
uniform vec2 size;
uniform vec4 tint;
uniform vec3 tone;
in vec2 uv;
out vec4 color;

ivec2 at(vec2 p){return ivec2(clamp(p,vec2(0.),size-1.));}
float metres(vec2 p){
  float z=texelFetch(depth,at(p),0).r;
  return z>=.99999?1000.:.1/max(.000001,1.-z);
}
float logDepth(vec2 p){return log(min(metres(p),243.));}
float tag(vec2 p){return texelFetch(scene,at(p),0).a;}
vec3 shown(vec2 p){return texelFetch(frame,at(p),0).rgb;}
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float noise(vec2 p){
  vec2 i=floor(p),f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
${blackFog}
${rainImpacts}
vec3 toLinear(vec3 c){return mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(.04045,c));}
vec3 toDisplay(vec3 c){c=clamp(c,0.,1.);return mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c));}
vec3 oklab(vec3 c){
  vec3 v=toLinear(c);
  vec3 q=pow(max(vec3(dot(v,vec3(.4122214708,.5363325363,.0514459929)),
    dot(v,vec3(.2119034982,.6806995451,.1073969566)),
    dot(v,vec3(.0883024619,.2817188376,.6299787005))),vec3(0.)),vec3(1./3.));
  return vec3(dot(q,vec3(.2104542553,.793617785,-.0040720468)),
    dot(q,vec3(1.9779984951,-2.428592205,.4505937099)),
    dot(q,vec3(.0259040371,.7827717662,-.808675766)));
}
vec3 display(vec3 lab){
  vec3 q=vec3(dot(lab,vec3(1.,.3963377774,.2158037573)),
    dot(lab,vec3(1.,-.1055613458,-.0638541728)),
    dot(lab,vec3(1.,-.0894841775,-1.291485548)));
  q=q*q*q;
  return toDisplay(vec3(dot(q,vec3(4.0767416621,-3.3077115913,.2309699292)),
    dot(q,vec3(-1.2684380046,2.6097574011,-.3413193965)),
    dot(q,vec3(-.0041960863,-.7034186147,1.707614701))));
}
float skyLightness(){
  float sum=0.,count=0.;
  for(int i=0;i<6;i++){
    vec2 p=vec2(size.x*(float(i)+.5)/6.,size.y-3.);
    if(metres(p)<999.)continue;
    sum+=oklab(shown(p)).x;
    count++;
  }
  return count>0.?sum/count:.85;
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
  float backdrop=sky?1.:(1.-figure)*max(step(id,.3),smoothstep(150.,240.,m));

  vec2 spot=pc/size;
  float held=sky?0.:lamplit(placeOf(spot,m));
  float swell=fog.x*(1.-.8*held)*mix(1.,.55,figure)*(.35+.65*near);
  float press=.35+1.3*noise(pc*.021+vec2(3.,9.));
  float radius=mix(mix(1.,1.6,near),1.8,figure);
  float here=logDepth(pc);
  float jump=0.,change=0.,mean=0.,round=0.;
  bool mine=id>.7;
  for(int i=0;i<8;i++){
    float a=float(i)*.785398;
    vec2 way=vec2(cos(a),sin(a));
    vec2 q=pc+radius*(1.+2.4*swell*press*smoothstep(-.35,1.,dot(way,vec2(.6,-.8))))*way;
    float there=logDepth(q);
    jump=max(jump,there-here);
    float other=tag(q);
    // A change of object counts only at a figure's edge.
    if(mine||other>.7){change=max(change,abs(other-id));round+=.125*step(.05,abs(other-id));}
    mean+=there;
  }
  float crease=abs(mean/8.-here);
  float outline=max(smoothstep(.06,.09,jump),smoothstep(.035,.05,change));
  if(round>0.)outline*=smoothstep(.02,.4,round);
  float fold=.35*smoothstep(.008,.014,crease)*(1.-outline)*(1.-ground)*(1.-figure);
  float line=max(outline,fold)*(.82+.18*noise(pc*.02+here));
  // Boldest on figures, thinner on walls and ground, gone on far land and the backdrop.
  float reach=(1.-smoothstep(12.,70.,m))*mix(.75,.55,ground);
  reach=mix(reach,1.,.7*swell*(1.-smoothstep(20.,90.,m)));
  float edge=smoothstep(.35,.72,length((spot-.5)*vec2(size.x/size.y,1.)));
  line=clamp(line*mix(reach,1.,figure)*(1.-backdrop)*(1.-.45*edge),0.,1.);

  vec3 lab=oklab(seen);
  float veil=.5*smoothstep(25.,140.,m)*(1.-figure)*(1.-backdrop);
  if(veil>0.)lab.x=mix(lab.x,skyLightness(),veil);
  lab.x*=1.-.1*backdrop*smoothstep(.55,1.,spot.y);
  float rim=0.;
  if(mine){
    for(int i=0;i<8;i++){
      vec2 q=pc+2.*vec2(cos(float(i)*.785398),sin(float(i)*.785398));
      if(tag(q)<.7&&metres(q)>m+.3)rim+=.125;
    }
  }
  lab.x+=.07*smoothstep(.1,.5,rim)*(1.-lab.x);
  float amount=(1.-.65*figure)*(sky?.4:1.);
  vec2 city=mix(tint.xy,tint.zw,smoothstep(.3,.85,lab.x));
  city*=1.-.55*smoothstep(.03,.14,dot(lab.yz,city)/max(length(city),.001));
  float strong=length(lab.yz);
  vec2 hue=lab.yz*mix(1.,min(1.,(.1+.4*max(0.,strong-.1))/max(strong,.001)),step(.001,dot(abs(tint),vec4(1.))));
  lab.yz=mix(lab.yz,hue*tone.x+city*smoothstep(0.,.25,lab.x),amount);
  lab.x+=amount*(tone.y*(lab.x-.62)*lab.x+tone.z*lab.x);
  vec3 painted=display(lab);
  float tooth=noise(pc*.55)+.5*noise(pc*1.7)-.75;
  painted*=1.+.05*tooth*smoothstep(.3,.65,lab.x)*(1.-figure)*(1.-backdrop)*(1.-.5*edge);
  float brush=smoothstep(.55,.8,noise(mat2(.86,.5,-.5,.86)*pc*vec2(.014,.17)+9.));
  painted*=1.-.34*swell*brush*(1.-smoothstep(.2,.55,lab.x))*(1.-figure)*(1.-backdrop);
  painted=mix(painted*(1.-mix(.6,.78,figure)*line),vec3(.014,.01,.024),swell*line*.85);
  painted=staged(painted,placeOf(spot,m),m,figure,m>230.);
  painted=hazed(painted,placeOf(spot,m),m,ground,figure);
  painted=blackened(mix(seen,painted,fade),spot,m,m>230.,figure,held);
  if(rain.x>0.)painted=mix(painted,vec3(.72,.84,1.),splashes(spot,m,id));
  if(lines)painted=vec3(line);
  color=vec4(painted,1.);
}`;

export function inkPainter(gl, weak) {
  const fallback = stageInk(gl, weak);
  const linesOnly = inkLinesOnly();
  if (!gl) return fallback;
  prelink(gl, [screen, paint]);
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

  let proven = null, rain;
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
  function draw(x, y, darkness = 0, castPaint = null, grade = plain, fog = null) {
    if (failed || (darkness >= 1 && !fog?.fog[0]) || !x || !y) return fallback(x, y, darkness, castPaint);
    const target = sceneTarget(x, y);
    if (!target) {
      const seen = [...pairs.values()].map(({ color }) => sizes.get(color)).filter(Boolean)
        .map(({ width, height }) => `${width}x${height}`).join(", ");
      report("using stage ink", `no ${x}x${y} scene target; saw ${seen || "none"}`);
      return fallback(x, y, darkness, castPaint);
    }
    try {
      const fresh = proven !== target.color || width !== x || height !== y;
      for (let i = 0; fresh && i < 8 && gl.getError() !== gl.NO_ERROR; i++);
      gl.bindVertexArray(null);
      for (const off of [gl.SCISSOR_TEST, gl.DEPTH_TEST, gl.CULL_FACE, gl.STENCIL_TEST]) gl.disable(off);
      gl.colorMask(true, true, true, true);
      if (!program) {
        program = link(gl, screen, paint);
        uniforms = Object.fromEntries(["frame", "scene", "depth", "lines", "fade", "size", "tint", "tone", "rain", ...fogUniforms]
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
      gl.uniform1i(uniforms.lines, Number(linesOnly));
      gl.uniform1f(uniforms.fade, Math.max(0, 1 - darkness));
      gl.uniform2f(uniforms.size, x, y);
      gl.uniform4f(uniforms.tint, grade[0], grade[1], grade[2], grade[3]);
      gl.uniform3f(uniforms.tone, grade[4], grade[5], grade[6]);
      setFog(gl, uniforms, fog, weak);
      gl.uniform4fv(uniforms.rain, fog?.rain ?? [0, 0, 0, 0]);
      gl.enable(gl.BLEND);
      gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (!linesOnly && fog?.rain?.[0] > 0) {
        rain ??= createShoreRain(gl, weak);
        rain.draw(fog, x, y, 2);
      }
      const error = fresh ? gl.getError() : gl.NO_ERROR;
      proven = target.color;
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
    rain?.dispose();
    if (copy) gl.deleteTexture(copy);
    if (copyFrame) gl.deleteFramebuffer(copyFrame);
    if (sampler) gl.deleteSampler(sampler);
    if (program) gl.deleteProgram(program);
    copy = copyFrame = sampler = program = null;
    width = height = 0;
  };
  return draw;
}
