// The stage shader: one WebGL fragment shader draws location weather and, on
// the stage, the time-of-day grade (stage-light.mjs). The stage animates it;
// place cards reuse cached still frames so the hand never holds a context per
// card. Callers fall back to weather.css when WebGL is unavailable.

const vertex = `
attribute vec2 a_position;
void main() { gl_Position = vec4(a_position, 0.0, 1.0); }
`;

const fragment = `
precision highp float;
uniform vec2 u_resolution;
uniform float u_time;
uniform float u_rain;
uniform bool u_shore;
uniform float u_slant;
uniform float u_cloud;
uniform float u_mist;
uniform float u_mistHeight;
uniform vec3 u_mistTint;
uniform float u_dark;
uniform vec3 u_shade;
uniform float u_vignette;
uniform float u_hard;
// Up to four pools stay lit as the room darkens: x, y (0..1), radius (a share
// of the height) and how lit; each with its own tint.
uniform vec4 u_lights[4];
uniform vec3 u_lightTint[4];
// Stars come out in the painting's open sky (x0, y0, x1, y1); the moon is
// x, y and radius.
uniform float u_flash;
uniform float u_stars;
uniform vec4 u_starBox;
uniform vec3 u_moon;

float hash2(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash2(i), hash2(i + vec2(1.0, 0.0)), f.x),
    mix(hash2(i + vec2(0.0, 1.0)), hash2(i + vec2(1.0, 1.0)), f.x),
    f.y);
}
int octaves = 5;
float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 5; i++) {
    if (i >= octaves) break;
    v += a * noise(p);
    p = mat2(1.6, 1.2, -1.2, 1.6) * p;
    a *= 0.5;
  }
  return v;
}

// In wind-aligned space each depth falls at its own speed, in heights per second.
float rainSheet(vec2 q, float density, float spacing, float speed) {
  float x = (q.x + u_time * 0.018 * speed) * density;
  float phase = hash2(vec2(floor(x), density));
  float y = (q.y + u_time * speed * (0.92 + 0.16 * phase)) / spacing + phase;
  float seed = hash2(vec2(floor(x), floor(y)));
  float d = abs(fract(x) - 0.5 + (seed - 0.5) * 0.58);
  float width = max(0.09, density / u_resolution.y);
  float body = (1.0 - smoothstep(0.0, width, d)) * (0.09 / width);
  float tail = smoothstep(0.0, 0.06, fract(y)) * (1.0 - smoothstep(0.14, 0.89, fract(y)));
  return body * tail * (0.4 + 0.6 * phase);
}

float splash(vec2 st, float scale) {
  vec2 g = st * vec2(scale, scale * 2.6);
  vec2 id = floor(g);
  float phase = hash2(id);
  float life = fract(u_time * (1.1 + phase) + phase * 7.0);
  vec2 d = (fract(g) - vec2(0.3 + 0.4 * hash2(id + 3.7), 0.5)) * vec2(1.0, 1.7);
  float ring = 1.0 - smoothstep(0.02, 0.09, abs(length(d) - 0.06 - life * 0.34));
  return ring * (1.0 - life * life) * step(0.62, phase);
}

void main() {
  vec2 uv = gl_FragCoord.xy / u_resolution;
  float aspect = u_resolution.x / u_resolution.y;
  vec2 st = vec2(uv.x * aspect, uv.y);
  vec3 color = vec3(0.0);
  float alpha = 0.0;

  // Stars and moon sit behind the weather; cloud hides them.
  if (u_stars > 0.0) {
    vec2 inBox = smoothstep(u_starBox.xy, u_starBox.xy + 0.03, uv) *
      (1.0 - smoothstep(u_starBox.zw - 0.03, u_starBox.zw, uv));
    vec2 g = gl_FragCoord.xy / 3.0;
    vec2 id = floor(g);
    float star = step(0.986, hash2(id)) * (0.35 + 0.65 * hash2(id + 1.3)) *
      (1.0 - smoothstep(0.1, 0.5, length(fract(g) - 0.5)));
    float d = length((uv - u_moon.xy) * vec2(aspect, 1.0));
    float moon = u_moon.z > 0.0 ? (1.0 - smoothstep(u_moon.z * 0.7, u_moon.z, d)) * (0.5 + 0.12 * smoothstep(0.0, u_moon.z, d)) +
      0.22 * exp(-d / (u_moon.z * 2.0)) : 0.0;
    float sky = u_stars * (1.0 - 0.8 * u_cloud);
    float lit = clamp(sky * (star * inBox.x * inBox.y + moon), 0.0, 1.0);
    color = vec3(0.86, 0.9, 1.0) * lit;
    alpha = lit;
  }

  // Cloud shadow drifts slowly across the scene and gathers overhead.
  float overcast = u_cloud * (1.0 - clamp(u_rain * 3.0, 0.0, 1.0));
  if (overcast > 0.0) {
    float c = fbm(st * 1.4 + vec2(u_time * 0.018, u_time * 0.004));
    float shade = overcast * (0.25 + 0.55 * smoothstep(0.35, 0.8, c));
    shade *= mix(0.55, 1.0, smoothstep(0.1, 1.0, uv.y));
    vec3 tone = mix(vec3(0.16, 0.19, 0.27), vec3(0.04, 0.05, 0.09), u_dark);
    color = tone * shade + color * (1.0 - shade);
    alpha = shade + alpha * (1.0 - shade);
  }

  // A falling front breaks into narrower folds and kicks up spray at the ground.
  float wet = clamp(u_rain * 1.6, 0.0, 1.0);
  float drop = 0.0;
  float ground = 1.0 - smoothstep(0.34, 0.52, uv.y);
  if (u_rain > 0.0 && !u_shore) {
    vec2 q = vec2(st.x - st.y * (u_slant + 0.075), st.y);
    vec2 wind = q + u_time * vec2(0.086, 0.54);
    q.x += 0.012 * sin(wind.y * 3.2);
    wind.x += 0.075 * (noise(wind * vec2(3.0, 1.8)) - 0.5);
    float front = noise(wind * vec2(5.5, 1.6));
    float folds = noise(wind * vec2(21.0, 3.1));
    float rush = smoothstep(0.29, 0.78, mix(front, folds, 0.36));
    float strength = sqrt(u_rain) * mix(0.6, 1.0, u_hard);
    float veil = rush * (0.045 + 0.12 * folds) * smoothstep(0.18, 0.47, st.y);
    float far = rainSheet(q, 215.0, 0.078, 0.78) * 0.39 * smoothstep(0.32, 0.52, st.y);
    float mid = rainSheet(q, 116.0, 0.142, 1.32) * 0.53 * smoothstep(0.12, 0.35, st.y);
    float near = rainSheet(q, 54.0, 0.235, 2.12) * 0.65;
    float sheen = smoothstep(0.62, 0.9, noise(vec2(st.x * 9.0, uv.y * 46.0 + noise(st * 7.0 + u_time * 0.4))));
    sheen *= ground * wet * 0.14 * u_hard;
    color = mix(color, mix(vec3(0.82, 0.83, 0.88), vec3(0.45, 0.52, 0.7), u_dark), sheen);
    alpha = sheen + alpha * (1.0 - sheen);
    float rings = ground * max(splash(st, 17.0) * (1.0 - smoothstep(0.2, 0.36, uv.y)),
      splash(st + 3.1, 31.0) * smoothstep(0.2, 0.36, uv.y) * 0.8);
    float streaks = (far + mid + near) * mix(0.44, 1.22, rush);
    drop = min(0.78, strength * (veil + streaks + rings * mix(0.19, 0.49, rush)));
    vec3 dropTone = mix(vec3(0.9, 0.95, 1.0), vec3(0.72, 0.82, 1.0), u_dark);
    color = dropTone * drop + color * (1.0 - drop);
    alpha = drop + alpha * (1.0 - drop);
  }

  // Mist banks rise from the ground and fold over themselves as they drift.
  if (u_mist > 0.0) {
    octaves = u_resolution.x * u_resolution.y < 480000.0 ? 3 : 5;
    vec2 m = st * vec2(1.3, 2.4);
    vec2 warp = vec2(
      fbm(m + vec2(u_time * 0.03, 0.0)),
      fbm(m + vec2(5.2, 1.3) - vec2(u_time * 0.02, 0.0)));
    float bank = fbm(m + 2.2 * warp + vec2(u_time * 0.045, 0.0));
    float ground = 1.0 - smoothstep(u_mistHeight * 0.25, u_mistHeight, uv.y);
    float wisps = smoothstep(0.55, 0.9, fbm(m * 0.7 + warp - vec2(u_time * 0.06, 0.0)));
    float fog = smoothstep(0.38, 0.82, bank + 0.3 * ground) * ground;
    fog = u_mist * (fog * 0.8 + wisps * 0.18 * (1.0 - uv.y * 0.6));
    fog = clamp(fog, 0.0, 0.72);
    vec3 mist = mix(u_mistTint, vec3(.91, .84, .74), .18 * (1.0 - u_dark));
    vec3 tone = mist * mix(vec3(1.0), vec3(.36, .4, .49), u_dark);
    color = tone * fog + color * (1.0 - fog);
    alpha = fog + alpha * (1.0 - fog);
  }

  if (u_rain < 0.05 && u_dark < 0.35) {
    vec2 g = st * 8.0;
    float seed = hash2(floor(g) + 3.4);
    float t = u_time * (0.3 + 0.35 * seed) + 45.0 * seed;
    vec2 drift = 0.23 * vec2(sin(t), cos(0.73 * t));
    float r = length(fract(g) - 0.5 - drift);
    float dust = 0.14 * exp(-48.0 * r) * smoothstep(0.0, 1.0, sin(t * 1.6));
    dust *= (1.0 - smoothstep(0.1, 0.35, u_dark)) * (1.0 - u_cloud);
    color = mix(color, vec3(1.0, 0.84, 0.54), dust);
    alpha = dust + alpha * (1.0 - dust);
  }
  if (u_rain < 0.05 && u_dark > 0.35) {
    vec2 g = vec2(st.x * 9.0, uv.y * 12.0);
    float seed = hash2(floor(g) + 7.1);
    vec2 drift = 0.24 * vec2(sin(u_time * (0.3 + 0.4 * seed) + seed * 40.0),
      cos(u_time * (0.25 + 0.3 * seed) + seed * 23.0));
    float spark = exp(-30.0 * length(fract(g) - 0.5 - drift)) * step(0.83, seed);
    spark *= (0.5 + 0.5 * sin(u_time * (1.4 + seed) + seed * 60.0)) * (1.0 - smoothstep(0.22, 0.5, uv.y));
    float fly = clamp(spark * smoothstep(0.35, 0.8, u_dark) * mix(0.6, 1.0, u_hard), 0.0, 0.9);
    color = vec3(1.0, 0.72, 0.28) * fly + color * (1.0 - fly);
    alpha = fly + alpha * (1.0 - fly);
  }

  if (u_hard < 0.5) {
    gl_FragColor = vec4(color, alpha);
    return;
  }
  // On the stage the canvas blends hard-light: below mid grey multiplies,
  // above it screens. The grade (shade, edge vignette) multiplies; weather is
  // laid over it, matched on a mid-tone painting.
  vec2 e = vec2((uv.x - 0.5) / 0.8, (0.55 - uv.y) / 0.75);
  float edge = clamp((length(e) - 0.45) / 0.55, 0.0, 1.0);
  vec3 grade = u_shade * mix(vec3(1.0), vec3(0.04, 0.05, 0.13), u_vignette * edge);
  for (int i = 0; i < 4; i++) {
    vec4 l = u_lights[i];
    if (l.z <= 0.0 || l.w <= 0.0) continue;
    float d = length((uv - l.xy) * vec2(aspect, 1.0));
    float pool = l.w * (1.0 - smoothstep(0.0, l.z, d));
    grade = mix(grade, u_lightTint[i], pool * pool * (3.0 - 2.0 * pool));
  }
  grade *= mix(vec3(1.0), vec3(0.88, 0.9, 0.99), wet);
  grade *= mix(vec3(1.0), vec3(0.83, 0.82, 0.9), wet * ground);
  // Leave a glint on falling water even when the backdrop is in deep shade.
  grade += max(vec3(0.94) - grade, vec3(0.0)) * smoothstep(0.0, 0.14, drop);
  const float mid = 0.42;
  vec3 target = mid * grade * (1.0 - alpha) + color;
  vec3 layer = mix(target / (2.0 * mid),
    0.5 + (target - mid) / (2.0 * (1.0 - mid)), step(mid, target));
  // A combat hit's flash lifts the whole scene toward warm white.
  layer = mix(layer, vec3(1.0, 0.98, 0.93), u_flash * 0.5);
  layer += (hash2(gl_FragCoord.xy) - 0.5) / 255.0;
  gl_FragColor = vec4(layer, 1.0);
}
`;

const exposures = {
  coast: { rain: 1, slant: 0.32, mistHeight: 0.75, tint: [0.75, 0.81, 0.86] },
  open: { rain: 0.9, slant: 0.2, mistHeight: 0.6, tint: [0.76, 0.8, 0.84] },
  court: { rain: 0.9, slant: 0.12, mistHeight: 0.5, tint: [0.74, 0.78, 0.84] },
  grove: { rain: 0.65, slant: 0.06, mistHeight: 0.62, tint: [0.74, 0.8, 0.76] },
  shelter: {
    rain: 0.7,
    slant: 0.1,
    mistHeight: 0.3,
    tint: [0.72, 0.77, 0.83],
  },
  // The Willows: a soft drizzle and low, green-grey river mist.
  river: { rain: 0.35, slant: 0.04, mistHeight: 0.62, tint: [0.7, 0.78, 0.74] },
  underground: {
    rain: 0,
    slant: 0,
    mistHeight: 0.42,
    tint: [0.42, 0.55, 0.6],
  },
};

const NEUTRAL = { shade: [1, 1, 1], vignette: 0 };
// weather may be null on the stage, which still draws the hour's grade.
export function weatherUniforms(weather, night, grade = NEUTRAL) {
  const place = exposures[weather?.exposure] || exposures.open;
  const condition = weather?.condition;
  return {
    rain: condition === "rain" ? place.rain : 0,
    slant: place.slant,
    cloud:
      condition === "rain"
        ? 0.75
        : condition === "cloud"
          ? 0.6
          : condition === "mist"
            ? 0.2
            : 0,
    mist:
      condition === "mist"
        ? weather?.exposure === "shelter"
          ? 0.35
          : 0.95
        : condition === "cloud"
            ? 0.12
            : 0,
    mistHeight: place.mistHeight,
    tint: place.tint,
    dark: Number(night),
    shade: grade.shade,
    vignette: grade.vignette,
  };
}

function compile(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
    throw new Error(gl.getShaderInfoLog(shader) || "weather shader failed");
  return shader;
}

export function createWeatherRenderer(canvas, { preserveDrawingBuffer = false } = {}) {
  const gl = canvas.getContext("webgl", {
    alpha: true,
    antialias: false,
    depth: false,
    premultipliedAlpha: true,
    preserveDrawingBuffer,
  });
  if (!gl) return null;
  try {
    const program = gl.createProgram();
    gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, vertex));
    gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, fragment));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS))
      throw new Error(gl.getProgramInfoLog(program) || "weather link failed");
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 3, -1, -1, 3]),
      gl.STATIC_DRAW,
    );
    const position = gl.getAttribLocation(program, "a_position");
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
    const at = (name) => gl.getUniformLocation(program, `u_${name}`);
    const u = Object.fromEntries(
      [
        "resolution",
        "time",
        "rain",
        "shore",
        "slant",
        "cloud",
        "mist",
        "mistHeight",
        "mistTint",
        "dark",
        "shade",
        "vignette",
        "hard",
        "lights",
        "lightTint",
        "flash",
        "stars",
        "starBox",
        "moon",
      ].map((name) => [name, at(name)]),
    );
    const pools = new Float32Array(16),
      tints = new Float32Array(12);
    return {
      canvas,
      release() {
        gl.getExtension("WEBGL_lose_context")?.loseContext();
      },
      draw(uniforms, time, hard = false, shore = false) {
        if (gl.isContextLost()) return false;
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.uniform2f(u.resolution, canvas.width, canvas.height);
        gl.uniform1f(u.time, time);
        gl.uniform1f(u.rain, uniforms.rain);
        gl.uniform1i(u.shore, Number(shore));
        gl.uniform1f(u.slant, uniforms.slant);
        gl.uniform1f(u.cloud, uniforms.cloud);
        gl.uniform1f(u.mist, uniforms.mist);
        gl.uniform1f(u.mistHeight, uniforms.mistHeight);
        gl.uniform3fv(u.mistTint, uniforms.tint);
        gl.uniform1f(u.dark, uniforms.dark);
        gl.uniform3fv(u.shade, uniforms.shade);
        gl.uniform1f(u.vignette, uniforms.vignette);
        gl.uniform1f(u.hard, hard ? 1 : 0);
        for (let i = 0; i < 4; i++) {
          const l = uniforms.lights?.[i];
          pools.set(l?.at ?? [0, 0, 0, 0], i * 4);
          tints.set(l?.tint ?? [1, 1, 1], i * 3);
        }
        gl.uniform4fv(u.lights, pools);
        gl.uniform3fv(u.lightTint, tints);
        gl.uniform1f(u.flash, uniforms.flash ?? 0);
        gl.uniform1f(u.stars, uniforms.stars ?? 0);
        gl.uniform4fv(u.starBox, uniforms.starBox ?? [0, 0, 0, 0]);
        gl.uniform3fv(u.moon, uniforms.moon ?? [0, 0, 0]);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        return true;
      },
    };
  } catch (error) {
    console.warn(error);
    return null;
  }
}

// Card frames are stills, so one small canvas paints and caches each look.
const stills = new Map();
let stillRenderer;
export function weatherStill(weather, night) {
  const key = `${weather.variant}:${night ? "night" : "day"}`;
  if (stills.has(key)) return stills.get(key);
  if (stillRenderer === undefined) {
    const canvas = document.createElement("canvas");
    canvas.width = 240;
    canvas.height = 320;
    stillRenderer = createWeatherRenderer(canvas, { preserveDrawingBuffer: true });
  }
  const url =
    stillRenderer?.draw(weatherUniforms(weather, night), 17.3) &&
    stillRenderer.canvas.toDataURL("image/png");
  stills.set(key, url || null);
  return url || null;
}
