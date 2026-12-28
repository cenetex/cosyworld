import { amber, castPalette } from "./stage-palette.mjs";
import { portraitCenter } from "./render/seated.mjs";
import { actorHeight, placement, playable } from "./shore-route.mjs";
import { expressionTrack } from "./live-expression.mjs";
import { gaitOf, gaitPose, idleTime, strideStretch } from "./shore-gait.mjs";
import { shoreRig } from "./shore-rig.mjs";
import { accessoryKit, wornAccessories } from "./shore-accessories.mjs";
import { propKit, propMount } from "./shore-props.mjs";
import { brush, paintVertex, paintFragment } from "./render/paint.mjs";
import { pen, prepen, strokePart } from "./render/surface-ink.mjs";
import { spiritPaths } from "./render/spirits.mjs";
import { characterPaths } from "./render/portrait-paths.mjs";
import { lampPaths } from "./render/lamp-paths.mjs";
import { link, prelink, tracer } from "./render/tracing.mjs";

const vertex = `#version 300 es
precision highp float;
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in vec3 color;
layout(location=3) in vec4 joints;
layout(location=4) in vec4 weights;
layout(location=5) in vec2 texcoord;
uniform mat4 bones[48], grip, mount;
uniform bool resting, rigid;
uniform int part;
uniform bool isLamp;
layout(location=8) in vec4 fibre;
out vec4 fibers, inkPosition;
${paintVertex}
uniform vec4 view;
uniform float turn, stride;
uniform vec4 lens;
uniform float rootY;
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
  mat4 skin=isLamp ? grip : rigid ? mount :
    bones[j.x]*weights.x+bones[j.y]*weights.y+bones[j.z]*weights.z+bones[j.w]*weights.w;
  p=(skin*vec4(position,1.)).xyz;
  if(resting) p.y=max(p.y,.002);
  n=mat3(skin)*normal;
  mat2 spin=mat2(cos(turn),-sin(turn),sin(turn),cos(turn));
  bool body=part==0 && !rigid && !isLamp;
  paintCoordinates(body);
  followSkin(100.*(position-restPosition),normal,normalize(transpose(mat3(skin))*vec3(-sin(turn),0.,cos(turn))));
  fibers=body?vec4(mat3(skin)*fibre.xyz,fibre.w):vec4(0.);
  fibers.xz=spin*fibers.xz;
  shellDir=body?mat3(skin)*headOffset():vec3(0.);
  shellDir.xz=spin*shellDir.xz;
  p.z*=1.+stride*.26*(1.-smoothstep(.41,.97,p.y));
  p.xz=spin*p.xz;
  n.xz=spin*n.xz;
  base=color;
  st=texcoord;
  portrait=body?smoothstep(1.28,1.55,position.y):0.;
  vec2 projection=(p.xy+ray.xy*p.z)/max(.42,1.-ray.z*p.z);
  uv=view.zw+vec2(projection.x/view.y,-projection.y)*view.x;
  if(lens.w==0.){
    gl_Position=vec4(uv*vec2(2.,-2.)+vec2(-1.,1.),-p.z*.72,1.);
  }else{
    float depth=1./ray.z-p.z;
    vec2 offset=ray.xy/ray.z+p.xy;
    offset.y+=(lens.w-1.)*(rootY+p.y);
    vec2 clip=2.*lens.xy*offset+vec2(0.,2.*lens.z-1.)*depth;
    gl_Position=vec4(clip,depth-.2,depth);
  }
  inkPosition=gl_Position.w>.1 ? vec4(gl_Position.xyz/gl_Position.w,gl_Position.w) : vec4(0.,0.,2.,0.);
}`;

const fragment = `#version 300 es
precision highp float;
precision highp int;
uniform int part;
uniform bool isLamp, rigid;
uniform sampler2D paint;
uniform vec3 wick, footL, footR;
uniform float lit,night;
uniform vec3 ray;
uniform vec4 edgeLight;
uniform float keyLight;
uniform vec4 source, fillLamp, carried;
uniform vec4 air, water;
uniform float rootY;
uniform vec3 moonlight;
uniform float presence;
uniform bool shade;
uniform vec4 view;
in vec3 p,n,base;
in vec2 uv,st;
in float portrait;
out vec4 pixel;
const vec3 amber=${amber};
const vec3 honey=amber;
const int quality=2;
uniform bool human, harbor;
in vec4 fibers;
float spot(vec2 v){return exp(-dot(v,v));}
${paintFragment}
const int eyeGlint=3;
float glow(vec2 v){return exp(-dot(v,v));}
vec3 spill(vec4 location,vec3 N,vec3 albedo,float rim){
  vec3 v=location.xyz-p;
  float d2=max(dot(v,v),.003);
  float face=dot(N,v*inversesqrt(d2));
  return amber*location.w*(albedo*(.12+.61*smoothstep(-.24,1.,face))+
           rim*.14*smoothstep(-.52,.4,face))/(.54+d2);
}
vec3 quayPaint(vec3 c,vec3 dye,vec3 N,float rim){
  if(panel==2 || panel==3) return c;
  float fabric=fibers.w<0. ? 1. : 0.;
  vec2 grain=fibers.w!=0. ? vec2(0.) : dryBrush();
  float dry=grain.x*.074+grain.y*.133;
  float key=smoothstep(-.6,.87,dot(N,normalize(vec3(-.56,.72,.54)))+dry);
  key=mix(key,smoothstep(.4,.46,key),.7*fabric);
  float linen=smoothstep(.58,.86,dye.g)*smoothstep(.5,.77,dye.b);
  float skin=(panel==1 || panel==4) ? 1. :
    (part==0 && fibers.w==0. ? smoothstep(.12,.29,dye.r-dye.b)*(1.-linen) : 0.);
  float blue=smoothstep(.04,.21,dye.b-dye.r);
  vec3 light=mix(vec3(.39,.41,.64),vec3(1.,.94,.84),key);
  vec3 wash=dye*light;
  float blend=fibers.w>0. ? .18 : mix(.45+.21*linen,.39,skin);
  c=mix(c,wash,blend);
  c*=mix(vec3(.92,.93,.98),vec3(1.02,1.,.95),skin);
  c+=vec3(.036,.035,.078)*(1.-key);
  c+=vec3(-.038,.054,.082)*blue;
  float edge=(1.-smoothstep(.08,.26,abs(N.z)))*smoothstep(-.2,.82,-N.x);
  c+=vec3(.69,.373,.109)*edge*(.83+dry);
  return c+dry*(.4+.7*c);
}

vec2 floorPoint(vec3 foot){
  return (vec2(foot.x,0.)+ray.xy*foot.z)/max(.42,1.-ray.z*foot.z);
}
float sole(vec2 delta,float height){
  float lift=max(0.,height);
  vec2 radius=vec2(.103,.024+abs(ray.y)*.076)+lift*vec2(.34,.14);
  return glow(delta/radius)*exp(-11.*lift);
}
void main(){
  vec2 world=(uv-view.zw)*vec2(view.y,-1.)/view.x;
  vec2 light=world-(wick.xy+ray.xy*wick.z)/max(.42,1.-ray.z*wick.z);
  if(part<0){
    vec2 left=floorPoint(footL),right=floorPoint(footR);
    float contact=max(sole(world-left,footL.y),sole(world-right,footR.y));
    vec2 center=.5*(left+right);
    float away=mix(.035,(center.x-wick.x)*.24,lit);
    float penumbra=glow((world-center-vec2(away,.008))/vec2(.26+.28*abs(left.x-right.x),.066));
    float shade=mix(.31*penumbra,.86,contact);
    float power=lit*(.58*glow(light/.078)+.16*glow(light/.17));
    pixel=vec4(amber*power+vec3(.055,.052,.072)*shade,max(power,.64*shade));
    if(pixel.a<.001) discard;
    return;
  }
  vec3 N=n*inversesqrt(max(dot(n,n),1e-8)), L=wick-p;
  vec3 key=normalize(vec3(.52*keySide,.71,.77));
  float sun=dot(N,key);
  float diffuse=.65*smoothstep(-.09,.05,sun)+.35*smoothstep(.56,.72,sun);
  vec3 toEye=vec3(-ray.xy,1.)-ray.z*p;
  vec3 eye=toEye*inversesqrt(max(dot(toEye,toEye),1e-8));
  // Hair takes its rim from the head-shaped shell, so rim and selection light
  // trace the hairdo's outline instead of lighting every lock's edges.
  float shellNear=1.-smoothstep(15.,28.,length(paper*vec3(1.,.87,1.)));
  vec3 rimN=human && !rigid && !isLamp && fibers.w>0. && dot(shellDir,shellDir)>.01
    ? normalize(mix(N,normalize(shellDir),.86*shellNear)) : N;
  float rim=pow(max(1e-5,1.-abs(dot(N,eye))),2.25);
  rim=min(rim,pow(max(1e-5,1.-abs(dot(rimN,eye))),2.25));
  vec3 sky=mix(vec3(.97,.94,.96),vec3(.84,.94,1.15),night);
  vec3 albedo=pow(max(base*texture(paint,st).rgb,vec3(.001)),vec3(.455));
  float warm=lit/(1.+3.*dot(L,L));
  vec3 lampDir=L*inversesqrt(max(dot(L,L),1e-8));
  float facing=dot(N,lampDir);
  vec3 fill=sky*mix(vec3(.29,.34,.435),vec3(.98,.96,.92),diffuse);
  vec3 rgb=albedo*fill;
  rgb+=amber*warm*((.13+.89*smoothstep(-.31,1.,facing))*albedo+rim*.15);
  bool character=human && !rigid && !isLamp;
  if(character) {
    hairShell=shellDir;
    rgb=painted(N,albedo,lampDir,warm);
  }else if(portrait>0.){
    float skin=smoothstep(.09,.34,base.r-base.b);
    float spec=pow(max(1e-5,dot(N,normalize(key+vec3(0.,0.,1.)))),16.);
    vec3 soft=sky*mix(vec3(.49,.385,.39),vec3(1.08,.99,.99),diffuse);
    vec3 face=albedo*soft+vec3(.072,.063,.055)*spec;
    face+=amber*warm*albedo*(.14+.59*smoothstep(-.34,1.,facing));
    rgb=mix(rgb,face,portrait*skin);
  }
  bool quay=harbor && character;
  float halo=character ? 0. : rim;
  if(quay) rgb=quayPaint(rgb,albedo,N,rim);
  else if(character){
    float outer=smoothstep(.55,.85,rim)*smoothstep(.08,.5,-keySide*N.x)*smoothstep(-.35,.05,N.y)
      *smoothstep(.86,1.06,p.y);
    rgb+=outer*mix(vec3(.45,.33,.21),vec3(.2,.32,.5),night);
  }else{
    rgb+=rim*(vec3(.19,.28,.40)*max(0.,-N.x)+vec3(.48,.27,.13)*max(0.,N.x))
         *(.55+.47*max(0.,N.y));
    rgb+=vec3(.072,.13,.19)*rim*max(0.,sun+.28);
  }
  float selectRim=(human && !rigid && !isLamp) ? smoothstep(.45+.27*closeup,.85+.1*closeup,rim)*(1.-.5*closeup) : rim;
  rgb+=edgeLight.rgb*edgeLight.w*selectRim*.61;
  if(part==1||isLamp) rgb+=amber*(.081+pow(max(1e-5,N.y),5.)*.42);
  if(isLamp&&base.r>.88) rgb=mix(vec3(.16,.19,.23),albedo*1.32,lit);
  if(presence>=0.){
    if(character && (panel==1 || panel==4 || fibers.w>0.)){
      float distant=smoothstep(1.9,4.8,1./gl_FragCoord.w);
      vec3 bounce=mix(vec3(1.,.76,.53),vec3(.54,.74,1.),night);
      float plane=smoothstep(-.25,.75,dot(N,eye));
      rgb+=distant*bounce*(fibers.w>0. ? vec3(.095*halo) : .18*albedo*plane);
    }
    float skyEdge=max(0.,dot(moonlight,N));
    rgb*=mix(vec3(.97,.97,1.02),quay ? vec3(.94,.94,1.) : vec3(.87,.92,1.06),night);
    vec3 edgeHue=mix(vec3(1.,.82,.58),vec3(.61,.79,1.),night);
    rgb+=edgeHue*skyEdge*(.245*halo+.097*albedo)*(quay ? .55 : 1.)*(character ? 1.-.6*closeup : 1.);
    if(character && (panel==1 || panel==4)){
      float cheek=smoothstep(-.31,.86,dot(N,normalize(vec3(.64,.23,.73))));
      float soft=cheek*(1.-smoothstep(-.33,.46,sun))*smoothstep(.12,.76,dot(N,eye));
      rgb+=(1.-.6*closeup)*soft*albedo*mix(vec3(.063,.068,.077),vec3(.104,.106,.124),night);
    }
    vec3 warmSpill=spill(source,N,albedo,rim)+spill(fillLamp,N,albedo,rim);
    rgb+=warmSpill*(quay ? .61 : 1.);
    if(lit==0. && carried.w>0.) rgb+=spill(carried,N,albedo,rim);
    float bank=step(0.,water.w)*(1.-smoothstep(.08,1.65,rootY+p.y));
    vec3 bounce=mix(air.rgb*.31,mix(water.rgb,air.rgb,.32),bank);
    float underside=smoothstep(-.18,.85,-N.y);
    rgb+=bounce*(.12+.36*albedo)*(.72*underside+.28*halo)*(quay ? .68 : 1.)*(character ? 1.-.6*closeup : 1.);
    rgb*=mix(vec3(.62,.67,.76),vec3(1.),smoothstep(.0,.21,p.y));
  }
  if(lit>0.) rgb+=lit*amber*glow(light/.079)*.24*step(p.z,wick.z+.14);
  if(keyLight!=0. && !isLamp){
    float face=smoothstep(1.09,1.5,p.y);
    float key=smoothstep(-.21,.33,dot(N,normalize(vec3(.58*keySide,.44,.74))));
    vec3 highlight=mix(vec3(1.,.85,.69),vec3(.80,.90,1.),night);
    rgb*=1.+min(0.,keyLight)*.32;
    rgb+=max(0.,keyLight)*(character ? 1.-.7*closeup : 1.)*(highlight*albedo*key*(.08+.32*face)
      +vec3(.11,.21,.36)*halo*smoothstep(.1,.8,N.x));
  }
  if(!isLamp){
    float knee=character ? .76 : .61;
    vec3 excess=max(rgb-knee,vec3(0.));
    rgb=min(rgb,vec3(knee))+(.98-knee)*excess/(.98-knee+excess);
    if(presence>=0. && character) rgb*=1.-.2*closeup*night;
    if(presence>=0. && character) rgb=max(vec3(0.),mix(vec3(dot(rgb,vec3(.28,.58,.14))),rgb,1.+.24*closeup*(1.-night)));
    if(presence>=0. && character && (panel==1 || panel==4)) rgb*=mix(vec3(1.),mix(vec3(1.08,.85,.74),vec3(1.04,.84,.72),night),closeup);
    if(part==eyeGlint) rgb=max(rgb,vec3(.94,.88,.76));
  }
  float dither=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
  if(presence>=0. && presence<1. && dither>=presence)discard;
  if(shade && dither>.76)discard;
  if(shade)rgb=mix(rgb,vec3(.18,.29,.43)+vec3(.60,.86,1.)*(rim+.4*diffuse),.72);
  if(presence>=0.){
    float d=1./gl_FragCoord.w;
    float low=1.-smoothstep(.1,1.74,rootY+p.y);
    float mist=low*step(.05,air.w)*smoothstep(.05,.21,air.w)*smoothstep(7.,19.,d);
    vec3 haze=mix(air.rgb,vec3(1.,.78,.54),.48*max(0.,air.r-air.b));
    rgb=mix(rgb,haze,air.w*smoothstep(7.,44.,d)+.24*mist);
  }
  pixel=vec4(rgb,panel==4 ? 254./255. : 1.);
}`;

function uniforms(gl) {
  const program = link(gl, vertex, fragment, "inkPosition");
  const locations = Object.fromEntries(
    [
      "lens",
      "rootY",
      "air", "water",
      "source",
      "fillLamp",
      "carried",
      "moonlight",
      "presence",
      "shade",
      "bones", "mount", "rigid",
      "resting",
      "view",
      "grip",
      "wick",
      "footL",
      "footR",
      "edgeLight", "keyLight",
      "part",
      "vertexOffset",
      "lit",
      "turn",
      "stride",
      "ray",
      "night",
      "isLamp",
      "brushMap",
      "human", "harbor",
      "dusk", "closeup", "keySide", "noseEdge", "gape",
    ].map((name) => [name, gl.getUniformLocation(program, name)]),
  );
  const tile = brush(gl, locations);
  return { program, ...locations, tile, bind: pen(gl) };
}

const shaders = new WeakMap();
const heights = new WeakMap();
function canvasHeight(canvas) {
  if (!heights.has(canvas)) {
    heights.set(canvas, canvas.clientHeight);
    if (typeof ResizeObserver === "function" && canvas.nodeType === 1)
      new ResizeObserver(() => heights.set(canvas, canvas.clientHeight)).observe(canvas);
  }
  return heights.get(canvas);
}
function illuminate(gl, u, route, { lights, shadows, air, water }) {
  gl.uniform4fv(u.air, air);
  gl.uniform4fv(u.water, water);
  const { point, yaw } = route;
  const c = Math.cos(yaw),
    s = Math.sin(yaw);
  const local = (location, x, y, z, power) => {
    const dx = x - point.x,
      dz = z - point.z;
    gl.uniform4f(
      location,
      c * dx + s * dz,
      y - point.y,
      c * dz - s * dx,
      power,
    );
  };
  let best = Infinity,
    next = Infinity,
    nearest = lights[0] ?? [0, 0, 0, 0],
    second = lights[1] ?? [0, 0, 0, 0];
  for (let i = 0; i < lights.length; i++) {
    const [x, , z] = lights[i];
    const d = (point.x - x) ** 2 + (point.z - z) ** 2;
    if (d < best) {
      next = best;
      second = nearest;
      best = d;
      nearest = lights[i];
    } else if (d < next) {
      next = d;
      second = lights[i];
    }
  }
  const fill =
    lights.length > 1 ? Math.max(0, 1 - (next - best) * 0.24) ** 2 : 0;
  const power = 1.62 / (1 + fill);
  local(u.source, nearest[0], nearest[1], nearest[2], power * nearest[3]);
  local(u.fillLamp, second[0], second[1], second[2], power * fill * second[3]);
  local(u.carried, shadows[12], shadows[13], shadows[14], 1.34 * shadows[15]);
  gl.uniform3f(
    u.moonlight,
    -0.362 * c - 0.889 * s,
    0.278,
    -0.889 * c + 0.362 * s,
  );
}

const degrees = 180 / Math.PI;
export const greekHead = [9, -25, 0];

export function shoreStrokes(id, material, mesh) {
  if (id === "moth" || id === "keeper") return spiritPaths(id, material, mesh);
  if (material !== 0) return [];
  return characterPaths(mesh, { ...mesh.appearance, id });
}

export async function createPortrait(gl, id, bytes, onReady, target) {
  const frame = () => target ?? { width: gl.drawingBufferWidth, height: gl.drawingBufferHeight };
  const height = actorHeight(id);
  const human = id !== "moth" && id !== "keeper", limbed = id !== "moth";
  const parts = [];
  if (!shaders.has(gl)) {
    prelink(gl, [vertex, fragment, "inkPosition"]);
    prepen(gl);
  }
  const model = await shoreRig(gl, bytes, (material, _vao, mesh) => {
    const paths = shoreStrokes(id, material, mesh);
    if (paths.length) parts.push(strokePart(material, mesh, paths));
  }, id.startsWith("greek-") ? height : undefined);
  if (!shaders.has(gl) || !gl.isProgram(shaders.get(gl).program))
    shaders.set(gl, uniforms(gl));
  const u = shaders.get(gl);
  const roll = model.clips.get("Roll");
  const gait = gaitOf(id);
  const expressionAt = expressionTrack(id);
  const ink = u.bind(parts);
  const kit = accessoryKit(gl, u.bind, onReady);
  const propsKit = propKit(gl, u.bind);
  let closeup, lantern, lampInk, disposed;
  const accent = {
    vale: [0.19, 0.91, 1],
    moth: [1, 0.68, 0.14],
    keeper: [1, 0.24, 0.41],
  }[id] ?? [1, 0.83, 0.53];
  let lastTurn,
    lastLap,
    lastTime,
    resetSecondary = true,
    glance = 0, light = 0, speech = 0, still = 0, paused = 0, lastYaw = null, posture = {}, poise = 0,
    faceNow = null, faceMix = 0, sideNow = null, headNow = [0, 0, 0];
  function renderActor(
    {
      name,
      time,
      prior,
      mix,
      turn,
      lamp,
      carrying = lamp,
      lit,
      getPalette,
      night,
      selected,
      combat,
      reduced,
      expression,
      typing,
      mood,
      facing,
      preview,
      framing = 0.88,
      place,
      now,
      fates,
      held,
      props = [],
      shade,
      speechLevel = null,
    },
    figure,
  ) {
    const harbor = place === "greek-harbor";
    const palette = getPalette?.() ?? castPalette(Number(!!night));
    const route = placement.get(figure);
    if (figure && (!route || route.presence === 0)) return null;
    if (route) {
      const depth = 1 / route.ray[2];
      if (!Number.isFinite(depth) || depth <= 0.45) return null;
    }
    const spectral = !!shade || id === "greek-polynices-shade";
    const sleepBust = !route && framing === "portrait" && name === "Sleep";
    const resting = (name === "Sleep" || name === "Repose") && !sleepBust;
    if (sleepBust) name = model.clips.has("Ground Idle") ? "Ground Idle" : "Idle";
    const transfer = !resting && route?.transfer;
    if (!resting && route?.trading) {
      carrying = true;
      name = "Idle";
    }
    if (transfer) {
      carrying = transfer.giver;
      lamp = carrying && transfer.item === "lamp";
      lit = lamp && transfer.to.querySelector(".portrait-held-item")?.dataset.lit === "true";
      name = carrying ? "Idle" : "Ground Idle";
    }
    if (!resting && Number.isFinite(route?.restTurn)) turn = route.restTurn;
    const climb = limbed && !roll && route?.walking && route.climb?.weight && !resting && !combat
      ? { ...route.climb, carrying } : null;
    const steps = limbed && !roll && !climb && !resting && !combat && route?.walking && route.steps?.weight > 0 ? route.steps : null;
    const planted = steps ? steps.weight * route.stride : 0;
    const walking = 1 - (climb?.weight ?? 0);
    const strength = resting ? 0 : (route?.stride ?? 0) * walking;
    const stretch = strength * (1 - planted) * (route?.steps ? 1 : strideStretch(id));
    const rawDt = lastTime == null ? 0 : (now - lastTime) / 1000;
    const seconds = Math.min(0.12, Math.max(0, rawDt));
    const snap = reduced || lastTime == null;
    const ease = snap ? 1 : 1 - Math.exp(-11 * seconds);
    const settle = (tau) => snap ? 1 : 1 - Math.exp(-seconds / tau);
    lastTime = now;
    const eyeTime = prior ? prior.time : time;
    const talk = !resting && !combat && !route?.walking && !route?.reach ? route?.talk : null;
    if (route?.anchored && lastYaw != null && lastTurn != null) lastTurn += route.yaw - lastYaw;
    lastYaw = route?.yaw ?? null;
    const aim = !combat && !route?.walking && !reduced ? preview || 0 : 0;
    glance += (aim - glance) * ease;
    light += ((route?.keyLight ?? 0) - light) * ease;
    speech += ((typing && !reduced && !resting && !combat && !route?.walking ? 1 : 0) - speech) * ease;
    const settled = route ? 1 - Math.max(strength, Math.abs(glance)) : 0;
    const greek = id.startsWith("greek-");
    const pitch = greek ? greekHead[0] : playable(id) && !roll ? 11 : id === "moth" ? 5 : 2;
    const lean = greek ? greekHead[1] : id === "moth" ? 19 : playable(id) && turn < 0 ? -10 : 0;
    const notice = !talk && !resting && !combat && !reduced && !route?.walking && !route?.reach ? route?.notice : null;
    const turnedHead = talk ? talk.head * (talk.away ? .35 : 1) * degrees : 0;
    const look = talk ? Math.max(-.5, Math.min(.5, talk.eyes * (talk.away ? -1.3 : 1.7))) : notice ? Math.max(-.5, Math.min(.5, 1.7 * notice.eyes)) : null;
    const face = sleepBust
      ? { weights: [.1, .08, .79, .05, .04, .04, 0, 1, 1], nod: 9, gaze: -1.7, tilt: -8 }
      : framing === "portrait" && !resting
      ? { weights: [.14, .14, .75, .1, .24, .24, turn > -.5 ? -.18 : .18, 0, 0] }
      : !reduced && !resting && !combat && !route?.walking &&
      !route?.reach && !route?.trading && !transfer && !prior && !aim
      ? expressionAt(time, talk?.role ?? expression, facing, fates, talk?.mood ?? mood, speechLevel, look, talk?.strength) : null;
    const goal = face?.weights;
    if (goal) faceNow = faceNow && faceMix > 0
      ? faceNow.map((w, i) => w + ((goal[i] ?? 0) - w) * settle(i === 2 || i === 9 ? 0.03 : 0.12)) : goal.slice();
    faceMix += ((goal ? 1 : 0) - faceMix) * settle(0.2);
    const faceWeights = faceMix > 0.005 ? faceNow : undefined;
    const eyes = (!face || faceMix < 0.995) && !reduced && !resting && !sleepBust && framing !== "portrait"
      ? expressionAt.eyes(eyeTime, facing, fates) : null;
    const beat = speech > .005 && !talk ? speech * (.5 + .5 * Math.sin(now / 530)) : 0;
    let acting =
      combat ||
      (face || settled > 0 || Math.abs(glance) > 0.005 || beat
        ? {
            Head: [
              pitch * settled - 3 * Math.abs(glance) + 10 * (route?.nod || 0) + (face?.nod ?? 0),
              lean * settled - 23 * glance + 7 * (face?.gaze ?? 0),
              face?.tilt ?? 0,
            ],
            Chest: [1.6 * (talk ? 0 : speech) * Math.sin(now / 410), -5 * glance, 0],
            ...(beat && { "Forearm.R": [-9 * beat, 0, 2.5 * beat] }),
          }
        : null);
    if (talk?.pose || Object.keys(posture).length) {
      const goals = talk?.pose?.angles ?? {}, breath = talk && !reduced ? .5 * Math.sin(now / 760) : 0;
      for (const bone of new Set([...Object.keys(posture), ...Object.keys(goals)])) {
        if (bone === "tilt" || bone === "bow") continue;
        const now3 = posture[bone] ?? [0, 0, 0], to = goals[bone] ?? [0, 0, 0];
        posture[bone] = now3.map((a, i) => a + (to[i] - a) * settle(.11));
        if (!goals[bone] && posture[bone].every(a => Math.abs(a) < .05)) delete posture[bone];
      }
      const chest = posture.Chest ?? [0, 0, 0];
      acting = { ...acting, ...posture, Chest: [chest[0] + breath, chest[1], chest[2]],
        Head: talk ? [pitch + talk.pitch * degrees + (talk.away ? 3 : 0) + (goals.bow ?? 0), (human ? greekHead[1] : lean) + turnedHead, goals.tilt ?? 0] : acting?.Head ?? [0, 0, 0] };
    }
    if (notice) {
      const head = acting?.Head ?? [0, 0, 0], chest = acting?.Chest ?? [0, 0, 0];
      acting = { ...acting, Head: [head[0], head[1] + notice.head * degrees, head[2]], Chest: [chest[0] - 5 * notice.back, chest[1] + .2 * notice.head * degrees, chest[2] - 5 * notice.lean] };
    }
    if (!combat) {
      const target = acting?.Head ?? [0, 0, 0];
      headNow = headNow.map((a, i) => a + (target[i] - a) * settle(0.15));
      if (acting) acting.Head = headNow;
      else if (headNow.some((a) => Math.abs(a) > 0.05)) acting = { Head: headNow };
    }
    still += ((talk ? 1 : 0) - still) * settle(.18);
    if (still < .002) still = 0;
    if (talk) paused += rawDt;
    if (paused > time) paused = 0;
    if (still && !prior && !reduced && !route?.walking && !resting && !combat) {
      prior = { name, time: time - paused };
      time = 0;
      mix = still;
    } else if (!prior && /Idle$/.test(name)) time -= paused;
    const near = (a, b) => b + Math.atan2(Math.sin(a - b), Math.cos(a - b));
    if (!resting && route?.walking) {
      const empty = !carrying && model.clips.has("Walk Empty");
      name = empty ? "Walk Empty" : "Walk";
      prior = { name: empty ? "Ground Idle" : "Idle", time: time * walking };
      mix = strength;
      time = roll && route.distance != null ? route.distance * roll.duration / model.stride : route.time;
      const facing = near(route.turn, lastTurn ?? turn);
      const rest = near(turn, lastTurn ?? turn);
      turn = rest + (facing - rest) * route.pivot;
    } else if (!resting && route && !combat && lastTurn != null) {
      turn = lastTurn + (near(turn, lastTurn) - lastTurn) * ease;
    }
    lastTurn = turn;

    const [rayX, rayY, rayZ] = route?.ray ?? [0, -0.058, 0];

    let reach;
    if (!resting && route?.reach) {
      const { receive, inRight, hold } = route.reach;
      const angle = turn - route.yaw, c = Math.cos(angle), s = Math.sin(angle);
      const local = ({ x, y, z, weight }) => {
        const dx = x - route.point.x, dz = z - route.point.z;
        return { weight, target: [dx*c - dz*s, y - route.point.y, dz*c + dx*s] };
      };
      reach = { ...local(route.reach), receive: receive && local(receive), inRight };
      if (!route.trading) {
        name = "Idle";
        prior = { name: "Ground Idle", time };
        mix = carrying ? 1 : hold;
      }
      if (!transfer && figure.dataset.offering) lamp = false;
    }
    const bust = !route && framing === "portrait";
    const wearing = wornAccessories(id, fates, held || bust);
    model.dress(wearing, bust ? turn > .2 : null);
    const handingOff = transfer || route?.trading || figure?.dataset.offering ||
      !!figure?.closest?.('[data-shore-meeting="give"]');
    const shown = handingOff ? props.filter(p => p.slot === "shield") : props;
    model.holding.R = !resting && (wearing.includes("walking-staff") || shown.some(p => propMount(p.item).bone === "Hand.R"));
    model.holding.L = !resting && shown.some(p => propMount(p.item).bone !== "Hand.R");
    model.holding.palm = +(!resting && shown.some(p => propMount(p.item).palm));
    if (roll) {
      const lap = +!(resting || lamp || held || reach || transfer || route?.trading || model.holding.L);
      model.holding.empty += (lap - model.holding.empty) * (lastLap == null ? 1 : settle(.2));
      lastLap = lap;
    }
    poise += (+!(resting || combat || bust) - poise) * settle(.2);
    const manner = gaitPose(gait, {
      poise: poise * walking, time, walk: route ? strength : /^Walk/.test(name) ? prior ? mix : 1 : 0,
      left: +!(roll || carrying || lamp || model.holding.L), right: +!(roll || model.holding.R),
    });
    if (gait && prior) prior = { ...prior, time: idleTime(gait, prior.name, prior.time, reduced) };
    const grip = model.pose(idleTime(gait, name, time, reduced), name, prior, mix, resting ? null : acting, reach, {
      turn, ray: route?.ray, portraitWeights: faceWeights, faceMix, eyeWeights: eyes,
    }, climb, planted ? { weight: planted, grade: steps.grade, feet: steps.feet.map(foot => {
      const angle = turn - route.yaw, dx = foot.x - route.point.x, dz = foot.z - route.point.z;
      return { pitch: foot.pitch, yaw: foot.heading - angle,
        at: [dx * Math.cos(angle) - dz * Math.sin(angle), foot.y - route.point.y, dz * Math.cos(angle) + dx * Math.sin(angle)] };
    }) } : null, manner);
    if (resting) {
      resetSecondary = true;
    } else {
      const activeSecondary = !reduced && !bust;
      model.secondary(rawDt, activeSecondary, resetSecondary || !activeSecondary);
      resetSecondary = !activeSecondary;
    }
    const c = Math.cos(turn),
      s = Math.sin(turn);
    const ratio = route ? 1 : frame().width / frame().height;
    let center = 0.5, soles = route ? 0.88 : resting ? 0.94 : 0.908;
    const left = model.soles[0](),
      right = model.soles[1]();
    const ground = resting ? 0 : Math.min(left[1], right[1]) * walking * (1 - planted);
    for (let k = 13; k < model.skin.length; k += 16) model.skin[k] -= ground;
    grip[13] -= ground;
    model.ground = ground;
    const fore = 7 * 16, ahead = (k) => .5138 * model.skin[fore + k] + .1395 * model.skin[fore + 4 + k] + .8465 * model.skin[fore + 8 + k];
    const aside = Math.max(-1, Math.min(1, 4 * (c * ahead(0) + s * ahead(2)) + .2)) || 0;
    sideNow = sideNow == null ? aside : sideNow + (aside - sideNow) * settle(.35);
    const accessories = kit(model, wearing);
    const mountedProps = propsKit(model, grip, shown, combat);
    renderActor.hasHeld = mountedProps.hasHeld || mountedProps.some(p => p.item === held);
    if (!route && !bust && mountedProps.some(p => p.bone === "Hand.R"))
      framing = Math.min(framing, combat ? .64 : .76);
    const scale = bust ? (resting ? 1.44 : 2.02) : Math.min((route ? 0.815 : framing) / height, 0.81 * ratio);
    if (bust) {
      const [hx, hy, hz] = portraitCenter(model.skin);
      center -= (c * hx + s * hz) * scale / ratio;
      soles = (resting ? .31 : .374) + (hy + rayY * (c * hz - s * hx)) * scale;
    }
    const head = model.bone("Head");
    if (head) {
      const hx = head[12] + .11 * head[4], hy = head[13] + .11 * head[5], hz = head[14] + .11 * head[6];
      const side = c * hx + s * hz, forward = c * hz - s * hx;
      if (route) route.head = [side, hy, forward];
      else renderActor.head = [center + side * scale / ratio, soles - (hy + rayY * forward) * scale, height * scale];
    }
    function contact(location, [x, y, z]) {
      if (!roll) z *= 1 + 0.26 * stretch;
      gl.uniform3f(location, c * x + s * z, y - ground, c * z - s * x);
    }

    const x = grip[12] * c + grip[14] * s,
      y = grip[13],
      z = grip[14] * c - grip[12] * s;
    const wx = x - 0.191 * (c * grip[4] + s * grip[6]),
      wy = y - 0.191 * grip[5],
      wz = z - 0.191 * (c * grip[6] - s * grip[4]);

    if (route) {
      route.grip = lamp ? ["lamp", wx, wy, wz] : held && renderActor.hasHeld ? [held, x, y, z] : null;
      route.gripOccluded = id === "moth" && route.walking &&
        c - rayX * s < 0 && z - rayX * x < 0;
      const heading = turn - route.yaw;
      const cosine = Math.cos(heading),
        sine = Math.sin(heading);
      const feet = (route.feet ??= new Float32Array(8));
      const write = (i, [x, y, z]) => {
        if (!roll) z *= 1 + 0.26 * stretch;
        feet[i] = route.point.x + cosine * x + sine * z;
        feet[i + 1] = route.point.z + cosine * z - sine * x;
        feet[i + 2] = y - ground;
        feet[i + 3] = heading;
      };
      write(0, left);
      write(4, right);
    }
    if (route && lamp && lit) {
      const { point, yaw } = route;
      route.wick = [
        point.x + Math.cos(yaw) * wx - Math.sin(yaw) * wz,
        point.y + wy,
        point.z + Math.sin(yaw) * wx + Math.cos(yaw) * wz,
      ];
    }
    const posed = u.poses = (u.poses ?? 0) + 1;
    const headPixels = (route ? canvasHeight(gl.canvas) * route.projection[1] * rayZ : scale * frame().height) * height * .15;
    const nearness = Math.max(0, Math.min(1, (headPixels - 70) / 110)) || 0;
    function prepare(mirror) {
      gl.useProgram(u.program);
      gl.uniform1i(u.harbor, harbor);
      gl.activeTexture(gl.TEXTURE3);
      gl.bindSampler(3, null);
      gl.bindTexture(gl.TEXTURE_2D, u.tile);
      gl.uniform1i(u.human, human);
      gl.uniform1i(u.resting, resting);
      gl.uniform1f(u.dusk, palette.dusk);
      gl.uniform1f(u.closeup, nearness);
      gl.uniform1f(u.keySide, sideNow);
      gl.uniform2fv(u.noseEdge, model.noseEdge);
      gl.uniform1f(u.gape, model.gape);
      gl.uniform1f(u.stride, roll ? 0 : stretch);
      gl.uniform3f(u.ray, rayX, rayY, rayZ);
      gl.uniform4f(u.view, scale, ratio, center, soles);
      gl.uniform4f(u.edgeLight, ...accent, Number(!!selected));
      gl.uniform1f(u.keyLight, light);
      gl.uniform3f(u.wick, wx, wy, wz);
      gl.uniform1f(u.presence, route?.presence ?? -1);
      gl.uniform1i(u.shade, Number(spectral));
      gl.uniform1i(u.rigid, 0);
      if (route) {
        gl.uniform4f(u.lens, ...route.projection, mirror ? -1 : 1);
        gl.uniform1f(u.rootY, route.point.y);
      } else gl.uniform4f(u.lens, 0, 0, 0, 0);
      gl.uniform1f(u.turn, turn);
      gl.uniform1f(u.lit, Number(lamp && lit));
      gl.uniform1f(u.night, palette.night);
      gl.uniform1i(u.part, -1);
      gl.uniform1i(u.vertexOffset, 0);
      gl.uniform1i(u.isLamp, 0);
      if (u.current === posed) return;
      u.current = posed;
      gl.uniformMatrix4fv(u.bones, false, model.skin);
      if (lamp) gl.uniformMatrix4fv(u.grip, false, grip);
    }
    function wear({ matrix }) {
      gl.uniform1i(u.rigid, 1);
      gl.uniformMatrix4fv(u.mount, false, matrix);
    }
    function render(scene, mirror) {
      prepare(mirror);
      if (route) illuminate(gl, u, route, scene);
      else {
        closeup ??= tracer(gl, target);
        gl.clearColor(0, 0, 0, 0);
        closeup.begin(frame().width, frame().height);
        contact(u.footL, left);
        contact(u.footR, right);
        gl.depthMask(false);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.depthMask(true);
      }
      model.draw(u.part, u.vertexOffset);
      for (const worn of accessories) {
        if (worn.matrix) wear(worn);
        else gl.uniform1i(u.rigid, 0);
        worn.draw(u.part, u.vertexOffset);
      }
      for (const prop of mountedProps) {
        wear(prop);
        prop.draw(u.part);
      }
      gl.uniform1i(u.rigid, 0);
      if (lamp && lantern) {
        gl.uniform1i(u.isLamp, 1);
        lantern.draw(u.part);
      }
      if (!route) {
        closeup.finish(1, bust ? .76 : .94);
        render.strokes();
      }
    }
    render.strokes = () => {
      if (route && (route.ray[2] <= 0 || (route.presence >= 0 && route.presence < 0.95) || spectral)) return;
      const h = frame().height;
      const size = route ? h * route.projection[1] * rayZ : scale * h;
      const headPixels = ((!target && canvasHeight(gl.canvas)) || h) * (size / h) * height * 0.15;
      const style = { frame: target, weight: 1.15, glow: palette.glow, perspective: !!route, here: true, harbor, headPixels, blink: model.blink };
      prepare(false);
      ink.capture(u.part);
      ink.draw(style, size, h);
      for (const worn of accessories.concat(mountedProps)) {
        prepare(false);
        if (worn.matrix) wear(worn);
        worn.ink.capture(u.part);
        worn.ink.draw(style, size, h);
      }
      if (lamp && lampInk) {
        prepare(false);
        gl.uniform1i(u.isLamp, 1);
        lampInk.capture(u.part);
        lampInk.draw(style, size, h);
      }
    };
    if (!route) render();
    const factor = scale / Math.max(0.42, 1 - rayZ * z);
    return [factor * (x + rayX * z), soles - factor * (y + rayY * z), render];
  }
  renderActor.count = ink.count;
  renderActor.attachLamp = async (bytes) => {
    if (disposed) return;
    const lampParts = [];
    const rig = await shoreRig(gl, bytes, (material, _vao, mesh) => {
      const paths = lampPaths(mesh);
      if (paths.length) lampParts.push(strokePart(material, mesh, paths));
    });
    if (disposed) return rig.dispose();
    lantern = rig;
    lampInk = u.bind(lampParts);
    renderActor.lampReady = true;
  };
  renderActor.dispose = () => {
    disposed = true;
    closeup?.dispose();
    ink.dispose();
    lampInk?.dispose();
    kit.dispose();
    propsKit.dispose();
    model.dispose();
    lantern?.dispose();
  };
  return renderActor;
}
