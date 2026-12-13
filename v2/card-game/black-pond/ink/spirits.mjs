import { shoreRig } from "../../shore-rig.mjs";
import { link, tracer } from "./tracing.mjs";

const vertex = `#version 300 es
precision highp float;
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in vec3 color;
layout(location=3) in vec4 joints;
layout(location=4) in vec4 weights;
layout(location=5) in vec2 uv;
uniform mat4 bones[36];
uniform float turn;
uniform vec4 frame;
out vec3 N,albedo;
out vec2 st;
void main(){
 ivec4 j=ivec4(joints);
 mat4 skin=bones[j.x]*weights.x+bones[j.y]*weights.y+bones[j.z]*weights.z+bones[j.w]*weights.w;
 vec3 world=(skin*vec4(position,1.)).xyz;
 N=mat3(skin)*normal;
 mat2 orbit=mat2(cos(turn),-sin(turn),sin(turn),cos(turn));
 world.xz=orbit*world.xz;
 N.xz=orbit*N.xz;
 albedo=color;
 st=uv;
 gl_Position=vec4((world.xy-frame.xy)*frame.zw,-world.z*.7,1.);
}`;

const fragment = `#version 300 es
precision highp float;
in vec3 N,albedo;
in vec2 st;
uniform int part;
uniform sampler2D paint;
uniform float night;
uniform vec3 accent;
out vec4 pixel;
void main(){
 vec3 n=normalize(N);
 vec3 pigment=pow(max(albedo*texture(paint,st).rgb,vec3(.0001)),vec3(.455));
 float key=dot(n,normalize(vec3(-.4,.71,.9)));
 float light=.65*smoothstep(-.09,.05,key)+.35*smoothstep(.56,.72,key);
 float edge=pow(1.-abs(n.z),3.);
 vec3 sky=mix(vec3(.96,.99,1.),vec3(.61,.73,.99),night);
 vec3 honey=mix(vec3(1.,.93,.8),vec3(1.,.61,.25),night);
 vec3 wash=pigment*mix(vec3(.52,.48,.6),vec3(1.08,1.,.92),light)*sky;
 wash+=pigment*honey*(.12+.26*night)*smoothstep(.16,.82,n.z);
 wash+=mix(vec3(.48,.65,.96),accent,.5+.5*n.x)*edge*.35;
 if(part==1)wash+=honey*(.075+.43*smoothstep(.72,.94,key));
 if(part==2)wash+=accent*(.09+.27*smoothstep(.64,.89,key));
 if(part==3)wash=vec3(1.,.97,.87);
 pixel=vec4(wash,1.);
}`;

const dark = "#351932",
  sun = "#ffd685",
  milk = "#fff4cf",
  rust = "#a45c36";

export function spiritPaths(id, part, { positions }) {
  const paths = [];
  function mark(name, start, length, step, width, color, span = 1) {
    const points = Array.from({ length }, (_, i) => {
      const first = start + i * step;
      let best = first;
      for (let j = first + 1; j < first + span; j++) {
        if (positions[j * 3 + 2] > positions[best * 3 + 2]) best = j;
      }
      return best;
    });
    paths.push({
      id: id + "-" + name + "-" + start,
      kind: "cloth",
      points,
      width,
      color,
      opacity: 0.89,
      pressure: length === 2 ? [0.83, 0.53] : undefined,
    });
  }
  if (id === "moth") {
    if (part === 0) {
      for (const side of [0, 1]) {
        const wing = 3378 * side;
        mark("wing-veil", wing + 2226, 29, 5, 5, milk, 5);
        for (const i of [2563, 2615])
          mark("vein", wing + i, 13, 4, 4.2, rust, 4);
        for (const i of [3108, 3243])
          mark("wing-rim", wing + i, 27, 5, 6, sun, 5);
        const face = 954 * side;
        mark("ear", face + 14532, 6, 6, 4.8, milk, 6);
        mark("lash", face + 15212, 9, 6, 5.6, dark, 6);
        mark("brow", face + 15266, 5, 6, 3.6, rust, 6);
        for (let i = 0; i < 5; i++) {
          mark("tuft", face + 14412 + 20 * i, 4, 5, 2.9, rust, 5);
          mark("cheek", face + 14928 + 20 * i, 4, 5, 3.1, milk, 5);
        }
        mark("smile", 14113 + 75 * side, 6, 5, 3.4, dark, 5);
        mark("feeler", 16850 + 973 * side, 19, 7, 4.7, rust, 7);
        mark("silk", 17743 + 973 * side, 16, 5, 3.8, milk, 5);
      }
      for (const start of [12817, 13157])
        for (let i = 0; i < 7; i++)
          mark("ruff", start + 20 * i, 4, 5, 3.6, i % 2 ? milk : "#cb8d56", 5);
      mark("bib", 9772, 10, 6, 4.2, sun, 6);
      for (const i of [10345, 10489]) mark("bow", i, 7, 8, 4.2, "#98bddd", 8);
    }
    if (part === 2)
      for (const i of [144, 468]) {
        mark("rim", i + 80, 20, 1, 2.9, dark);
        mark("iris", i + 140, 11, 1, 2.9, dark);
        mark("honey", i + 171, 9, 1, 3.6, sun);
      }
  } else if (part === 0) {
    for (const side of [0, 408]) {
      mark("eye", 2000 + side + 48, 12, 2, 2.8, dark);
      mark("lid", 2274 + side, 3, 12, 3.4, dark, 12);
      mark("catchlight", 2310 + side, 7, 1, 2.4, milk);
    }
    mark("hour", 2732, 5, 12, 3, dark, 6);
    mark("minute", 2806, 5, 12, 3, dark, 6);
    mark("mouth", 2880, 3, 12, 2.6, dark, 12);
    for (const i of [3224, 3336, 3448]) mark("crown", i, 28, 4, 3.1, sun, 4);
    mark("bill", 3560, 23, 1, 4.7, dark);
    for (const i of [8707, 8819, 8931, 9043, 9491, 9603])
      mark("coat", i, 14, 8, 4.8, sun, 8);
    for (const i of [11706, 11770, 12734, 12798])
      mark("collar", i, 8, 8, 3.6, sun, 8);
    for (let k = 0; k < 60; k++)
      mark("dial", 1296 + k * 4, 2, 3, k % 5 ? 1.4 : 3, dark);
    for (let k = 1536; k < 1916; k += 4) mark("numeral", k, 2, 3, 2.3, dark);
  } else if (part === 1) {
    for (const [i, n] of [
      [0, 16],
      [18, 5],
      [26, 10],
      [39, 8],
    ]) {
      mark("bezel", 540 + i, n, 1, 4.5, sun);
      mark("case", 636 + i, n, 1, 2.1, rust);
    }
    mark("fob", 3581, 12, 2, 3.3, milk);
  }
  return paths;
}

export async function spirit(gl, id, buffer, bind) {
  if (id !== "moth" && id !== "keeper") throw Error("Unknown shore spirit");
  const parts = [];
  let head;
  const model = await shoreRig(gl, buffer, (material, vao, mesh) => {
    head = mesh.names.indexOf("Head");
    parts.push({
      material,
      vao,
      count: mesh.positions.length / 3,
      paths: spiritPaths(id, material, mesh),
    });
  });
  const ink = bind(parts);
  const program = link(gl, vertex, fragment);
  gl.transformFeedbackVaryings(
    program,
    ["gl_Position"],
    gl.INTERLEAVED_ATTRIBS,
  );
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS))
    throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  const u = Object.fromEntries(
    ["bones", "frame", "turn", "part", "night", "accent"].map((n) => [
      n,
      gl.getUniformLocation(program, n),
    ]),
  );
  const pip = id === "moth";
  gl.uniform3fv(u.accent, pip ? [1, 0.62, 0.18] : [1, 0.36, 0.46]);
  const brush = tracer(gl);
  function draw({
    time = 0,
    moving = false,
    speaking = false,
    walk = time,
    facing = "right",
    night = 0,
    width = 400,
    height = 600,
    weight = 1,
    finish = "trace",
    pencil = false,
    shot = "wide",
    yaw,
    pitch = 0,
  } = {}) {
    const close = shot === "face";
    const dir = facing === "left" || facing === -1 ? -1 : 1;
    const turn = yaw === undefined ? dir * (moving ? 0.78 : 0.27) : yaw * 1.12;
    const gesture = pip ? "Offer" : "Hush";
    const voice = Number(speaking);
    const pose = moving ? "Walk" : speaking ? gesture : "Idle";
    const beat =
      model.clips.get(gesture).duration * (0.44 - 0.29 * Math.cos(time * 2.7));
    const grip = model.pose(
      moving ? walk : speaking ? beat : time,
      pose,
      { name: "Idle", time },
      moving ? Number(moving) : 0.69 * voice,
      {
        Head: [
          pitch * 48 + voice * 4 * Math.sin(time * 7),
          0,
          voice * 2 * Math.sin(time * 3),
        ],
      },
    );
    const skin = model.skin;
    const floor = Math.min(...model.soles.map((get) => get()[1]));
    for (let i = 13; i < skin.length; i += 16) skin[i] -= floor;
    const size = pip ? 1.69 : 1.97;
    const scale = close
      ? Math.min(height / (pip ? 0.74 : 0.57), width / (pip ? 0.61 : 0.39))
      : Math.min((height * 0.93) / size, width / (pip ? 1.66 : 1.08));
    const local = (k) =>
      skin[head * 16 + 4 + k] * (pip ? 1.365 : 1.75) +
      skin[head * 16 + 8 + k] * (pip ? 0.045 : 0.06) +
      skin[head * 16 + 12 + k];
    const x = close
      ? local(0) * Math.cos(turn) + local(2) * Math.sin(turn)
      : pip
        ? -0.195 * Math.sin(turn)
        : 0;
    const y = close ? local(1) : (height * 0.47) / scale;
    gl.clearColor(0, 0, 0, 0);
    brush.begin(width, height);
    gl.uniformMatrix4fv(u.bones, false, skin);
    gl.uniform4f(u.frame, x, y, (2 * scale) / width, (2 * scale) / height);
    gl.uniform1f(u.turn, turn);
    gl.uniform1f(u.night, Number(night));
    model.draw(u.part);
    const study = finish === "paths",
      trace = study || finish === "trace";
    if (trace) ink.capture(u.part);
    brush.finish(study ? 3 : pencil ? 2 : trace ? 1 : 0, weight);
    if (trace)
      ink.draw(
        { weight, finish, pencil, glow: 1 - 0.71 * night },
        scale,
        height,
      );
    return [
      0.5 +
        ((grip[12] * Math.cos(turn) + grip[14] * Math.sin(turn) - x) * scale) /
          width,
      0.5 - ((grip[13] - floor - y) * scale) / height,
    ];
  }
  function dispose() {
    ink.dispose();
    model.dispose();
    brush.dispose?.();
    gl.deleteProgram(program);
  }
  return { draw, dispose, count: ink.count };
}
