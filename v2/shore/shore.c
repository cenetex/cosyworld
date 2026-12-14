#include <stdlib.h>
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

typedef struct {
  sg_image image;
  sg_view view;
  sg_buffer vertices;
  int count;
} terrain_batch;
static terrain_batch terrain[MAX_BATCHES];
static int batch_count;
static sg_pipeline terrain_pipeline;
static sg_sampler brush;
static float uniforms[136];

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
    sg_destroy_view(b->view);
    sg_destroy_image(b->image);
    *b = (terrain_batch){0};
  }
}

EMSCRIPTEN_KEEPALIVE int add_batch(int count, int w, int h) {
  if (batch_count >= MAX_BATCHES || count <= 0 || count > 200000 || count % 3)
    return 0;
  size_t size = count * 9 * sizeof(float);
  float *data = malloc(size);
  if (!data) return 0;
  read_vertices(data);
  terrain_batch *b = &terrain[batch_count++];
  b->count = count;
  b->vertices = sg_make_buffer(&(sg_buffer_desc){.data = {data, size}});
  free(data);
  if (sg_query_buffer_state(b->vertices) != SG_RESOURCESTATE_VALID) return 0;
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
      .glsl_uniforms[0] = {.type = SG_UNIFORMTYPE_FLOAT4, .array_count = 34,
                           .glsl_name = "world"}};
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
      .uniform_blocks[1] = {
          .stage = SG_SHADERSTAGE_VERTEX, .size = 12 * sizeof(float),
          .layout = SG_UNIFORMLAYOUT_STD140,
          .glsl_uniforms[0] = {.type = SG_UNIFORMTYPE_FLOAT4, .array_count = 3,
                               .glsl_name = "eye"}},
      .views[0].texture = {.stage = SG_SHADERSTAGE_FRAGMENT,
                           .image_type = SG_IMAGETYPE_2D,
                           .sample_type = SG_IMAGESAMPLETYPE_FLOAT},
      .samplers[0] = {.stage = SG_SHADERSTAGE_FRAGMENT,
                      .sampler_type = SG_SAMPLERTYPE_FILTERING},
      .texture_sampler_pairs[0] = {.stage = SG_SHADERSTAGE_FRAGMENT,
                                   .glsl_name = "paint"}});
  if (sg_query_shader_state(shader) != SG_RESOURCESTATE_VALID) return false;
  terrain_pipeline = sg_make_pipeline(&(sg_pipeline_desc){
      .shader = shader,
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

static void draw_terrain(int mirror) {
  uniforms[11] = mirror ? -1.f : 1.f;
  sg_apply_pipeline(terrain_pipeline);
  sg_apply_uniforms(0, &SG_RANGE(uniforms));
  sg_apply_uniforms(1, &(sg_range){uniforms, 12 * sizeof(float)});
  for (int i = 0; i < batch_count; i++) {
    terrain_batch *b = &terrain[i];
    sg_apply_bindings(&(sg_bindings){.vertex_buffers[0] = b->vertices,
        .views[0] = b->view, .samplers[0] = brush});
    sg_draw(0, b->count, 1);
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
  if (!prepare_terrain())
    return -4;
  ok = 1;
  return 1;
}
EMSCRIPTEN_KEEPALIVE int frame(int w, int h, int mode, int reflect) {
  if (!ok || !batch_count) return 0;
  sg_reset_state_cache();
  read_uniforms(uniforms);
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
