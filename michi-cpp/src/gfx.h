// The picture: Filament set-up, loading of exported packs, sky, weather, mirrors and the menu's drawing.
#pragma once
#include "json.h"
#include <array>
#include <filament/Box.h>
#include <filament/Camera.h>
#include <filament/ColorGrading.h>
#include <filament/Engine.h>
#include <filament/IndexBuffer.h>
#include <filament/IndirectLight.h>
#include <filament/LightManager.h>
#include <filament/Material.h>
#include <filament/MaterialInstance.h>
#include <filament/RenderTarget.h>
#include <filament/RenderableManager.h>
#include <filament/Renderer.h>
#include <filament/Scene.h>
#include <filament/Skybox.h>
#include <filament/SwapChain.h>
#include <filament/Texture.h>
#include <filament/TextureSampler.h>
#include <filament/TransformManager.h>
#include <filament/VertexBuffer.h>
#include <filament/View.h>
#include <filament/Viewport.h>
#include <functional>
#include <math/mat4.h>
#include <math/quat.h>
#include <math/vec2.h>
#include <math/vec3.h>
#include <math/vec4.h>
#include <string>
#include <unordered_map>
#include <unordered_set>
#include <utils/Entity.h>
#include <utils/EntityManager.h>
#include <vector>

using namespace filament;
using namespace filament::math;
using utils::Entity;

struct ImDrawData;

enum class TimeOfDay { Morning, Day, Afternoon, Dusk, Night };
enum class Weather { Clear, Rain, Fog, Snow, Cloudy, Storm };

struct Geo {
  VertexBuffer *vb = nullptr;
  IndexBuffer *ib = nullptr;
  uint32_t count = 0;
  Box box;
  bool skinned = false;
  std::vector<std::array<uint32_t, 3>> groups;
};

struct MatDesc {
  const Json *j = nullptr;
  std::string tag;
  float3 color{1};
  float3 emissive{0};
  float emissiveK = 1;
  float night[3] = {0, 0, 0};
  bool hasNight = false, snow = false, ground = false;
  MaterialInstance *mi = nullptr;
};

struct PackMesh {
  int node = -1, geo = 0;
  std::vector<int> mats;
  mat4f m;
  bool cast = true;
  const Json *j = nullptr;
};

/** One exported file, turned into buffers and materials. Entities are made from it by whoever needs them. */
struct Pack {
  std::string raw;
  Json head;
  const char *blob = nullptr;
  std::vector<Geo> geos;
  std::vector<MatDesc> mats;
  std::vector<PackMesh> meshes;
  std::vector<std::string> files; // its pictures (keys of Gfx::textures)
  const Json &extra() const { return head["extra"]; }
  const float *floats(int at) const { return at < 0 ? nullptr : (const float *)(blob + at); }
};

struct Mirror {
  View *view = nullptr;
  Camera *cam = nullptr;
  Entity camE;
  RenderTarget *rt = nullptr;
  Texture *color = nullptr, *depth = nullptr;
  uint32_t w = 0, h = 0;
  bool on = false, seen = false; // seen: there is a picture in it
};

struct Env {
  TimeOfDay time = TimeOfDay::Day;
  Weather weather = Weather::Clear;
  bool raining() const { return weather == Weather::Rain || weather == Weather::Storm; }
  float intensity = 0.5f, darkness = 0.5f, lamps = 0.5f;
  bool daylight() const { return time <= TimeOfDay::Afternoon; }
  float night() const { return time == TimeOfDay::Night ? 1.f : time == TimeOfDay::Dusk ? 0.3f + 0.5f * darkness : 0.f; }
};

struct Gfx {
  Engine *engine = nullptr;
  Renderer *renderer = nullptr;
  SwapChain *swap = nullptr;
  Scene *scene = nullptr, *uiScene = nullptr;
  View *view = nullptr, *uiView = nullptr;
  Camera *cam = nullptr, *uiCam = nullptr;
  Entity camE, uiCamE, sun;
  uint32_t width = 0, height = 0;
  std::string assets;
  Env env;
  float3 sunDir{0, -1, 0};
  float wet = 0, snow = 0;
  float wetTo = 0, snowTo = 0, fall = 0, fallTo = 0, mist = 0, mistTo = 0, clearFrom = 0, clearTo = 0; // now, and where it is going
  bool flakes = false;
  float sunLux = 0, nextFlash = 6, flash = 0, envAge = 0;
  bool dry = false;
  void shelter(bool on) { if (on != dry) dry = on, showEnv(); } // under the roof of a store or a petrol station no rain falls
  void showEnv(); // hands these to the materials
  int quality = 1; // 0 low, 1 medium, 2 high

  std::unordered_map<std::string, Material *> materials;
  std::unordered_map<std::string, Texture *> textures;
  Texture *white = nullptr, *flat = nullptr;
  std::vector<MaterialInstance *> envInstances; // everything whose look follows the weather and the clock

  void init(void *layer, uint32_t w, uint32_t h, const std::string &assets);
  void resize(uint32_t w, uint32_t h);
  void setQuality(int q);
  /** soft: rain, snow, mist and wet roads come and go little by little (the weather changes while you play). */
  void setEnv(const Env &e, bool soft = false);
  /** Every frame: the slow part of a change, and lightning. True when a flash begins. */
  bool drift(float dt);
  void roof(float k); // 0 open sky … 1 deep in a tunnel
  /** Draw mirrors, world and menu. `shot`: also store the picture. */
  bool frame(double time, float3 eye, const std::vector<Mirror *> &mirrors, const std::string *shot);

  Material *material(const char *name);
  void compileAll(); // so that the first drive does not stop for it
  int toCompile = 0;
  MaterialInstance *instance(const char *mat);
  Texture *texture(const std::string &file, bool srgb, bool wait = true);
  void preload(const std::vector<std::pair<std::string, bool>> &files);
  Texture *blank(uint32_t w, uint32_t h, bool srgb, int levels = 1);

  Pack *load(const std::string &file, std::function<void(Pack &)> tweak = {});
  /** Free a pack's shapes, materials and the pictures nobody else uses. Its entities must be gone already. */
  void unload(Pack *p);
  std::vector<Pack *> packs; // all loaded ones
  Entity node(Entity parent, const mat4f &m);
  /** `tint` material instances may replace the pack's own. `bones` > 0 = skinned. */
  Entity mesh(Pack &p, const PackMesh &m, Entity parent, const mat4f &at, const std::vector<MaterialInstance *> *use = nullptr, int bones = 0, const Box *box = nullptr);
  Geo geometry(const std::vector<float3> &pos, const std::vector<float3> &nor, const std::vector<float2> &uv, const std::vector<uint32_t> &col, const std::vector<uint32_t> &idx);
  void setPose(Entity e, const mat4f &m);
  void show(Entity e, bool on);

  Mirror *mirror(uint32_t w, uint32_t h, float fov);
  /** The back camera, drawn into a part of the screen (pixels from the top left), left and right swapped as in a mirror. */
  bool backOn = false;
  void backCamera(float x, float y, float w, float h, float3 at, float3 dir, float fov);

  void uiInit();
  void uiDraw(ImDrawData *d);

private:
  void sky(const char *name, float iblK, float skyK, float rot);
  std::string skyName;
  float iblBase = 0, roofed = 0;
  IndirectLight *ibl = nullptr;
  Skybox *skybox = nullptr;
  Texture *iblTex = nullptr, *skyTex = nullptr;
  ColorGrading *grading = nullptr, *gradingNight = nullptr;
  Entity fallE;
  View *backView = nullptr;
  Camera *backCam = nullptr;
  MaterialInstance *fallMi = nullptr;
  Geo fallGeo;
  void makeFall();
  std::vector<Entity> uiEnts;
  std::vector<VertexBuffer *> uiVb;
  std::vector<IndexBuffer *> uiIb;
  std::vector<uint32_t> uiVcap, uiIcap;
  std::vector<MaterialInstance *> uiMi;
};

extern Gfx G;
double nowSeconds();
std::string readFile(const std::string &path);
void logLine(const char *fmt, ...);
inline float3 xform(const mat4f &m, float3 p) { return (m * float4(p, 1)).xyz; }
inline mat4f rowsToMat(const float *r) { // 3×4, row by row
  return mat4f(float4(r[0], r[4], r[8], 0), float4(r[1], r[5], r[9], 0), float4(r[2], r[6], r[10], 0), float4(r[3], r[7], r[11], 1));
}
inline mat4f trs(float3 p, quatf q, float3 s) { return mat4f::translation(p) * mat4f(q) * mat4f::scaling(s); }
inline mat4f yawAt(float x, float y, float z, float yaw) { return mat4f::translation(float3(x, y, z)) * mat4f::rotation(yaw, float3(0, 1, 0)); }
