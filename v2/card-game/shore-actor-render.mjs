import { vertex } from "./black-pond/light.mjs";
import { valeModel } from "./black-pond/vale.mjs";

// Keep the game model's skinning and vertex colours. Only the figure, the
// pool of light around the wick and foot contact shadows go in this layer.
const fragment = `#version 300 es
precision highp float;
precision highp int;
uniform int part;
uniform vec3 lamp,soles[4];
uniform float turn,lit,night;
uniform vec4 view;
in vec3 p,n,base;
in vec2 uv;
in float portrait;
out vec4 pixel;
const vec3 amber=vec3(1.,.60,.25);
float glow(vec2 v){return exp(-dot(v,v));}
void main(){
  vec3 wick=lamp+vec3(0.,.082,0.);
  vec2 world=(uv-view.zw)*vec2(view.y,-1.)/view.x;
  vec2 light=world-vec2(wick.x,wick.y-.058*wick.z);
  if(part<0){
    float shade=0.;
    for(int i=0;i<4;i++){
      vec3 foot=soles[i];
      foot.xz=mat2(cos(turn),-sin(turn),sin(turn),cos(turn))*foot.xz;
      vec2 at=vec2(foot.x,-.058*foot.z);
      shade=max(shade,.8*exp(-25.*max(0.,foot.y))*glow((world-at)/vec2(.096,.023)));
    }
    float power=lit*(.58*glow(light/.078)+.16*glow(light/.17));
    pixel=vec4(amber*power,max(power,shade));
    return;
  }
  vec3 N=normalize(n), L=wick-p;
  vec3 key=normalize(vec3(-.48,.82,.64));
  float sun=dot(N,key), diffuse=smoothstep(-.4,.85,sun);
  float rim=pow(max(0.,1.-abs(N.z)),3.);
  vec3 sky=mix(vec3(1.05,1.,.97),vec3(.76,.87,1.23),night);
  vec3 albedo=pow(max(base,vec3(.001)),vec3(.455));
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
  if(part>0) rgb+=amber*(.12+pow(max(0.,N.y),5.)*.52);
  if(part==2&&base.r>.88) rgb=mix(vec3(.16,.19,.23),albedo*1.32,lit);
  pixel=vec4(rgb+lit*amber*glow(light/.079)*.36*step(p.z,wick.z+.14),1.);
}`;

function uniforms(gl) {
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS))
    throw new Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  return Object.fromEntries(
    ["bones", "view", "propView", "lamp", "part", "lit", "turn", "night", "soles"]
      .map((name) => [name, gl.getUniformLocation(program, name)]),
  );
}

export function createValePortrait(gl, bytes) {
  const model = valeModel(gl, bytes);
  const u = uniforms(gl);
  gl.enable(gl.DEPTH_TEST);
  gl.clearColor(0, 0, 0, 0);
  return ({ name, time, prior, mix, turn, lamp, lit, night }) => {
    const [x, y, z] = model.pose(time, name, prior, mix);
    const c = Math.cos(turn), s = Math.sin(turn);
    const { drawingBufferWidth: width, drawingBufferHeight: height } = gl;
    const ratio = width / height;
    const scale = Math.min(0.525, 0.81 * ratio);
    gl.viewport(0, 0, width, height);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniform4f(u.view, scale, ratio, 0.48, 0.975);
    gl.uniform4f(u.propView, scale, turn, 0.48, 0.975);
    gl.uniform3f(u.lamp, x * c + z * s, y, z * c - x * s);
    gl.uniform1f(u.turn, turn);
    gl.uniform1f(u.lit, Number(lamp && lit));
    gl.uniform1f(u.night, Number(night));
    gl.uniform3fv(u.soles, model.feet);
    gl.uniformMatrix4fv(u.bones, false, model.skin);
    gl.uniform1i(u.part, -1);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    model.draw(u.part, lamp);
  };
}
