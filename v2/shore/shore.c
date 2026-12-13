#include <emscripten/emscripten.h>
#include <emscripten/html5.h>
#define SOKOL_IMPL
#define SOKOL_GLES3
#include "sokol_gfx.h"
#include "sokol_log.h"
static sg_pipeline pipeline;
static sg_bindings bindings;
static sg_pass pass;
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
#include "source.h"
      ;
  sg_shader shader = sg_make_shader(&(sg_shader_desc){
      .vertex_func.source = vs,
      .fragment_func.source = fs,
      .uniform_blocks[0] = {
          .stage = SG_SHADERSTAGE_FRAGMENT,
          .size = 16 * sizeof(float),
          .layout = SG_UNIFORMLAYOUT_STD140,
          .glsl_uniforms = {
              {.type = SG_UNIFORMTYPE_FLOAT4, .glsl_name = "params"},
              {.type = SG_UNIFORMTYPE_FLOAT4, .glsl_name = "camera"},
              {.type = SG_UNIFORMTYPE_FLOAT4, .glsl_name = "scene"},
              {.type = SG_UNIFORMTYPE_FLOAT4, .glsl_name = "paths"}}}});
  if (sg_query_shader_state(shader) != SG_RESOURCESTATE_VALID)
    return -2;
  pipeline = sg_make_pipeline(&(sg_pipeline_desc){.shader = shader});
  if (sg_query_pipeline_state(pipeline) != SG_RESOURCESTATE_VALID)
    return -3;
  ok = 1;
  return 1;
}
EMSCRIPTEN_KEEPALIVE void frame(int w, int h, float time, int mode, float x,
                                float y, float z, float yaw, float night,
                                float lamp, float station, float preview,
                                float mirror, float back, float hour, float floor) {
  if (!ok)
    return;
  float v[16] = {w,     h,    time,    mode,    x,      y,    z,    yaw,
                 night, lamp, station, preview, mirror, back, hour, floor};
  pass.swapchain = (sg_swapchain){.width = w,
                                  .height = h,
                                  .sample_count = 1,
                                  .color_format = SG_PIXELFORMAT_RGBA8,
                                  .depth_format = SG_PIXELFORMAT_NONE};
  pass.action.colors[0].load_action = SG_LOADACTION_DONTCARE;
  sg_begin_pass(&pass);
  sg_apply_pipeline(pipeline);
  sg_apply_bindings(&bindings);
  sg_apply_uniforms(0, &SG_RANGE(v));
  sg_draw(0, 3, 1);
  sg_end_pass();
  sg_commit();
}
