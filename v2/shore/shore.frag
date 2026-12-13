#version 300 es
precision highp float;
// Resolution, elapsed view time and quality. No game clock ticks in this pass.
uniform vec4 params;
uniform vec4 camera; // eye.xyz and yaw
uniform vec4 scene;  // night, visible lamp, known station, signed route preview
uniform vec4 paths;  // mirror (hidden, shut, open), back path, hour, cast floor
out vec4 frag;
#define tm params.z
const float PI = 3.141593;
const vec3 amber = vec3(1., .41, .09), moon = vec3(-.362, .278, -.889);
const vec3 center = vec3(2.95, 0., -6.05);
float sat(float f) { return clamp(f, 0., 1.); }
float hash(vec2 p) {
  vec3 p3 = fract(p.xyx * .1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
             mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y);
}
float fbm(vec2 p) {
  float a = .55, f = 0.;
  for (int i = 0; i < 4; i++) {
    f += a * noise(p);
    p = mat2(1.7, -1.2, 1.2, 1.7) * p + 2.125;
    a *= .49;
  }
  return f;
}
float box(vec3 p, vec3 b) {
  vec3 d = abs(p) - b;
  return max(max(d.x, d.y), d.z);
}

vec2 closest(vec2 a, vec2 b) { return a.x < b.x ? a : b; }
vec3 lantern(float z, float side) {
  float x = z>1. ? 1.42 - .225*z + side*1.03 : 2.11 + side*3.25;
  return vec3(x, 1.91, z);
}
vec3 post(vec3 p) {
  float z = clamp(floor(p.z / 3.35 + .5), -1., 1.) * 3.35;
  return lantern(z, p.x < 1.42 - .225 * z ? -1. : 1.);
}
const vec3 mirrorAt=vec3(-1.54,1.87,1.29);
float gable(float x) {
  float span=abs(x);
  return 4.69 - .86 * span + .12 * span*span;
}
vec2 field(vec3 p) {
  vec3 u = p - center;
  // Wooden landings put a continuous floor below the three cast positions.
  vec2 hit = vec2(box(p - vec3(0., .31, 7.04), vec3(7.22, .14, 4.21)), 2.);
  vec3 edge = vec3(abs(p.x) - 5.82, p.y - .51, p.z - 3.32);
  edge.z -= clamp(floor(edge.z * .5 + .5), 0., 3.) * 2.;
  hit = closest(hit, vec2(box(edge, vec3(.13, .86, .13)), 6.));
  hit=closest(hit,vec2(box(edge-vec3(0,.92,0),vec3(.175,.068,.175)),7.));
  if (scene.z > .5) {
    hit = closest(hit,
                  vec2(box(u - vec3(0., .36, 1.31), vec3(4.34, .15, 4.99)), 2.));
    if (paths.y > .5) {
      hit = closest(
          hit, vec2(box(u - vec3(0., .36, -3.92), vec3(4.25, .15, 4.76)), 2.));
      hit = closest(
          hit, vec2(box(u - vec3(4.38, .36, 0.), vec3(1.68, .15, 4.84)), 2.));
    }
    float roof = gable(u.x);
    float wall = max(box(u-vec3(0,2.42,0),vec3(2.74,2.26,1.5)),(u.y-roof)*.74);
    hit=closest(hit,vec2(wall,3.));
    float brim=max(abs(u.x)-3.21,abs(u.z)-1.94);
    hit=closest(hit,vec2(max(abs(u.y-roof)*.74-.145,brim),4.));
    hit=closest(hit,vec2(max(abs(u.y-roof+.14)*.74-.044,brim-.032),7.));
    hit=closest(hit,vec2(box(u-vec3(0,4.62,0),vec3(.11,.155,2.04)),7.));
    vec3 chimney=u-vec3(1.97,3.56,-.29);
    hit=closest(hit,vec2(box(chimney,vec3(.215,.87,.217)),4.));
    hit=closest(hit,vec2(box(chimney-vec3(0,.81,0),vec3(.274,.115,.273)),6.));
    vec3 col=vec3(abs(u.x)-2.62, u.y-1.55, abs(u.z)-2.14);
    float size=.074+.066*smoothstep(.75,.96,abs(col.y));
    hit=closest(hit,vec2(box(col,vec3(size,1.29,size))*.89,6.));
    vec3 porch=vec3(u.x,u.y-2.85+.165*(u.z-1.75),u.z-1.82);
    hit=closest(hit,vec2(box(porch,vec3(3.12,.081,.82))*.92,4.));
    hit=closest(hit,vec2(box(porch-vec3(0,-.093,.77),vec3(3.19,.056,.079)),7.));
    vec3 arch=vec3(abs(u.x),u.y,abs(u.z));
    vec2 rim=vec2(u.x,max(0.,u.y-1.81));
    hit=closest(hit,vec2(max(abs(length(rim)-.862)-.049,abs(u.z+1.54)-.063),7.));
    vec3 clock=vec3(u.x,u.y-3.51,u.z-1.61);
    hit=closest(hit,vec2(max(length(clock.xy)-.515,abs(clock.z)-.106),3.));
    float rStep=clamp(floor((arch.z-1.57)*4.),0.,2.);
    hit=closest(hit,vec2(box(arch-vec3(0,.47,1.51),vec3(1.38,.207-rStep*.061,.8)),6.));
    vec3 braces=vec3(abs(u.x)-2.54,u.y-3.05,abs(u.z)-1.84);
    hit=closest(hit,vec2(box(braces,vec3(.061,.22,.07)),6.));
  }
  if (scene.z > .5) {
    vec3 board = p - vec3(1.42 - .225 * p.z, .34, 1.);
    vec3 piling = vec3(abs(u.x) - 4.19, p.y - .4, u.z - 5.98);
    hit = closest(hit, vec2(box(piling, vec3(.135, .79, .135)), 6.));
    hit = closest(hit, vec2(box(board, vec3(1.105, .115, 5.1)) * .94, 2.));
    vec3 l = p - post(p);
    float pillar = box(l + vec3(0, .98, 0), vec3(.065, .806, .065));
    pillar = min(pillar, box(l + vec3(0, .24, 0), vec3(.13, .048, .13)));
    pillar = min(pillar, box(l - vec3(0, .236, 0), vec3(.175, .038, .175)));
    pillar = min(pillar, max((abs(l.x) + abs(l.z) + l.y - .5) * .52,
                             abs(l.y - .348) - .09));
    hit = closest(hit, vec2(pillar, 6.));
    hit = closest(hit, vec2(box(l, vec3(.124, .215, .124)), 5.));
  }
  if (paths.x > .5) {
    vec3 r=p-mirrorAt;
    float ellipse=length(r.xy*vec2(1.,.551))- .963;
    float rim=length(vec2(ellipse,r.z))-.066;
    rim=min(rim,length(vec2(ellipse-.098,r.z))-.017);
    hit=closest(hit,vec2(rim,7.));
    hit=closest(hit,vec2(max(ellipse,abs(r.z)-.022),8.));
    vec3 plinth=vec3(r.x,p.y-.09,r.z);
    hit=closest(hit,vec2(max(length(plinth.xz*vec2(.71,1.))-.96,abs(plinth.y)-.115),6.));
    hit=closest(hit,vec2(length(vec3(abs(r.x)-1.05,r.y,r.z))-.117,7.));
  }
  return hit;
}
vec2 march(vec3 ro, vec3 rd, float end, int steps) {
  float t = .016;
  for (int i = 0; i < 88; i++) {
    if (i >= steps || t >= end)
      break;
    vec3 p = ro + rd * t;
    if (p.y > 5.25 && rd.y > 0.)
      break;
    vec2 f = field(p);
    if (f.x < .00055 * (t + .4))
      return vec2(t, f.y);
    t += f.x * .92;
  }
  return vec2(end, 0.);
}
vec3 norm(vec3 p) {
  vec2 e = vec2(.0018, -.0018);
  return normalize(e.xyy * field(p + e.xyy).x + e.yyx * field(p + e.yyx).x +
                   e.yxy * field(p + e.yxy).x + e.xxx * field(p + e.xxx).x);
}
float shadow(vec3 origin, vec3 dir, float end) {
  float t = .015, vis = 1.;
  for (int i = 0; i < 28; i++) {
    if (t >= end)
      break;
    float d = field(origin + t * dir).x;
    if (d < .0015)
      return .06;
    vis = min(vis, 9. * d / t);
    t += max(.009, d * .88);
  }
  return clamp(vis, .06, 1.);
}
// Tangent-plane eclipse with an hour dial and a thinner, inclined brass orbit.
float stroke(float x, float width, float aa) {
  return 1. - smoothstep(width - aa, width + aa, abs(x));
}
vec3 stars(vec2 uv, float scale, float density) {
  vec2 cell = floor(uv * scale), f = fract(uv * scale) - .5;
  float id = hash(cell);
  f += .46 * (vec2(hash(cell + 7.), hash(cell - 23.)) - .5);
  float d = length(f);
  float rays = exp(-28. * min(abs(f.x), abs(f.y))) * exp(-9. * d);
  float star = (exp(-d*d*235.) + .58 * rays) * (.75 + .25 * sin(id * 375. + tm * 1.5));
  return mix(vec3(.52,.92,1.), vec3(1.,.58,.28), hash(cell + 34.)) *
         star * smoothstep(density,1.,id);
}
vec3 eclipse(vec2 p, vec3 bg, float aa) {
  float r = length(p), dist = r - .106;
  float a = atan(p.y,p.x);
  vec3 gold = vec3(1.,.48,.135);
  vec3 pearl = vec3(1.,.78,.44);
  float corona = fbm(p * 23. + tm * .022);
  float sun = .54 + .46 * cos(a - .46);
  vec3 color = bg + vec3(1.,.29,.125) * exp(-max(0.,dist)*18.) *
               (.17+.83*sun) * (corona + .16);
  vec3 disc = vec3(.014,.009,.045) + vec3(.043,.017,.055) * corona
            + vec3(.154,.03,.041)*pow(sat(r/.106),7.) * (.33+sun);
  color = mix(disc,color,smoothstep(-aa,aa,dist));
  float ring = stroke(dist, .0016 + .003*sun*sun, aa);
  color += gold * (sun+.09) * (ring*2. + 1.9 * exp(-abs(dist)*158.));
  color += pearl * pow(sun,13.) * stroke(dist,.002,aa);
  float etching = stroke(r-.143,.00054,aa)*.45 + stroke(r-.157,.0007,aa)*.38;
  float tick = cos(a*60.+paths.z*.523599);
  etching += stroke(r-.15,.003,aa) * smoothstep(.88,1.,tick)*.67;
  etching += stroke(r-.150,.0075,aa) * smoothstep(.991,1.,cos(a*12.));
  vec2 orbit = mat2(.955,-.296,.296,.955) * p;
  orbit.y *= 3.85;
  float side = step(0.,dist) + (1.-step(0.,dist))*step(orbit.y,0.);
  etching += side * stroke(length(orbit)-.209,.0017,aa*2.);
  color += gold * etching;
  vec2 q = p - vec2(.184,.031);
  color += pearl * (.89*stroke(length(q),.006,aa) + .07*exp(-length(q)*72.));
  return color;
}

float pine(vec2 p, float tier) {
  float column = floor(p.x);
  float seed = hash(vec2(column, tier));
  float size = .44 + .63*seed;
  vec2 t = vec2(abs(fract(p.x)-.5),p.y/size);
  float wave = fract(t.y*7. + seed*.44);
  float spread = (.238 + .216 * wave + .072*sin(123.*p.y+seed*60.)) * (1.-t.y);
  return (1.-smoothstep(spread-.025,spread+.025,t.x))*step(t.y,1.);
}

vec3 sky(vec3 d) {
  float hy=max(d.y,0.), angle = atan(-d.z,-d.x)-PI*.5;
  float day=1.-scene.x;
  vec2 uv=vec2(angle,hy);
  vec2 clouds=vec2(d.x + .52*d.z,hy * 2.5);
  float veil = fbm(clouds*4.3 + vec2(tm*.007,1.7));
  float dust = fbm(clouds * 12. + veil*1.55 + vec2(tm*.012,0.));
  float nebula = sat((veil*.87 + .44*dust - .38) * 2.75);
  vec3 zenith=mix(vec3(.006,.005,.037), vec3(.018,.014,.074),day);
  vec3 rose= mix(vec3(.084,.055,.21),vec3(.48,.174,.225),day);
  float horizon = exp(-hy*6.);
  vec3 c = mix(zenith,rose,horizon);
  c += vec3(.093,.044,.185) * nebula * (1.-.55*horizon);
  c += mix(vec3(.02,.06,.18),vec3(.34,.13,.18),day) * pow(nebula,3.) *
    exp(-abs(hy - .15 - sin(angle*3.2)*.07)*8.);
  c += (stars(uv,92.,.84)*1.7 + stars(uv,29.,.88)*2.25)*smoothstep(.07,.23,hy);
  float aa = 1.15 / max(320.,params.y);
  vec2 solar = vec2(.396, .216);
  vec3 axis=normalize(vec3(sin(solar.x),solar.y,-cos(solar.x)));
  vec3 side=vec3(cos(solar.x),0.,sin(solar.x));
  vec2 p=vec2(dot(d,side),dot(d,cross(side,axis)));
  if (dot(d,axis)>.86) c=eclipse(p,c,aa);
  else if(d.z>.5){
    vec2 second = vec2(d.x+.335,hy-.191);
    float r=length(second), edge=abs(r-.098);
    float crescent=smoothstep(.086,.091,length(second-vec2(.03,.024)));
    c+=vec3(.22,.62,1.)*((1.-smoothstep(.096,.099,r))*crescent + .23*exp(-10.*r));
    c+=vec3(.79,.53,.23)*(.43*stroke(r-.137,.0009,aa)+stroke(edge,.0006,aa));
  }
  float fog = smoothstep(.42,.78,veil+.22*dust) * exp(-hy*7.);
  c=mix(c,rose*.61 + vec3(.064,.089,.15),fog*.6);

  for(int i=0; i<4; i++){
    float layer=float(i);
    float x=angle*(3.4+layer*2.2)+layer*28.;
    float ridge=fbm(vec2(x,layer+7.));
    float slope=.134-.039*layer+(.22-.043*layer)*(ridge-.54)+.036*sin(x*.83);
    slope*=.65+.35*smoothstep(.12,.43,abs(d.x-.16));
    slope*= .62+.38*smoothstep(.085,.32,abs(d.x-.45));
    float h=hy-slope;
    vec3 tone=mix(vec3(.117,.087,.20),vec3(.004,.014,.046),layer/3.);
    tone+=day*vec3(.166,.062,.077)*pow(1.-layer/3.,2.);
    tone+=vec3(.067,.093,.176)*exp(-abs(h)*38.)*(.24+ridge);
    float cover=1.-smoothstep(-aa,aa,h);
    if(i>0){
      float seed=floor(x*5.);
      float tree = pine(vec2(x*5.,h/(.02+.018*layer)),layer);
      cover=max(cover,tree);
      tone*=.69+.33*hash(vec2(seed,layer));
    }
    c=mix(c,tone,cover);
    // The railway becomes an impossibly long arcade across the horizon.
    if(i==2 && scene.z>.5){
      float v=angle*9.8+.053*camera.x;
      float h0=.066+.022*sin(v*.82)+.055*smoothstep(.25,.91,abs(d.x));
      float rise=h0-hy;
      float arch=length(vec2(fract(v)-.5,max(0.,.465-rise*10.9)));
      float bridge=step(0.,rise)*smoothstep(.354,.386,arch);
      vec3 stone=vec3(.03,.021,.056)+vec3(.09,.058,.105)*ridge;
      stone+=vec3(.38,.132,.05)*stroke(arch-.42,.014,.013)*step(rise,.09);
      c=mix(c,stone,bridge);
      c+=vec3(.72,.22,.049)*stroke(rise,.00063,aa)*.66;
      vec2 lamp=vec2((fract(v)-.5)*.10,rise+.003);
      c+=amber*(.8*exp(-length(lamp)*254.)+stroke(length(lamp),.001,aa));
    }
  }
  c+=vec3(.043,.101,.155)*(1.+.18*sin(angle*21.))*exp(-hy*61.);
  return c;
}
vec3 surface(vec3 p, vec3 dir, float m) {
  vec3 n = norm(p);
  vec3 albedo = vec3(.245, .121, .068), em = vec3(0.);
  vec3 u = p - center;
  float grain = fbm(vec2(p.x + p.z * .14, p.y * 8. + p.z * 3.) * vec2(2., 9.));
  vec3 lpos = post(p);
  vec3 brass=vec3(.39,.186,.066),wood=vec3(.144,.057,.038);
  if (m < 2.5) {
    // Sealed walnut with staggered joins, pairs of rivets and fine gold inlay.
    float row=floor(p.z*3.07+.5);
    float z=fract(p.z*3.07+.5)-.5;
    float seed=hash(vec2(row,3.));
    float tx=p.x*.36+hash(vec2(7.,row));
    float joint=abs(fract(tx)-.5);
    float gap=min((.5-abs(z))*.326,joint*2.74);
    float curl=noise(vec2(p.x*.93+row,z*2.5));
    float vein=.5+.5*sin(z*67.+curl*13.+grain*4.);
    albedo=mix(vec3(.049,.024,.043),vec3(.16,.067,.033),seed)
          * (.38+.65*grain+.27*vein+.23*curl);
    albedo*=mix(.14,1.,smoothstep(.001,.012,gap));
    albedo+=wood*stroke(gap-.015,.002,.002)*step(z,0.)*.51;
    if (abs(joint-.018)<.0045 && abs(abs(z)-.307)<.038) albedo=brass;
    vec3 normal=normalize(n+vec3((curl-.5)*.046,0.,(vein-.5)*.062));
    vec3 bounce=reflect(dir,normal);
    float luster=pow(1.-sat(dot(-dir,n)),2.);
    if(n.y>.7){
      if(scene.z>.5){
        vec3 target=center+vec3(0.,1.64,2.13)-p;
        float hot=max(0.,dot(normalize(target),bounce));
        em+=amber*(.04+.37*luster)*pow(hot,12.)*(.35+grain);
        em+=amber*.32*pow(max(0.,dot(normalize(lpos-p),bounce)),36.);
      }
      em+=vec3(.069,.091,.184)*luster*(.6+grain);
      vec2 icon = (p.xz-vec2(-1.43,5.84))*vec2(.63,1.);
      if(p.z<.1) icon=(p.xz-vec2(3.05,p.z>-7.?-1.71:-10.5))*vec2(.66,1.);
      float r=length(icon),a=atan(icon.y,icon.x);
      float filigree=stroke(r-1.46,.011,.006)+stroke(r-1.29,.006,.006)
          +stroke(r-1.38,.044,.007)*smoothstep(.976,.998,cos(a*64.));
      filigree+=stroke(r-.92-.11*cos(8.*a),.009,.006);
      filigree+=stroke(r-.6-.39*cos(4.*a),.009,.006);
      albedo=mix(albedo,brass*.6,sat(filigree)*.84);
      em+=vec3(.043,.021,.008)*filigree*(.3+.7*grain);
      if(p.z>2.83){
        float band=abs(p.z-3.13);
        albedo=mix(albedo,brass,stroke(band-.076,.012,.009));
      }
    }
  } else if (m < 3.5) {
    float x=abs(u.x), y=p.y;
    float panel=fract(y*5.);
    float plank=floor(y*5.);
    albedo=wood*(.40+.57*grain+.19*hash(vec2(2.,plank)))*
      mix(.29,1.,smoothstep(.0,.083,min(panel,1.-panel)));
    albedo*=mix(.36,1.,smoothstep(.12,.87,gable(u.x)-y));
    if (y<.87||abs(y-2.938)<.064||abs(x-2.57)<.107) albedo*=.32;
    if (y>2.92) {
      float panelEdge=abs(fract(x*4.)-.5);
      albedo=mix(albedo*.39,wood*.74,step(.405,panelEdge));
      float brace=abs(y-4.45+x*.64);
      if(brace<.05) albedo=brass*.58;
      float gilt=stroke(gable(x)-y-.34,.014,.005);
      em+=amber*gilt*.14;
    }
    if(abs(u.z)>1.45 || x>2.73){
      bool side=x>2.73 && abs(u.z)<1.5;
      float span=side?u.z:x-1.77;
      float pane=abs(span);
      float arch=length(vec2(pane,max(0.,y-1.92)));
      if(arch<.61 && y>.97){
        albedo=wood*.19;
        float rail=min(abs(y-1.97),abs(y-1.47));
        if(arch<.501 && y>1.063 && pane>.021 && rail>.022){
          float radial = atan(y-1.92,span);
          float lead=step(1.93,y)*smoothstep(.97,1.,cos(radial*10.));
          float tint=smoothstep(1.06,2.45,y);
          vec3 glass=mix(vec3(1.,.36,.074),vec3(.69,.162,.037),tint);
          float glow=1.33+grain+.61*sin(x*17.)*sin(7.*y);
          em=glass*glow*(.86-.78*lead);
          em*=.76+.24*smoothstep(.09,.18,abs(sin(13.*span)*sin(13.*y)));
        }
        if(abs(arch-.568)<.014 || abs(y-1.006)<.027) albedo=brass;
      }
      if(!side && u.z>1.45){
        if(x<.774 && y<2.67){
          albedo=vec3(.056,.02,.016)*(.72+grain);
          if(x<.61&&x>.024){
            float arc=length(vec2(u.x,max(0.,y-1.99)));
            if(arc<.553&&y>1.55&&abs(y-2.012)>.026&&abs(x-.29)>.015)
              em=vec3(1.84,.622,.19)*(.49+grain);
            if(length(vec2(x-.091,y-1.39))<.042)
              em=amber*1.6;
            float trim=max(abs(x-.32)-.212,abs(y-1.03)-.217);
            if(abs(trim)<.025) albedo=brass;
            if(trim<0.) albedo*=2.15;
          }
        }
        vec2 clock=vec2(u.x,y-3.51);
        float r=length(clock);
        if(r<.53){
          float a=atan(clock.x,clock.y);
          float hour=paths.z*PI/6.;
          albedo=brass*(.45+.55*grain);
          if(r<.486) albedo=wood*.16;
          if(r<.434){
            float face=1.-step(.34,r)*smoothstep(.91,.96,cos(a*12.));
            face*=1.-step(.378,r)*smoothstep(.87,.99,cos(a*60.));
            face*=1.-stroke(r-.31,.006,.003)*.5;
            if ((cos(a-hour)>.09 && abs(sin(a-hour))*r<.018 && r<.221) ||
              (cos(a-.04)>0. && abs(sin(a-.04))*r<.012 && r<.287) || r<.038)
              face=0.;
            em=vec3(1.21,.6,.195)*face*(.56+.43*grain);
          }
          em+=amber*stroke(r-.491,.008,.004)*.61;
        }
      } else if(!side && u.z<0. && paths.y>.5){
        float arch=length(vec2(u.x,max(0.,y-1.81)));
        if(arch<.897){
          float boards=abs(fract(u.x*5.4)-.5);
          albedo=vec3(.014,.084,.102)*(.43+.73*grain)*mix(.43,1.,smoothstep(.0,.042,boards));
          float handle=length(vec2(u.x+.53,y-1.262));
          if(handle<.089) albedo=brass;
          vec2 dial=vec2(u.x,y-1.79);
          float q=length(dial);
          vec3 blue=vec3(.081,.66,.89);
          if(q<.495)albedo*=.21;
          float moonstone=(1.-smoothstep(.295,.301,q))*smoothstep(.26,.268,length(dial-vec2(.1,.09)));
          float a=atan(dial.x,dial.y);
          float work=stroke(q-.479,.012,.005)+stroke(q-.389,.008,.005)
                    +stroke(q-.432,.022,.005)*smoothstep(.93,.99,cos(a*24.));
          float steel=stroke(arch-.759,.014,.004)+stroke(arch-.695,.006,.005);
          em=blue*(.065+.146*grain+.66*work+1.64*moonstone);
          em+=amber*(steel*.71+stroke(handle-.066,.012,.004)+stroke(q,.027,.009));
          if(y<1.21&&abs(y-.922)<.025)albedo=brass;
        }
      }
    }
  } else if (m < 4.5) {
    float edge=min(3.21-abs(u.x),1.94-abs(u.z));
    float tile=fract(abs(u.x)*4.7);
    float seam=abs(fract(u.z*3.36+floor(abs(u.x)*4.7)*.5)-.5);
    albedo=vec3(.051,.075,.105)*(.43+.83*grain);
    albedo*=.28+.72*smoothstep(0.,.059,min(tile,seam));
    if(edge<.057 || abs(u.y-gable(u.x))>.23) albedo=wood*(.55+grain*.38);
    if(abs(u.y-2.72)<.23 && u.z>2.4){
      float scallop=length(vec2(fract(u.x*2.)-.5,(u.y-2.77)*2.));
      em=amber*stroke(scallop-.46,.022,.008)*.49;
    }
  } else if (m < 5.5) {
    vec3 diff=abs(p-lpos);
    albedo=brass*.24;
    if(min(diff.x,diff.z)<.104 && diff.y<.192 && abs(diff.y-.128)>.009){
      float lead=abs(min(diff.x,diff.z)*1.81-diff.y);
      em=vec3(5.,2.316,.445)*(1.25-.75*diff.y)*mix(.19,1.,smoothstep(.0,.011,lead));
    }
  } else if(m<6.5) {
    albedo=wood*(.19+.29*grain);
    if((u.y>2.204 && u.y<2.32)||(u.y>.679 && u.y<.756)||abs(u.y-1.238)<.029)
      albedo=brass*.65;
    if(n.y>.8)albedo*=2.1;
  } else if(m<7.5) {
    albedo=brass*(.75+.35*grain);
    float glint=pow(sat(dot(n,normalize(vec3(-.48,.51,.65)))),8.);
    em=amber*(.066+.49*glint);
    if(p.x<.06 && p.z<3.15 && p.z>-.02){
      vec3 k=p-mirrorAt;
      float a=atan(k.y*.551,k.x);
      em+=amber*(.21+.47*smoothstep(.81,.97,cos(40.*a)));
    }
  } else {
    vec2 q=(p-mirrorAt).xy*vec2(1.,.551);
    float radius=length(q);
    float a=atan(q.y,q.x);
    float wave=.5+.5*cos(29.*radius-2.*tm+sin(a*5.)*1.5);
    vec3 window=sky(normalize(vec3(-q.x*.57+.28,abs(q.y)*.53,.9)));
    vec3 tide=vec3(.018,.075,.17)*wave+vec3(.013,.042,.113);
    vec3 link=vec3(.048,.738,1.);
    em=.36*window+tide+.5*link*exp(-abs(radius-.806)*63.);
    em+=link*(.84*stroke(radius-.724,.006,.003)+exp(-radius*4.)*1.36);
    em+=amber*.5*stroke(radius-.771,.026,.008)*smoothstep(.91,1.,cos(24.*a));
    if(paths.x<1.5) em=.105*window+.17*tide;
    em+=vec3(.18,.34,.59)*pow(sat(1.-abs(q.x+.285-.45*q.y)),17.);
    em+=vec3(.61,.81,.864)*stroke(radius-.881,.009,.003)*.38;
    albedo=vec3(.01);
  }
  vec3 L = lpos - p;
  if (m < 2.5)
    L.x += lpos.x < 1.42 - .225 * lpos.z ? .37 : -.37;
  float dist = length(L);
  L /= max(.001, dist);
  vec3 moonDir = normalize(moon);
  float vis = 1., moonvis = 1.;
  if (params.w > 2.5) {
    if (dot(n, L) > 0. && dist > .38)
      vis = shadow(p + n * .015, L, dist - .31);
    if (dot(n, moonDir) > 0.)
      moonvis = shadow(p + n * .015, moonDir, 9.);
  }
  float nL = max(0., dot(n, L)), nM = max(0., dot(n, moonDir));
  vec3 light = vec3(.072, .105, .23) * (.48 + sat(n.y * .5 + .5)) +
               moonvis * vec3(.22, .36, .64) * nM;
  float spec = pow(sat(dot(reflect(dir, n), L)), 23.) * .25;
  light += amber * (.31 + .69 * vis) * (nL + spec) * 3.14 / (.36 + dist * dist);
  if (m < 2.5) {
    vec3 other = L;
    other.x += L.x > 0. ? -1.42 : 1.42;
    light += .56 * amber / (1. + 5. * dot(other, other));
  }
  vec3 door = vec3(0.);
  for (int i = -1; i <= 1; i++) {
    vec3 dd = center + vec3(1.71 * float(i), 1.82, 1.84) - p;
    door +=
        amber * max(.0, dot(n, normalize(dd)) + .14) * 1.6 / (.8 + dot(dd, dd));
  }
  light += door;
  if (scene.z < .5)
    light = vec3(.14, .22, .35);
  light +=
      (1. - scene.x) * vec3(.63, .72, 1.) * (.38 + nM * .74 + .44*max(0., n.y));
  light +=
      scene.y * amber * 4.9 / (.78 + dot(p - camera.xyz, p - camera.xyz) * .29);
  if (u.z < -1.46 && paths.y > .5)
    light += vec3(.15,.27,.59) * (.59 + grain);
  if (m < 2.5 && abs(scene.w) > .5) {
    float edge =
        p.z > -2.4 ? abs(abs(p.x + .225 * p.z - 1.42) - .87) : abs(u.x - 3.54);
    float mark = 1. - smoothstep(.014, .047, edge);
    em += amber * mark * (.61 + .36 * cos(p.z * 4. + scene.w * tm * 3.5));
  }
  em *= mix(.81, 1., scene.x);
  float ao = sat(field(p + n * .23).x / .22);
  return albedo * light * (.31 + .69 * ao) + em;
}
vec3 halo(vec3 ro, vec3 rd, float t, vec3 loc, vec3 col, float size) {
  vec3 pos = loc - ro;
  float h = clamp(dot(pos, rd), .0, t);
  float d = length(pos - rd * h);
  return col * (.58 * exp(-d * 4. / size) + .09 * exp(-d / size * 1.47));
}
vec3 shade(vec3 ro, vec3 rd, vec2 hit) {
  float t = hit.x;
  vec3 p = ro + rd * t;
  vec3 c = hit.y > 0. ? surface(p, rd, hit.y) : sky(rd);
  if (hit.y > 0.)
    c = mix(c, vec3(.053, .091, .172), .14 * (1. - exp(-.024 * t)));
  if (scene.z > .5)
    for (int i = -1; i <= 1; i++) {
      float z = 3.35 * float(i);
      for (int j = 0; j < 2; j++)
        c += halo(ro, rd, t,
                  lantern(z, j == 0 ? -1. : 1.),
                  amber, .77);
      c += halo(ro, rd, t, center + vec3(float(i) * 1.71, 1.76, 1.55),
                amber * .27, 1.65);
    }
  if (paths.x > 1.5)
    c += halo(ro, rd, t, mirrorAt, vec3(.056, .62, .91), 2.6) *
         .27;
  return c;
}
// Each tuft stands at a fixed position on the water. Intersect the plane
// facing the eye, then draw the curved blades only inside its footprint.
vec3 reeds(vec3 c, vec3 ro, vec3 rd, float t, vec2 root, float size) {
  vec2 to=root-ro.xz;
  float len=length(to);
  vec2 axis=to/max(.001,len);
  float along=dot(axis,rd.xz);
  float d=len/max(.001,along);
  if(d>t || along<.05) return c;
  vec2 side=vec2(-axis.y,axis.x);
  vec2 p=vec2(dot(rd.xz,side)*d, ro.y+rd.y*d)/size;
  if(abs(p.x)>1.24 || p.y<0. || p.y>1.64) return c;
  float aa=max(.003,1.27*d/(size*params.y));
  float seed=hash(root);
  float wind=sin(tm*1.14+seed*5.9)*p.y*p.y*.048;
  float brightness=mix(1.,.53,scene.x);
  for(int i=0;i<17;i++){
    float index=float(i);
    float roll=hash(vec2(seed,index));
    float lean=hash(vec2(index,seed+.42))-.5;
    bool spike=(i%5)==0;
    float height=spike ? .91+.48*roll : .48+.59*roll;
    float f=p.y/height;
    float arc=spike ? .39*f : 1.22*f*f;
    float x=p.x-lean*(.93+arc)-wind;
    float w=(.018+.056*roll)*(1.-sat(f))+.002;
    vec3 leaf=mix(vec3(.004,.009,.025),vec3(.019,.086,.099),roll);
    leaf*=.75+.6*f;
    leaf+=vec3(.15,.23,.19)*stroke(x+w*.7,.0045,aa)*f;
    float alpha=1.-smoothstep(-aa,aa,max(abs(x)-(spike?.009:w),p.y-height));
    if(spike){
      float tip=length(vec2(x,(p.y-height)*.24));
      float edge=tip-.029;
      vec3 reed=mix(vec3(.088,.031,.039),vec3(.49,.16,.038),
                    smoothstep(-.018,.013,x));
      float bulb=length(vec2(x,p.y-height-.104));
      leaf=mix(leaf,reed,1.-smoothstep(-aa,aa,edge));
      alpha=max(alpha,1.-smoothstep(-aa,aa,edge));
      c+=amber*(.4+.6*roll)*(1.3*exp(-bulb*78.)+.114*exp(-bulb*12.));
    }
    c=mix(c,leaf*brightness,alpha);
  }
  return c;
}
void main() {
  // Reframe over the dock when the hand rises. Continue the boards below
  // the players' feet, even while the cards cover most of the viewport.
  float frame = clamp(paths.w * 1.16, .55, 1.) * params.y;
  vec2 uv = (gl_FragCoord.xy - params.xy * vec2(.5, 1.)) / frame;
  uv.y += .5;
  float g = camera.x;
  vec3 ro = camera.xyz;
  float portrait = smoothstep(.0, 1., 1.35 - params.x / frame);
  float lens = mix(1.02, .58, portrait);
  vec3 rd = normalize(vec3(uv.x, uv.y - mix(.095,.008,portrait), -lens));
  float yaw = camera.w + .218 * portrait * (1.-smoothstep(3.,9.,abs(camera.x))) * smoothstep(4.,8.,camera.z);
  rd.xz = mat2(cos(yaw), sin(yaw), -sin(yaw), cos(yaw)) * rd.xz;
  float wt = rd.y < 0. ? min(44., -ro.y / rd.y) : 44.;
  vec2 hit = march(ro, rd, min(24., wt), 88);
  vec3 c;
  if (hit.y == 0. && rd.y < 0.) {
    vec3 p;
    // A grazing ray must tend to the far bank with a vanishing footprint
    // for the waves. A fixed distance cap stretches ripples into vertical bars.
    float reach = -ro.y / rd.y;
    p = ro + rd * min(118.,reach);
    float nearField = 1.-smoothstep(12.,54.,reach);
    vec2 q = p.xz * vec2(.81, 4.2);
    float ripple = fbm(q + vec2(tm * .25, tm * .4));
    float fine = noise(q * vec2(5., 7.) - tm * .6);
    vec2 slope = vec2((noise(q.yx + tm * .26) - .5) * .019,
                (ripple - .48) * .066 + (fine - .5) * .013*nearField);
    vec3 n = normalize(vec3(slope.x*nearField,1.,slope.y*nearField));
    vec3 rr = reflect(rd, n);
    rr.y = max(rr.y, .001);
    vec3 ref;
    if (wt < (params.w > 1.5 ? 23. : 10.))
      ref = shade(p + vec3(0, .002, 0), rr,
                  march(p + vec3(0, .002, 0), rr, 26., params.w > 1.5 ? 62 : 32));
    else
      ref = sky(rr);
    float fres = .29 + .58 * pow(1. - sat(-dot(rd, n)), 4.);
    c = vec3(.004, .018, .034) * (.34 + ripple) +
        ref * vec3(.49, .79, 1.) * fres;
    c += vec3(.18, .35, .59) * pow(sat(dot(rr, normalize(moon))), 184.);
    if (paths.x > 1.5)
      c += .033 * exp(-abs(p.x - mirrorAt.x) * 1.9) * vec3(.09, .76, 1.);
    float glitter = smoothstep(.652,.775,ripple+.06*fine);
    float gleam=glitter*nearField*(.16+1.1*pow(sat(dot(rr, normalize(moon))), 66.));
    c += vec3(.24,.57,.74)*gleam;
    // Scattered raindrop rings catch the light along the banks.
    vec2 drop = p.xz * .79;
    vec2 cell = floor(drop);
    float phase=fract(tm*.32+hash(cell));
    float ring=length(fract(drop)-vec2(.24,.36)-.33*vec2(hash(cell+17.),hash(cell+9.)));
    float radius=phase*.235;
    float wave=stroke(ring-radius,.002,.009)+.6*stroke(ring-.72*radius,.002,.01);
    c+=vec3(.12,.28,.31)*nearField*wave*sin(phase*PI)*smoothstep(.69,.95,hash(cell+36.));
    c = mix(c, vec3(.034,.067,.135), .5*smoothstep(13.,56.,reach));
  } else
    c = shade(ro, rd, hit);
  float depth=hit.y>0. ? hit.x : wt;
  c=reeds(c,ro,rd,depth,vec2(-5.98,2.06),1.6);
  c=reeds(c,ro,rd,depth,vec2(-4.87,2.54),.96);
  c=reeds(c,ro,rd,depth,vec2(3.45,1.87),1.44);
  c=reeds(c,ro,rd,depth,vec2(2.63,2.55),.94);
  c=reeds(c,ro,rd,depth,vec2(-1.93,-1.82),1.44);
  c=reeds(c,ro,rd,depth,vec2(7.88,-3.29),1.42);
  c=reeds(c,ro,rd,depth,vec2(-1.86,-11.79),1.72);
  c=reeds(c,ro,rd,depth,vec2(8.07,-12.87),1.6);
  for (int i = 0; i < 3; i++) {
    vec2 f = uv * (16. + float(i) * 7.) +
             vec2(2.4 + .6 * g * float(i) + .15 * sin(tm * .58 + float(i)),
                  sin(tm * .58 + uv.x * 3.) * .26);
    vec2 k = floor(f);
    float rnd = hash(k + float(i));
    vec2 pos = vec2(hash(k + 56.), hash(k + 27.)) * .63 + .18;
    float d = length(fract(f) - pos);
    float intensity = (.64 + .34 * sin(tm * 1.9 + rnd * 220.)) *
                      smoothstep(.92, 1., rnd) * smoothstep(-.33, -.14, uv.y) *
                      (1. - smoothstep(-.04, .12, uv.y));
    c += (1.2+scene.x) * intensity * vec3(1., .56, .125) *
         (.63 * exp(-d * 12.) + 2.4 * exp(-d * d * 1020.));
  }
  c *= max(.50, .99 - .227 * dot(uv, uv));
  c = c * (2.51 * c + .03) / (c * (2.43 * c + .59) + .14);
  c = pow(clamp(c, 0., 1.), vec3(1. / 2.2));
  c += (hash(gl_FragCoord.xy) - .5) * .013;
  float focus=abs(uv.y+.062);
  float blur=max(.82*smoothstep(.18,.50,focus),1.-smoothstep(1.1,3.57,depth));
  frag = vec4(c, params.w>1.5 ? blur : 1.);
}
