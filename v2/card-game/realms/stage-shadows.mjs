import { glState, link } from "../render/tracing.mjs";

const projectLight = `
uniform vec2 lightCenter;
uniform float lowSun;
vec3 toLight(vec3 p) {
  vec2 base=p.xz+(p.y-.65*step(1.001,lowSun))*vec2(.52,-.47)*max(1.,lowSun);
  return vec3((base-lightCenter)/7.5,-p.y*.1);
}`;

export const shade =
  projectLight +
  `
uniform highp sampler2DShadow sunDepth;
uniform bool castShadows;
uniform int propCount;
uniform vec4 contacts[6];

float shadowAt(vec3 p, vec3 n, float grain){
  vec3 sun=toLight(p+.018*n)*.5+.5;
  vec2 edge=smoothstep(vec2(.4),vec2(.499),abs(sun.xy-.5));
  float bias=.00067+.0011*(1.-abs(dot(n,normalize(vec3(-.52,1.,.47)))));
  sun.z-=bias;
  float spin=dot(p.xz+origin.xz,vec2(.73,1.21));
  mat2 turn=mat2(cos(spin),-sin(spin),sin(spin),cos(spin))*(1.6/1024.);
  vec2 disk[8]=vec2[8](vec2(-.94,-.4),vec2(.95,-.77),vec2(-.09,-.93),vec2(.34,.29),
    vec2(-.92,.46),vec2(.73,.69),vec2(-.24,.97),vec2(.18,-.37));
  float lit=0.;
  for(int i=0;i<8;i++)lit+=texture(sunDepth,sun+vec3(turn*disk[i],0.));
  lit*=.125;
  return (1.-max(edge.x,edge.y))*clamp(1.08*(1.-lit)+.1*(grain-.5),0.,1.);
}

float contact(vec3 p){
  float occlusion=0.;
  for(int i=0;i<6;i++){
    if(i>=propCount)break;
    vec4 foot=contacts[i];
    vec3 d=(p-foot.xyz)/foot.w;
    float level=1.-smoothstep(.03,.17,abs(d.y));
    float core=1.-smoothstep(.08,.46,length(d.xz*vec2(1.,1.35)));
    vec2 along=vec2(dot(d.xz,vec2(.75,-.66))-.38,dot(d.xz,vec2(.66,.75)));
    float tail=1.-smoothstep(.25,1.,length(along*vec2(1.35,3.1)));
    occlusion=max(occlusion,level*max(core,.68*tail));
  }
  return occlusion;
}

uniform vec4 flames[4];
vec3 flamePools(vec3 c, vec3 p, vec3 n, float daub, float flicker){
  float warmth=0.;
  for(int i=0;i<4;i++){
    if(flames[i].w<=0.)break;
    vec3 v=flames[i].xyz-p;
    float r2=dot(v*vec3(1.,.62,1.),v*vec3(1.,.62,1.));
    float reach=1.-smoothstep(0.,1.,r2/22.);
    float facing=.4+.6*max(0.,dot(n,v)*inversesqrt(r2+.05));
    warmth+=flames[i].w*reach*reach*facing/(.8+.4*r2);
  }
  warmth=min(.8,1.15*warmth*flicker);
  return c*(1.+vec3(2.7,1.25,.1)*warmth)+vec3(.24,.105,.015)*warmth*(.5+daub);
}
`;

export function flameLights(vertices) {
  const fires = [];
  for (let i = 0; i < vertices.length; i += 21) {
    const kind = vertices[i + 6], r = vertices[i + 3], g = vertices[i + 4], b = vertices[i + 5];
    if ((kind !== 3 && kind !== 4) || r < .85 || g > .94 || r - b < .34) continue;
    const at = [0, 1, 2].map((j) => (vertices[i + j] + vertices[i + 7 + j] + vertices[i + 14 + j]) / 3);
    const u = [0, 1, 2].map((j) => vertices[i + 7 + j] - vertices[i + j]);
    const v = [0, 1, 2].map((j) => vertices[i + 14 + j] - vertices[i + j]);
    const area = .5 * Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]);
    const fire = fires.find((f) => Math.hypot(f.at[0] - at[0], f.at[1] - at[1], f.at[2] - at[2]) < .8);
    if (!fire) fires.push({ at, area });
    else {
      const share = area / (fire.area + area || 1);
      fire.at = fire.at.map((n, j) => n + (at[j] - n) * share);
      fire.area += area;
    }
  }
  const lights = new Float32Array(16);
  fires.filter((f) => f.area > .006).sort((a, b) => b.area - a.area).slice(0, 4)
    .forEach((f, i) => lights.set([...f.at, Math.min(1, .5 + 2 * Math.sqrt(f.area))], 4 * i));
  return lights;
}

const vertex = `#version 300 es
precision highp float;
layout(location=0) in vec3 position;
${projectLight}
void main(){gl_Position=vec4(toLight(position),1.);}`;
const fragment = `#version 300 es
precision highp float;
uniform float visibility;
void main(){
  if(visibility<=fract(52.982*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715)))))discard;
}`;

export function nearFlames(parts, [x, y, z]) {
  const fires = [];
  for (const { flames, matrix, visibility = 1 } of parts) {
    if (!flames || matrix || visibility <= 0) continue;
    for (let i = 0; i < flames.length && flames[i + 3] > 0; i += 4)
      fires.push([flames[i], flames[i + 1], flames[i + 2], flames[i + 3] * visibility]);
  }
  const reach = ([a, b, c]) => Math.hypot(a - x, b - y, c - z);
  const lights = new Float32Array(16);
  fires.sort((a, b) => reach(a) - reach(b)).slice(0, 4).forEach((fire, i) => lights.set(fire, 4 * i));
  return lights;
}

export function sunMap(gl) {
  const program = link(gl, vertex, fragment);
  const center = gl.getUniformLocation(program, "lightCenter");
  const opacity = gl.getUniformLocation(program, "visibility");
  const stretch = gl.getUniformLocation(program, "lowSun");
  const depth = gl.createTexture(),
    target = gl.createFramebuffer();
  const side = 1024;
  gl.activeTexture(gl.TEXTURE8);
  gl.bindTexture(gl.TEXTURE_2D, depth);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, side, side);
  for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
    gl.texParameteri(gl.TEXTURE_2D, p, gl.LINEAR);
  for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
    gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
  gl.bindFramebuffer(gl.FRAMEBUFFER, target);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0);
  gl.drawBuffers([gl.NONE]);
  gl.readBuffer(gl.NONE);
  const ready = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  let last = [],
    previous, coverage = [], cast = 1;
  return {
    bind() {
      gl.activeTexture(gl.TEXTURE8);
      gl.bindSampler(8, null);
      gl.bindTexture(gl.TEXTURE_2D, depth);
    },
    render(parts, offset, lowSun = 1) {
      if (!ready) return false;
      if (cast === lowSun && previous?.[0] === offset[0] && previous[1] === offset[1] && parts.length === last.length &&
          parts.every((p, i) => p.faces === last[i] && p.visibility === coverage[i]))
        return true;
      const state = glState(gl);
      const framebuffer = state.get(gl.DRAW_FRAMEBUFFER_BINDING);
      const viewport = state.get(gl.VIEWPORT);
      const flags = [gl.SCISSOR_TEST, gl.CULL_FACE, gl.BLEND, gl.DEPTH_TEST].map(f => [f, state.enabled(f)]);
      const mask = state.get(gl.DEPTH_WRITEMASK), test = state.get(gl.DEPTH_FUNC);
      const clearDepth = state.get(gl.DEPTH_CLEAR_VALUE);
      try {
        gl.bindFramebuffer(gl.FRAMEBUFFER, target);
        for (const [flag] of flags) gl.disable(flag);
        gl.enable(gl.DEPTH_TEST);
        gl.depthMask(true);
        gl.depthFunc(gl.LESS);
        gl.clearDepth(1);
        gl.viewport(0, 0, side, side);
        gl.clear(gl.DEPTH_BUFFER_BIT);
        gl.useProgram(program);
        gl.uniform2fv(center, offset);
        gl.uniform1f(stretch, lowSun);
        for (const { faces, visibility = 1 } of parts) {
          if (visibility <= 0) continue;
          gl.uniform1f(opacity, visibility);
          gl.bindVertexArray(faces.vao);
          gl.drawArrays(gl.TRIANGLES, 0, faces.count);
        }
      } finally {
        gl.bindVertexArray(null);
        gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
        gl.viewport(...viewport);
        for (const [flag, on] of flags) (on ? gl.enable : gl.disable).call(gl, flag);
        gl.depthMask(mask);
        gl.depthFunc(test);
        gl.clearDepth(clearDepth);
      }
      last = parts.map(p => p.faces);
      coverage = parts.map(p => p.visibility);
      previous = offset;
      cast = lowSun;
      return true;
    },
    dispose() {
      gl.deleteFramebuffer(target);
      gl.deleteTexture(depth);
      gl.deleteProgram(program);
    },
  };
}
