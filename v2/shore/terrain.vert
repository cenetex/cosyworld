#version 300 es
precision highp float;
uniform vec4 eye[3];
layout(location=0) in vec3 point;
layout(location=1) in vec2 uv;
layout(location=2) in vec4 tint;
out vec3 p;
out vec2 st;
out vec3 dye;
flat out float effect;
void main(){
  st=uv;
  p=point;
  dye=tint.rgb;
  effect=tint.w;
  float clock=eye[0].z;
  if(tint.w==22.)p.x+=.046*sin(clock*1.8+p.x*1.73+p.z)*(1.-uv.y);
  if(tint.w==1.)p.x+=.035*sin(clock*.75+p.x*1.73+p.z)*pow(clamp(1.-uv.y,0.,1.),2.);
  if(tint.w==2.)p.y+=.022*sin(clock*1.27+p.x*.36);
  if(tint.w==19.){
    float fold=2.1*clock+1.7*p.x+.55*p.z;
    p.z+=st.y*(.026*sin(fold)+.009*sin(2.3*fold-clock));
  }
  if(tint.w==14. || tint.w==7. || tint.w==26.){
    float phase=dot(p.xz,vec2(.49,.32));
    float sway=sin(1.14*clock+phase)+.32*sin(2.07*clock+.68*p.y+phase);
    p.xz+=vec2(.038,.014)*sway*smoothstep(.05,5.7,p.y);
  }
  vec3 ray=p-eye[1].xyz;
  float c=cos(eye[1].w),s=sin(eye[1].w);
  float z=s*ray.x-c*ray.z;
  vec2 xy=vec2(c*ray.x+s*ray.z,ray.y+p.y*(eye[2].w-1.));
  vec2 clip=2.*eye[2].xy*xy+vec2(0.,2.*eye[2].z-1.)*z;
  gl_Position=vec4(clip,z-.2,z);
}
