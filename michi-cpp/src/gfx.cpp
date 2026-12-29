#include "gfx.h"
#include "imgui.h"
#include "platform.h"
#include <array>
#include <atomic>
#include <chrono>
#include <cmath>
#include <cstdarg>
#include <filament/Options.h>
#include <filament/ToneMapper.h>
#include <fstream>
#include <geometry/SurfaceOrientation.h>
#include <ktxreader/Ktx1Reader.h>
#include <random>
#include <sstream>
#include <thread>

Gfx G;
using utils::EntityManager;

double nowSeconds() { return std::chrono::duration<double>(std::chrono::steady_clock::now().time_since_epoch()).count(); }
std::string readFile(const std::string &path) {
  std::ifstream f(path, std::ios::binary | std::ios::ate); // the size first, then all in one go
  if (!f) return {};
  std::string s((size_t)f.tellg(), '\0');
  f.seekg(0), f.read(s.data(), (std::streamsize)s.size());
  return s;
}
void logLine(const char *fmt, ...) {
  va_list a;
  va_start(a, fmt);
  vfprintf(stderr, fmt, a);
  va_end(a);
  fputc('\n', stderr);
}

// ── Set-up ─────────────────────────────────────────────────────────────────

void Gfx::init(void *layer, uint32_t w, uint32_t h, const std::string &dir) {
  assets = dir;
  width = w;
  height = h;
  Engine::Config room;
  room.driverHandleArenaSizeMB = 32; // a whole town has more parts than the usual size holds
  engine = Engine::Builder().backend(pickBackend()).config(&room).build();
  engine->setAutomaticInstancingEnabled(true);
  renderer = engine->createRenderer();
  swap = layer ? engine->createSwapChain(layer) : engine->createSwapChain(w, h, SwapChain::CONFIG_READABLE);
  scene = engine->createScene();
  uiScene = engine->createScene();
  view = engine->createView();
  uiView = engine->createView();
  auto &em = EntityManager::get();
  camE = em.create();
  uiCamE = em.create();
  sun = em.create();
  cam = engine->createCamera(camE);
  uiCam = engine->createCamera(uiCamE);
  view->setScene(scene);
  view->setCamera(cam);
  uiView->setScene(uiScene);
  uiView->setCamera(uiCam);
  uiView->setPostProcessingEnabled(false);
  uiView->setShadowingEnabled(false);
  uiView->setBlendMode(View::BlendMode::TRANSLUCENT);
  Renderer::ClearOptions co;
  co.clear = true;
  co.discard = true;
  renderer->setClearOptions(co);

  uint32_t *px = new uint32_t[1]{0xffffffff};
  white = blank(1, 1, true);
  white->setImage(*engine, 0, Texture::PixelBufferDescriptor(px, 4, Texture::Format::RGBA, Texture::Type::UBYTE, [](void *b, size_t, void *) { delete[] (uint32_t *)b; }));
  px = new uint32_t[1]{0xffff8080};
  flat = blank(1, 1, false);
  flat->setImage(*engine, 0, Texture::PixelBufferDescriptor(px, 4, Texture::Format::RGBA, Texture::Type::UBYTE, [](void *b, size_t, void *) { delete[] (uint32_t *)b; }));

  LightManager::Builder(LightManager::Type::SUN).color(LinearColor{1, 0.96f, 0.9f}).intensity(100000).direction({0.3f, -1, 0.2f}).sunAngularRadius(1.f).castShadows(true).build(*engine, sun);
  scene->addEntity(sun);
  resize(w, h);
  setQuality(quality);
}

void Gfx::resize(uint32_t w, uint32_t h) {
  width = w;
  height = h;
  view->setViewport({0, 0, w, h});
  uiView->setViewport({0, 0, w, h});
}

void Gfx::setQuality(int q) {
  quality = q;
  LightManager::ShadowOptions so;
  so.mapSize = 2048;
  int n = q ? 3 : 2;
  float far = q ? 130 : 70;
  so.shadowCascades = (uint8_t)n;
  LightManager::ShadowCascades::computePracticalSplits(so.cascadeSplitPositions, (uint8_t)n, 0.1f, far, 0.75f);
  so.shadowFar = far;
  so.stable = true; // or the edges of shadows crawl while you drive
  so.lispsm = false;
  so.normalBias = 2.0f;
  so.constantBias = 0.02f; // metres: less, and walls and kerbs shade themselves in flickering dots
  engine->getLightManager().setShadowOptions(engine->getLightManager().getInstance(sun), so);
  view->setAntiAliasing(View::AntiAliasing::FXAA);
  TemporalAntiAliasingOptions taa;
  taa.enabled = false; // the cockpit moves with the camera, which this method smears; 4× MSAA instead
  MultiSampleAntiAliasingOptions msaa;
  msaa.enabled = q >= 1;
  msaa.sampleCount = 4;
  view->setMultiSampleAntiAliasingOptions(msaa);
  taa.feedback = 0.1f;
  taa.filterWidth = 1.0f;
  taa.sharpness = 0.35f;
  view->setTemporalAntiAliasingOptions(taa);
  AmbientOcclusionOptions ao;
  ao.enabled = q >= 1;
  ao.radius = 0.5f;
  ao.power = 1.2f;
  ao.intensity = 1.3f;
  ao.resolution = q >= 2 ? 1.f : 0.5f;
  ao.quality = q >= 2 ? QualityLevel::HIGH : QualityLevel::LOW;
  ao.lowPassFilter = QualityLevel::MEDIUM;
  ao.upsampling = q >= 2 ? QualityLevel::HIGH : QualityLevel::LOW;
  view->setAmbientOcclusionOptions(ao);
  BloomOptions b;
  b.enabled = true;
  b.strength = 0.08f;
  b.levels = 6;
  b.resolution = 384;
  view->setBloomOptions(b);
  ScreenSpaceReflectionsOptions ssr;
  ssr.enabled = q >= 2;
  ssr.maxDistance = 25;
  ssr.thickness = 0.3f;
  view->setScreenSpaceReflectionsOptions(ssr);
  VignetteOptions v;
  v.enabled = true;
  v.midPoint = 0.75f;
  v.roundness = 0.4f;
  v.feather = 0.8f;
  v.color = {0, 0, 0, 0.45f};
  view->setVignetteOptions(v);
  view->setShadowType(View::ShadowType::PCF); // the "soft" kinds turn into steps far away
  DynamicResolutionOptions dr;
  dr.enabled = true;
  dr.homogeneousScaling = true;
  dr.minScale = {q >= 2 ? 0.7f : q == 1 ? 0.65f : 0.5f};
  dr.maxScale = {q >= 2 ? 1.f : q == 1 ? 0.85f : 0.6f};
  dr.sharpness = 0.6f;
  dr.quality = q >= 1 ? QualityLevel::HIGH : QualityLevel::LOW;
  view->setDynamicResolutionOptions(dr);
  Renderer::FrameRateOptions fr;
  fr.headRoomRatio = 0.08f;
  fr.scaleRate = 0.05f; // change the sharpness slowly: quick changes look like flicker
  fr.history = 31;
  renderer->setFrameRateOptions(fr);
  if (!grading) {
    ACESLegacyToneMapper tm;
    grading = ColorGrading::Builder().toneMapper(&tm).quality(ColorGrading::QualityLevel::HIGH).whiteBalance(0.07f, 0.01f).contrast(1.10f).saturation(1.0f).vibrance(1.05f).build(*engine);
    gradingNight = ColorGrading::Builder().toneMapper(&tm).quality(ColorGrading::QualityLevel::HIGH).whiteBalance(-0.30f, 0.0f).contrast(1.05f).saturation(0.9f).vibrance(1.05f).build(*engine);
    view->setColorGrading(grading);
  }
}

// ── Textures and materials ─────────────────────────────────────────────────

Material *Gfx::material(const char *name) {
  auto &m = materials[name];
  if (!m) {
    std::string d = readFile(assets + "/mat/" + name + ".filamat");
    if (d.empty()) { logLine("missing material %s", name); abort(); }
    m = Material::Builder().package(d.data(), d.size()).build(*engine);
  }
  return m;
}
void Gfx::compileAll() {
  for (auto &[n, m] : materials) {
    toCompile++;
    m->compile(Material::CompilerPriorityQueue::HIGH, UserVariantFilterBit::DIRECTIONAL_LIGHTING | UserVariantFilterBit::DYNAMIC_LIGHTING | UserVariantFilterBit::SHADOW_RECEIVER | UserVariantFilterBit::SKINNING | UserVariantFilterBit::FOG, nullptr, [this](Material *) { toCompile--; });
  }
}
MaterialInstance *Gfx::instance(const char *n) { return material(n)->createInstance(); }

Texture *Gfx::blank(uint32_t w, uint32_t h, bool srgb, int levels) {
  return Texture::Builder().width(w).height(h).levels((uint8_t)levels).sampler(Texture::Sampler::SAMPLER_2D).usage(Texture::Usage::DEFAULT | (levels > 1 ? Texture::Usage::GEN_MIPMAPPABLE : Texture::Usage::DEFAULT)).format(srgb ? Texture::InternalFormat::SRGB8_A8 : Texture::InternalFormat::RGBA8).build(*engine);
}

static Texture *upload(Gfx &g, PixelMap &p, bool srgb) {
  int levels = 1 + (int)std::floor(std::log2(std::max(p.w, p.h)));
  Texture *t = g.blank(p.w, p.h, srgb, levels);
  t->setImage(*g.engine, 0, Texture::PixelBufferDescriptor(p.px, (size_t)p.w * p.h * 4, Texture::Format::RGBA, Texture::Type::UBYTE, [](void *b, size_t, void *) { free(b); }));
  if (levels > 1) t->generateMipmaps(*g.engine);
  return t;
}
void Gfx::preload(const std::vector<std::pair<std::string, bool>> &files) {
  std::vector<std::pair<std::string, bool>> need;
  for (auto &f : files) {
    std::string k = f.first + (f.second ? "|s" : "|l");
    if (!textures.count(k)) {
      textures[k] = nullptr;
      need.push_back(f);
    }
  }
  // Decoded on all cores, a handful at a time (each picture is large until the graphics chip has it).
  for (size_t b = 0; b < need.size(); b += 16) {
    size_t n = std::min<size_t>(16, need.size() - b);
    std::vector<PixelMap> pics(n);
    PixelMap *out = pics.data();
    const auto *in = need.data() + b;
    const std::string &dir = assets;
    std::atomic<size_t> turn{0};
    std::vector<std::thread> team;
    for (size_t k = 0; k < std::min<size_t>(n, std::max(2u, std::thread::hardware_concurrency())); k++)
      team.emplace_back([&] { for (size_t i; (i = turn++) < n;) out[i] = decodePixels(dir + "/" + in[i].first); });
    for (auto &t : team) t.join();
    for (size_t i = 0; i < n; i++) {
      if (!pics[i].px) { logLine("missing picture %s", need[b + i].first.c_str()); textures[need[b + i].first + (need[b + i].second ? "|s" : "|l")] = white; continue; }
      textures[need[b + i].first + (need[b + i].second ? "|s" : "|l")] = upload(*this, pics[i], need[b + i].second);
    }
    engine->flush();
  }
}
Texture *Gfx::texture(const std::string &file, bool srgb, bool) {
  std::string k = file + (srgb ? "|s" : "|l");
  auto it = textures.find(k);
  if (it == textures.end()) {
    preload({{file, srgb}});
    it = textures.find(k);
  }
  return it->second;
}

static float3 toVec3(const Json &j, float3 d = {0, 0, 0}) { return j.size() >= 3 ? float3(j[0].f(), j[1].f(), j[2].f()) : d; }

/** Photographed surfaces take over from the drawn ones: [pbr set, metres per repeat, normal strength, kind, roughness, tint]. */
struct Surface {
  const char *key, *set;
  float tile, normal, kind, rough;
  float3 tint;
};
static const Surface SURF[] = {
    {"asphalt", "asphalt_02", 2.6f, 0.9f, 0, 1.0f, {1.15f, 1.15f, 1.18f}},
    {"paving", "concrete_pavement", 2.4f, 0.8f, 1, 1.0f, {1.6f, 1.6f, 1.58f}},
    {"lawn", "leafy_grass", 2.6f, 1.1f, 2, 1.0f, {0.80f, 0.92f, 0.66f}},
    {"field", "sparse_grass", 3.0f, 1.0f, 2, 1.0f, {1.05f, 1.02f, 0.85f}},
    {"concrete", "concrete_floor_worn_001", 3.0f, 0.8f, 1, 1.0f, {3.3f, 3.3f, 3.35f}},
    {"plaster", "white_plaster_02", 2.5f, 0.5f, 3, 1.0f, {2.5f, 2.65f, 2.95f}},
    {"gravel", "asphalt_02", 1.5f, 1.4f, 1, 1.0f, {2.3f, 2.25f, 2.1f}},
    {"verge", "leafy_grass", 2.2f, 1.1f, 2, 1.0f, {0.74f, 0.78f, 0.56f}},
    {"slope", "leafy_grass", 5.0f, 1.3f, 3, 1.0f, {0.40f, 0.74f, 0.32f}},
    {"rock", "rock_face_03", 4.0f, 1.2f, 3, 1.0f, {1, 1, 1}},
    {"hill", "sparse_grass", 9.0f, 1.0f, 4, 1.0f, {1, 1, 1}},
};

static void makeMaterial(Gfx &g, MatDesc &d) {
  const Json &j = *d.j;
  d.color = toVec3(j["color"], {1, 1, 1});
  d.emissive = toVec3(j["emissive"]);
  d.emissiveK = j["emissiveIntensity"].f(1);
  d.snow = j["snow"].b();
  if (j.has("night")) {
    d.hasNight = true;
    for (int i = 0; i < 3; i++) d.night[i] = j["night"][i].f();
  }
  std::string surface = j["surface"].str();
  float3 gt(1);
  if (d.tag.rfind("ground:", 0) == 0) { // ground:<surface>[:own colour]
    surface = d.tag.substr(7);
    if (surface.size() > 6 && surface.substr(surface.size() - 6) == ":tint!") surface = surface.substr(0, surface.size() - 6), gt = d.color;
  }
  if (d.tag == "water") {
    d.mi = g.instance("water");
    d.ground = true;
    g.envInstances.push_back(d.mi);
    return;
  }
  for (auto &s : SURF)
    if (surface == s.key) {
      d.mi = g.instance("ground");
      d.ground = true;
      std::string b = std::string("pbr/") + s.set;
      TextureSampler ts(TextureSampler::MinFilter::LINEAR_MIPMAP_LINEAR, TextureSampler::MagFilter::LINEAR, TextureSampler::WrapMode::REPEAT);
      ts.setAnisotropy(8);
      d.mi->setParameter("baseMap", g.texture(b + "_diff_1k.jpg", true), ts);
      d.mi->setParameter("normalMap", g.texture(b + "_nor_gl_1k.jpg", false), ts);
      d.mi->setParameter("ormMap", g.texture(b + "_arm_1k.jpg", false), ts);
      float3 tint = s.tint;
      tint *= gt;
      d.mi->setParameter("tint", float4(tint, 1));
      d.mi->setParameter("tile", float4(s.tile, s.normal, s.kind, s.rough));
      if (j["polygonOffset"].num() != 0) d.mi->setPolygonOffset(j["polygonOffset"].f(), j["polygonOffset"].f() * 4);
      g.envInstances.push_back(d.mi);
      return;
    }
  bool basic = j["type"].str() == "MeshBasicMaterial";
  float cc = j["clearcoat"].f();
  bool alpha = j["transparent"].b(), test = j["alphaTest"].num() > 0;
  bool drawn = basic || d.tag == "cluster" || d.tag == "screen" || d.tag == "gauge" || d.tag.rfind("mirror", 0) == 0;
  bool unlit = drawn && !j["additive"].b();
  const char *kind = j["additive"].b() ? "glow" : unlit ? "unlit" : test ? "masked" : alpha ? (d.tag == "glass" || j["roughness"].num(1) < 0.2 ? "glass" : "fade") : cc > 0 ? "paint" : "opaque";
  MaterialInstance *m = d.mi = g.instance(kind);
  float op = alpha || test ? j["opacity"].f(1) : 1;
  float3 col = d.color;
  if (d.tag == "leaf" && j["mapLum"].num(1) < 0.3) col *= 1.55f; // dark needles
  if (d.tag == "paddy") col *= float3(0.62f, 0.80f, 0.50f);
  if (!strcmp(kind, "glass")) col *= op; // see-through but still shining
  m->setParameter("baseColor", float4(col, op));
  auto samp = [&](const char *k) {
    int w = j[(std::string(k) + "Wrap").c_str()].i();
    auto wm = w == 1 ? TextureSampler::WrapMode::REPEAT : w == 2 ? TextureSampler::WrapMode::MIRRORED_REPEAT : TextureSampler::WrapMode::CLAMP_TO_EDGE;
    TextureSampler ts(TextureSampler::MinFilter::LINEAR_MIPMAP_LINEAR, TextureSampler::MagFilter::LINEAR, wm);
    ts.setAnisotropy(8);
    return ts;
  };
  auto put = [&](const char *param, const char *k, bool srgb, Texture *none) {
    std::string f = j[k].str();
    m->setParameter(param, f.empty() ? none : g.texture("data/tex/" + f, srgb), samp(k));
  };
  put("baseMap", "map", true, g.white);
  if (!unlit) {
    put("normalMap", "normalMap", false, g.flat);
    put("ormMap", "orm", false, g.white);
    put("emissiveMap", "emissiveMap", true, g.white);
  } else {
    m->setParameter("normalMap", g.flat, samp("map"));
    m->setParameter("ormMap", g.white, samp("map"));
    m->setParameter("emissiveMap", g.white, samp("map"));
  }
  // The drawn pictures count from the bottom, files from the top.
  const char *first = j.has("map") ? "map" : j.has("emissiveMap") ? "emissiveMap" : j.has("normalMap") ? "normalMap" : "orm";
  const Json &uv = j[(std::string(first) + "Uv").c_str()];
  float4 a(1, 0, 0, 0), b(0, 1, 0, 0);
  if (uv.size() == 6) {
    a = float4(uv[0].f(), uv[1].f(), uv[2].f(), 0);
    b = float4(uv[3].f(), uv[4].f(), uv[5].f(), 0);
  }
  if (j[(std::string(first) + "Flip").c_str()].b()) b = float4(-b.x, -b.y, 1 - b.z, 0);
  // The material hands us 1 - v already: take that back out.
  a = float4(a.x, -a.y, a.z + a.y, 0), b = float4(b.x, -b.y, b.z + b.y, 0);
  // The lit windows at night have their own, wider pattern.
  float4 em(1, 1, 0, 0);
  const Json &uw = j["emissiveMapUv"];
  if (j.has("map") && uv.size() == 6 && uw.size() == 6 && uv[0].f() != 0 && uv[4].f() != 0) {
    float sx = uw[0].f() / uv[0].f(), sy = uw[4].f() / uv[4].f();
    em = float4(sx, sy, uw[2].f() - uv[2].f() * sx, j["mapFlip"].b() ? 1 - uw[5].f() - sy * (1 - uv[5].f()) : uw[5].f() - uv[5].f() * sy);
  }
  m->setParameter("emi", em);
  m->setParameter("uvA", a);
  m->setParameter("uvB", b);
  m->setParameter("emissive", float4(d.emissive * d.emissiveK, 0));
  m->setParameter("surf", float4(d.tag == "paddy" ? .92f : j["roughness"].f(1), j["metalness"].f(), j["normalScale"].f(1), cc));
  bool leaf = test && d.tag == "leaf";
  m->setParameter("flags", float4(j.has("orm"), j.has("normalMap"), j.has("emissiveMap"), leaf ? 1 : 0));
  m->setParameter("env", float4(0, 0, 0, j["clearcoatRoughness"].f()));
  int side = j["side"].i();
  if (side == 2) m->setCullingMode(MaterialInstance::CullingMode::NONE), m->setDoubleSided(true);
  else if (side == 1) m->setCullingMode(MaterialInstance::CullingMode::FRONT);
  if (test) m->setMaskThreshold(j["alphaTest"].f());
  if (j["polygonOffset"].num() != 0) m->setPolygonOffset(j["polygonOffset"].f(), j["polygonOffset"].f() * 4);
  if (d.tag == "outdoor" || d.tag == "paddy" || leaf || d.snow) g.envInstances.push_back(m);
}

// ── Geometry ───────────────────────────────────────────────────────────────

template <class T> static void freeBuf(void *b, size_t, void *) { delete[] (T *)b; }

static Geo makeGeo(Gfx &g, uint32_t n, const float3 *pos, const float3 *nor, const float2 *uv, const uint32_t *col8, const uint32_t *idx, uint32_t ni, const uint8_t *ji, const float4 *jw, bool tangents) {
  Geo o;
  uint32_t *ix = nullptr;
  uint32_t count = idx ? ni : n;
  ix = new uint32_t[count];
  if (idx) memcpy(ix, idx, count * 4);
  else for (uint32_t i = 0; i < n; i++) ix[i] = i;
  auto *p = new float3[n];
  memcpy(p, pos, n * sizeof(float3));
  float3 lo(1e9f), hi(-1e9f);
  for (uint32_t i = 0; i < n; i++) lo = min(lo, pos[i]), hi = max(hi, pos[i]);
  auto *q = new quatf[n];
  geometry::SurfaceOrientation::Builder sb;
  sb.vertexCount(n).normals(nor);
  if (tangents && uv) sb.uvs(uv).positions(pos).triangleCount(count / 3).triangles((const uint3 *)ix);
  auto *so = sb.build();
  so->getQuats(q, n);
  delete so;
  auto *t = new float2[n];
  if (uv) memcpy(t, uv, n * sizeof(float2));
  else memset((void *)t, 0, n * sizeof(float2));
  auto *c = new uint32_t[n];
  if (col8) memcpy(c, col8, n * 4);
  else std::fill(c, c + n, 0xffffffffu);
  VertexBuffer::Builder vb;
  vb.vertexCount(n).bufferCount(jw ? 6 : 4)
      .attribute(VertexAttribute::POSITION, 0, VertexBuffer::AttributeType::FLOAT3)
      .attribute(VertexAttribute::TANGENTS, 1, VertexBuffer::AttributeType::FLOAT4)
      .attribute(VertexAttribute::UV0, 2, VertexBuffer::AttributeType::FLOAT2)
      .attribute(VertexAttribute::COLOR, 3, VertexBuffer::AttributeType::UBYTE4).normalized(VertexAttribute::COLOR);
  if (jw) vb.attribute(VertexAttribute::BONE_INDICES, 4, VertexBuffer::AttributeType::UBYTE4).attribute(VertexAttribute::BONE_WEIGHTS, 5, VertexBuffer::AttributeType::FLOAT4);
  o.vb = vb.build(*g.engine);
  o.vb->setBufferAt(*g.engine, 0, {p, n * sizeof(float3), freeBuf<float3>});
  o.vb->setBufferAt(*g.engine, 1, {q, n * sizeof(quatf), freeBuf<quatf>});
  o.vb->setBufferAt(*g.engine, 2, {t, n * sizeof(float2), freeBuf<float2>});
  o.vb->setBufferAt(*g.engine, 3, {c, n * 4u, freeBuf<uint32_t>});
  if (jw) {
    auto *a = new uint8_t[n * 4];
    memcpy(a, ji, n * 4);
    auto *w = new float4[n];
    memcpy(w, jw, n * sizeof(float4));
    o.vb->setBufferAt(*g.engine, 4, {a, n * 4u, freeBuf<uint8_t>});
    o.vb->setBufferAt(*g.engine, 5, {w, n * sizeof(float4), freeBuf<float4>});
    o.skinned = true;
  }
  o.ib = IndexBuffer::Builder().indexCount(count).bufferType(IndexBuffer::IndexType::UINT).build(*g.engine);
  o.ib->setBuffer(*g.engine, {ix, count * 4u, freeBuf<uint32_t>});
  o.count = count;
  float3 half = max((hi - lo) * 0.5f, float3(0.01f));
  o.box = Box{(lo + hi) * 0.5f, half};
  return o;
}
Geo Gfx::geometry(const std::vector<float3> &pos, const std::vector<float3> &nor, const std::vector<float2> &uv, const std::vector<uint32_t> &col, const std::vector<uint32_t> &idx) {
  return makeGeo(*this, (uint32_t)pos.size(), pos.data(), nor.data(), uv.empty() ? nullptr : uv.data(), col.empty() ? nullptr : col.data(), idx.empty() ? nullptr : idx.data(), (uint32_t)idx.size(), nullptr, nullptr, false);
}

Pack *Gfx::load(const std::string &file, std::function<void(Pack &)> tweak) {
  auto *p = new Pack;
  p->raw = readFile(assets + "/data/" + file);
  if (p->raw.size() < 8) { logLine("missing %s", file.c_str()); abort(); }
  uint32_t n;
  memcpy(&n, p->raw.data(), 4);
  p->head = Json::parse(p->raw.data() + 4, n);
  p->blob = p->raw.data() + 4 + n;
  const Json &mj = p->head["mats"], &gj = p->head["geos"];
  p->mats.resize(mj.size());
  for (size_t i = 0; i < mj.size(); i++) {
    p->mats[i].j = &mj[i];
    p->mats[i].tag = mj[i]["tag"].str();
  }
  if (tweak) tweak(*p);
  std::vector<std::pair<std::string, bool>> files;
  for (size_t i = 0; i < mj.size(); i++)
    for (auto [k, s] : {std::pair{"map", true}, {"emissiveMap", true}, {"normalMap", false}, {"orm", false}})
      if (mj[i].has(k)) files.push_back({"data/tex/" + mj[i][k].str(), s});
  preload(files);
  for (auto &f : files) p->files.push_back(f.first + (f.second ? "|s" : "|l"));
  packs.push_back(p);
  for (auto &m : p->mats) makeMaterial(*this, m);
  // Which shapes need tangents (their material has a bump picture)?
  std::vector<char> tan(gj.size());
  const Json &me = p->head["meshes"];
  for (size_t i = 0; i < me.size(); i++) {
    PackMesh pm;
    pm.j = &me[i];
    pm.node = me[i]["node"].i(-1);
    pm.geo = me[i]["geo"].i();
    pm.cast = me[i]["cast"].b();
    float a[16];
    for (int k = 0; k < 16; k++) a[k] = me[i]["m"][k].f();
    memcpy(&pm.m, a, 64);
    for (size_t k = 0; k < me[i]["mats"].size(); k++) {
      int q = me[i]["mats"][k].i();
      pm.mats.push_back(q);
      if (mj[q].has("normalMap")) tan[pm.geo] = 1;
    }
    p->meshes.push_back(std::move(pm));
  }
  p->geos.resize(gj.size());
  for (size_t i = 0; i < gj.size(); i++) {
    const Json &q = gj[i];
    uint32_t vn = (uint32_t)q["n"].i();
    if (!vn || (q["idx"].i(-1) >= 0 && !q["ni"].i())) continue;
    std::vector<uint32_t> col;
    if (const float *c = p->floats(q["col"].i(-1))) {
      col.resize(vn);
      for (uint32_t k = 0; k < vn; k++) {
        uint32_t v = 0;
        for (int b = 0; b < 4; b++) v |= (uint32_t)std::lround(std::min(1.f, std::max(0.f, c[k * 4 + b])) * 255) << (b * 8);
        col[k] = v;
      }
    }
    std::vector<uint8_t> ji;
    std::vector<float4> jw;
    if (const float *a = p->floats(q["ji"].i(-1))) {
      const float *w = p->floats(q["jw"].i(-1));
      ji.resize(vn * 4);
      jw.resize(vn);
      for (uint32_t k = 0; k < vn; k++) {
        float s = 0;
        for (int b = 0; b < 4; b++) ji[k * 4 + b] = (uint8_t)std::lround(a[k * 4 + b]), s += w[k * 4 + b];
        jw[k] = float4(w[k * 4], w[k * 4 + 1], w[k * 4 + 2], w[k * 4 + 3]) / (s > 0 ? s : 1);
      }
    } else if (const float *s = p->floats(q["steer"].i(-1))) {
      // A bike's bars and fork: two "bones", the frame and the steering.
      ji.assign(vn * 4, 0);
      jw.resize(vn);
      for (uint32_t k = 0; k < vn; k++) ji[k * 4 + 1] = 1, jw[k] = float4(1 - s[k], s[k], 0, 0);
    }
    int idx = q["idx"].i(-1);
    p->geos[i] = makeGeo(*this, vn, (const float3 *)p->floats(q["pos"].i(-1)), (const float3 *)p->floats(q["nor"].i(-1)), (const float2 *)p->floats(q["uv"].i(-1)), col.empty() ? nullptr : col.data(),
                         idx < 0 ? nullptr : (const uint32_t *)(p->blob + idx), (uint32_t)q["ni"].i(), ji.empty() ? nullptr : ji.data(), jw.empty() ? nullptr : jw.data(), tan[i]);
    const Json &gr = q["groups"];
    for (size_t k = 0; k < gr.size(); k++) p->geos[i].groups.push_back({(uint32_t)gr[k][0].i(), (uint32_t)gr[k][1].i(), (uint32_t)gr[k][2].i()});
  }
  engine->flush();
  return p;
}

void Gfx::unload(Pack *p) {
  std::unordered_set<MaterialInstance *> mine;
  for (auto &m : p->mats)
    if (m.mi) mine.insert(m.mi);
  std::erase_if(envInstances, [&](MaterialInstance *m) { return mine.count(m) > 0; });
  for (auto *m : mine) engine->destroy(m);
  for (auto &g : p->geos)
    if (g.vb) engine->destroy(g.vb), engine->destroy(g.ib);
  std::erase(packs, p);
  std::unordered_set<std::string> used;
  for (auto *q : packs) used.insert(q->files.begin(), q->files.end());
  for (auto &f : p->files) {
    auto it = textures.find(f);
    if (used.count(f) || it == textures.end()) continue;
    if (it->second && it->second != white && it->second != flat) engine->destroy(it->second);
    textures.erase(it);
  }
  delete p;
}

Entity Gfx::node(Entity parent, const mat4f &m) {
  Entity e = EntityManager::get().create();
  auto &tm = engine->getTransformManager();
  tm.create(e, parent ? tm.getInstance(parent) : TransformManager::Instance{}, m);
  return e;
}

Entity Gfx::mesh(Pack &p, const PackMesh &m, Entity parent, const mat4f &at, const std::vector<MaterialInstance *> *use, int bones, const Box *box) {
  Entity e = EntityManager::get().create();
  Geo &g = p.geos[m.geo];
  if (!g.vb) { engine->getTransformManager().create(e); return e; }
  size_t prims = m.mats.size() > 1 ? g.groups.size() : 1;
  RenderableManager::Builder b(prims);
  bool glass = false, flatGround = false;
  for (size_t i = 0; i < prims; i++) {
    int slot = prims > 1 ? (int)g.groups[i][2] : 0;
    int mi = m.mats[std::min<size_t>(slot, m.mats.size() - 1)];
    MaterialInstance *inst = use && (*use)[mi] ? (*use)[mi] : p.mats[mi].mi;
    if (prims > 1) b.geometry(i, RenderableManager::PrimitiveType::TRIANGLES, g.vb, g.ib, g.groups[i][0], std::min(g.groups[i][1], g.count - g.groups[i][0]));
    else b.geometry(i, RenderableManager::PrimitiveType::TRIANGLES, g.vb, g.ib, 0, g.count);
    b.material(i, inst);
    const char *mn = inst->getMaterial()->getName();
    if (!strcmp(mn, "glass") || !strcmp(mn, "fade")) glass = true;
    if (p.mats[mi].ground) flatGround = true;
  }
  b.boundingBox(box ? *box : g.box).castShadows(m.cast && !glass).receiveShadows(true).culling(true).priority(flatGround ? 5 : 4);
  if (bones) b.skinning((size_t)bones);
  b.build(*engine, e);
  auto &tm = engine->getTransformManager();
  auto ti = tm.getInstance(e);
  if (!ti) { tm.create(e, parent ? tm.getInstance(parent) : TransformManager::Instance{}, at); }
  else { tm.setTransform(ti, at); if (parent) tm.setParent(ti, tm.getInstance(parent)); }
  scene->addEntity(e);
  return e;
}
void Gfx::setPose(Entity e, const mat4f &m) {
  auto &tm = engine->getTransformManager();
  tm.setTransform(tm.getInstance(e), m);
}
void Gfx::show(Entity e, bool on) {
  if (on) { if (!scene->hasEntity(e)) scene->addEntity(e); }
  else scene->remove(e);
}

// ── Sky, sun and weather ───────────────────────────────────────────────────

void Gfx::sky(const char *name, float iblK, float skyK, float rot) {
  if (skyName != name) {
    IndirectLight *oi = ibl;
    Skybox *os = skybox;
    Texture *ot = iblTex, *ok = skyTex;
    std::string a = readFile(assets + "/ibl/" + name + "_ibl.ktx"), b = readFile(assets + "/ibl/" + name + "_skybox.ktx");
    auto *ka = new image::Ktx1Bundle((const uint8_t *)a.data(), (uint32_t)a.size());
    auto *kb = new image::Ktx1Bundle((const uint8_t *)b.data(), (uint32_t)b.size());
    float3 sh[9];
    ka->getSphericalHarmonics(sh);
    iblTex = ktxreader::Ktx1Reader::createTexture(engine, ka, false);
    skyTex = ktxreader::Ktx1Reader::createTexture(engine, kb, false);
    ibl = IndirectLight::Builder().reflections(iblTex).irradiance(3, sh).intensity(iblK).build(*engine);
    skybox = Skybox::Builder().environment(skyTex).showSun(false).build(*engine);
    scene->setIndirectLight(ibl);
    scene->setSkybox(skybox);
    if (oi) engine->destroy(oi), engine->destroy(os), engine->destroy(ot), engine->destroy(ok);
    skyName = name;
  }
  iblBase = iblK, roofed = 0;
  ibl->setIntensity(iblK);
  ibl->setRotation(mat3f::rotation(rot, float3(0, 1, 0)));
}

void Gfx::setEnv(const Env &e, bool soft) {
  env = e;
  float k = e.intensity;
  bool clear = e.weather == Weather::Clear, dusk = e.time == TimeOfDay::Dusk, night = e.time == TimeOfDay::Night;
  auto &lm = engine->getLightManager();
  auto li = lm.getInstance(sun);
  float3 dir, col(1, 0.93f, 0.82f);
  float lux, ev = 0;
  if (night) {
    float dark = 1.25f - e.darkness;
    sky(clear ? "night" : "overcast", clear ? 1.5f * dark : 2.2f * dark, 1, 0);
    dir = normalize(float3(-0.35f, -0.8f, 0.45f));
    col = float3(0.62f, 0.74f, 1);
    lux = (clear ? 1.7f : .3f) * dark;
  } else if (dusk) {
    sky(clear ? "dusk" : "overcast", clear ? 2100 : 700, 1, 0);
    dir = float3(0, 0, 0);
    col = float3(1, 0.52f, 0.26f);
    lux = clear ? 3600.f * (1.2f - 0.6f * e.darkness) : 120;
  } else {
    bool cloud = e.weather != Weather::Clear;
    sky(cloud ? "overcast" : "day", cloud ? 6800 - 2200 * k : 21000, 1, 0);
    if (e.weather == Weather::Cloudy) sky("overcast", 8800 - 1600 * k, 1, 0);
    if (e.weather == Weather::Storm) sky("overcast", 4300 - 900 * k, .62f, 0);
    lux = cloud ? (e.weather == Weather::Snow ? 2200.f : e.weather == Weather::Cloudy ? 7000.f - 5000 * k : e.weather == Weather::Storm ? 250.f : 900.f) : 98000;
    if (e.time == TimeOfDay::Morning) col = float3(1, 0.86f, 0.68f), lux *= 0.8f;
    if (e.time == TimeOfDay::Afternoon) col = float3(1, 0.80f, 0.56f), lux *= 0.8f;
  }
  // The light comes from where the photographed sun stands (azimuth, height above the horizon).
  auto from = [](float az, float el) {
    float a = az * (float)M_PI / 180, h = el * (float)M_PI / 180;
    return -float3(-std::sin(a) * std::cos(h), std::sin(h), std::cos(a) * std::cos(h));
  };
  if (!night) dir = dusk ? from(217.7f, 7) : from(214.2f, 47.9f);
  sunDir = dir;
  lm.setDirection(li, dir);
  lm.setColor(li, LinearColor{col.x, col.y, col.z});
  lm.setIntensity(li, lux), sunLux = lux, flash = 0;
  // Exposure: daylight sunny-16; later the eye opens up.
  if (night) ev = 4.2f; // the eye gets used to the dark
  else if (dusk) ev = clear ? 11.85f : e.weather == Weather::Storm ? 11.2f : 10.8f;
  else ev = clear ? 14.45f : e.weather == Weather::Cloudy ? 13.35f : e.weather == Weather::Storm ? 13.75f : 13.1f - 0.2f * k;
  float ap = 8.f, sp = 1.f / 125.f; // EV100 = log2(ap² / sp) − log2(iso / 100)
  float iso = 100.f * std::pow(2.f, std::log2(ap * ap / sp) - ev);
  cam->setExposure(ap, sp, iso);
  const bool storm = e.weather == Weather::Storm;
  wetTo = storm ? 1 : e.weather == Weather::Rain ? 0.55f + 0.45f * k : 0;
  snowTo = e.weather == Weather::Snow ? 0.55f + 0.45f * k : 0;
  mistTo = e.weather == Weather::Fog ? 0.012f + 0.045f * k : storm ? 0.009f + 0.004f * k : e.weather == Weather::Rain ? 0.0035f + 0.004f * k : e.weather == Weather::Snow ? 0.005f + 0.006f * k : night ? 0.0006f : 0.0024f;
  clearTo = clear ? 1 : e.weather == Weather::Cloudy ? .8f : 0;
  fallTo = e.raining() || e.weather == Weather::Snow ? 1 : 0;
  view->setColorGrading(night ? gradingNight : grading);
  if (fallTo > 0 && !fallMi) makeFall();
  if (!soft) wet = wetTo, snow = snowTo, mist = mistTo, clearFrom = clearTo, fall = fallTo;
  if (fallTo > 0) flakes = e.weather == Weather::Snow;
  nextFlash = 5, envAge = 0;
  showEnv();
}
void Gfx::showEnv() {
  FogOptions f;
  f.enabled = true;
  f.distance = 110.f * clearFrom;
  f.height = 0;
  f.heightFalloff = env.weather == Weather::Fog ? 0.02f : 0.0012f;
  f.density = mist;
  f.maximumOpacity = 0.97f - 0.22f * clearFrom;
  f.fogColorFromIbl = true;
  f.cutOffDistance = env.weather == Weather::Fog || env.weather == Weather::Snow ? INFINITY : 1500.f;
  f.color = {1, 1, 1};
  view->setFogOptions(f);
  for (auto *m : envInstances) {
    const char *n = m->getMaterial()->getName();
    if (!strcmp(n, "ground") || !strcmp(n, "water") || !strcmp(n, "grass")) m->setParameter("env", float4(wet, snow, 0, 0));
    else m->setParameter("env", float4(wet, snow, 0, 0.05f));
  }
  if (!fallMi) return;
  show(fallE, fall > .01f && roofed < .05f && !dry);
  const float b = env.time == TimeOfDay::Night ? 0.05f : env.time == TimeOfDay::Dusk ? 0.5f : 1.0f, k = env.weather == Weather::Storm ? 1.6f : env.intensity;
  fallMi->setParameter("tint", flakes ? float4(float3(b), 0.9f * fall) : float4(float3(b), (0.22f + 0.2f * k) * fall));
}
bool Gfx::drift(float dt) {
  auto to = [dt](float &v, float goal, float a, float down) { // seconds for the whole way up, and down
    const float s = dt / (goal > v ? a : down);
    v = std::abs(goal - v) <= s ? goal : v + (goal > v ? s : -s);
  };
  if (wet != wetTo || snow != snowTo || mist != mistTo || clearFrom != clearTo || fall != fallTo) {
    envAge += dt;
    to(wet, wetTo, 25, 60), to(snow, snowTo, 45, 60), to(fall, fallTo, 12, 8), to(clearFrom, clearTo, 10, 10); // a road stays wet for a while
    const float m = std::abs(mistTo - mist), step = std::max(.0002f, m) * dt / 5;
    mist = m < 1e-4f ? mistTo : mist + (mistTo > mist ? step : -step);
    if (envAge > .1f) envAge = 0, showEnv();
    if (wet == wetTo && snow == snowTo && mist == mistTo && clearFrom == clearTo && fall == fallTo) showEnv();
  }
  bool began = false;
  auto &lm = engine->getLightManager();
  if (env.weather == Weather::Storm && (nextFlash -= dt) < 0) began = true, flash = .42f, nextFlash = 6 + 11 * (float)rand() / (float)RAND_MAX;
  if (flash > 0) { // two strokes, the second one weaker
    flash = std::max(0.f, flash - dt);
    const float t = .42f - flash, a = flash <= 0 ? 0 : t < .09f ? 1 : t < .17f ? .15f : t < .26f ? .7f : .7f * flash / .16f;
    const float day = env.daylight() ? 26000.f : env.time == TimeOfDay::Dusk ? 3500.f : 26.f;
    lm.setIntensity(lm.getInstance(sun), sunLux + day * a);
    if (ibl) ibl->setIntensity(iblBase * (1 - 0.60f * roofed) * (1 + 1.3f * a));
  }
  return began;
}

void Gfx::roof(float k) {
  if (std::abs(k - roofed) < 0.005f || !ibl) return;
  roofed = k;
  ibl->setIntensity(iblBase * (1 - 0.60f * k));
  if (fallMi && fall > .01f) show(fallE, k < 0.05f && !dry);
}
void Gfx::makeFall() {
  std::mt19937 r(5);
  std::uniform_real_distribution<float> u(0, 1);
  std::vector<float3> pos, nor;
  std::vector<float2> uv;
  std::vector<uint32_t> col, idx;
  for (uint32_t i = 0; i < 9000; i++) {
    float3 p(u(r) * 36, u(r) * 16, u(r) * 36);
    uint32_t c = (uint32_t)r();
    for (auto q : {float2(-1, -1), float2(1, -1), float2(1, 1), float2(-1, 1)}) pos.push_back(p), nor.push_back({0, 1, 0}), uv.push_back(q), col.push_back(c);
    for (uint32_t k : {0, 1, 2, 0, 2, 3}) idx.push_back(i * 4 + k);
  }
  fallGeo = geometry(pos, nor, uv, col, idx);
  fallMi = instance("fall");
  fallE = EntityManager::get().create();
  RenderableManager::Builder(1).geometry(0, RenderableManager::PrimitiveType::TRIANGLES, fallGeo.vb, fallGeo.ib).material(0, fallMi).culling(false).castShadows(false).receiveShadows(false).priority(7).fog(false).build(*engine, fallE);
}

Mirror *Gfx::mirror(uint32_t w, uint32_t h, float fov) {
  auto *m = new Mirror;
  m->w = w;
  m->h = h;
  m->color = Texture::Builder().width(w).height(h).levels(1).usage(Texture::Usage::COLOR_ATTACHMENT | Texture::Usage::SAMPLEABLE).format(Texture::InternalFormat::RGBA16F).build(*engine);
  m->depth = Texture::Builder().width(w).height(h).levels(1).usage(Texture::Usage::DEPTH_ATTACHMENT).format(Texture::InternalFormat::DEPTH32F).build(*engine);
  m->rt = RenderTarget::Builder().texture(RenderTarget::AttachmentPoint::COLOR, m->color).texture(RenderTarget::AttachmentPoint::DEPTH, m->depth).build(*engine);
  m->camE = EntityManager::get().create();
  engine->getTransformManager().create(m->camE);
  m->cam = engine->createCamera(m->camE);
  m->cam->setProjection(fov, (double)w / h, 0.15, 260, Camera::Fov::VERTICAL);
  m->view = engine->createView();
  m->view->setScene(scene);
  m->view->setCamera(m->cam);
  m->view->setViewport({0, 0, w, h});
  m->view->setRenderTarget(m->rt);
  m->view->setShadowingEnabled(false);
  m->view->setAntiAliasing(View::AntiAliasing::NONE);
  m->view->setPostProcessingEnabled(false); // stays in the light's own units; the main picture develops it
  return m;
}

void Gfx::backCamera(float x, float y, float w, float h, float3 at, float3 dir, float fov) {
  if (!backView) {
    Entity e = EntityManager::get().create();
    backCam = engine->createCamera(e);
    backView = engine->createView();
    backView->setScene(scene), backView->setCamera(backCam);
    backView->setShadowingEnabled(false), backView->setAntiAliasing(View::AntiAliasing::FXAA);
    backView->setFrontFaceWindingInverted(true);
  }
  backView->setViewport({(int32_t)x, (int32_t)((float)height - y - h), (uint32_t)w, (uint32_t)h});
  backView->setColorGrading(view->getColorGrading() ? const_cast<ColorGrading *>(view->getColorGrading()) : grading);
  backView->setFogOptions(view->getFogOptions());
  backCam->setProjection(fov, (double)w / h, 0.05, 400, Camera::Fov::VERTICAL);
  backCam->setScaling(double2{-1, 1});
  backCam->lookAt(double3(at), double3(at + dir), double3(0, 1, 0));
  backCam->setExposure(cam->getAperture(), cam->getShutterSpeed(), cam->getSensitivity());
}

// ── One frame ──────────────────────────────────────────────────────────────

bool Gfx::frame(double time, float3 eye, const std::vector<Mirror *> &mirrors, const std::string *shot) {
  float t = (float)std::fmod(time, 3600.0);
  for (auto *m : envInstances) {
    const char *n = m->getMaterial()->getName();
    bool own = !strcmp(n, "ground") || !strcmp(n, "opaque") || !strcmp(n, "paint");
    if (!own) m->setParameter("env", float4(wet, snow, t, 0));
  }
  if (fallMi && fall > 0) {
    fallMi->setParameter("env", float4(1, flakes ? 1 : 0, t, 0));
    fallMi->setParameter("centre", float4(eye, 0));
  }
  if (!renderer->beginFrame(swap)) return false;
  for (auto *m : mirrors)
    if (m && m->on) renderer->render(m->view), m->seen = true;
  renderer->render(view);
  if (backOn && backView) renderer->render(backView);
  if (!uiEnts.empty()) renderer->render(uiView);
  struct Shot {
    std::string path;
    uint32_t w, h;
  };
  if (shot) {
    size_t n = (size_t)width * height * 4;
    auto *s = new Shot{*shot, width, height};
    renderer->readPixels(0, 0, width, height, backend::PixelBufferDescriptor(malloc(n), n, backend::PixelBufferDescriptor::PixelDataFormat::RGBA, backend::PixelBufferDescriptor::PixelDataType::UBYTE,
                                                                             [](void *b, size_t, void *u) {
                                                                               auto *q = (Shot *)u;
                                                                               auto *px = (uint8_t *)b;
                                                                               savePixels(q->path, px, q->w, q->h);
                                                                               free(b);
                                                                               delete q;
                                                                             },
                                                                             s));
  }
  renderer->endFrame();
  if (shot) engine->flushAndWait();
  return true;
}

// ── Menu and instruments (Dear ImGui drawn by Filament) ────────────────────

void Gfx::uiInit() {
  ImGuiIO &io = ImGui::GetIO();
  io.BackendFlags |= ImGuiBackendFlags_RendererHasTextures;
}

void Gfx::uiDraw(ImDrawData *d) {
  auto &rm = engine->getRenderableManager();
  for (Entity e : uiEnts) {
    uiScene->remove(e);
    rm.destroy(e);
    EntityManager::get().destroy(e);
  }
  uiEnts.clear();
  if (!d || d->TotalVtxCount == 0) return;
  if (d->Textures)
    for (ImTextureData *t : *d->Textures) {
      if (t->Status == ImTextureStatus_WantCreate || t->Status == ImTextureStatus_WantUpdates) {
        Texture *tx = (Texture *)(intptr_t)t->TexID;
        if (!tx || t->Status == ImTextureStatus_WantCreate) tx = blank((uint32_t)t->Width, (uint32_t)t->Height, false);
        size_t n = (size_t)t->GetSizeInBytes();
        void *c = malloc(n);
        memcpy(c, t->GetPixels(), n);
        tx->setImage(*engine, 0, Texture::PixelBufferDescriptor(c, n, Texture::Format::RGBA, Texture::Type::UBYTE, [](void *b, size_t, void *) { free(b); }));
        t->SetTexID((ImTextureID)(intptr_t)tx);
        t->SetStatus(ImTextureStatus_OK);
      } else if (t->Status == ImTextureStatus_WantDestroy && t->UnusedFrames > 8) {
        if (t->TexID) engine->destroy((Texture *)(intptr_t)t->TexID);
        t->SetTexID(ImTextureID_Invalid);
        t->SetStatus(ImTextureStatus_Destroyed);
      }
    }
  size_t cmds = 0;
  for (int i = 0; i < d->CmdListsCount; i++) {
    const ImDrawList *l = d->CmdLists[i];
    if ((size_t)i >= uiVb.size()) uiVb.push_back(nullptr), uiIb.push_back(nullptr), uiVcap.push_back(0), uiIcap.push_back(0);
    uint32_t nv = (uint32_t)l->VtxBuffer.Size, ni = (uint32_t)l->IdxBuffer.Size;
    if (!nv || !ni) continue;
    if (uiVcap[i] < nv) {
      if (uiVb[i]) engine->destroy(uiVb[i]);
      uiVcap[i] = nv + nv / 2 + 500;
      uiVb[i] = VertexBuffer::Builder().vertexCount(uiVcap[i]).bufferCount(1).attribute(VertexAttribute::POSITION, 0, VertexBuffer::AttributeType::FLOAT2, 0, sizeof(ImDrawVert)).attribute(VertexAttribute::UV0, 0, VertexBuffer::AttributeType::FLOAT2, 8, sizeof(ImDrawVert)).attribute(VertexAttribute::COLOR, 0, VertexBuffer::AttributeType::UBYTE4, 16, sizeof(ImDrawVert)).normalized(VertexAttribute::COLOR).build(*engine);
    }
    if (uiIcap[i] < ni) {
      if (uiIb[i]) engine->destroy(uiIb[i]);
      uiIcap[i] = ni + ni / 2 + 1000;
      uiIb[i] = IndexBuffer::Builder().indexCount(uiIcap[i]).bufferType(sizeof(ImDrawIdx) == 2 ? IndexBuffer::IndexType::USHORT : IndexBuffer::IndexType::UINT).build(*engine);
    }
    auto *v = (ImDrawVert *)malloc(nv * sizeof(ImDrawVert));
    memcpy(v, l->VtxBuffer.Data, nv * sizeof(ImDrawVert));
    for (uint32_t k = 0; k < nv; k++) {
      v[k].pos.x = (v[k].pos.x - d->DisplayPos.x) / d->DisplaySize.x * 2 - 1;
      v[k].pos.y = 1 - (v[k].pos.y - d->DisplayPos.y) / d->DisplaySize.y * 2;
    }
    uiVb[i]->setBufferAt(*engine, 0, {v, nv * sizeof(ImDrawVert), [](void *b, size_t, void *) { free(b); }});
    void *ix = malloc(ni * sizeof(ImDrawIdx));
    memcpy(ix, l->IdxBuffer.Data, ni * sizeof(ImDrawIdx));
    uiIb[i]->setBuffer(*engine, {ix, ni * sizeof(ImDrawIdx), [](void *b, size_t, void *) { free(b); }});
    for (const ImDrawCmd &c : l->CmdBuffer) {
      if (c.UserCallback || !c.ElemCount) continue;
      float s = d->FramebufferScale.x;
      float x0 = std::max(0.f, (c.ClipRect.x - d->DisplayPos.x) * s), y0 = std::max(0.f, (c.ClipRect.y - d->DisplayPos.y) * s);
      float x1 = std::min((float)width, (c.ClipRect.z - d->DisplayPos.x) * s), y1 = std::min((float)height, (c.ClipRect.w - d->DisplayPos.y) * s);
      if (x1 <= x0 || y1 <= y0) continue;
      if (cmds >= uiMi.size()) uiMi.push_back(instance("ui"));
      MaterialInstance *m = uiMi[cmds];
      Texture *tx = (Texture *)(intptr_t)c.GetTexID();
      m->setParameter("albedo", tx ? tx : white, TextureSampler(TextureSampler::MinFilter::LINEAR, TextureSampler::MagFilter::LINEAR));
      m->setScissor((uint32_t)x0, (uint32_t)(height - y1), (uint32_t)(x1 - x0), (uint32_t)(y1 - y0));
      Entity e = EntityManager::get().create();
      RenderableManager::Builder(1).geometry(0, RenderableManager::PrimitiveType::TRIANGLES, uiVb[i], uiIb[i], c.IdxOffset, 0, nv - 1, c.ElemCount).material(0, m).blendOrder(0, (uint16_t)cmds).culling(false).castShadows(false).receiveShadows(false).build(*engine, e);
      uiScene->addEntity(e);
      uiEnts.push_back(e);
      cmds++;
    }
  }
}
