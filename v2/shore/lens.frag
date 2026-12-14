#version 300 es
precision highp float;
uniform highp sampler2D shore;
out vec4 frag;

vec3 light(vec3 c) {
  float bright = dot(c, vec3(.34,.52,.14));
  return c * c * smoothstep(.64,.956,bright);
}
void main() {
  vec2 size = vec2(textureSize(shore,0));
  vec2 uv = gl_FragCoord.xy / size;
  vec4 center = texture(shore,uv);
  // The ray pass stores circle of confusion in alpha. Zero keeps the cast
  // in focus, with just enough filtering to soften high-contrast edges.
  vec2 px = min(1.4, size.y/792.) / size;
  vec2 stepUV = max(px,.91/size) * (.82 + 3.18 * center.a);
  vec3 focus = center.rgb * 1.45;
  vec3 low=center.rgb, high=center.rgb;
  float weight = 1.45;
  vec3 bloom = light(center.rgb);
  vec2 dir = vec2(1.,0.);
  for (int i = 0; i < 5; ++i) {
    float dist = sqrt((float(i)+.5)*.2);
    dir = mat2(-.737369,.675490,-.675490,-.737369)*dir;
    vec3 hit = texture(shore,uv + stepUV * dir * dist).rgb;
    low=min(low,hit);
    high=max(high,hit);
    float gleam = dot(hit,hit);
    weight += 1.+center.a*gleam;
    focus += hit * (1.+center.a*gleam);
    bloom += light(texture(shore,uv + px * dir * (.9 + dist*dist*11.)).rgb);
  }
  vec3 color = focus / weight;
  float edge=smoothstep(.061,.29,dot(high-low,vec3(.3,.56,.14)));
  color = mix(center.rgb,color,mix(.47+.51*edge,1.,center.a));
  color += bloom * vec3(1.,.91,.82) * .069 * (1.-.56*color);
  frag = vec4(color,1.);
}
