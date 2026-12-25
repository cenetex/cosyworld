const screen = `#version 300 es
precision highp float;
out vec2 uv;
void main(){
  uv=vec2(gl_VertexID==1?2.:0.,gl_VertexID==2?2.:0.);
  gl_Position=vec4(2.*uv-1.,0.,1.);
}`;

const paintedScene = 5, harborScene = 6;

const header = `#version 300 es
precision highp float;
precision highp sampler2D;
uniform sampler2D paint,zmap,edges;
uniform vec2 stepUV;
uniform float width;
uniform int finish;
in vec2 uv;
out vec4 pixel;
`;

const gradient =
  header +
  `
vec4 sampleAt(vec2 delta){
  vec2 q=uv+delta*stepUV;
  vec4 c=texture(paint,q);
  float z=texture(zmap,q).r;
  float lid=step(.99,c.a)*step(c.a,.9985);
  if(finish>=${paintedScene}) return vec4(dot(c.rgb,vec3(.28,.58,.14)),
    -.35*log(max(1.-z,.0001)),z<.99985?step(.6,c.a):0.,lid);
  return vec4(dot(c.rgb,vec3(.28,.58,.14)),z,c.a,lid);
}
void main(){
  vec4 l=sampleAt(vec2(-1,0)),r=sampleAt(vec2(1,0));
  vec4 b=sampleAt(vec2(0,-1)),t=sampleAt(vec2(0,1));
  vec4 c=sampleAt(vec2(0));
  vec2 wash=vec2(r.x-l.x,t.x-b.x);
  vec2 contour=vec2(r.y-l.y,t.y-b.y)*step(l.w+r.w+b.w+t.w+c.w,.5);
  vec2 cut=vec2(r.z-l.z,t.z-b.z);
  float outer=max(abs(c.z-l.z),max(abs(c.z-r.z),max(abs(c.z-b.z),abs(c.z-t.z))));
  float mark=max(smoothstep(.003,.022,length(contour))*.85,.74*smoothstep(.088,.46,length(wash)));
  vec2 n=outer>.5?cut:(length(contour)>.01?contour:wash);
  vec2 tangent=vec2(-n.y,n.x)/max(length(n),.0001);
  pixel=vec4(.5+.5*tangent,mark,outer);
}`;

const stroke =
  header +
  `
vec2 tangent(vec4 e){return e.xy*2.-1.;}
vec2 followLine(vec4 center,float side){
  vec2 dir=tangent(center)*side;
  vec2 q=uv;
  vec2 total=vec2(0.);
  for(int i=0;i<4;++i){
    q+=stepUV*dir*1.14;
    vec4 samplePoint=texture(edges,q);
    vec2 next=tangent(samplePoint);
    float agreement=dot(next,dir);
    if(!(abs(agreement)>=.4)||!(abs(samplePoint.w-center.w)<=.74)) break;
    total+=samplePoint.zw*(1.-float(i)*.21);
    vec2 turn=dir+sign(agreement)*next;
    if(!(dot(turn,turn)>1e-12)) break;
    dir=turn*inversesqrt(dot(turn,turn));
  }
  return total;
}
void main(){
  vec4 base=texture(paint,uv);
  if(finish==0){pixel=base;return;}
  if(finish==3){pixel=vec4(vec3(.99,.94,.83)*base.a,base.a);return;}
  if(finish==1 && base.a>.001 && base.a<.99){pixel=base;return;}
  vec4 e=texture(edges,uv);
  float inside=1.;
  if(finish>=${paintedScene} && e.w>.5){
    vec4 own=vec4(base.rgb,1.);
    bool drawn=base.a>=.6;
    inside=float(drawn);
    for(int i=-2;i<=2;i++){
      if(i==0) continue;
      vec4 near=texture(paint,uv+stepUV*tangent(e)*float(i));
      bool same=near.a>=.6;
      inside+=float(same);
      if(same==drawn) own+=vec4(near.rgb,1.);
    }
    inside*=.2;
    base.rgb=own.rgb/own.a;
  }
  if(finish>=${paintedScene} && (base.a<.6 || !(texture(zmap,uv).r<.99985))){
    vec3 wash=base.rgb;
    float tone=dot(wash,vec3(.28,.58,.14));
    float band=(floor(tone*6.)+smoothstep(.1,.9,fract(tone*6.)))/6.;
    wash+=.36*(band-tone);
    wash=mix(wash,vec3(tone),-.12);
    wash*=mix(vec3(.95,.97,1.06),vec3(1.05,1.01,.94),smoothstep(.28,.74,tone));
    wash*=1.-.14*e.z-.12*e.w;
    if(e.w>.5) wash=mix(wash,vec3(.05,.035,.05),.9*inside);
    pixel=vec4(wash,base.a);
    return;
  }
  vec2 strength=e.zw;
  if(max(e.z,e.w)>.045){
    vec2 integral=followLine(e,1.)+followLine(e,-1.);
    strength=max(strength*vec2(.57,.92),.38*strength+.12*integral);
  }
  float side=dot(tangent(e),vec2(.81,.58));
  vec2 across=stepUV*vec2(e.y-.5,.5-e.x)*2.*width*(1.+.29*side);
  vec2 flank=max(texture(edges,uv+across).zw,texture(edges,uv-across).zw);
  strength=max(strength,flank*vec2(.28,.54));
  float alpha=max(base.a,strength.y);
  if(alpha<.01){
    pixel=vec4(0.);
    return;
  }
  vec3 pigment=base.rgb/max(.001,base.a);
  float luma=dot(pigment,vec3(.28,.58,.14));
  float pressure=.46+.73*width;
  float detail=finish>=${paintedScene} ? .51+.23*luma : .78+.34*luma;
  float line=clamp(max(strength.y*min(pressure,1.),pressure*strength.x*detail),0.,1.);
  if(finish==1 || finish>=${paintedScene})line*=mix(.92,.74,abs(side));
  vec3 dark=mix(vec3(.08,.052,.062),pigment*vec3(.42,.27,.36),.49);
  vec3 wash=mix(pigment,vec3(luma),-.044);
  float stepTone=(floor(luma*7.)+smoothstep(.22,.78,fract(luma*7.)))/7.;
  wash+=vec3((finish==1?.1:.16)*(stepTone-luma))+.027*vec3(.65,.46,.50);
  wash=mix(wash,sqrt(max(vec3(0.),wash)),.105);
  if(finish==${harborScene}){
    vec2 inward=vec2(tangent(e).y,-tangent(e).x);
    float warm=smoothstep(.18,.97,dot(inward,vec2(.8,-.6)));
    float moon=smoothstep(.38,.98,dot(inward,vec2(-.74,-.67)));
    float rim=max(warm,moon)*e.w;
    vec3 glint=mix(vec3(1.,.61,.29),vec3(.69,.67,1.),moon);
    line*=.76+.24*abs(side);
    dark=mix(vec3(.056,.028,.117),dark,.58);
    dark=mix(dark,glint,.82*rim);
    wash=mix(wash,pigment,.29);
  }
  pixel=vec4(mix(wash,dark,line)*alpha,alpha);
}`;

const started = new WeakMap();
function begin(gl, vert, source, feedback) {
  const p = gl.createProgram();
  const shaders = [[gl.VERTEX_SHADER, vert], [gl.FRAGMENT_SHADER, source]].map(([type, text]) => {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, text);
    gl.compileShader(shader);
    gl.attachShader(p, shader);
    return shader;
  });
  if (feedback) gl.transformFeedbackVaryings(p, [feedback], gl.INTERLEAVED_ATTRIBS);
  gl.linkProgram(p);
  return { p, shaders };
}

export function prelink(gl, ...sources) {
  if (!started.has(gl)) {
    started.set(gl, new Map());
    gl.canvas.addEventListener?.("webglcontextlost", () => started.delete(gl));
  }
  const waiting = started.get(gl);
  for (const [vert, source, feedback] of sources)
    if (!waiting.has(vert + source)) waiting.set(vert + source, begin(gl, vert, source, feedback));
}

export async function linked(gl) {
  const status = gl.getExtension?.("KHR_parallel_shader_compile")?.COMPLETION_STATUS_KHR;
  const busy = () => [...started.get(gl)?.values() ?? []].some(({ p }) => gl.getProgramParameter(p, status) === false);
  for (let i = 0; status && i < 120 && busy(); i++) await new Promise(done => setTimeout(done, 16));
}

export function link(gl, vert, source, feedback) {
  const waiting = started.get(gl), made = waiting?.get(vert + source);
  waiting?.delete(vert + source);
  const { p, shaders } = made ?? begin(gl, vert, source, feedback);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS))
    throw Error([gl.getProgramInfoLog(p), ...shaders.map(shader => gl.getShaderInfoLog(shader))].filter(Boolean).join("\n"));
  for (const shader of shaders) gl.deleteShader(shader);
  gl.useProgram(p);
  return p;
}

function pipeline(gl, source) {
  const p = link(gl, screen, source);
  const uniform = (name) => gl.getUniformLocation(p, name);
  for (const [name, unit] of [
    ["paint", 4],
    ["zmap", 5],
    ["edges", 6],
  ])
    gl.uniform1i(uniform(name), unit);
  const pixel = uniform("stepUV"),
    finish = uniform("finish"),
    pressure = uniform("width");
  const pass = (w, h, mode, weight = 1) => {
    gl.useProgram(p);
    gl.uniform2f(pixel, 1 / w, 1 / h);
    gl.uniform1i(finish, mode);
    gl.uniform1f(pressure, weight * Math.min(1.35, Math.max(0.75, h / 980)));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  return pass;
}

const tracers = new WeakMap();
function tracing(gl) {
  if (!tracers.has(gl)) {
    prelink(gl, [screen, gradient], [screen, stroke]);
    tracers.set(gl, { field: pipeline(gl, gradient), brush: pipeline(gl, stroke) });
    gl.canvas.addEventListener?.("webglcontextlost", () => tracers.delete(gl));
  }
  return tracers.get(gl);
}

export function tracer(gl, target) {
  const source = gl.getParameter(gl.CURRENT_PROGRAM);
  const { field, brush } = tracing(gl);
  const surface = gl.createFramebuffer(),
    lines = gl.createFramebuffer();
  const layers = [gl.createTexture(), gl.createTexture(), gl.createTexture()];
  let w = 0,
    h = 0;
  function fit(width, height) {
    if (!target && gl.canvas.width !== width) gl.canvas.width = width;
    if (!target && gl.canvas.height !== height) gl.canvas.height = height;
    gl.viewport(0, 0, width, height);
    const resize = w !== width || h !== height;
    w = width;
    h = height;
    for (const [i, t] of layers.entries()) {
      gl.activeTexture(gl.TEXTURE4 + i);
      gl.bindSampler(4 + i, null);
      gl.bindTexture(gl.TEXTURE_2D, t);
      if (!resize) continue;
      const z = i === 1;
      gl.bindFramebuffer(gl.FRAMEBUFFER, i === 2 ? lines : surface);
      gl.texParameteri(
        gl.TEXTURE_2D,
        gl.TEXTURE_MIN_FILTER,
        z ? gl.NEAREST : gl.LINEAR,
      );
      gl.texParameteri(
        gl.TEXTURE_2D,
        gl.TEXTURE_MAG_FILTER,
        z ? gl.NEAREST : gl.LINEAR,
      );
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        z ? gl.DEPTH_COMPONENT24 : gl.RGBA8,
        w,
        h,
        0,
        z ? gl.DEPTH_COMPONENT : gl.RGBA,
        z ? gl.UNSIGNED_INT : gl.UNSIGNED_BYTE,
        null,
      );
      gl.framebufferTexture2D(
        gl.FRAMEBUFFER,
        z ? gl.DEPTH_ATTACHMENT : gl.COLOR_ATTACHMENT0,
        gl.TEXTURE_2D,
        t,
        0,
      );
      if (
        i > 0 &&
        gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE
      )
        throw Error("Cannot trace the current viewport");
    }
    gl.activeTexture(gl.TEXTURE0);
  }
  return {
    dispose() {
      for (const layer of layers) gl.deleteTexture(layer);
      gl.deleteFramebuffer(surface);
      gl.deleteFramebuffer(lines);
    },
    begin(width, height) {
      fit(width, height);
      gl.bindFramebuffer(gl.FRAMEBUFFER, surface);
      gl.useProgram(source);
      gl.enable(gl.DEPTH_TEST);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    },
    finish(mode, weight) {
      for (const flag of [gl.DEPTH_TEST, gl.BLEND, gl.CULL_FACE, gl.SCISSOR_TEST]) gl.disable(flag);
      gl.bindFramebuffer(gl.FRAMEBUFFER, lines);
      field(w, h, mode);
      gl.bindFramebuffer(gl.FRAMEBUFFER, target?.framebuffer ?? null);
      brush(w, h, mode, weight);
      return gl.canvas;
    },
  };
}

function skipEmptyBinds(gl) {
  const empty = new Set();
  let unit = gl.getParameter(gl.ACTIVE_TEXTURE);
  const { activeTexture, bindTexture, bindSampler } = gl;
  const still = (key, value) => {
    if (value) empty.delete(key);
    else if (empty.has(key)) return true;
    else empty.add(key);
    return false;
  };
  gl.activeTexture = next => activeTexture.call(gl, unit = next);
  gl.bindTexture = (kind, texture) => still(65536 * kind + unit, texture) || bindTexture.call(gl, kind, texture);
  gl.bindSampler = (slot, sampler) => still(slot, sampler) || bindSampler.call(gl, slot, sampler);
  return empty;
}

function rememberComplete(gl, watch, current) {
  const names = new WeakMap(), parts = new WeakMap(), complete = new Set();
  let count = 0;
  const name = piece => names.get(piece) ?? (names.set(piece, ++count), count);
  const attach = (kind, point, _, piece, level = 0) => {
    const fbo = kind !== gl.READ_FRAMEBUFFER && current();
    if (!fbo) return;
    if (!parts.has(fbo)) parts.set(fbo, new Map());
    parts.get(fbo).set(point, piece ? name(piece) + ":" + level : "");
  };
  watch("framebufferTexture2D", attach);
  watch("framebufferRenderbuffer", (kind, point, target, piece) => attach(kind, point, target, piece));
  for (const change of ["texImage2D", "texStorage2D", "renderbufferStorage", "deleteTexture", "deleteRenderbuffer"])
    watch(change, () => complete.clear());
  const check = gl.checkFramebufferStatus;
  gl.checkFramebufferStatus = kind => {
    const fbo = kind !== gl.READ_FRAMEBUFFER && current();
    if (!fbo) return check.call(gl, kind);
    const key = name(fbo) + "/" + [...parts.get(fbo) ?? []].join();
    if (complete.has(key)) return gl.FRAMEBUFFER_COMPLETE;
    const status = check.call(gl, kind);
    if (status === gl.FRAMEBUFFER_COMPLETE) complete.add(key);
    return status;
  };
  return complete;
}

const states = new WeakMap();
export function glState(gl) {
  if (states.has(gl)) return states.get(gl);
  if (!(globalThis.WebGL2RenderingContext && gl instanceof globalThis.WebGL2RenderingContext)) {
    return { get: key => gl.getParameter(key), enabled: flag => gl.isEnabled(flag),
      live: texture => gl.isTexture(texture) };
  }
  const values = new Map(), flags = new Map(), deleted = new WeakSet();
  const watch = (name, note) => {
    const call = gl[name];
    gl[name] = function (...args) {
      note(...args);
      return call.apply(this, args);
    };
  };
  watch("useProgram", program => values.set(gl.CURRENT_PROGRAM, program));
  watch("bindFramebuffer", (kind, fbo) => {
    if (kind !== gl.READ_FRAMEBUFFER) values.set(gl.FRAMEBUFFER_BINDING, fbo);
  });
  watch("deleteFramebuffer", fbo => {
    if (values.get(gl.FRAMEBUFFER_BINDING) === fbo) values.set(gl.FRAMEBUFFER_BINDING, null);
  });
  watch("viewport", (...box) => values.set(gl.VIEWPORT, box));
  watch("colorMask", (...mask) => values.set(gl.COLOR_WRITEMASK, mask));
  watch("depthMask", write => values.set(gl.DEPTH_WRITEMASK, write));
  watch("depthFunc", test => values.set(gl.DEPTH_FUNC, test));
  watch("clearDepth", depth => values.set(gl.DEPTH_CLEAR_VALUE, depth));
  watch("pixelStorei", (key, value) => values.set(key, value));
  watch("enable", flag => flags.set(flag, true));
  watch("disable", flag => flags.set(flag, false));
  watch("deleteTexture", texture => texture && deleted.add(texture));
  const empty = skipEmptyBinds(gl);
  const complete = rememberComplete(gl, watch, () => values.get(gl.FRAMEBUFFER_BINDING));
  gl.canvas.addEventListener?.("webglcontextlost", () => {
    empty.clear();
    complete.clear();
    values.clear();
    flags.clear();
  });
  const state = {
    get(key) {
      if (!values.has(key)) values.set(key, gl.getParameter(key));
      return values.get(key);
    },
    enabled(flag) {
      if (!flags.has(flag)) flags.set(flag, gl.isEnabled(flag));
      return flags.get(flag);
    },
    live: texture => !!texture && !deleted.has(texture),
  };
  states.set(gl, state);
  return state;
}

export function sceneTracer(gl) {
  const { field, brush } = tracing(gl);
  const lines = gl.createFramebuffer(), painted = gl.createFramebuffer();
  const edges = gl.createTexture(), color = gl.createTexture();
  const nearest = gl.createSampler();
  for (const filter of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
    gl.samplerParameteri(nearest, filter, gl.NEAREST);
  for (const axis of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
    gl.samplerParameteri(nearest, axis, gl.CLAMP_TO_EDGE);
  const bind = (unit, texture, sampler = null) => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindSampler(unit, sampler);
    gl.bindTexture(gl.TEXTURE_2D, texture);
  };
  const state = glState(gl);
  const attachment = point => gl.getFramebufferAttachmentParameter(
    gl.FRAMEBUFFER, point, gl.FRAMEBUFFER_ATTACHMENT_OBJECT_NAME);
  let width, height, paint, depth, previous;
  function allocate(fbo, texture, w, h) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    bind(6, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE)
      throw Error("Cannot prepare the ink surface");
  }
  return {
    draw(marks, harbor = false) {
      const mode = harbor ? harborScene : paintedScene;
      const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
      const target = state.get(gl.FRAMEBUFFER_BINDING);
      const scissor = state.enabled(gl.SCISSOR_TEST), viewport = state.get(gl.VIEWPORT);
      try {
        if (w !== width || h !== height || target !== previous ||
            !state.live(paint) || !state.live(depth)) {
          paint = attachment(gl.COLOR_ATTACHMENT0);
          depth = attachment(gl.DEPTH_ATTACHMENT);
          previous = target;
          if (w !== width || h !== height) {
            allocate(lines, edges, w, h);
            allocate(painted, color, w, h);
            width = w;
            height = h;
          }
        }
        for (const flag of [gl.DEPTH_TEST, gl.SCISSOR_TEST, gl.BLEND, gl.CULL_FACE]) gl.disable(flag);
        gl.viewport(0, 0, w, h);
        gl.bindVertexArray(null);
        gl.bindFramebuffer(gl.FRAMEBUFFER, lines);
        bind(4, paint, nearest);
        bind(5, depth, nearest);
        field(w, h, mode);
        gl.bindFramebuffer(gl.FRAMEBUFFER, painted);
        bind(6, edges);
        brush(w, h, mode, .85);
        gl.colorMask(true, true, true, false);
        marks();
        gl.colorMask(true, true, true, true);
        gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, target);
        gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
        return color;
      } finally {
        gl.colorMask(true, true, true, true);
        gl.bindFramebuffer(gl.FRAMEBUFFER, target);
        for (let i = 4; i <= 7; i++) bind(i, null);
        gl.activeTexture(gl.TEXTURE0);
        gl.enable(gl.DEPTH_TEST);
        if (scissor) gl.enable(gl.SCISSOR_TEST);
        gl.viewport(...viewport);
      }
    },
    dispose() {
      gl.deleteSampler(nearest);
      gl.deleteTexture(color);
      gl.deleteTexture(edges);
      gl.deleteFramebuffer(lines);
      gl.deleteFramebuffer(painted);
    },
  };
}
