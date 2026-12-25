#include <stdlib.h>
#include <math.h>
#include <string.h>
#include <emscripten/emscripten.h>
#include <emscripten/html5.h>
#define SOKOL_IMPL
#define SOKOL_GLES3
#include "sokol_gfx.h"
#include "sokol_log.h"
static sg_pipeline pipeline;
static sg_bindings bindings;
static sg_pipeline lens;
static sg_image film;
static sg_view target;
static sg_bindings sample;
static int width, height;

typedef struct {
  sg_image color, depth;
  sg_view paint, z;
  int w, h;
} cast_target;

static cast_target people[2];

EM_JS(int, draw_cast, (int mirror), {
  try {
    if (Module["drawCast"]) Module["drawCast"](mirror);
    return 1;
  } catch (error) {
    console.warn("Shore cast pass failed", error);
    return 0;
  }
});

#define MAX_BATCHES 16

#define GRID 32
#define CELLS (GRID * GRID)
typedef struct {
  float x0, x1, y0, y1, z0, z1;
  int end;
} plot;

typedef struct {
  sg_image image;
  sg_view view;
  sg_buffer vertices, indices;
  plot *plots;
  int count;
} terrain_batch;
static terrain_batch terrain[MAX_BATCHES];
static int batch_count;
static sg_pipeline terrain_pipeline;
static sg_sampler brush, sunlight;
static sg_pipeline shadow_pipeline;
static sg_view light_map, shadow_target;
static bool shadows_dirty;
enum { WORLD_VECTORS = 176 };
static float uniforms[WORLD_VECTORS * 4], eye[16];

EM_JS(void, read_uniforms, (float *dst), {
  HEAPF32.set(Module["sceneData"], dst >>> 2);
});
EM_JS(void, read_vertices, (float *dst), {
  HEAPF32.set(Module["vertices"], dst >>> 2);
});

EM_JS(int, upload, (int texture), {
  const gl = GLctx;
  const previous = gl.getParameter(gl.TEXTURE_BINDING_2D);
  try {
    gl.bindTexture(gl.TEXTURE_2D, GL.textures[texture]);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, Module["landscape"]);
    gl.generateMipmap(gl.TEXTURE_2D);
    return 1;
  } catch (error) {
    console.warn("Terrain upload failed", error);
    return 0;
  } finally {
    gl.bindTexture(gl.TEXTURE_2D, previous);
  }
});

EMSCRIPTEN_KEEPALIVE void clear_terrain(void) {
  while (batch_count) {
    terrain_batch *b = &terrain[--batch_count];
    sg_destroy_buffer(b->vertices);
    sg_destroy_buffer(b->indices);
    free(b->plots);
    sg_destroy_view(b->view);
    sg_destroy_image(b->image);
    *b = (terrain_batch){0};
  }
}

static int cell(float x) {
  return (int)fminf(GRID - 1, fmaxf(0, GRID / 2 + x / 5.f));
}

static int plot_id(const float *q) {
  return cell(-q[2]) * GRID + cell(q[0]);
}

static void include_point(plot *p, const float *v) {
  if (!p->end) *p = (plot){v[0],v[0],v[1],v[1],v[2],v[2],0};
  p->x0 = fminf(p->x0,v[0]); p->x1 = fmaxf(p->x1,v[0]);
  p->y0 = fminf(p->y0,v[1]); p->y1 = fmaxf(p->y1,v[1]);
  p->z0 = fminf(p->z0,v[2]); p->z1 = fmaxf(p->z1,v[2]);
  p->end++;
}

static bool coincident(const float *a, const float *b) {
  int mat = (int)a[8] % 64;
  if (mat == 1 || mat == 22) return false;
  return a[0] == b[0] && a[1] == b[1] && a[2] == b[2];
}

static bool upload_plots(terrain_batch *b, float *data, int count) {
  plot *bins = calloc(CELLS, sizeof(plot));
  uint32_t *indices = malloc(count * sizeof(uint32_t));
  if (!bins || !indices) {
    free(bins);
    free(indices);
    return false;
  }
  int corners = 0;
  for (int i = 0; i < count; i += 6) {
    float *q = data + i * 9;
    plot *p = &bins[plot_id(q)];
    for (int j = 0; j < 4; j++) {
      float *v = q + (j == 3 ? 5 : j) * 9;
      include_point(p, v);
      if (data + corners * 9 != v) memcpy(data + corners * 9, v, 9 * sizeof(float));
      corners++;
    }
  }
  int offset = 0;
  for (int i = 0; i < CELLS; i++) {
    int n = bins[i].end;
    if (!n) continue;
    b->count++;
    bins[i].end = offset;
    offset += n / 4 * 6;
  }
  for (int i = 0; i < corners; i += 4) {
    plot *p = &bins[plot_id(data + i * 9)];
    uint32_t *q = indices + p->end;
    q[0] = q[3] = i;
    q[1] = i+1;
    q[2] = q[4] = i+2;
    q[5] = i+3;
    p->end += 6;
  }
  b->plots = malloc(b->count * sizeof(plot));
  if (b->plots) {
    int n = 0;
    int read = 0, used = 0;
    for (int i = 0; i < CELLS; i++) {
      if (!bins[i].end) continue;
      while (read < bins[i].end) {
        uint32_t a = indices[read++], middle = indices[read++], c = indices[read++];
        float *v = data + a*9, *w = data + middle*9, *u = data + c*9;
        if (coincident(v,w) || coincident(w,u) || coincident(u,v)) continue;
        indices[used++] = a;
        indices[used++] = middle;
        indices[used++] = c;
      }
      bins[i].end = used;
      b->plots[n++] = bins[i];
    }
    b->vertices = sg_make_buffer(&(sg_buffer_desc){
        .data = {data, corners * 9 * sizeof(float)}});
    if (used) b->indices = sg_make_buffer(&(sg_buffer_desc){
        .usage.index_buffer = true, .data = {indices, used * sizeof(uint32_t)}});
  }
  free(indices);
  free(bins);
  return b->plots && sg_query_buffer_state(b->vertices) == SG_RESOURCESTATE_VALID &&
         (!b->plots[b->count-1].end || sg_query_buffer_state(b->indices) == SG_RESOURCESTATE_VALID);
}

EMSCRIPTEN_KEEPALIVE int add_batch(int count, int w, int h) {
  if (batch_count >= MAX_BATCHES || count <= 0 || count > 200000 || count % 6)
    return 0;
  float *data = malloc(count * 9 * sizeof(float));
  if (!data) return 0;
  read_vertices(data);
  shadows_dirty = true;
  terrain_batch *b = &terrain[batch_count++];
  bool ready = upload_plots(b, data, count);
  free(data);
  if (!ready) return 0;
  if (w && h) {
    int levels = 1;
    for (int n = w > h ? w : h; n > 1; n >>= 1) levels++;
    b->image = sg_make_image(&(sg_image_desc){
        .width = w, .height = h, .num_mipmaps = levels,
        .usage.color_attachment = true});
    if (sg_query_image_state(b->image) != SG_RESOURCESTATE_VALID) return 0;
    sg_gl_image_info info = sg_gl_query_image_info(b->image);
    if (!upload(info.tex[info.active_slot])) return 0;
  } else {
    uint32_t white = 0xffffffff;
    b->image = sg_make_image(&(sg_image_desc){
        .width = 1, .height = 1, .data.mip_levels[0] = SG_RANGE(white)});
  }
  b->view = sg_make_view(&(sg_view_desc){.texture.image = b->image});
  return sg_query_view_state(b->view) == SG_RESOURCESTATE_VALID;
}

static sg_shader_uniform_block world_block(void) {
  return (sg_shader_uniform_block){
      .stage = SG_SHADERSTAGE_FRAGMENT, .size = sizeof(uniforms),
      .layout = SG_UNIFORMLAYOUT_STD140,
      .glsl_uniforms[0] = {.type = SG_UNIFORMTYPE_FLOAT4, .array_count = WORLD_VECTORS,
                           .glsl_name = "world"}};
}

static sg_shader_uniform_block eye_block(void) {
  return (sg_shader_uniform_block){
      .stage = SG_SHADERSTAGE_VERTEX, .size = sizeof(eye),
      .layout = SG_UNIFORMLAYOUT_STD140,
      .glsl_uniforms[0] = {.type = SG_UNIFORMTYPE_FLOAT4, .array_count = 4,
                           .glsl_name = "eye"}};
}

static bool prepare_light(void) {
  sg_image depth = sg_make_image(&(sg_image_desc){
      .usage.depth_stencil_attachment = true, .width = 1536, .height = 1024,
      .pixel_format = SG_PIXELFORMAT_DEPTH});
  shadow_target = sg_make_view(&(sg_view_desc){.depth_stencil_attachment.image = depth});
  light_map = sg_make_view(&(sg_view_desc){.texture.image = depth});
  sunlight = sg_make_sampler(&(sg_sampler_desc){
      .min_filter = SG_FILTER_LINEAR, .mag_filter = SG_FILTER_LINEAR,
      .compare = SG_COMPAREFUNC_LESS_EQUAL,
      .wrap_u = SG_WRAP_CLAMP_TO_EDGE, .wrap_v = SG_WRAP_CLAMP_TO_EDGE});
  sg_shader shader = sg_make_shader(&(sg_shader_desc){
      .vertex_func.source =
          "#version 300 es\nprecision highp float;"
          "layout(location=0) in vec3 p; layout(location=1) in float tag;"
          "uniform vec4 eye[4];flat out float coverage;"
          "void main(){vec2 axis=vec2(.63,-.53),snap=vec2(16.,10.5);"
          "vec3 at=p+eye[3].xyz,cam=eye[1].xyz+eye[3].xyz;"
          "vec2 center=snap*floor((cam.xz+cam.y*axis)/snap+.5);"
          "vec2 uv=(at.xz+at.y*axis-center)/vec2(64.,42.);"
          "float mat=mod(tag,64.),t=eye[3].w;"
          "coverage=tag>=192.?smoothstep(.02,.24,t)*(1.-smoothstep(.76,.98,t)):tag>=128.?smoothstep(.05,.45,t):tag>=64.?1.-smoothstep(.55,.95,t):1.;"
          "bool solid=mat==0.||mat==3.||mat==4.||(mat>=8.&&mat!=20.&&mat!=22.&&mat<28.);"
          "gl_Position=vec4(uv,solid?-p.y*.05:2.,1.);}",
      .fragment_func.source = "#version 300 es\nprecision highp float;flat in float coverage;"
          "void main(){if(coverage<=fract(52.982*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715)))))discard;}",
      .uniform_blocks[0] = eye_block()});
  shadow_pipeline = sg_make_pipeline(&(sg_pipeline_desc){
      .shader = shader, .index_type = SG_INDEXTYPE_UINT32,
      .layout.buffers[0].stride = 36,
      .layout.attrs = {{.format = SG_VERTEXFORMAT_FLOAT3},
                       {.offset = 32, .format = SG_VERTEXFORMAT_FLOAT}},
      .colors[0].pixel_format = SG_PIXELFORMAT_NONE,
      .depth = {.pixel_format = SG_PIXELFORMAT_DEPTH,
                .compare = SG_COMPAREFUNC_LESS, .write_enabled = true}});
  return sg_query_pipeline_state(shadow_pipeline) == SG_RESOURCESTATE_VALID &&
         sg_query_sampler_state(sunlight) == SG_RESOURCESTATE_VALID &&
         sg_query_view_state(light_map) == SG_RESOURCESTATE_VALID &&
         sg_query_view_state(shadow_target) == SG_RESOURCESTATE_VALID;
}

static void paint_light(void) {
  sg_begin_pass(&(sg_pass){
      .attachments.depth_stencil = shadow_target,
      .action.depth = {.load_action = SG_LOADACTION_CLEAR, .clear_value = 1,
                       .store_action = SG_STOREACTION_STORE}});
  sg_apply_pipeline(shadow_pipeline);
  sg_apply_uniforms(0, &SG_RANGE(eye));
  for (int i = 0; i < batch_count; i++) {
    terrain_batch *b = &terrain[i];
    if (!b->indices.id) continue;
    sg_apply_bindings(&(sg_bindings){.vertex_buffers[0] = b->vertices,
        .index_buffer = b->indices});
    sg_draw(0, b->plots[b->count-1].end, 1);
  }
  sg_end_pass();
  shadows_dirty = false;
}

static bool prepare_terrain(void) {
  const char *vs =
#include "terrain.h"
      ;
  const char *fs =
#include "surface.h"
      ;
  sg_shader shader = sg_make_shader(&(sg_shader_desc){
      .vertex_func.source = vs, .fragment_func.source = fs,
      .uniform_blocks[0] = world_block(),
      .uniform_blocks[1] = eye_block(),
      .views[0].texture = {.stage = SG_SHADERSTAGE_FRAGMENT,
                           .image_type = SG_IMAGETYPE_2D,
                           .sample_type = SG_IMAGESAMPLETYPE_FLOAT},
      .samplers[0] = {.stage = SG_SHADERSTAGE_FRAGMENT,
                      .sampler_type = SG_SAMPLERTYPE_FILTERING},
      .texture_sampler_pairs[0] = {.stage = SG_SHADERSTAGE_FRAGMENT,
                                   .glsl_name = "paint"},
      .views[1].texture = {.stage = SG_SHADERSTAGE_FRAGMENT,
                           .image_type = SG_IMAGETYPE_2D,
                           .sample_type = SG_IMAGESAMPLETYPE_DEPTH},
      .samplers[1] = {.stage = SG_SHADERSTAGE_FRAGMENT,
                      .sampler_type = SG_SAMPLERTYPE_COMPARISON},
      .texture_sampler_pairs[1] = {.stage = SG_SHADERSTAGE_FRAGMENT,
          .view_slot = 1, .sampler_slot = 1, .glsl_name = "sunDepth"}});
  if (sg_query_shader_state(shader) != SG_RESOURCESTATE_VALID) return false;
  terrain_pipeline = sg_make_pipeline(&(sg_pipeline_desc){
      .shader = shader,
      .index_type = SG_INDEXTYPE_UINT32,
      .layout.attrs = {{.format = SG_VERTEXFORMAT_FLOAT3},
                       {.format = SG_VERTEXFORMAT_FLOAT2},
                       {.format = SG_VERTEXFORMAT_FLOAT4}},
      .depth = {.pixel_format = SG_PIXELFORMAT_DEPTH,
                .compare = SG_COMPAREFUNC_LESS, .write_enabled = true}});
  brush = sg_make_sampler(&(sg_sampler_desc){
      .min_filter = SG_FILTER_LINEAR, .mag_filter = SG_FILTER_LINEAR,
      .mipmap_filter = SG_FILTER_LINEAR,
      .wrap_u = SG_WRAP_CLAMP_TO_EDGE, .wrap_v = SG_WRAP_CLAMP_TO_EDGE});
  return sg_query_pipeline_state(terrain_pipeline) == SG_RESOURCESTATE_VALID &&
         sg_query_sampler_state(brush) == SG_RESOURCESTATE_VALID;
}

static bool visible(const plot *p, float c, float s, int mirror) {
  float x = (p->x1 + p->x0) * .5f - uniforms[4];
  float z = (p->z1 + p->z0) * .5f - uniforms[6];
  float dx = (p->x1 - p->x0) * .5f + .06f;
  float dz = (p->z1 - p->z0) * .5f + .05f;
  float far = s*x - c*z + fabsf(s)*dx + fabsf(c)*dz;
  float side = fabsf(c*x + s*z) - fabsf(c)*dx - fabsf(s)*dz;
  if (far < .09f || 2.f * uniforms[8] * side > far) return false;
  float low = (mirror ? -p->y1 : p->y0) - uniforms[5] - .04f;
  float high = (mirror ? -p->y0 : p->y1) - uniforms[5] + .04f;
  float horizon = uniforms[10];
  return horizon < 0 || horizon > 1 ||
      (high * uniforms[9] >= -horizon * far && low * uniforms[9] <= (1-horizon) * far);
}

static void draw_terrain(int mirror) {
  uniforms[11] = mirror ? -1.f : 1.f;
  sg_apply_pipeline(terrain_pipeline);
  sg_apply_uniforms(0, &SG_RANGE(uniforms));
  eye[11] = uniforms[11];
  sg_apply_uniforms(1, &SG_RANGE(eye));
  float c = cosf(uniforms[7]), s = sinf(uniforms[7]);
  for (int i = 0; i < batch_count; i++) {
    terrain_batch *b = &terrain[i];
    if (!b->indices.id) continue;
    sg_apply_bindings(&(sg_bindings){.vertex_buffers[0] = b->vertices,
        .index_buffer = b->indices, .views = {b->view, light_map},
        .samplers = {brush, sunlight}});
    int first = 0, end = 0;
    for (int j = 0; j < b->count; j++) {
      plot *p = &b->plots[j];
      if ((first == end || p->end - end > 192) && !visible(p, c, s, mirror)) {
        if (end > first) sg_draw(first, end - first, 1);
        first = p->end;
      }
      end = p->end;
    }
    if (end > first) sg_draw(first, end - first, 1);
  }
}

static void release_cast(cast_target *t, sg_view *views) {
  if (!t->w)
    return;
  sg_destroy_view(t->paint);
  sg_destroy_view(t->z);
  sg_destroy_view(views[0]);
  sg_destroy_view(views[1]);
  sg_destroy_image(t->color);
  sg_destroy_image(t->depth);
  *t = (cast_target){0};
  views[0] = views[1] = (sg_view){0};
}

static bool render_cast(int w, int h, int mirror, bool visible) {
  cast_target *t = &people[mirror];
  sg_view *views = &bindings.views[mirror * 2];
  if (!visible)
    w = h = 1;
  if (t->w != w || t->h != h) {
    release_cast(t, views);
    t->w = w;
    t->h = h;
    t->color = sg_make_image(&(sg_image_desc){
        .usage.color_attachment = true, .width = w, .height = h});
    t->depth = sg_make_image(&(sg_image_desc){
        .usage.depth_stencil_attachment = true, .width = w, .height = h,
        .pixel_format = SG_PIXELFORMAT_DEPTH});
    t->paint = sg_make_view(&(sg_view_desc){.color_attachment.image = t->color});
    t->z = sg_make_view(&(sg_view_desc){.depth_stencil_attachment.image = t->depth});
    views[0] = sg_make_view(&(sg_view_desc){.texture.image = t->color});
    views[1] = sg_make_view(&(sg_view_desc){.texture.image = t->depth});
    if (sg_query_view_state(t->paint) != SG_RESOURCESTATE_VALID ||
        sg_query_view_state(t->z) != SG_RESOURCESTATE_VALID ||
        sg_query_view_state(views[0]) != SG_RESOURCESTATE_VALID ||
        sg_query_view_state(views[1]) != SG_RESOURCESTATE_VALID) {
      release_cast(t, views);
      return false;
    }
  } else if (!visible)
    return true;
  sg_begin_pass(&(sg_pass){
      .attachments = {.colors[0] = t->paint, .depth_stencil = t->z},
      .action = {.colors[0] = {.load_action = SG_LOADACTION_CLEAR,
                               .clear_value = {0, 0, 0, 0}},
                 .depth = {.load_action = SG_LOADACTION_CLEAR, .clear_value = 1,
                           .store_action = SG_STOREACTION_STORE}}});
  if (visible) draw_terrain(mirror);
  bool success = !visible || draw_cast(mirror);
  sg_end_pass();
  if (visible)
    sg_reset_state_cache();
  return success;
}

static void prepare_lens(const char *vs) {
  const char *fs =
#include "lens.h"
      ;
  sg_shader shader = sg_make_shader(&(sg_shader_desc){
      .vertex_func.source = vs,
      .fragment_func.source = fs,
      .views[0].texture = {.stage = SG_SHADERSTAGE_FRAGMENT,
                           .image_type = SG_IMAGETYPE_2D,
                           .sample_type = SG_IMAGESAMPLETYPE_FLOAT},
      .samplers[0] = {.stage = SG_SHADERSTAGE_FRAGMENT,
                      .sampler_type = SG_SAMPLERTYPE_FILTERING},
      .texture_sampler_pairs[0] = {.stage = SG_SHADERSTAGE_FRAGMENT,
                                   .view_slot = 0,
                                   .sampler_slot = 0,
                                   .glsl_name = "shore"}});
  if (sg_query_shader_state(shader) != SG_RESOURCESTATE_VALID)
    return;
  lens = sg_make_pipeline(&(sg_pipeline_desc){.shader = shader});
  sample.samplers[0] = sg_make_sampler(&(sg_sampler_desc){
      .min_filter = SG_FILTER_LINEAR, .mag_filter = SG_FILTER_LINEAR,
      .wrap_u = SG_WRAP_CLAMP_TO_EDGE, .wrap_v = SG_WRAP_CLAMP_TO_EDGE});
}

static void release_film(void) {
  if (!film.id)
    return;
  sg_destroy_view(target);
  sg_destroy_view(sample.views[0]);
  sg_destroy_image(film);
  target = (sg_view){0};
  sample.views[0] = (sg_view){0};
  film = (sg_image){0};
  width = height = 0;
}

EMSCRIPTEN_KEEPALIVE void release_scene(void) {
  clear_terrain();
  release_cast(&people[0], &bindings.views[0]);
  release_cast(&people[1], &bindings.views[2]);
  release_film();
}

static int focus(int w, int h) {
  if (sg_query_pipeline_state(lens) != SG_RESOURCESTATE_VALID ||
      sg_query_sampler_state(sample.samplers[0]) != SG_RESOURCESTATE_VALID)
    return 0;
  if (w != width || h != height) {
    release_film();
    width = w;
    height = h;
    film = sg_make_image(&(sg_image_desc){
        .usage.color_attachment = true, .width = w, .height = h});
    if (sg_query_image_state(film) != SG_RESOURCESTATE_VALID)
      return 0;
    target = sg_make_view(&(sg_view_desc){.color_attachment.image = film});
    sample.views[0] = sg_make_view(&(sg_view_desc){.texture.image = film});
  }
  return sg_query_view_state(target) == SG_RESOURCESTATE_VALID &&
         sg_query_view_state(sample.views[0]) == SG_RESOURCESTATE_VALID;
}

static int ok;
EMSCRIPTEN_KEEPALIVE int init(void) {
  EmscriptenWebGLContextAttributes a;
  emscripten_webgl_init_context_attributes(&a);
  a.majorVersion = 2;
  a.alpha = 0;
  a.antialias = 0;
  a.depth = 0;
  a.stencil = 0;
  a.preserveDrawingBuffer = 0;
  EMSCRIPTEN_WEBGL_CONTEXT_HANDLE ctx =
      emscripten_webgl_create_context("#shore-canvas", &a);
  if (ctx <= 0 ||
      emscripten_webgl_make_context_current(ctx) != EMSCRIPTEN_RESULT_SUCCESS)
    return -1;
  sg_setup(
      &(sg_desc){.environment.defaults = {.color_format = SG_PIXELFORMAT_RGBA8,
                                          .depth_format = SG_PIXELFORMAT_NONE,
                                          .sample_count = 1},
                 .logger.func = slog_func});
  const char *vs = "#version 300 es\nprecision highp float; void main(){vec2 "
                   "q=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4("
                   "2.*q-1.,0.,1.);}";
  const char *fs =
#include "shore.h"
      ;
  sg_shader_desc desc = {
      .vertex_func.source = vs,
      .fragment_func.source = fs,
      .samplers[0] = {.stage = SG_SHADERSTAGE_FRAGMENT,
                      .sampler_type = SG_SAMPLERTYPE_NONFILTERING},
      .uniform_blocks[0] = world_block()};
  const char *maps[] = {"castPaint", "castZ", "poolPaint", "poolZ"};
  for (int i = 0; i < 4; i++) {
    desc.views[i].texture.stage = SG_SHADERSTAGE_FRAGMENT;
    desc.views[i].texture.image_type = SG_IMAGETYPE_2D;
    desc.views[i].texture.sample_type = SG_IMAGESAMPLETYPE_UNFILTERABLE_FLOAT;
    desc.texture_sampler_pairs[i].stage = SG_SHADERSTAGE_FRAGMENT;
    desc.texture_sampler_pairs[i].view_slot = i;
    desc.texture_sampler_pairs[i].glsl_name = maps[i];
  }
  bindings.samplers[0] = sg_make_sampler(&(sg_sampler_desc){
      .min_filter = SG_FILTER_NEAREST, .mag_filter = SG_FILTER_NEAREST,
      .wrap_u = SG_WRAP_CLAMP_TO_EDGE, .wrap_v = SG_WRAP_CLAMP_TO_EDGE});
  sg_shader shader = sg_make_shader(&desc);
  if (sg_query_shader_state(shader) != SG_RESOURCESTATE_VALID)
    return -2;
  pipeline = sg_make_pipeline(&(sg_pipeline_desc){.shader = shader});
  if (sg_query_pipeline_state(pipeline) != SG_RESOURCESTATE_VALID)
    return -3;
  prepare_lens(vs);
  if (!prepare_light() || !prepare_terrain())
    return -4;
  ok = 1;
  return 1;
}
EMSCRIPTEN_KEEPALIVE int frame(int w, int h, int mode, int reflect) {
  if (!ok || !batch_count) return 0;
  sg_reset_state_cache();
  read_uniforms(uniforms);
  memcpy(eye, uniforms, 12 * sizeof(float));
  memcpy(eye+12, uniforms+136, 4 * sizeof(float));
  static float last_x, last_z, last_t;
  float y = eye[5] + eye[13];
  float x = floorf((eye[4] + eye[12] + .63f*y) / 16.f + .5f);
  float z = floorf((eye[6] + eye[14] - .53f*y) / 10.5f + .5f);
  float t = floorf(eye[15] * 48.f);
  if (shadows_dirty || last_x != x || last_z != z || last_t != t) paint_light();
  last_x = x;
  last_z = z;
  last_t = t;
  if (!render_cast(w, h, 0, true) ||
      !render_cast((w+1)/2, (h+1)/2, 1, reflect != 0))
    return 0;
  uniforms[11] = 1.f;
  if (mode <= 1)
    release_film();
  const int with_lens = mode > 1 && focus(w, h);
  sg_pass pass = {0};
  pass.swapchain = (sg_swapchain){.width = w,
                                  .height = h,
                                  .sample_count = 1,
                                  .color_format = SG_PIXELFORMAT_RGBA8,
                                  .depth_format = SG_PIXELFORMAT_NONE};
  pass.action.colors[0].load_action = SG_LOADACTION_DONTCARE;
  if (with_lens)
    sg_begin_pass(&(sg_pass){
        .attachments.colors[0] = target,
        .action.colors[0] = {.load_action = SG_LOADACTION_DONTCARE,
                             .store_action = SG_STOREACTION_STORE}});
  else
    sg_begin_pass(&pass);
  sg_apply_pipeline(pipeline);
  sg_apply_bindings(&bindings);
  sg_apply_uniforms(0, &SG_RANGE(uniforms));
  sg_draw(0, 3, 1);
  sg_end_pass();
  if (with_lens) {
    sg_begin_pass(&pass);
    sg_apply_pipeline(lens);
    sg_apply_bindings(&sample);
    sg_draw(0, 3, 1);
    sg_end_pass();
  }
  sg_commit();
  return 1;
}
