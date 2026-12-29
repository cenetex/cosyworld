import { link } from "./render/tracing.mjs";

export const rainImpacts = `
uniform vec4 rain;
float splashes(vec2 spot,float m,float id){
  vec3 p=placeOf(spot,m);
  vec3 dx=dFdx(p),dy=dFdy(p),normal=cross(dx,dy);
  if(m>14.||abs(p.y-fog.w)>.65||(rain.w>0.&&p.y<=0.))return 0.;
  if(min(abs(id-.25),abs(id-.45))>.005||normal.y<.9*length(normal))return 0.;
  vec2 tile=mat2(.8,.6,-.6,.8)*(p.xz+origin.xy)*3.6;
  vec2 cell=floor(tile);
  float seed=hash(cell),phase=fog.y*(1.2+seed)+seed*13.;
  float life=fract(phase);
  vec2 centre=.23+.54*vec2(hash(cell+floor(phase)),hash(cell-floor(phase)-3.1));
  float radius=length(fract(tile)-centre);
  float px=max(length(dx),length(dy))*3.6;
  float ring=1.-smoothstep(.0,.026+min(px,.075),abs(radius-.03-life*.19));
  return rain.x*ring*.30*(1.-life)*(1.-smoothstep(.08,.21,px))*step(.61,seed);
}`;

const vertex = `#version 300 es
precision highp float;
precision highp int;
uniform vec3 camera, lens;
uniform vec2 facing, size;
uniform vec4 storm;
uniform float water;
out vec3 streak;
out float altitude;

vec4 seeds(uint id){
  uvec4 p=id*1664525u+uvec4(1351u,9471u,3459u,831u);
  p=(p^(p>>16u))*2246822519u;
  p=(p^(p>>13u))*3266489917u;
  return vec4(p^(p>>16u))*(1./4294967296.);
}
void main(){
  vec4 seed=seeds(uint(gl_InstanceID));
  float t=storm.x, wind=storm.y;
  float speed=mix(7.,10.,seed.w);
  // Recycle beyond the visible sphere. Within it every drop has a world trajectory.
  vec3 head=seed.xyz*16.+vec3(-.28,-1.,.09)*speed*t;
  head.x-=wind*1.3*sin(1.7*t);
  vec3 delta=mod(head-camera+8.,16.)-8.;
  float z=dot(delta.xz,vec2(facing.y,-facing.x));
  if(z<.65||dot(delta,delta)>64.){
    streak=vec3(0.);
    altitude=0.;
    gl_Position=vec4(2.,2.,2.,1.);
    return;
  }
  vec3 world=camera+delta;
  vec3 front=world+vec3(2.6,5.4,-.41)*t;
  float across=front.x-.28*front.y+.1*front.z;
  float bank=sin(across*2.65+.52*sin(front.z+.94*front.y))+.48*sin(front.z*1.2+front.y)+.4*sin(across*6.3+front.y*.47);
  float pulse=smoothstep(-.29,.94,bank);
  float fade=smoothstep(.7,2.2,z)*(1.-smoothstep(6.1,7.98,length(delta)));
  float side=float(gl_VertexID&1)*2.-1., tail=float(gl_VertexID>>1);
  vec3 path=vec3(.28+wind*2.21/speed*cos(1.7*t),1.,-.09);
  delta+=path*(tail-.5)*(.36+.29*seed.w);
  float depth=dot(delta.xz,vec2(facing.y,-facing.x));
  vec2 offset=vec2(dot(delta.xz,facing),delta.y);
  vec2 clip=2.*lens.xy*offset+vec2(0.,2.*lens.z-1.)*depth;
  float pixels=.0068*size.y*lens.y/depth;
  float width=clamp(pixels,1.16,2.6);
  clip.x+=side*width*2.*depth/size.x;
  gl_Position=vec4(clip,depth-.2,depth);
  altitude=camera.y+delta.y-water;
  float alpha=storm.z*fade*mix(.18,.97,pulse)*mix(.73,1.,seed.w);
  streak=vec3(side,tail,alpha*min(1.,.23+pixels/width));
}`;

const fragment = `#version 300 es
precision highp float;
uniform highp sampler2D depth;
uniform vec4 storm;
in vec3 streak;
in float altitude;
out vec4 color;
void main(){
  float surface=texelFetch(depth,ivec2(gl_FragCoord.xy),0).r;
  if(altitude<0.||gl_FragCoord.z>=surface)discard;
  float line=1.-smoothstep(0.,1.,abs(streak.x));
  float drop=smoothstep(0.,.09,streak.y)*(1.-smoothstep(.16,1.,streak.y));
  color=vec4(mix(vec3(.94,.97,1.),vec3(.66,.80,1.),storm.w),line*drop*streak.z);
}`;

export function createShoreRain(gl, weak) {
  const program = link(gl, vertex, fragment);
  const u = Object.fromEntries(["camera", "lens", "facing", "size", "storm", "depth", "water"]
    .map(name => [name, gl.getUniformLocation(program, name)]));
  return {
    draw(view, width, height, depthUnit) {
      const [x, y, z, yaw] = view.eye, [amount, wind, level, water] = view.rain;
      gl.useProgram(program);
      gl.uniform3f(u.camera, x + view.origin[0], y + level, z + view.origin[1]);
      gl.uniform2f(u.facing, Math.cos(yaw), Math.sin(yaw));
      gl.uniform3fv(u.lens, view.lens);
      gl.uniform2f(u.size, width, height);
      gl.uniform1i(u.depth, depthUnit);
      gl.uniform1f(u.water, water ? level : -1e6);
      gl.uniform4f(u.storm, view.fog[1], wind, Math.sqrt(amount), view.fog[0]);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, weak ? 17000 : 42000);
    },
    dispose: () => gl.deleteProgram(program),
  };
}
