import { glState, link, prelink } from "./tracing.mjs";

function strokeLevel(id, kind, points, grain) {
  if (kind === "face") {
    if (/\.(lash|brow|pupil|glint|seam)$/.test(id)) return 1;
    return /\.(iris|outer|inner)$/.test(id) ? 2 : 3;
  }
  if (kind === "hand") return /-(thumb|index)$/.test(id) ? 1 : 3;
  if (kind === "lamp") return /-(inner|wire|shadow|guard|hinge)$/.test(id) ? 3 : 1;
  if (/^(moth|keeper)-/.test(id))
    return /-(dial|numeral|cheek|tuft|ruff)-/.test(id) ? 3 : 1;
  if (kind === "hair" || kind === "cloth") {
    if (points.length >= 7 && grain % 4 === 0) return 1;
    return points.length >= 6 && grain % 2 === 1 ? 2 : 3;
  }
  return 1;
}

export function strokeCoverage(headPixels) {
  const fade = (start, end) => {
    const t = Math.min(1, Math.max(0, (headPixels - start) / (end - start)));
    return t * t * (3 - 2 * t);
  };
  return [fade(14, 34), fade(30, 62)];
}

const hairKnot = 4;
const vertex = `#version 300 es
precision highp float;
uniform highp sampler2D poses;
uniform vec2 viewport;
uniform float pressure;
uniform vec2 detail;
uniform bool harbor;
uniform vec2 blink;
layout(location=0) in vec3 anchors;
layout(location=1) in vec4 tip;
layout(location=2) in vec4 ink;
out vec4 pigment;
out vec3 stroke;
out float clipDrop;
flat out float eye;
vec4 point(float id){
  int i=int(id);
  return texelFetch(poses,ivec2(i%256,i/256),0);
}
vec2 direction(vec2 v){return v/max(.0001,length(v));}
void main(){
  clipDrop=1000.;
  float side=sign(tip.x);
  float coverage=abs(tip.x)==1. ? 1. : abs(tip.x)==2. ? detail.x : detail.y;
  if(coverage==0.){
    gl_Position=vec4(2.,2.,2.,1.);
    return;
  }
  eye=tip.w<-3.5 && tip.w>-5.5 ? 1. : 0.;
  float shut=tip.w<-3.5 ? (mod(floor(-tip.w+.5),2.)<.5 ? blink.x : blink.y) : 0.;
  float lidFade=tip.w<-5.5 ? 1.-smoothstep(.65,.96,shut) : eye>.5 ? 1.-smoothstep(.52,.9,shut) : 1.;
  if(lidFade<=.001){
    gl_Position=vec4(2.,2.,2.,1.);
    return;
  }
  vec4 a=point(anchors.x), b=point(anchors.y), c=point(anchors.z);
  if(b.w<=.1){
    gl_Position=vec4(2.,2.,2.,1.);
    return;
  }
  clipDrop=0.;
  if(a.w<=.1) a=b;
  if(c.w<=.1) c=b;
  vec2 left=direction((b.xy-a.xy)*viewport);
  vec2 right=direction((c.xy-b.xy)*viewport);
  bool hairpin=length(left+right)<.15;
  vec2 tangent=hairpin ? left : direction(left+right);
  bool hair=tip.w>=${hairKnot - 1}.;
  float knot=tip.w<-2. ? 0. : hair ? tip.w-${hairKnot}. : tip.w;
  pigment=ink;
  float radius=.5*tip.y*pressure;
  if(harbor && knot!=0.){
    float u=knot<0. ? .09 : knot==1. ? .5 : .91;
    vec3 v=a.xyz-b.xyz, w=c.xyz-b.xyz;
    float before=length(v.xy*viewport), after=length(w.xy*viewport);
    float reach=(hair ? .48 : .36)*min(before,after);
    v/=max(.0001,before);
    w/=max(.0001,after);
    b.xyz+=reach*mix(v*(1.-u),w*u,u);
    if(!hairpin) tangent=direction(mix(left,right,u));
  }else{
    if(knot<0.){b=mix(b,a,.21);tangent=left;}
    if(knot==1.)b+=.0525*(a+c-2.*b);
    if(knot==2.){b=mix(b,c,.21);if(!hairpin)tangent=right;}
  }
  if(harbor){
    bool light=ink.r>.55;
    radius*=hair ? (light ? .76 : 1.63) : 1.16;
    if(hair && light){
      float warm=smoothstep(.45,.97,abs(tangent.y));
      pigment.rgb=mix(ink.rgb,vec3(1.,.69,.32),.60*warm);
      pigment.a=min(1.,ink.a*1.15);
    }
  }
  pigment.a*=coverage*lidFade;
  float edge=radius+1.;
  vec2 normal=vec2(-tangent.y,tangent.x);
  float miter=dot(left,right)<0. ? 1. : 1./max(.72,max(dot(tangent,left),dot(tangent,right)));
  vec2 offset=normal*(side*edge*miter);
  gl_Position=vec4(b.xy+2.*offset/viewport,b.z,1.);
  stroke=vec3(edge*side,radius,tip.z);
}`;

const fragment = `#version 300 es
precision highp float;
uniform highp sampler2D zmap;
uniform highp sampler2D scenePaint;
uniform bool perspective;
uniform bool study;
uniform bool pencil;
uniform float glow;
in vec4 pigment;
in vec3 stroke;
in float clipDrop;
flat in float eye;
out vec4 pixel;
void main(){
  if(clipDrop>0.) discard;
  float depth=texelFetch(zmap,ivec2(gl_FragCoord.xy),0).r;
  float delta=gl_FragCoord.z-depth;
  float slope=min(.001,fwidth(gl_FragCoord.z));
  if(perspective) {
    if(texelFetch(scenePaint,ivec2(gl_FragCoord.xy),0).a<.6) discard;
    float z=.1/max(.00001,1.-gl_FragCoord.z);
    float s=.1/max(.00001,1.-depth);
    delta=(z-s)*.36;
    slope=min(.001,fwidth(z)*.36);
  }
  if(delta < -0.06) discard;
  float bias=eye>.5 ? .00012+min(.00025,slope*.35) : .00020+slope;
  float span=eye>.5 ? .00034+min(.00025,slope*.35) : .00059+slope;
  float cover=1.-smoothstep(bias,span,delta);
  if(depth>=1. || cover<=0.)discard;
  float r=stroke.y;
  float d=abs(stroke.x);
  float tooth=sin(stroke.z*2.41+stroke.x*7.)*sin(stroke.z*.67+stroke.x*3.8);
  float mark=min(2.*r,clamp(r+.5-d,0.,1.));
  float alpha=mark*cover*(study?1.:pigment.a)*(1.-(pencil?.39:.105)*abs(tooth));
  vec3 color=pigment.rgb*mix(vec3(.59,.67,.84),vec3(1.),glow);
  if(study||pencil)color=mix(vec3(.16,.095,.21),vec3(.54,.33,.26),dot(pigment.rgb,vec3(.24,.62,.14)));
  pixel=vec4(color*alpha,alpha);
}`;

const scatterVertex = `#version 300 es
precision highp float;
layout(location=0) in vec4 pose;
uniform float rows;
flat out vec4 value;
void main(){
  value=pose;
  vec2 texel=vec2(float(gl_VertexID&255)+.5,float(gl_VertexID>>8)+.5);
  gl_Position=vec4(texel/vec2(256.,rows)*2.-1.,0.,1.);
  gl_PointSize=1.;
}`;

const scatterFragment = `#version 300 es
precision highp float;
flat in vec4 value;
out vec4 pose;
void main(){pose=value;}`;

export function ribbons(paths) {
  const vertices = [],
    indices = [];
  let bodyLength;
  for (const {
    id,
    kind,
    points,
    width,
    pressure,
    color,
    opacity = 1,
  } of paths) {
    if (kind === "lamp" && bodyLength === undefined)
      bodyLength = indices.length;
    const soft = kind === "hair" || kind === "cloth" || kind === "hand";
    const rgb = parseInt(color.slice(1), 16);
    let grain = 0;
    for (const c of id) grain = (grain * 31 + c.charCodeAt(0)) % 4093;
    const level = strokeLevel(id, kind, points, grain);
    const eye = kind === "face" && /^face\.([RL])\.(pupil|iris|glint|water)$/.exec(id);
    const eyeCode = eye ? -(eye[2] === "water" ? 6 : 4) - (eye[1] === "L") : 0;
    const at = (i) =>
      pressure?.[i] ??
      0.08 +
        0.92 *
          Math.pow(
            Math.max(0, Math.sin(Math.PI * (i / Math.max(1, points.length - 1)))),
            0.62,
          );
    for (let i = 0; i < points.length; i++) {
      const curve = soft && i > 0 && i < points.length - 1;
      for (const knot of curve ? [-1, 1, 2] : [0]) {
        const shift = knot === -1 ? -0.21 : knot === 2 ? 0.21 : 0;
        const taper =
          shift === 0 ? at(i) : 0.79 * at(i) + 0.21 * at(i + Math.sign(shift));
        for (const side of [-1, 1]) {
          indices.push(vertices.length / 11);
          vertices.push(
            points[i - 1] ?? points[i],
            points[i],
            points[i + 1] ?? points[i],
            side * level,
            width * taper,
            grain + (i + shift) * 17,
            kind === "hair" ? knot + hairKnot : eyeCode || knot,
            (rgb >> 16) / 255,
            ((rgb >> 8) & 255) / 255,
            (rgb & 255) / 255,
            opacity,
          );
        }
      }
    }
    indices.push(0xffffffff);
  }
  return {
    data: new Float32Array(vertices),
    order: new Uint32Array(indices),
    bodyLength: bodyLength ?? indices.length,
  };
}

export function strokePart(material, mesh, paths) {
  const ids = [...new Set(paths.flatMap(p => p.points))].sort((a, b) => a - b);
  const index = new Map(ids.map((id, i) => [id, i]));
  return {
    material,
    vao: mesh.anchors(ids),
    count: ids.length,
    paths: paths.map(path => ({ ...path, points: path.points.map(i => index.get(i)) })),
  };
}

export function prepen(gl) {
  prelink(gl, [vertex, fragment], [scatterVertex, scatterFragment]);
}

export function pen(gl) {
  const pipeline = link(gl, vertex, fragment);
  const loc = (key) => gl.getUniformLocation(pipeline, key);
  gl.uniform1i(loc("zmap"), 5);
  gl.uniform1i(loc("scenePaint"), 4);
  const perspective = loc("perspective"), harbor = loc("harbor");
  gl.uniform1i(loc("poses"), 7);
  const viewport = loc("viewport"),
    pressure = loc("pressure"),
    detail = loc("detail"),
    study = loc("study"),
    pencil = loc("pencil"),
    glow = loc("glow"),
    blink = loc("blink");
  const state = glState(gl);
  const floatRT = Boolean(gl.getExtension("EXT_color_buffer_float"));
  const scatter = floatRT ? link(gl, scatterVertex, scatterFragment) : null;
  const scatterRows = scatter && gl.getUniformLocation(scatter, "rows");
  gl.useProgram(pipeline);
  const feedback = gl.createBuffer(),
    texture = gl.createTexture();
  gl.activeTexture(gl.TEXTURE7);
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  const release = () => {
    gl.activeTexture(gl.TEXTURE7);
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.activeTexture(gl.TEXTURE0);
  };
  release();
  const scatterVao = scatter && gl.createVertexArray();
  if (scatter) {
    gl.bindVertexArray(scatterVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, feedback);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 16, 0);
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
  }
  let rows = 0;
  return (parts) => {
    let total = 0;
    parts.sort((a, b) => a.material - b.material);
    const paths = [];
    for (const part of parts) {
      for (const path of part.paths)
        paths.push({ ...path, points: path.points.map((i) => i + total) });
      total += part.count;
    }
    const { data, order, bodyLength } = ribbons(paths);
    const vao = gl.createVertexArray(),
      vertices = gl.createBuffer(),
      indices = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vertices);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indices);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, order, gl.STATIC_DRAW);
    for (const [i, n, start] of [
      [0, 3, 0],
      [1, 4, 12],
      [2, 4, 28],
    ]) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, n, gl.FLOAT, false, 44, start);
    }
    gl.bindVertexArray(null);
    const used = Math.ceil(total / 256);
    if (rows < used) {
      rows = used;
      const zeros = new Float32Array(rows * 256 * 4);
      gl.bindBuffer(gl.TRANSFORM_FEEDBACK_BUFFER, feedback);
      gl.bufferData(
        gl.TRANSFORM_FEEDBACK_BUFFER,
        zeros,
        gl.DYNAMIC_COPY,
      );
      gl.bindBuffer(gl.TRANSFORM_FEEDBACK_BUFFER, null);
      gl.activeTexture(gl.TEXTURE7);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA32F,
        256,
        rows,
        0,
        gl.RGBA,
        gl.FLOAT,
        zeros,
      );
      release();
    }
    let captureFbo = scatter && gl.createFramebuffer();
    if (captureFbo) {
      const previous = state.get(gl.FRAMEBUFFER_BINDING);
      gl.bindFramebuffer(gl.FRAMEBUFFER, captureFbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
      const complete = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
      gl.bindFramebuffer(gl.FRAMEBUFFER, previous);
      if (!complete) {
        gl.deleteFramebuffer(captureFbo);
        captureFbo = null;
      }
    }
    const flags = [gl.SCISSOR_TEST, gl.DEPTH_TEST, gl.BLEND, gl.CULL_FACE];
    function render() {
      const program = state.get(gl.CURRENT_PROGRAM);
      const previous = state.get(gl.DRAW_FRAMEBUFFER_BINDING);
      const view = state.get(gl.VIEWPORT), mask = state.get(gl.COLOR_WRITEMASK);
      const enabled = flags.map((flag) => state.enabled(flag));
      try {
        gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, captureFbo);
        gl.viewport(0, 0, 256, rows);
        for (const flag of flags) gl.disable(flag);
        gl.colorMask(true, true, true, true);
        gl.useProgram(scatter);
        gl.uniform1f(scatterRows, rows);
        gl.bindVertexArray(scatterVao);
        gl.drawArrays(gl.POINTS, 0, total);
      } finally {
        gl.bindVertexArray(null);
        gl.useProgram(program);
        gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, previous);
        gl.viewport(...view);
        gl.colorMask(...mask);
        flags.forEach((flag, i) => (enabled[i] ? gl.enable(flag) : gl.disable(flag)));
      }
    }
    function upload() {
      const alignment = state.get(gl.UNPACK_ALIGNMENT);
      gl.activeTexture(gl.TEXTURE7);
      try {
        gl.bindSampler(7, null);
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, feedback);
        gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 256, used, gl.RGBA, gl.FLOAT, 0);
      } finally {
        gl.pixelStorei(gl.UNPACK_ALIGNMENT, alignment);
        gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, null);
        gl.activeTexture(gl.TEXTURE0);
      }
    }
    return {
      count: paths.length,
      capture(uniform) {
        if (!used) return;
        gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, feedback);
        gl.enable(gl.RASTERIZER_DISCARD);
        try {
          gl.beginTransformFeedback(gl.POINTS);
          try {
            for (const part of parts) {
              gl.bindVertexArray(part.vao);
              gl.uniform1i(uniform, part.material);
              gl.drawArrays(gl.POINTS, 0, part.count);
            }
          } finally {
            gl.endTransformFeedback();
          }
        } finally {
          gl.disable(gl.RASTERIZER_DISCARD);
          gl.bindVertexArray(null);
          gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, null);
        }
        captureFbo ? render() : upload();
      },
      draw(s, scale, h) {
        if (!used || !(scale > 0) || !(h > 0)) return;
        const { width, height } = s.frame ?? gl.canvas;
        gl.useProgram(pipeline);
        if (!s.perspective) {
          gl.activeTexture(gl.TEXTURE7);
          gl.bindSampler(7, null);
          gl.bindTexture(gl.TEXTURE_2D, texture);
          gl.activeTexture(gl.TEXTURE0);
        }
        gl.uniform2f(viewport, width, height);
        gl.uniform1f(
          pressure,
          s.weight *
            (height / h) *
            Math.min(1.35, Math.pow(scale / 1600, 0.6)) *
            (s.finish === "paths" ? 1.4 : 1),
        );
        const [medium, fine] = strokeCoverage(s.headPixels ?? Infinity);
        gl.uniform2f(detail, medium, fine);
        gl.uniform1i(study, s.finish === "paths");
        gl.uniform1i(perspective, !!s.perspective);
        gl.uniform1i(harbor, !!s.harbor);
        gl.uniform1i(pencil, s.pencil);
        gl.uniform1f(glow, s.glow);
        gl.uniform2f(blink, s.blink?.[0] ?? 0, s.blink?.[1] ?? 0);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        gl.bindVertexArray(vao);
        gl.drawElements(
          gl.TRIANGLE_STRIP,
          s.here ? order.length : bodyLength,
          gl.UNSIGNED_INT,
          0,
        );
        gl.bindVertexArray(null);
        gl.disable(gl.BLEND);
        if (!s.perspective) release();
      },
      dispose() {
        gl.deleteBuffer(vertices);
        gl.deleteBuffer(indices);
        gl.deleteVertexArray(vao);
        if (captureFbo) gl.deleteFramebuffer(captureFbo);
        captureFbo = null;
      },
    };
  };
}
