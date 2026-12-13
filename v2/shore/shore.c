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
  sg_shader shader = sg_make_shader(&(sg_shader_desc){
      .vertex_func.source = vs,
      .fragment_func.source = fs,
      .uniform_blocks[0] = {
          .stage = SG_SHADERSTAGE_FRAGMENT,
          .size = 32 * sizeof(float),
          .layout = SG_UNIFORMLAYOUT_STD140,
          .glsl_uniforms = {
              {.type = SG_UNIFORMTYPE_FLOAT4, .glsl_name = "params"},
              {.type = SG_UNIFORMTYPE_FLOAT4, .glsl_name = "camera"},
              {.type = SG_UNIFORMTYPE_FLOAT4, .glsl_name = "scene"},
              {.type = SG_UNIFORMTYPE_FLOAT4, .glsl_name = "paths"},
              {.type = SG_UNIFORMTYPE_FLOAT4, .glsl_name = "traveller"},
              {.type = SG_UNIFORMTYPE_FLOAT4, .glsl_name = "pip"},
              {.type = SG_UNIFORMTYPE_FLOAT4, .glsl_name = "keeper"},
              {.type = SG_UNIFORMTYPE_FLOAT4, .glsl_name = "lantern"}}}});
  if (sg_query_shader_state(shader) != SG_RESOURCESTATE_VALID)
    return -2;
  pipeline = sg_make_pipeline(&(sg_pipeline_desc){.shader = shader});
  if (sg_query_pipeline_state(pipeline) != SG_RESOURCESTATE_VALID)
    return -3;
  prepare_lens(vs);
  ok = 1;
  return 1;
}
EMSCRIPTEN_KEEPALIVE void frame(int w, int h, float time, int mode, float x,
                                float y, float z, float yaw, float night,
                                float lamp, float station, float preview,
                                float mirror, float back, float hour, float floor,
                                float vx, float vy, float vz, float vh,
                                float px, float py, float pz, float ph,
                                float kx, float ky, float kz, float kh,
                                float lx, float ly, float lz, float lit) {
  if (!ok)
    return;
  float v[32] = {w,     h,    time,    mode,    x,      y,    z,    yaw,
                 night, lamp, station, preview, mirror, back, hour, floor,
                 vx, vy, vz, vh, px, py, pz, ph,
                 kx, ky, kz, kh, lx, ly, lz, lit};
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
}
