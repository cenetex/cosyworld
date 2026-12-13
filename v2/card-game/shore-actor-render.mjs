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
uniform float turn;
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
  p.xz=spin*p.xz;
  n.xz=spin*n.xz;
  base=color;
  st=texcoord;
  portrait=part==0?smoothstep(1.28,1.55,position.y):0.;
  uv=view.zw+vec2(p.x/view.y,-p.y+.058*p.z)*view.x;
  gl_Position=vec4(uv*vec2(2.,-2.)+vec2(-1.,1.),-p.z*.72,1.);
}`;

const fragment = `#version 300 es
precision highp float;
precision highp int;
uniform int part;
uniform bool isLamp;
uniform sampler2D paint;
uniform vec3 wick;
uniform float lit,night,standing;
uniform vec4 gem;
uniform vec4 view;
in vec3 p,n,base;
in vec2 uv,st;
in float portrait;
out vec4 pixel;
const vec3 amber=vec3(1.,.60,.25);
float glow(vec2 v){return exp(-dot(v,v));}
void main(){
  vec2 world=(uv-view.zw)*vec2(view.y,-1.)/view.x;
  vec2 light=world-vec2(wick.x,wick.y-.058*wick.z);
  if(part<0){
    vec2 disk=vec2(world.x,world.y*5.1)/.462;
    float r=length(disk), edge=length(disk+vec2(0.,.50));
    float w=clamp(fwidth(r)*.58,.008,.19);
    float shade=.79*glow((world+vec2(.012,.064*standing))/vec2(.394,.073));
    float power=lit*(.58*glow(light/.078)+.16*glow(light/.17));
    if(standing<=0.||min(r,edge)>1.66){
      pixel=vec4(amber*power,max(shade,power));
      return;
    }
    float x=clamp(disk.x,-1.,1.);
    float angle=atan(disk.y,disk.x);
    float skirt=length(vec2(disk.x,disk.y-clamp(disk.y,-.50,0.)));
    float cover=standing*(1.-smoothstep(1.-w,1.+w,skirt));
    float top=1.-smoothstep(.97-w,.97+w,r);
    float lightBand=.29+.39*pow(max(0.,1.-abs(x+.52)),7.)+.14*cos(7.*x);
    vec3 gold=vec3(1.,.69,.31);
    vec3 metal=gold*lightBand;
    vec3 enamel=mix(vec3(.046,.056,.098),gem.rgb*.31,.41+.27*x);
    vec3 bevel=metal*(.59+.32*cos(42.*x))+gold*.46*smoothstep(.88,.99,edge);
    vec3 face=enamel*(.79+.34*disk.y)+gem.rgb*gem.w*.24;
    float inset=1.-smoothstep(.021,.022+w,abs(r-.70));
    float ticks=smoothstep(.73,.95,cos(24.*angle))*smoothstep(.71,.84,r);
    face=mix(face,gold*(.61-.27*x),max(inset*.62,ticks));
    face=mix(face,gold*(.95-.48*x),smoothstep(.86-w,.86+w,r));
    vec3 baseColor=mix(bevel,face,top);
    float jewel=abs(disk.x)*4.9+abs(disk.y+1.23)*2.53;
    baseColor=mix(baseColor,gold,1.-smoothstep(.86,1.,jewel));
    baseColor=mix(baseColor,gem.rgb,1.-smoothstep(.38,.68,jewel));
    baseColor*=1.-.82*glow(world/vec2(.23,.049));
    float ring=gem.w*standing*exp(-abs(skirt-1.03)*8.5);
    pixel=vec4(baseColor*cover+amber*power+gem.rgb*ring,
      max(max(power,ring),cover+(1.-cover)*shade));
    return;
  }
  vec3 N=normalize(n), L=wick-p;
  vec3 key=normalize(vec3(-.48,.82,.64));
  float sun=dot(N,key), diffuse=smoothstep(-.4,.85,sun);
  float rim=pow(max(0.,1.-abs(N.z)),3.);
  vec3 sky=mix(vec3(1.05,1.,.97),vec3(.76,.87,1.23),night);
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
  rgb+=rim*(vec3(.32,.48,.83)*max(0.,-N.x)+vec3(.88,.46,.23)*max(0.,N.x))
       *(.55+.48*max(0.,N.y));
  rgb+=gem.rgb*gem.w*rim*.41;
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
      "gem",
      "standing",
      "part",
      "lit",
      "turn",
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
  const soles = 0.908;
  return ({ name, time, prior, mix, turn, lamp, lit, night, selected }) => {
    const grip = model.pose(time, name, prior, mix);
    const c = Math.cos(turn),
      s = Math.sin(turn);
    const { drawingBufferWidth: width, drawingBufferHeight: h } = gl;
    const ratio = width / h;
    const scale = Math.min(0.88 / height, 0.81 * ratio);
    const x = grip[12] * c + grip[14] * s,
      y = grip[13],
      z = grip[14] * c - grip[12] * s;
    gl.viewport(0, 0, width, h);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniform4f(u.view, scale, ratio, 0.5, soles);
    gl.uniform4f(u.gem, ...accent, Number(!!selected));
    gl.uniform1f(u.standing, name.startsWith("Walk") ? 1 - mix : 1);
    gl.uniform3f(
      u.wick,
      x - 0.191 * (c * grip[4] + s * grip[6]),
      y - 0.191 * grip[5],
      z - 0.191 * (c * grip[6] - s * grip[4]),
    );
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
    return [scale * x, soles + scale * (-y + 0.058 * z)];
  };
}
