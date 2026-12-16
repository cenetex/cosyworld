#version 300 es
precision highp float;
uniform vec4 eye[4];
layout(location=0) in vec3 point;
layout(location=1) in vec2 uv;
layout(location=2) in vec4 tint;
out vec3 p;
out vec2 st;
out vec3 dye;
flat out float effect;
flat out float coverage;
void main(){
  st=uv;
  p=point;
  dye=tint.rgb;
  effect=mod(tint.w,64.);
  float t=eye[3].w;
  coverage=tint.w>=192.?smoothstep(.02,.24,t)*(1.-smoothstep(.76,.98,t)):tint.w>=128.?smoothstep(.05,.45,t):tint.w>=64.?1.-smoothstep(.55,.95,t):1.;
  vec3 at=point+eye[3].xyz;
  float clock=eye[0].z;
  if(effect==22.)p.x+=.046*sin(clock*1.8+at.x*1.73+at.z)*(1.-uv.y);
  if(effect==1.)p.x+=.035*sin(clock*.75+at.x*1.73+at.z)*pow(max(1e-5,clamp(1.-uv.y,0.,1.)),2.);
  if(effect==2.)p.y+=.022*sin(clock*1.27+at.x*.36);
  if(effect==19.){
    float fold=2.1*clock+1.7*at.x+.55*at.z;
    p.z+=st.y*(.026*sin(fold)+.009*sin(2.3*fold-clock));
  }
  if(effect==14. || effect==7. || effect==26.){
    float phase=dot(at.xz,vec2(.49,.32));
    float sway=sin(1.14*clock+phase)+.32*sin(2.07*clock+.68*at.y+phase);
    p.xz+=vec2(.038,.014)*sway*smoothstep(.05,5.7,at.y);
  }
  vec3 ray=p-eye[1].xyz;
  bool horizon=effect==5. || effect==20.;
  if(horizon)coverage*=smoothstep(10.,22.,-ray.z);
  float c=cos(eye[1].w),s=sin(eye[1].w);
  float z=s*ray.x-c*ray.z;
  vec2 xy=vec2(c*ray.x+s*ray.z,ray.y+p.y*(eye[2].w-1.));
  vec2 clip=2.*eye[2].xy*xy+vec2(0.,2.*eye[2].z-1.)*z;
  float depth=horizon?z*(1.-.2/(208.+.5*z)):z-.2;
  gl_Position=vec4(clip,depth,z);
}
