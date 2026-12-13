import { placement } from "./shore-route.mjs";
import { shoreRig } from "./shore-rig.mjs";

const vertex = `#version 300 es
precision highp float;
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in vec3 color;
layout(location=3) in vec4 joints;
layout(location=4) in vec4 weights;
layout(location=5) in vec2 texcoord;
uniform mat4 bones[36], grip;
uniform int part;
uniform bool isLamp;
uniform vec4 view;
uniform float turn, stride;
uniform vec3 ray;
out vec3 p,n,base;
out vec2 uv,st;
out float portrait;
void main(){
  if(part<0){
    uv=vec2(gl_VertexID==1?2.:0.,gl_VertexID==2?2.:0.);
    gl_Position=vec4(uv*vec2(2.,-2.)+vec2(-1.,1.),.99,1.);
    return;
  }
  ivec4 j=ivec4(joints);
  mat4 skin=isLamp ? grip :
    bones[j.x]*weights.x+bones[j.y]*weights.y+bones[j.z]*weights.z+bones[j.w]*weights.w;
  p=(skin*vec4(position,1.)).xyz;
  n=mat3(skin)*normal;
  mat2 spin=mat2(cos(turn),-sin(turn),sin(turn),cos(turn));
  p.z*=1.+stride*.26*(1.-smoothstep(.41,.97,p.y));
  p.xz=spin*p.xz;
  n.xz=spin*n.xz;
  base=color;
  st=texcoord;
  portrait=part==0?smoothstep(1.28,1.55,position.y):0.;
  vec2 projection=(p.xy+ray.xy*p.z)/max(.42,1.-ray.z*p.z);
  uv=view.zw+vec2(projection.x/view.y,-projection.y)*view.x;
  gl_Position=vec4(uv*vec2(2.,-2.)+vec2(-1.,1.),-p.z*.72,1.);
}`;

const fragment = `#version 300 es
precision highp float;
precision highp int;
uniform int part;
uniform bool isLamp;
uniform sampler2D paint;
uniform vec3 wick, footL, footR;
uniform float lit,night;
uniform vec3 ray;
uniform vec4 edgeLight;
uniform vec4 view;
in vec3 p,n,base;
in vec2 uv,st;
in float portrait;
out vec4 pixel;
const vec3 amber=vec3(1.,.60,.25);
float glow(vec2 v){return exp(-dot(v,v));}
float sole(vec2 world,vec3 foot) {
  vec2 contact = (vec2(foot.x,0.)+ray.xy*foot.z)/max(.42,1.-ray.z*foot.z);
  return glow((world-contact)/vec2(.123,.029+abs(ray.y)*.076))*exp(-14.*foot.y);
}
void main(){
  vec2 world=(uv-view.zw)*vec2(view.y,-1.)/view.x;
  vec2 light=world-(wick.xy+ray.xy*wick.z)/max(.42,1.-ray.z*wick.z);
  if(part<0){
    float contact=max(sole(world,footL),sole(world,footR));
    float penumbra=glow((world+vec2(.035,.023))/vec2(.375,.078));
    float shade=min(.86,.72*contact+.27*penumbra);
    float power=lit*(.58*glow(light/.078)+.16*glow(light/.17));
    pixel=vec4(amber*power+vec3(.019,.013,.034)*shade,max(power,shade));
    return;
  }
  vec3 N=normalize(n), L=wick-p;
  vec3 key=normalize(vec3(-.48,.82,.64));
  float sun=dot(N,key), diffuse=smoothstep(-.4,.85,sun);
  float rim=pow(max(0.,1.-abs(N.z)),3.);
  vec3 sky=mix(vec3(.97,.94,.96),vec3(.76,.87,1.23),night);
  vec3 albedo=pow(max(base*texture(paint,st).rgb,vec3(.001)),vec3(.455));
  float fill=.37+.32*smoothstep(-.31,.03,sun)+.30*max(sun,0.);
  vec3 rgb=albedo*sky*fill+vec3(.15,.26,.39)*rim*max(0.,sun+.32);
  float warm=lit/(1.+6.*dot(L,L));
  float facing=dot(N,normalize(L));
  rgb+=amber*warm*((.23+1.38*max(facing,0.))*albedo+rim*.4);
  if(portrait>0.){
    float skin=smoothstep(.09,.31,base.r-base.b);
    float spec=pow(max(0.,dot(N,normalize(key+vec3(0.,0.,1.)))),23.);
    vec3 face=albedo*sky*(.42+.62*diffuse)+vec3(.065,.091,.111)*spec;
    face+=amber*warm*albedo*(.23+1.33*smoothstep(-.24,1.,facing));
    rgb=mix(rgb,face,.84*portrait*skin);
    rgb+=portrait*vec3(.22,.19,.17)*smoothstep(.45,.87,min(base.g,base.b));
  }
  rgb+=rim*(vec3(.18,.31,.51)*max(0.,-N.x)+vec3(.62,.31,.14)*max(0.,N.x))
       *(.55+.48*max(0.,N.y));
  rgb+=edgeLight.rgb*edgeLight.w*rim*.61;
  if(part==1||isLamp) rgb+=amber*(.12+pow(max(0.,N.y),5.)*.52);
  if(isLamp&&base.r>.88) rgb=mix(vec3(.16,.19,.23),albedo*1.32,lit);
  pixel=vec4(rgb+lit*amber*glow(light/.079)*.36*step(p.z,wick.z+.14),1.);
}`;

function uniforms(gl) {
  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
      throw new Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS))
    throw new Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  return Object.fromEntries(
    [
      "bones",
      "view",
      "grip",
      "wick",
      "footL",
      "footR",
      "edgeLight",
      "part",
      "lit",
      "turn",
      "stride",
      "ray",
      "night",
      "isLamp",
    ].map((name) => [name, gl.getUniformLocation(program, name)]),
  );
}

export async function createPortrait(gl, id, bytes, prop) {
  const model = await shoreRig(gl, bytes);
  const lantern = await shoreRig(gl, prop);
  const u = uniforms(gl);
  gl.enable(gl.DEPTH_TEST);
  gl.clearColor(0, 0, 0, 0);
  const height = { vale: 1.78, moth: 1.69, keeper: 1.97 }[id];
  const accent = {
    vale: [0.19, 0.91, 1],
    moth: [1, 0.68, 0.14],
    keeper: [1, 0.24, 0.41],
  }[id];
  let lastTurn,
    lastTime,
    glance = 0;
  return ({
    name,
    time,
    prior,
    mix,
    turn,
    lamp,
    lit,
    night,
    selected,
    combat,
    reduced,
    preview,
    now,
  }) => {
    const route = gl.canvas.closest("[data-combat]")
      ? null
      : placement.get(gl.canvas.closest(".portrait"));
    const strength = route?.stride ?? 0;
    const seconds = Math.min(0.12, Math.max(0, (now - lastTime) / 1000));
    const ease = reduced || lastTime == null ? 1 : 1 - Math.exp(-11 * seconds);
    lastTime = now;
    const aim = !combat && !route?.walking && !reduced ? preview || 0 : 0;
    glance += (aim - glance) * ease;
    const acting =
      combat ||
      (Math.abs(glance) > 0.005
        ? {
            Head: [-3 * Math.abs(glance), -23 * glance, 0],
            Chest: [0, -5 * glance, 0],
          }
        : null);
    const near = (a, b) => b + Math.atan2(Math.sin(a - b), Math.cos(a - b));
    if (route?.walking) {
      name = id === "vale" && !lamp ? "Walk Empty" : "Walk";
      prior = { name: id === "vale" && !lamp ? "Ground Idle" : "Idle", time };
      mix = strength;
      time = route.time;
      const facing = near(route.turn, lastTurn ?? turn);
      const rest = near(turn, lastTurn ?? turn);
      turn = rest + (facing - rest) * route.pivot;
    } else if (route && !combat && lastTurn != null) {
      turn = lastTurn + (near(turn, lastTurn) - lastTurn) * ease;
    }
    lastTurn = turn;
    gl.uniform1f(u.stride, strength);
    const [rayX, rayY, rayZ] = route?.ray ?? [0, -0.058, 0];
    gl.uniform3f(u.ray, rayX, rayY, rayZ);
    const grip = model.pose(time, name, prior, mix, acting);
    const c = Math.cos(turn),
      s = Math.sin(turn);
    const { drawingBufferWidth: width, drawingBufferHeight: h } = gl;
    const ratio = width / h;
    const soles = route ? 0.88 : 0.908;
    const scale = Math.min((route ? 0.815 : 0.88) / height, 0.81 * ratio);
    const left = model.soles[0](),
      right = model.soles[1]();
    const ground = Math.min(left[1], right[1]);
    for (let k = 13; k < model.skin.length; k += 16) model.skin[k] -= ground;
    grip[13] -= ground;
    function contact(location, [x, y, z]) {
      z *= 1 + 0.26 * strength;
      gl.uniform3f(location, c * x + s * z, y - ground, c * z - s * x);
    }
    contact(u.footL, left);
    contact(u.footR, right);
    const x = grip[12] * c + grip[14] * s,
      y = grip[13],
      z = grip[14] * c - grip[12] * s;
    gl.viewport(0, 0, width, h);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniform4f(u.view, scale, ratio, 0.5, soles);
    gl.uniform4f(u.edgeLight, ...accent, Number(!!selected));
    const wx = x - 0.191 * (c * grip[4] + s * grip[6]),
      wy = y - 0.191 * grip[5],
      wz = z - 0.191 * (c * grip[6] - s * grip[4]);
    gl.uniform3f(u.wick, wx, wy, wz);
    if (route && lamp && lit) {
      const { point, yaw } = route;
      route.wick = [
        point.x + Math.cos(yaw) * wx - Math.sin(yaw) * wz,
        point.y + wy,
        point.z + Math.sin(yaw) * wx + Math.cos(yaw) * wz,
      ];
    }
    gl.uniform1f(u.turn, turn);
    gl.uniform1f(u.lit, Number(lamp && lit));
    gl.uniform1f(u.night, Number(night));
    gl.uniformMatrix4fv(u.bones, false, model.skin);
    gl.uniform1i(u.part, -1);
    gl.uniform1i(u.isLamp, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    model.draw(u.part);
    if (lamp) {
      gl.uniformMatrix4fv(u.grip, false, grip);
      gl.uniform1i(u.isLamp, 1);
      lantern.draw(u.part);
    }
    const factor = scale / Math.max(0.42, 1 - rayZ * z);
    return [factor * (x + rayX * z), soles - factor * (y + rayY * z)];
  };
}
