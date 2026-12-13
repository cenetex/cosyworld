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
    Module["drawCast"](mirror);
    return 1;
  } catch (error) {
    console.warn("Shore cast pass failed", error);
    return 0;
  }
});

EM_JS(void, read_lights, (float *out), {
  const data = Module["castLights"];
  if (data && data.length === 40) HEAPF32.set(data, out >>> 2);
});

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

static sg_view scenes[5];

EM_JS(int, upload, (int texture), {
  const gl = GLctx;
  const previous = gl.getParameter(gl.TEXTURE_BINDING_2D);
  try {
    gl.bindTexture(gl.TEXTURE_2D, GL.textures[texture]);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE,
                     Module["landscape"]);
    return 1;
  } catch (error) {
    console.warn("Shore landscape upload failed", error);
    return 0;
  } finally {
    gl.bindTexture(gl.TEXTURE_2D, previous);
  }
});

EMSCRIPTEN_KEEPALIVE int paint(int slot, int w, int h) {
  if (slot < 0 || slot >= 5 || w <= 0 || h <= 0)
    return 0;
  if (scenes[slot].id)
    return 1;
  sg_image img = sg_make_image(&(sg_image_desc){
      .usage.color_attachment = true, .width = w, .height = h});
  if (sg_query_image_state(img) != SG_RESOURCESTATE_VALID)
    return 0;
  const sg_gl_image_info info = sg_gl_query_image_info(img);
  if (slot && !upload(info.tex[info.active_slot])) {
    sg_destroy_image(img);
    return 0;
  }
  scenes[slot] = sg_make_view(&(sg_view_desc){.texture.image = img});
  return sg_query_view_state(scenes[slot]) == SG_RESOURCESTATE_VALID;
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
  a.preserveDrawingBuffer = 1;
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
      .uniform_blocks[0] = {
          .stage = SG_SHADERSTAGE_FRAGMENT,
          .size = 64 * sizeof(float),
          .layout = SG_UNIFORMLAYOUT_STD140,
          .glsl_uniforms = {
              {.type = SG_UNIFORMTYPE_FLOAT4, .glsl_name = "params"},
              {.type = SG_UNIFORMTYPE_FLOAT4, .glsl_name = "camera"},
              {.type = SG_UNIFORMTYPE_FLOAT4, .glsl_name = "scene"},
              {.type = SG_UNIFORMTYPE_FLOAT4, .glsl_name = "paths"},
              {.type = SG_UNIFORMTYPE_FLOAT4, .glsl_name = "traveller"},
              {.type = SG_UNIFORMTYPE_FLOAT4, .glsl_name = "pip"},
              {.type = SG_UNIFORMTYPE_FLOAT4, .glsl_name = "keeper"},
              {.type = SG_UNIFORMTYPE_FLOAT4, .glsl_name = "lantern"},
              {.type = SG_UNIFORMTYPE_FLOAT4, .array_count = 6, .glsl_name = "soles"},
              {.type = SG_UNIFORMTYPE_FLOAT4, .glsl_name = "art"},
              {.type = SG_UNIFORMTYPE_FLOAT4, .glsl_name = "anchor"}}}};
  const char *maps[] = {"castPaint", "castZ", "poolPaint", "poolZ"};
  for (int i = 0; i < 4; i++) {
    desc.views[i].texture.stage = SG_SHADERSTAGE_FRAGMENT;
    desc.views[i].texture.image_type = SG_IMAGETYPE_2D;
    desc.views[i].texture.sample_type = SG_IMAGESAMPLETYPE_UNFILTERABLE_FLOAT;
    desc.texture_sampler_pairs[i].stage = SG_SHADERSTAGE_FRAGMENT;
    desc.texture_sampler_pairs[i].view_slot = i;
    desc.texture_sampler_pairs[i].glsl_name = maps[i];
  }
  desc.views[4].texture.stage = SG_SHADERSTAGE_FRAGMENT;
  desc.views[4].texture.image_type = SG_IMAGETYPE_2D;
  desc.views[4].texture.sample_type = SG_IMAGESAMPLETYPE_FLOAT;
  desc.samplers[1].stage = SG_SHADERSTAGE_FRAGMENT;
  desc.samplers[1].sampler_type = SG_SAMPLERTYPE_FILTERING;
  desc.texture_sampler_pairs[4].stage = SG_SHADERSTAGE_FRAGMENT;
  desc.texture_sampler_pairs[4].view_slot = 4;
  desc.texture_sampler_pairs[4].sampler_slot = 1;
  desc.texture_sampler_pairs[4].glsl_name = "landscape";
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
  bindings.samplers[1] = sample.samplers[0];
  if (!paint(0, 1, 1))
    return -4;
  ok = 1;
  return 1;
}
EMSCRIPTEN_KEEPALIVE int frame(int w, int h, float time, int mode, float x,
                                float y, float z, float yaw, float night,
                                float lamp, float station, float preview,
                                float mirror, float back, float hour, float floor,
                                int cast, int slot, float distance,
                                float ax, float ay, float az, float angle) {
  if (!ok || !render_cast(w, h, 0, cast > 0) ||
      !render_cast((w+1)/2, (h+1)/2, 1, cast > 1))
    return 0;
  float v[64] = {w, h, time, mode, x, y, z, yaw, night, lamp, station, preview,
                 mirror, back, hour, floor};
  if (cast)
    read_lights(v + 16);
  if (slot < 0 || slot >= 5 || !scenes[slot].id)
    slot = 0;
  bindings.views[4] = scenes[slot];
  v[56] = slot == 4 ? 1 : slot;
  v[57] = distance;
  v[58] = slot == 4;
  v[60] = ax;
  v[61] = ay;
  v[62] = az;
  v[63] = angle;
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
  sg_apply_uniforms(0, &SG_RANGE(v));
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
