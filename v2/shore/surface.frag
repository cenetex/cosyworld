#version 300 es
precision highp float;
#include "common.glsl"
uniform highp sampler2D paint;
uniform highp sampler2DShadow sunDepth;
in vec3 p;
in vec2 st;
in vec3 dye;
flat in float effect;
flat in float coverage;
out vec4 frag;
#include "hellas.glsl"
vec3 brushwork(vec3 color,vec3 n,vec2 q,float size,int mat){
  bool bark=mat==25;
  bool foliage=mat==26;
  vec2 stroke=bark?q.yx:mat2(.93,-.37,.37,.93)*q;
  float wash=noise(q*vec2(2.7,4.8));
  if(foliage)stroke=vec2(q.x+.3*q.y,q.y-.46*q.x+wash*.12);
  stroke.y+=.066*wash+.022*sin(stroke.x*6.+stroke.y*2.);
  float fadeTooth=smoothstep(.009,.04,size);
  float grain=fadeTooth<1.?mix(noise(stroke*(foliage?vec2(16.,29.):vec2(7.,39.))),.5,fadeTooth):.5;
  float daub=.58*wash+.42*grain;
  float strength=smoothstep(.54,.78,daub)-smoothstep(.54,.78,1.-daub);
  vec3 c=color;
  if(foliage){
    float leaf=smoothstep(.426,.542,daub+.115*n.y);
    c*=mix(vec3(.44,.618,.951),vec3(1.56,1.289,.877),leaf);
    c+=vec3(.97,.79,.29)*smoothstep(.633,.731,daub+.076*n.y)*(.104+.29*c);
  }else if(bark){
    float groove=noise(stroke*vec2(2.,13.));
    c*=.52+.89*groove+.13*grain;
    c+=vec3(.52,.27,.073)*smoothstep(.61,.8,.6*groove+.4*grain)*(.12+.58*c);
  }
  float opacity=(mat==0||bark||foliage)?.84:.54;
  float fade=1.-smoothstep(.024,.11,size);
  c+=(.047+.256*color)*vec3(1.,.83,.6)*(.72*strength+.77*(grain-.5));
  return mix(color,c,opacity*fade);
}
float footprint(vec2 pos,vec4 shoe){
  float c=cos(shoe.w),s=sin(shoe.w);
  float lift=max(0.,shoe.z);
  vec2 d=mat2(c,s,-s,c)*(pos-shoe.xy)/(vec2(.092,.165)+.38*lift);
  return exp(-dot(d,d)-11.*lift);
}
float shadowAt(vec4 actor,int i,vec4 key){
  if(actor.w<=0.||abs(p.y-actor.y)>.3)return 0.;
  vec2 d=p.xz-actor.xz;
  if(dot(d,d)>5.)return 0.;
  vec3 light=key.xyz-actor.xyz*key.w;
  vec2 axis=-light.xz*actor.w/max(max(.12,light.y),length(light.xz));
  float t=sat(dot(d,axis)/max(.01,dot(axis,axis)));
  vec2 side=d-t*axis;
  float soft=exp(-dot(side,side)/(.065+.25*t))*(1.-.85*t);
  float plant=max(footprint(p.xz,world[i]),footprint(p.xz,world[i+1]));
  float base=.28*soft+.22*exp(-dot(d,d)*9.);
  return mix(base,.95,plant)*(1.-smoothstep(.04,.24,abs(p.y-actor.y)));
}
vec3 blackWater(vec2 uv, bool glass){
  float t=tm*.59;
  vec2 p=uv*vec2(1.6,glass?1.:4.);
  float d=glass?length(uv):abs(uv.x);
  vec2 q=p*vec2(1.85,10.);
  vec3 crests=pondWaves(q,t);
  float swell=crests.x,chop=crests.y,lace=crests.z;
  float wave=.57*swell+.28*chop+.22*lace;
  float edge=pow(sat(d),8.);
  vec3 base=vec3(.032,.081,.139)*(.68+.49*swell+.16*chop);
  float shaft=abs(uv.x+.21*sin(uv.y*3.)-.26+.21*(wave-.48));
  float moon=exp(-shaft*6.)*smoothstep(.41,.83,wave);
  float ring=length(uv*vec2(1.,glass?1.95:6.));
  float lines=sin(ring*32.-2.5*tm+2.*wave);
  float thread=smoothstep(.85,1.,lines)*smoothstep(.45,.77,wave);
  vec3 silver=vec3(.49,.91,.92);
  vec3 c=base+vec3(.04,.105,.18)*(.53+.82*wave);
  c+=silver*(.65*moon+.32*thread+.71*smoothstep(.75,.98,wave));
  c+=mix(silver,vec3(1.,.61,.26),smoothstep(.6,.87,swell))*edge*(.15+.51*wave);
  if(glass){
    float sheen=abs(uv.y-.28-.14*sin(uv.x*3.+1.)+.042*wave);
    c+=silver*.28*exp(-sheen*26.);
    c+=vec3(.91,.79,.52)*(.14+.82*smoothstep(.63,.82,wave))*exp(-7.*abs(uv.x+.41));
  }
  return c;
}
void main(){
  if(coverage<1. && coverage<=fract(52.982*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715)))))discard;
  vec3 at=p+anchor;
  vec4 pigment=vec4(dye,effect);
  int mat=int(effect);
  if(mat==28){
    if(lens.w>0.)discard;
    frag=vec4(pigment.rgb*(mirrorDepth>.5?1.28:1.),.35);
    return;
  }
  if(mat==29||mat==30){
    if(mat==30&&lens.w<0.)discard;
    float alpha=mat==29?.23:.27+.10*(1.-smoothstep(.64+.079*sin(17.*st.y+tm),1.,abs(st.x)));
    frag=vec4(blackWater(st,mat==29),alpha);
    return;
  }
  vec4 swatch=mat>=8 ? vec4(1.) : texture(paint,st);
  vec3 g=cross(dFdx(p),dFdy(p)); float g2=dot(g,g); vec3 n=g2>1e-12?g*inversesqrt(g2):vec3(0.,1.,0.);
  vec3 axis=abs(n);
  vec2 q=axis.y>.62?at.xz:(axis.x>axis.z?at.zy:at.xy);
  float size=length(fwidth(q));
  float d=distance(p,camera.xyz);
  float calm=smoothstep(7.,12.,d);
  bool canopy=mat==26 || mat==14;
  if(canopy){
    vec3 m=mix(n,normalize(vec3(sin(at.x*.9)*.35,.85,cos(at.z*.9)*.35)),.68);
    n=m*inversesqrt(max(1e-8,dot(m,m)));
  }
  if(swatch.a<.38)discard;
  if(water.w>=0. && p.y<-.002){
    bool submerged=water.w>0. && lens.w>0. && mirrorDepth>=0. && mat!=5 && mat!=20;
    if(!submerged || camera.y<=0. || p.y<-.65)discard;
    float z=1./gl_FragCoord.w;
    float plane=z*camera.y/(camera.y-p.y);
    if(plane>=180. || z-plane>.65)discard;
    frag=vec4(water.rgb,0.);
    return;
  }
  vec3 c=swatch.rgb*pigment.rgb;
  if(mat>=8 && mat<=24)c=thebanSurface(mat,n,c,q,max(.0001,size));
  else if(mat!=5 || paintedSky<.5)c*=sunlight;
  // Snowfields keep a quiet surface: dabs and sun patches read as smears on white.
  float snow=mat==0?smoothstep(.5,.62,min(pigment.r,min(pigment.g,pigment.b)))*smoothstep(-.02,.06,pigment.b-pigment.r):0.;
  if(size<.11 && (mat==0 || (mat>=8 && mat!=20)))c=mix(brushwork(c,n,q,size,mat),c,max(.75*snow,.7*calm));
  if(canopy){
    vec3 view=(p-camera.xyz)/max(.0001,d);
    const vec3 toSun=vec3(-.513844932,.730623263,.449614316);
    float lum=sat(.5+.5*dot(n,toSun)+.2*(noise(at.xz*2.3+at.y*1.7)-.5));
    vec3 tone=mix(mix(vec3(.47,.64,.86),vec3(.98,1.02,.97),smoothstep(.36,.43,lum)),vec3(1.2,1.08,.74),smoothstep(.7,.77,lum));
    c*=mix(tone,vec3(1.),.45*night);
    float rim=pow(max(1e-5,1.-sat(abs(dot(n,view)))),3.)*sat(dot(view,toSun)+.35);
    c+=vec3(1.,.84,.42)*sunlight*rim*.3*(1.-night);
  }
  if(mat==27){
    vec2 line=abs(st-vec2(.5));
    float wear=noise(vec2(st.y*6.,st.x*2.)+floor((at.x+at.z)*.4));
    float grain=noise(vec2(st.x*10.+wear*1.24,st.y*2.));
    float rim=1.-smoothstep(.0,.055,.5-line.x);
    c*=.76+.27*grain+.18*wear+.16*rim;
    float nail=length((line-vec2(.18,.37))*vec2(.23,2.));
    c=mix(c,vec3(.17,.105,.086)*sunlight,1.-smoothstep(.012,.018+size*.4,nail));
  }
  if(pigment.w==7.){
    float needles=noise(at.xy*vec2(35.,22.)+at.z*19.);
    float frond=noise(at.xz*8.+at.y*3.);
    float density=needles*.39+frond*.48;
    if(density<smoothstep(.108,.244,st.y)*.62)discard;
    c*=.66+density;
    c+=vec3(.012,.021,.04)*smoothstep(7.,19.,d);
  }
  if(pigment.w==6.){
    float edge=length((st-vec2(.628,.217))/vec2(.074,.1305));
    if(edge>1.)discard;
    c=mix(c,vec3(.078,.109,.168),smoothstep(.81,1.,edge));
  }
  if(pigment.w==4.){
    vec2 coord=st*2.-1.;
    float a=world[3].z*.523599;
    vec2 hand=vec2(sin(a),-cos(a));
    float mark=length(coord-hand*clamp(dot(coord,hand),0.,.65));
    c=mix(c,vec3(.12,.08,.09),1.-smoothstep(.04,.088,mark));
  }
  float shaded=0.;
  if((mat==0 || (mat>=8 && mat!=20)) && d<40.){
    vec3 receiver=p+.03*n;
    vec2 sunAxis=vec2(.63,-.53);
    vec2 center=camera.xz+anchor.xz+(camera.y+anchor.y)*sunAxis;
    vec2 snap=vec2(16.,10.5);
    vec2 delta=anchor.xz+anchor.y*sunAxis-snap*floor(center/snap+.5);
    vec2 lightUV=.5+(receiver.xz+receiver.y*sunAxis+delta)/vec2(128.,84.);
    float edge=max(abs(lightUV.x-.5),abs(lightUV.y-.5));
    const vec3 shadowLight=vec3(-.486374116,.772022406,.409171875);
    float slope=abs(dot(n,shadowLight));
    float bias=.0018+.0038*(1.-slope);
    const vec2 poisson[8]=vec2[8](vec2(-.61,-.66),vec2(.14,-.89),vec2(.81,-.43),vec2(-.24,-.13),
      vec2(.39,.12),vec2(-.93,.23),vec2(-.29,.79),vec2(.58,.74));
    vec2 r=1.45/vec2(1536.,1024.);
    float a=dot(receiver.xz+anchor.xz,vec2(.73,1.21)),cs=cos(a),sn=sin(a);
    mat2 rotation=mat2(cs,sn,-sn,cs);
    float depth=.5-.025*receiver.y-bias,lit=0.;
    for(int i=0;i<8;i++)lit+=.125*texture(sunDepth,vec3(lightUV+r*(rotation*poisson[i]),depth));
    float occlusion=(1.-lit)*(1.-smoothstep(.47,.50,edge))*(1.-smoothstep(25.,40.,d));
    shaded=mix(occlusion,.5*smoothstep(.16,.3,occlusion)+.5*smoothstep(.58,.72,occlusion),.6);
    c*=mix(vec3(1.),mix(vec3(.52,.59,.88),vec3(.3,.38,.62),night),shaded*(1.-.45*night));
  }
  if(water.w>0. && p.y<1.65 && (mat==0 || (mat>=8 && mat!=20))){
    if(p.y<.38 && shorelineStone(mat)){
      float wet=1.-smoothstep(.035,.28+.1*noise(at.xz*5.),p.y);
      float grazing=1.-sat(abs(dot(n,p-camera.xyz))/max(.001,d));
      c=c*(1.-.23*wet)+air.rgb*.14*wet*grazing*grazing;
    }
    float bounce=(1.-smoothstep(.08,1.65,p.y))*(1.-.78*axis.y);
    c+=mix(water.rgb,air.rgb,.32)*bounce*(.064+.14*c)*(1.-.65*snow);
  }
  if(d<18.){
    float local=1.-smoothstep(13.,18.,d);
    vec4 key=vec4(-.63,1.,.53,0.)*mix(.6,.14,night);
    float warm=0.;
    for(int i=16;i<24;i++){
      vec4 light=world[i];
      if(light.w<=0.)break;
      vec3 dir=light.xyz-p;
      float r2=dot(dir,dir);
      float power=light.w*flicker(light)/(.68+r2);
      key+=vec4(light.xyz,1.)*power*inversesqrt(.25+r2);
      warm+=power*(.28+.72*abs(dot(n,dir))*inversesqrt(.001+r2));
    }
    if(lantern.w>.5){
      vec3 dir=lantern.xyz-p;
      float r2=dot(dir,dir);
      float power=.94/(.49+r2);
      key+=vec4(lantern.xyz,1.)*power*inversesqrt(.25+r2);
      warm+=power*(.3+abs(dot(n,dir))*inversesqrt(.001+r2));
    }
    warm*=local;
    c+=(.075+.53*c)*amber*min(1.8,warm);
    // shadowAt already rejects surfaces away from the walker's feet.
    // The Theban hills rise above the old shoreline cutoff.
    if(abs(n.y)>.57){
      float shade=max(shadowAt(world[4],8,key),shadowAt(world[5],10,key));
      shade=max(shade,shadowAt(world[6],12,key));
      // Additional residents in the foreground and the near end of a crossing.
      for(int i=24;i<33;i+=3) {
        if(world[i].w==0.)break;
        shade=max(shade,shadowAt(world[i],i+1,key));
      }
      shade*=local*smoothstep(.57,.79,axis.y);
      vec3 velvet=vec3(.26,.32,.54)+amber*.3*min(1.,warm);
      c*=mix(vec3(1.),mix(vec3(.26,.31,.51),velvet,night),shade);
      if((mat==0 || mat==15 || mat==16) && abs(n.y)>.6 && night<.5 && d<16.){
        vec2 k=at.xz*.55+vec2(tm*.09,tm*.05);
        float leaves=.62*noise(k)+.38*noise(k*2.3-tm*.09)+.1*sin(at.x*1.3+tm*.4)*sin(at.z*1.1-tm*.3);
        float pool=smoothstep(.6,.78,leaves)*(1.-shaded)*(1.-shade)*(1.-2.*night)*(1.-smoothstep(12.,16.,d));
        c+=c*vec3(.3,.22,.09)*pool*(1.-snow);
      }
      if(warm>.001){
        vec3 light=key.xyz-p*key.w;
        float gleam=pow(max(1e-5,sat(dot(light/max(.001,length(light)),reflect((p-camera.xyz)/max(.0001,d),n)))),36.);
        c+=amber*gleam*.084*noise(at.xz*vec2(21.,41.))*(1.-shade)*min(1.,warm);
      }
    }
  }
  if(pigment.w==0. && abs(n.y)>.57){
    float grain=noise(at.xz*vec2(7.8,14.));
    float cloud=noise(at.xz*1.4)+.63*noise(at.xz*3.5);
    float sun=smoothstep(.695,.914,cloud+.29*(grain-.5));
    c*=mix(vec3(1.),mix(vec3(.743,.811,.99),vec3(1.147,1.065,.942),sun),1.-.7*snow);
    float grit=(1.-smoothstep(.013,.044,size))*smoothstep(.73,.88,grain);
    c+=grit*(1.-calm)*(.023+.052*c)*vec3(1.,.89,.72);
  }
  if(pigment.w==5.){
    c=mix(c,air.rgb,.095+.075*noise(at.xy*.55+vec2(tm*.016,0.)));
    if(abs(p.z+102.)<.01)c=coastalSky(c,p.xy/3.,size/3.);
    vec3 rv=p-camera.xyz*vec3(1.,lens.w,1.); vec3 rd=rv/max(1e-5,length(rv));
    if(rd.y>.21)c=mix(c,skyWeather(c,rd),.58*smoothstep(.21,.36,rd.y));
  }
  bool masonry=(mat>=8 && mat<=11) || mat==17 || mat==23;
  bool foliage=mat==7 || mat==14 || mat==22 || mat==26;
  bool ground=(mat==0 && axis.y>.62 && p.y<.66) || mat==15 || mat==16 || mat==21;
  if(masonry || foliage || ground)c=mix(c,air.rgb,.115*smoothstep(8.,30.,d));
  if(ground || foliage){
    vec3 excess=max(vec3(0.),c-.54);
    c=min(c,vec3(.54))+.42*excess/(.42+excess);
  }
  vec3 sunMist=mix(air.rgb,vec3(1.,.83,.66),(.32+.38*goldenHour())*(1.-night));
  vec3 distanceTint=air.rgb*vec3(.634,.723,.912);
  vec3 haze=mix(sunMist,distanceTint,smoothstep(10.,34.,d));
  c=mix(c,haze,aerialBand(d,at.y,air.w));
  if(air.w>.05 && d>7. && at.y<3.){
    float mist=noise(at.xz*.34+vec2(tm*.014,0.));
    float low=1.-smoothstep(.1,.86+1.76*mist,at.y);
    float density=smoothstep(.05,.21,air.w)*smoothstep(7.,19.,d);
    c=mix(c,sunMist,low*density*.33);
  }
  // Mark the procedural landscape separately from paintings and the cast.
  if(mat==5 && night>.37)c=nightSky(c,normalize(p-camera.xyz*vec3(1.,lens.w,1.)));
  frag=vec4(c,mat>=8?.45:.25);
}
