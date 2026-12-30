#include "world.h"
#include <cmath>
#include <cstring>
#include <random>

static bool near3(const float3 &a, float x, float y, float z) { return std::abs(a.x - x) + std::abs(a.y - y) + std::abs(a.z - z) < 0.02f; }

void World::unload() {
  if (!pack) return;
  for (auto &t : tiles) {
    if (t.e) made.push_back(t.e);
    t = {};
  }
  for (Entity e : made) {
    G.scene->remove(e);
    G.engine->destroy(e);
    utils::EntityManager::get().destroy(e);
  }
  for (auto *m : tints) std::erase(G.envInstances, m), G.engine->destroy(m);
  made.clear(), things.clear(), thinned = -1, tints.clear(), lamps.clear(), lampHeads.clear();
  G.unload(pack);
  pack = nullptr;
}
void World::load(const std::string &file) {
  unload();
  pack = G.load(file, [](Pack &p) {
    for (auto &m : p.mats) {
      const Json &j = *m.j;
      float3 c(j["color"][0].f(), j["color"][1].f(), j["color"][2].f());
      float r = j["roughness"].f();
      const std::string &sf = j["surface"].str();
      if (!m.tag.empty()) continue;
      if (sf == "lot" && c.x > 0.6f) m.tag = "ground:gravel"; // between the buildings of a town
      else if (sf == "lot" && near3(c, 0.266f, 0.323f, 0.122f)) m.tag = "ground:verge"; // beside a country road
      else if (sf == "lot") m.tag = "ground:field";
      else if (sf == "grass") m.tag = "ground:lawn";
      else if (sf == "concrete") m.tag = "ground:concrete";
      else if (sf == "paddy") m.tag = "paddy";
      else if (sf == "field" || sf == "bark") m.tag = "outdoor";
      else if (j["vertexColors"].b() && r == 1 && !j.has("map")) m.tag = "ground:hill";
      else if (near3(c, 0.105f, 0.195f, 0.06f) && r == 1 && !j.has("map")) m.tag = "ground:slope"; // the hill over the tunnel
      else if (near3(c, 0.05f, 0.12f, 0.13f) && r < 0.1) m.tag = "water";
      else if (near3(c, 0.27f, 0.25f, 0.21f) && r > 0.94) m.tag = "ground:rock:tint!";
      else if ((near3(c, 0.33f, 0.31f, 0.28f) || near3(c, 0.45f, 0.43f, 0.38f) || near3(c, 0.58f, 0.57f, 0.53f) || near3(c, 0.69f, 0.66f, 0.59f)) && !j.has("map") && !j["transparent"].b()) m.tag = "ground:plaster:tint!";
      else if (j["alphaTest"].num() > 0.39 && !j["transparent"].b()) m.tag = "leaf";
      else m.tag = "outdoor";
    }
  });
  auto &mj = pack->head["meshes"];
  size_t n = pack->meshes.size();
  std::vector<float> triangles; // of each thing made
  std::unordered_map<uint64_t, MaterialInstance *> tinted;
  for (size_t i = 0; i < n; i++) {
    PackMesh &m = pack->meshes[i];
    const Json &j = mj[i];
    if (!j.has("count")) {
      // Real mountains around a Japanese town are wide, not steep.
      bool hill = m.mats.size() == 1 && pack->mats[m.mats[0]].tag == "ground:hill" && m.m[3].x == 0 && m.m[3].z == 0;
      made.push_back(G.mesh(*pack, m, {}, hill ? mat4f::scaling(float3(1, .5f, 1)) * m.m : m.m));
      continue;
    }
    const float *a = pack->floats(j["inst"].i()), *t = pack->floats(j["tint"].i(-1));
    int count = j["count"].i();
    triangles.resize(made.size(), 0);
    for (int k = 0; k < count; k++) {
      mat4f at;
      memcpy(&at, a + k * 16, 64);
      if (at[0].x == 0 && at[0].y == 0 && at[0].z == 0) continue;
      if (t && m.mats.size() == 1) {
        // Trees differ a little in colour; a few shades are enough, and equal ones are drawn together.
        float3 c(t[k * 3], t[k * 3 + 1], t[k * 3 + 2]);
        int q[3];
        for (int b = 0; b < 3; b++) q[b] = (int)std::lround(c[b] * 8);
        uint64_t key = ((uint64_t)m.mats[0] << 32) | (uint64_t)(q[0] << 16 | q[1] << 8 | q[2]);
        auto &mi = tinted[key];
        MatDesc &d = pack->mats[m.mats[0]];
        if (!mi) {
          mi = d.mi;
          if (!d.ground && !(q[0] == 8 && q[1] == 8 && q[2] == 8)) {
            mi = MaterialInstance::duplicate(d.mi);
            mi->setParameter("baseColor", float4(d.color * float3(q[0] / 8.f, q[1] / 8.f, q[2] / 8.f), 1));
            G.envInstances.push_back(mi);
            tints.push_back(mi);
          }
        }
        std::vector<MaterialInstance *> use(pack->mats.size(), nullptr);
        use[m.mats[0]] = mi;
        made.push_back(G.mesh(*pack, m, {}, at, &use));
      } else made.push_back(G.mesh(*pack, m, {}, at));
    }
    triangles.resize(made.size(), pack->geos[m.geo].count / 3.f);
  }
  for (auto &d : pack->mats)
    if (d.tag.find('|') != std::string::npos) {
      float3 c = d.emissive;
      lamps.push_back({&d, d.tag, -1, c * (d.tag.rfind("ped", 0) == 0 ? 1.3f : 1.7f)});
    }
  const Json &l = pack->extra()["lamps"];
  for (size_t i = 0; i < l.size(); i++) lampHeads.push_back({l[i]["x"].f(), l[i]["h"].f(), l[i]["z"].f()});
  for (int i = 0; i < 10 && street.size() < 10; i++) {
    Entity e = utils::EntityManager::get().create();
    LightManager::Builder(LightManager::Type::FOCUSED_SPOT).color(LinearColor{1, 0.86f, 0.62f}).intensity(0).position({0, 8, 0}).direction({0, -1, 0}).spotLightCone(0.5f, 1.25f).falloff(24).castShadows(false).build(*G.engine, e);
    G.scene->addEntity(e);
    street.push_back(e);
  }
  auto &rm = G.engine->getRenderableManager();
  auto &tm = G.engine->getTransformManager();
  triangles.resize(made.size(), 0);
  for (size_t k = 0; k < made.size(); k++)
    if (Entity e = made[k]; auto i = rm.getInstance(e)) {
      Box b = rm.getAxisAlignedBoundingBox(i);
      mat4f m = tm.getWorldTransform(tm.getInstance(e));
      float s = std::max({length(m[0].xyz), length(m[1].xyz), length(m[2].xyz)});
      things.push_back({e, (m * float4(b.center, 1)).xyz, length(b.halfExtent) * s, rm.isShadowCaster(i), true, rm.isShadowCaster(i)});
      if (Thing &t = things.back(); triangles[k] > 200 * t.r * t.r) t.fine = 6;
    }
  logLine("%s: %zu objects", file.c_str(), made.size());
}

void World::setEnv(const Env &e) {
  float night = e.night();
  for (auto &d : pack->mats)
    if (d.hasNight && d.mi && !d.ground) {
      float k = d.night[0] + (d.night[2] - d.night[0]) * night;
      if (std::string(d.mi->getMaterial()->getName()) == "opaque") d.mi->setParameter("emissive", float4(d.emissive * k * 0.7f, 0));
    }
}

/** A square of grass lies on the land as it slopes there. */
mat4f World::slant(float x, float z, float yaw) const {
  if (!land) return yawAt(x, .15f, z, yaw);
  float h = land(x, z), gx = (land(x + 3, z) - land(x - 3, z)) / 6, gz = (land(x, z + 3) - land(x, z - 3)) / 6;
  mat4f m = yawAt(x, h + .15f, z, 0);
  m[0].y = gx, m[2].y = gz;
  return m * mat4f::rotation(yaw, float3(0, 1, 0));
}
void World::growGrass(float3 eye) {
  const float S = 6;
  const int R = 4;
  if (tufts.empty()) {
    grassMi = G.instance("grass");
    G.envInstances.push_back(grassMi);
    tiles.resize((2 * R + 1) * (2 * R + 1));
    std::mt19937 rnd(3);
    std::uniform_real_distribution<float> u(0, 1);
    for (int v = 0; v < 4; v++) {
      std::vector<float3> pos, nor;
      std::vector<float2> uv;
      std::vector<uint32_t> col, idx;
      for (int i = 0; i < 3400; i++) {
        float x = u(rnd) * S - S / 2, z = u(rnd) * S - S / 2, a = u(rnd) * 6.283f, h = 0.05f + 0.09f * u(rnd) * u(rnd) + 0.02f, w = 0.0035f + 0.003f * u(rnd), b = h * (0.2f + 0.6f * u(rnd));
        float3 s(std::cos(a) * w, 0, std::sin(a) * w), f(-std::sin(a) * b, 0, std::cos(a) * b);
        float3 p0(x, 0, z);
        uint32_t at = (uint32_t)pos.size();
        float g = 0.75f + 0.5f * u(rnd), dry = u(rnd) < 0.12f ? 1.f : 0.f;
        auto c8 = [](float q) { return (uint32_t)std::min(255.f, std::max(0.f, q * 255)); };
        float3 c = dry > 0 ? float3(0.36f, 0.32f, 0.14f) : float3(0.10f, 0.20f, 0.035f) * g * 1.25f;
        uint32_t cc = c8(c.x) | c8(c.y) << 8 | c8(c.z) << 16 | 0xff000000u;
        float3 q[5] = {p0 - s, p0 + s, p0 + f * 0.3f - s * 0.8f + float3(0, h * 0.6f, 0), p0 + f * 0.3f + s * 0.8f + float3(0, h * 0.6f, 0), p0 + f + float3(0, h, 0)};
        float t[5] = {0, 0, 0.6f, 0.6f, 1};
        float3 nn = normalize(cross(q[1] - q[0], q[2] - q[0]));
        if (nn.y < 0) nn = -nn;
        for (int k = 0; k < 5; k++) pos.push_back(q[k]), nor.push_back(nn), uv.push_back({0, t[k]}), col.push_back(cc);
        for (uint32_t k : {0, 1, 2, 2, 1, 3, 2, 3, 4}) idx.push_back(at + k);
      }
      tufts.push_back(G.geometry(pos, nor, uv, col, idx));
    }
  }
  int cx = (int)std::floor(eye.x / S), cz = (int)std::floor(eye.z / S), W = 2 * R + 1;
  for (int dz = -R; dz <= R; dz++)
    for (int dx = -R; dx <= R; dx++) {
      int ix = cx + dx, iz = cz + dz;
      Tile &t = tiles[(size_t)(((iz % W) + W) % W * W + ((ix % W) + W) % W)];
      if (t.ix == ix && t.iz == iz) continue;
      t.ix = ix;
      t.iz = iz;
      if (t.e) {
        G.scene->remove(t.e);
        G.engine->destroy(t.e);
        utils::EntityManager::get().destroy(t.e);
        t.e = {};
      }
      float x = (ix + 0.5f) * S, z = (iz + 0.5f) * S;
      bool ok = lawn != nullptr;
      for (float a : {-0.5f, 0.f, 0.5f})
        for (float b : {-0.5f, 0.f, 0.5f}) ok = ok && lawn(x + a * S, z + b * S);
      if (!ok) continue;
      Geo &g = tufts[(size_t)((ix * 7 + iz * 13) & 3)];
      t.e = utils::EntityManager::get().create();
      RenderableManager::Builder(1).geometry(0, RenderableManager::PrimitiveType::TRIANGLES, g.vb, g.ib).material(0, grassMi).boundingBox(g.box).castShadows(false).receiveShadows(true).build(*G.engine, t.e);
      G.engine->getTransformManager().create(t.e, {}, slant(x, z, (float)((ix * 3 + iz) & 3) * 1.5708f));
      G.scene->addEntity(t.e);
    }
}

/** Leaves out what would be a dot or two on the screen, and its shadow. How small that is depends on the picture quality. */
void World::thin(float3 eye) {
  if (things.empty()) return;
  static constexpr struct { float seen, reach, shade; } LEAST[] = {{.0045f, 60, .012f}, {.0022f, 130, .0065f}, {.0008f, 170, .002f}};
  auto &least = LEAST[std::clamp(G.quality, 0, 2)];
  auto &rm = G.engine->getRenderableManager();
  size_t n = thinned == G.quality ? things.size() / 12 + 1 : things.size(); // a part each frame
  for (size_t k = 0; k < n; k++) {
    Thing &t = things[next = (next + 1) % things.size()];
    float d = length(t.at - eye);
    // What is drawn stays until it is clearly too far, or it would blink at the limit.
    float a = t.shown ? d * .92f : d, b = t.shade ? d * .92f : d;
    bool shown = t.r > a * least.seen * t.fine, shade = t.cast && b - t.r < least.reach && t.r > b * least.shade * (t.fine > 1 ? 10 : 1);
    if (shown != t.shown) rm.setLayerMask(rm.getInstance(t.e), 0xff, shown ? 1 : 0), t.shown = shown;
    if (shade != t.shade) rm.setCastShadows(rm.getInstance(t.e), shade), t.shade = shade;
  }
  thinned = G.quality;
}
void World::update(double simTime, float3 eye, const std::function<bool(const std::string &)> &lit) {
  for (auto &l : lamps) {
    int s = lit(l.key) ? 1 : 0;
    if (s == l.state) continue;
    l.state = s;
    l.m->mi->setParameter("emissive", float4(s ? l.on : l.on * 0.006f, 0));
  }
  thin(eye);
  if (lawn && G.quality > 0 && G.snow < 0.3f) growGrass(eye);
  // Street lamps shine for real where you are.
  auto &lm = G.engine->getLightManager();
  float night = G.env.night() * std::min(1.6f, 2 * G.env.lamps);
  std::vector<std::pair<float, float3>> d;
  if (night > 0)
    for (auto &h : lampHeads) if (float far = length(h - eye); far < 120) d.push_back({far, h});
  std::partial_sort(d.begin(), d.begin() + (long)std::min(street.size(), d.size()), d.end(), [](auto &a, auto &b) { return a.first < b.first; });
  for (size_t i = 0; i < street.size(); i++) {
    auto li = lm.getInstance(street[i]);
    if (i < d.size()) {
      lm.setPosition(li, d[i].second);
      lm.setIntensity(li, 90000 * night);
    } else lm.setIntensity(li, 0);
  }
}
