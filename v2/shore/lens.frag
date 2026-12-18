#version 300 es
precision highp float;
uniform highp sampler2D shore;
out vec4 frag;

vec3 light(vec3 c) {
  float bright = dot(c, vec3(.34,.52,.14));
  float ember = smoothstep(.16,.55,c.r-c.b) * smoothstep(.58,.89,c.r);
  return c * c * smoothstep(.64,.956,bright + .13*ember);
}
void main() {
  vec2 size = vec2(textureSize(shore,0));
  vec2 uv = gl_FragCoord.xy / size;
  vec4 center = texture(shore,uv);
  bool actor = center.a > .8;
  float blur = actor ? 0. : center.a;
  float minAlpha = center.a;
  vec2 px = min(1.4, size.y/792.) / size;
  vec2 stepUV = max(px,.91/size) * (.82 + 3.18 * blur);
  vec3 focus = center.rgb * 1.45;
  vec3 low=center.rgb, high=center.rgb;
  float weight = 1.45;
  vec3 bloom = light(center.rgb);
  vec2 dir = vec2(1.,0.);
  for (int i = 0; i < 5; ++i) {
    float dist = sqrt((float(i)+.5)*.2);
    dir = mat2(-.737369,.675490,-.675490,-.737369)*dir;
    vec4 tap = texture(shore,uv + stepUV * dir * dist);
    minAlpha = min(minAlpha,tap.a);
    vec3 hit = tap.rgb;
    low=min(low,hit);
    high=max(high,hit);
    float gleam = dot(hit,hit);
    float sameLayer = 1.-smoothstep(.18,.76,abs(center.a-tap.a));
    float sampleWeight = (1.+blur*gleam)*mix(.26,1.,sameLayer);
    weight += sampleWeight;
    focus += hit * sampleWeight;
    bloom += light(texture(shore,uv + px * dir * (.9 + dist*dist*11.)).rgb);
  }
  vec3 color = focus / weight;
  float edge=smoothstep(.061,.29,dot(high-low,vec3(.3,.56,.14)));
  color = mix(center.rgb,color,mix(.47+.51*edge,1.,blur));
  float shade = 1.-smoothstep(.18,.66,dot(color,vec3(.3,.56,.14)));
  vec3 halo = vec3(1.,.91,.82)*.069 + vec3(.019,.011,.004)*shade;
  float interior = actor ? smoothstep(.75,.99,minAlpha) : 0.;
  color += bloom * halo * (1.-.56*color) * (1.-smoothstep(.82,1.,color)) * (1.-.7*interior);
  if(actor) color = mix(color,center.rgb,.21+.69*interior);
  frag = vec4(color,1.);
}
