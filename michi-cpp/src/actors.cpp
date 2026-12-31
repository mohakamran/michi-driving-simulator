#include "actors.h"
#include <cstring>

Cast cast;
static constexpr int NB = 23;
static const Box PERSON_BOX{float3(0, 0.9f, 0), float3(1.4f, 1.6f, 1.4f)};
static float3 srgb(uint32_t c) {
  auto f = [](uint32_t v) { return std::pow((float)v / 255.f, 2.2f); };
  return {f(c >> 16 & 255), f(c >> 8 & 255), f(c & 255)};
}
static float3 v3(const Json &j) { return {j[0].f(), j[1].f(), j[2].f()}; }

void Cast::load() {
  if (pack) return;
  pack = G.load("people.pk");
  const Json &nj = pack->head["nodes"];
  for (auto &m : pack->meshes) props[nj[(size_t)m.node]["name"].str()].push_back(&m);
  for (auto &p : pack->extra()["people"].a) {
    Person q;
    q.id = p["id"].str(), q.height = p["height"].f(), q.meshes = props[q.id];
    for (auto &c : p["clips"].o) q.clips[c.first] = {pack->floats(c.second["bones"].i(-1)), pack->floats(c.second["marks"].i(-1)), c.second["n"].i(1), c.second["dur"].f(1), c.second["stride"].f(1)};
    people[q.id] = q;
  }
}

void Body::make(const std::string &person, float3 tint, Entity parent) {
  destroy();
  auto it = cast.people.find(person);
  root = G.node(parent, mat4f());
  if (it == cast.people.end()) { logLine("no person %s", person.c_str()); return; }
  for (auto *m : it->second.meshes) {
    std::vector<MaterialInstance *> use(cast.pack->mats.size(), nullptr);
    for (int k : m->mats) {
      auto *mi = MaterialInstance::duplicate(cast.pack->mats[(size_t)k].mi);
      mi->setParameter("baseColor", float4(cast.pack->mats[(size_t)k].color * tint, 1));
      use[(size_t)k] = mi;
      own.push_back(mi);
    }
    skin.push_back(G.mesh(*cast.pack, *m, root, mat4f(), &use, NB, &PERSON_BOX));
  }
  shown = true;
}
void Body::rows(const float *a, const float *b, float t) {
  mat4f m[NB];
  float r[12];
  for (int i = 0; i < NB; i++) {
    for (int k = 0; k < 12; k++) r[k] = a[i * 12 + k] + (b[i * 12 + k] - a[i * 12 + k]) * t;
    m[i] = rowsToMat(r);
  }
  auto &rm = G.engine->getRenderableManager();
  for (Entity e : skin)
    if (auto i = rm.getInstance(e)) rm.setBones(i, m, NB, 0);
}
void Body::show(bool on) {
  if (on == shown) return;
  shown = on;
  for (Entity e : skin) G.show(e, on);
}
static void drop(Entity &e) {
  if (!e) return;
  G.scene->remove(e);
  G.engine->destroy(e);
  utils::EntityManager::get().destroy(e);
  e = {};
}
void Body::destroy() {
  for (auto &e : skin) drop(e);
  skin.clear();
  drop(root);
  for (auto *m : own) G.engine->destroy(m);
  own.clear();
}

void Seated::make(Pack &p, const Json &j, Entity parent, bool withHelmet) {
  destroy();
  bones = p.floats(j["bones"].i(-1));
  hel = p.floats(j["helmets"].i(-1));
  frames = j["frames"].i(1);
  body.make(j["person"].str(), v3(j["tint"]), parent);
  last = -1e9f;
  if (withHelmet && hel && !j["helmet"].str().empty())
    for (const char *part : {"shell", "dark"})
      for (auto *m : cast.prop("helmet_" + j["helmet"].str() + "_" + part)) {
        std::vector<MaterialInstance *> use(cast.pack->mats.size(), nullptr);
        if (part[0] == 's') {
          auto *mi = MaterialInstance::duplicate(cast.pack->mats[(size_t)m->mats[0]].mi);
          mi->setParameter("baseColor", float4(v3(j["helmetColor"]), 1));
          use[(size_t)m->mats[0]] = mi;
          own.push_back(mi);
        }
        helmet.push_back(G.mesh(*cast.pack, *m, body.root, m->m, &use));
      }
}
void Seated::set(float f, bool wrap) {
  if (!bones || std::abs(f - last) < 0.002f) return;
  last = f;
  int a, b;
  float t = f - std::floor(f);
  a = (int)std::floor(f), b = a + 1;
  if (wrap) a %= wrap ? 16 : 1, b %= 16;
  else a = std::max(0, std::min(frames - 1, a)), b = std::max(0, std::min(frames - 1, b));
  body.rows(bones + a * NB * 12, bones + b * NB * 12, t);
  if (hel) {
    mat4f m;
    memcpy(&m, hel + a * 16, 64);
    for (Entity e : helmet) G.setPose(e, m);
  }
}
void Seated::show(bool on) {
  if (on != body.shown)
    for (Entity e : helmet) G.show(e, on && worn);
  body.show(on);
}
void Seated::wear(bool on) {
  if (on == worn) return;
  worn = on;
  if (body.shown) for (Entity e : helmet) G.show(e, on);
}
void Seated::destroy() {
  for (auto &e : helmet) drop(e);
  helmet.clear();
  body.destroy();
  for (auto *m : own) G.engine->destroy(m);
  own.clear();
}
void Prop::make(const std::string &name, const float3 *color, Entity parent) {
  destroy();
  root = G.node(parent, mat4f());
  for (auto *m : cast.prop(name)) {
    std::vector<MaterialInstance *> use(cast.pack->mats.size(), nullptr);
    if (color) {
      mi = MaterialInstance::duplicate(cast.pack->mats[(size_t)m->mats[0]].mi);
      mi->setParameter("baseColor", float4(*color, 1));
      use[(size_t)m->mats[0]] = mi;
    }
    parts.push_back(G.mesh(*cast.pack, *m, root, m->m, &use));
  }
  shown = true;
}
void Prop::set(const mat4f &m, bool on) {
  if (!root) return;
  if (on != shown)
    for (Entity e : parts) G.show(e, on);
  shown = on;
  if (on) G.setPose(root, m);
}
void Prop::destroy() {
  for (auto &e : parts) drop(e);
  parts.clear();
  drop(root);
  if (mi) G.engine->destroy(mi), mi = nullptr;
}

// ── Your own vehicle ───────────────────────────────────────────────────────

enum { G_ALWAYS, G_OUT, G_IN };
std::vector<int> MyVehicle::byTag(const char *t) const {
  std::vector<int> o;
  for (size_t i = 0; i < pack->mats.size(); i++)
    if (pack->mats[i].tag == t) o.push_back((int)i);
  return o;
}
void MyVehicle::setPaint(float3 c) {
  for (int i : byTag("paint")) pack->mats[(size_t)i].mi->setParameter("baseColor", float4(c, 1));
}
void MyVehicle::load(const std::string &vid, float3 paint, bool lhd, bool lesson) {
  if (pack) unload();
  cast.load();
  id = vid;
  pack = G.load("veh_" + vid + ".pk");
  const Json &x = pack->extra(), &nj = pack->head["nodes"];
  bike = x["bike"].b();
  flip = lhd && !bike;
  root = G.node({}, mat4f());
  bool hasShell = false;
  for (auto &n : nj.a) hasShell |= n["name"].str() == "shell";
  for (size_t i = 0; i < nj.size(); i++) {
    const Json &n = nj[i];
    int par = n["parent"].i(-1);
    quatf q(n["q"][3].f(), n["q"][0].f(), n["q"][1].f(), n["q"][2].f());
    mat4f m = trs(v3(n["p"]), q, v3(n["s"]));
    const std::string &nm = n["name"].str();
    if (nm == "interior" && flip) m = mat4f::scaling(float3(-1, 1, 1)) * m;
    local.push_back(m);
    rest.push_back(par >= 0 ? rest[(size_t)par] * m : m);
    nodes.push_back(G.node(par >= 0 ? nodes[(size_t)par] : root, m));
    if (nm == "body") body = nodes.back();
    if (nm.rfind("wheelF", 0) == 0) wheelF.push_back((int)i);
    if (nm.rfind("wheelR", 0) == 0) wheelR.push_back((int)i);
    if (nm.rfind("pivot", 0) == 0) pivots.push_back((int)i);
    if (nm == "steering") steering = (int)i;
    if (nm == "crank") crank = (int)i;
    if (nm == "interior") interior = (int)i;
  }
  auto group = [&](int n) {
    for (; n >= 0; n = nj[(size_t)n]["parent"].i(-1)) {
      const std::string &nm = nj[(size_t)n]["name"].str();
      if (nm == "shell") return (int)G_OUT;
      if (nm == "proc") return hasShell ? (int)G_IN : (int)G_ALWAYS;
      if (nm == "interior" || nm == "riderView" || nm == "riderFixed") return (int)G_IN;
    }
    return (int)G_ALWAYS;
  };
  if (bike) axisP = v3(x["axis"]["p"]), axisD = normalize(v3(x["axis"]["d"]));
  bool real = false; // a realistic two-wheeler brings its own wheels
  for (auto &m : pack->meshes) real |= bike && pack->geos[(size_t)m.geo].skinned;
  for (auto &m : pack->meshes) {
    bool sk = pack->geos[(size_t)m.geo].skinned;
    if (real && m.node >= 0 && nj[(size_t)m.node]["name"].str().rfind("wheel", 0) == 0) continue;
    Entity e = G.mesh(*pack, m, m.node >= 0 ? nodes[(size_t)m.node] : body, m.m, nullptr, sk ? 2 : 0);
    parts.push_back({e, group(m.node), m.cast});
    if (sk) bars.push_back({e, (m.node >= 0 ? rest[(size_t)m.node] : mat4f()) * m.m});
  }
  eye = v3(x["eye"]);
  if (flip) eye.x = -eye.x;
  for (auto &m : x["mirrors"].a) mirrorAt.push_back(v3(m));
  if (x.has("profile")) roof = x["profile"]["roof"].f(1.5f), zc = x["profile"]["zc"].f(), length = x["profile"]["length"].f(4), width = x["profile"]["width"].f(1.7f);
  setPaint(paint);
  own.make(*pack, x["own"], body);
  if (id == "cruiser-1300") G.setPose(own.body.root, mat4f::translation(float3(0, .035f, .075f))); // hands right on the grips
  driver.make(*pack, bike ? x["rider"] : x["outside"], body);
  gripDip = 0;
  if (bike) { // where are the hands? the foremost part of the arms
    const Json &gj = cast.pack->head["geos"][(size_t)cast.people["Driver"].meshes[0]->geo];
    const char *blob = cast.pack->blob;
    auto *pos = (const float *)(blob + gj["pos"].i());
    auto *ji = (const uint8_t *)(blob + gj["ji"].i());
    int n = gj["n"].i(), wide = (gj["jw"].i() - gj["ji"].i()) / n; // bytes of joint numbers per vertex
    std::vector<float3> v;
    const float *m = own.bones + 10 * NB * 12;
    for (int i = 0; i < n; i++) {
      int j = wide >= 16 ? (int)((const float *)(ji + i * wide))[0] : wide >= 8 ? ((const uint16_t *)(ji + i * wide))[0] : ji[i * wide];
      if (j < 0 || j >= NB) continue;
      const float *r = m + j * 12, *q = pos + i * 3;
      v.push_back({r[0] * q[0] + r[1] * q[1] + r[2] * q[2] + r[3], r[4] * q[0] + r[5] * q[1] + r[6] * q[2] + r[7], r[8] * q[0] + r[9] * q[1] + r[10] * q[2] + r[11]});
    }
    std::erase_if(v, [&](float3 p) { return p.y < eye.y - 0.85f || std::abs(p.x) < 0.12f; });
    std::sort(v.begin(), v.end(), [](float3 a, float3 b) { return a.z > b.z; });
    float3 c(0);
    size_t k = std::min<size_t>(v.size(), 160);
    for (size_t i = 0; i < k; i++) c += float3(std::abs(v[i].x), v[i].y, v[i].z) / (float)k;
    if (k) gripDip = std::atan2(eye.y - c.y, c.z - eye.z);
    logLine("%s hands at %.2f %.2f %.2f, %.0f° below", vid.c_str(), c.x, c.y, c.z, gripDip * 57.3f);
  }
  hasTeacher = lesson && !bike;
  if (hasTeacher) teacher.make(*pack, x["teacher"], body), teacherOut.make(*pack, x["teacherOutside"], body);
  if (flip)
    for (Seated *s : {&own, &driver, &teacher, &teacherOut})
      if (s->body.root) G.setPose(s->body.root, mat4f::scaling(float3(-1, 1, 1)));

  // Live pictures: instruments, screen, mirrors
  auto live = [&](const char *t, int w, int h) -> Texture * {
    auto list = byTag(t);
    if (list.empty()) return nullptr;
    Texture *tx = G.blank((uint32_t)w, (uint32_t)h, true, 1);
    TextureSampler s(TextureSampler::MinFilter::LINEAR, TextureSampler::MagFilter::LINEAR);
    for (int i : list) {
      auto *mi = pack->mats[(size_t)i].mi;
      const char *mn = mi->getMaterial()->getName();
      mi->setParameter("baseMap", tx, s);
      mi->setParameter("baseColor", float4(1));
      if (strcmp(mn, "unlit")) mi->setParameter("emissiveMap", tx, s), mi->setParameter("emissive", float4(0.9f, 0.9f, 0.9f, 0)), mi->setParameter("flags", float4(0, 0, 1, 0));
      mi->setParameter("uvA", float4(1, 0, 0, 0));
      mi->setParameter("uvB", float4(0, 1, 0, 0));
    }
    return tx;
  };
  if (!bike) {
    cw = x["cluster"][0].i(640), ch = x["cluster"][1].i(240), sw = x["screen"][0].i(384), sh = x["screen"][1].i(224);
    cluster = live("cluster", cw, ch), screen = live("screen", sw, sh);
  } else cw = 256, ch = 256, gauge = live("gauge", cw, ch);
  const char *names[3] = {"mirror0", "mirror1", "mirror2"};
  mirrors.assign(3, nullptr);
  for (int k = 0; k < 3; k++) {
    auto list = byTag(names[k]);
    if (list.empty()) continue;
    mirrors[(size_t)k] = G.mirror(k ? 384 : 512, k ? 288 : 160, k ? (bike ? 26 : 22) : 14);
    TextureSampler s(TextureSampler::MinFilter::LINEAR, TextureSampler::MagFilter::LINEAR);
    for (int i : list) {
      auto *mi = pack->mats[(size_t)i].mi;
      mi->setParameter("baseMap", mirrors[(size_t)k]->color, s);
      mi->setParameter("baseColor", float4(0.86f, 0.89f, 0.92f, 1));
      // Left-hand drive turns the cabin round: turn the picture back.
      bool turned = false;
      if (flip)
        for (auto &m : pack->meshes)
          if (std::find(m.mats.begin(), m.mats.end(), i) != m.mats.end())
            for (int n = m.node; n >= 0; n = nj[(size_t)n]["parent"].i(-1)) turned |= n == interior;
      bool gl = G.engine->getBackend() == Engine::Backend::OPENGL; // there a drawn picture starts at the bottom
      mi->setParameter("uvA", turned ? float4(-1, 0, 1, 0) : float4(1, 0, 0, 0));
      mi->setParameter("uvB", gl ? float4(0, -1, 1, 0) : float4(0, 1, 0, 0));
    }
  }
  for (int i = 0; i < 2; i++) {
    lampE[i] = utils::EntityManager::get().create();
    LightManager::Builder(LightManager::Type::FOCUSED_SPOT).color(LinearColor{1, 0.95f, 0.86f}).intensity(0).position({0, 1, 0}).direction({0, 0, 1}).spotLightCone(0.12f, 0.62f).falloff(70).castShadows(false).build(*G.engine, lampE[i]);
    G.scene->addEntity(lampE[i]);
  }
  if (!bike) { // daylight bounced round the cabin
    glow = utils::EntityManager::get().create();
    LightManager::Builder(LightManager::Type::POINT).color(LinearColor{1, 0.94f, 0.86f}).intensity(0).falloff(1.7f).build(*G.engine, glow);
    G.scene->addEntity(glow);
  }
  inside = lights = -1;
}
void MyVehicle::unload() {
  for (Seated *s : {&own, &driver, &teacher, &teacherOut}) s->destroy();
  for (auto &p : parts) drop(p.e);
  for (size_t i = nodes.size(); i-- > 0;) drop(nodes[i]);
  drop(root);
  drop(lampE[0]), drop(lampE[1]), drop(glow);
  for (auto *m : mirrors)
    if (m) {
      G.engine->destroy(m->view);
      G.engine->destroyCameraComponent(m->camE);
      G.engine->destroy(m->rt);
    }
  for (auto &m : pack->mats) {
    std::erase(G.envInstances, m.mi);
    G.engine->destroy(m.mi);
  }
  for (auto *m : mirrors)
    if (m) G.engine->destroy(m->color), G.engine->destroy(m->depth), delete m;
  for (auto &g : pack->geos)
    if (g.vb) G.engine->destroy(g.vb), G.engine->destroy(g.ib);
  for (Texture *t : {cluster, screen, gauge})
    if (t) G.engine->destroy(t);
  cluster = screen = gauge = nullptr;
  std::erase(G.packs, pack);
  delete pack;
  pack = nullptr;
  parts.clear(), nodes.clear(), local.clear(), rest.clear(), wheelF.clear(), wheelR.clear(), pivots.clear(), bars.clear(), mirrors.clear(), mirrorAt.clear();
  steering = crank = interior = -1;
  hasTeacher = false;
}
void MyVehicle::update(const Frame &f) {
  mat4f stand = yawAt(f.at.x, f.at.y, f.at.z, f.yaw) * mat4f::rotation(-f.slope, float3(1, 0, 0));
  G.setPose(root, stand);
  mat4f b = mat4f::rotation(f.roll, float3(0, 0, 1));
  b = mat4f::rotation(-f.pitch, float3(1, 0, 0)) * b;
  G.setPose(body, b);
  bodyM = stand * b;
  auto turn = [&](int n, float a, float3 ax) { G.setPose(nodes[(size_t)n], local[(size_t)n] * mat4f::rotation(a, ax)); };
  for (int n : wheelF) turn(n, std::fmod(f.spinF, 6.2831853f), {1, 0, 0});
  for (int n : wheelR) turn(n, std::fmod(f.spinR, 6.2831853f), {1, 0, 0});
  for (int n : pivots) {
    if (bike) G.setPose(nodes[(size_t)n], local[(size_t)n] * mat4f::rotation(f.steer, float3(0, 1, 0)));
    else turn(n, f.steer, {0, 1, 0});
  }
  if (steering >= 0) turn(steering, (flip ? -1 : 1) * f.wheel * 1.55f, {0, 0, 1});
  if (crank >= 0) turn(crank, f.crank, {1, 0, 0});
  auto &rm = G.engine->getRenderableManager();
  if (!bars.empty()) {
    mat4f r = mat4f::translation(axisP) * mat4f::rotation(f.steer, axisD) * mat4f::translation(-axisP);
    for (auto &k : bars) {
      mat4f m[2] = {mat4f(), inverse(k.m) * r * k.m};
      if (auto i = rm.getInstance(k.e)) rm.setBones(i, m, 2, 0);
    }
  }
  int in = f.inside ? 1 : 0;
  if (in != inside) {
    inside = in;
    for (auto &p : parts) {
      bool vis = p.group == G_ALWAYS || (p.group == G_IN) == (bool)in;
      G.show(p.e, vis);
      if (vis)
        if (auto i = rm.getInstance(p.e)) rm.setCastShadows(i, p.cast && !in);
    }
    for (int i : byTag("glass")) {
      auto &d = pack->mats[(size_t)i];
      float o = in ? 0.05f : 0.5f;
      if (!strcmp(d.mi->getMaterial()->getName(), "glass")) d.mi->setParameter("baseColor", float4(d.color * o, o));
    }
  }
  // Who sits there
  if (bike) driver.wear(f.helmet);
  own.show(f.inside && f.own && !f.onFoot);
  driver.show(!(f.inside && f.own) && !f.onFoot);
  if (own.body.shown) own.set((std::max(-1.f, std::min(1.f, bike ? f.steer / 0.6f : (flip ? -1 : 1) * f.wheel)) + 1) * 10);
  if (driver.body.shown) {
    if (driver.frames > 2) driver.set(f.speed > 0.4f ? std::fmod(std::fmod(f.crank / 6.2831853f, 1.f) + 1.f, 1.f) * 16 : 16, f.speed > 0.4f);
    else driver.set(driver.frames > 1 && f.speed < 0.4f ? 1 : 0);
  }
  if (hasTeacher) {
    teacher.show(f.inside && !f.passenger), teacherOut.show(!f.inside);
    double t = std::fmod(f.t, 11);
    float look = std::abs(f.wheel) > 0.1f ? f.wheel * 0.6f : t > 9 ? -0.6f : t > 5 && t < 6 ? 0.5f : 0;
    static float now = 0;
    now += (look * (flip ? -1 : 1) - now) * 0.06f;
    float k = (std::max(-0.7f, std::min(0.7f, now)) + 0.7f) / 0.35f;
    teacher.set(k), teacherOut.set(k);
  }
  // Lamps
  int st = (f.lights) | (f.brake ? 4 : 0) | (f.reverse ? 8 : 0) | (f.indicator == 1 && f.blink ? 16 : 0) | (f.indicator == 2 && f.blink ? 32 : 0);
  if (st != lights) {
    lights = st;
    auto lit = [&](const char *t, float k) {
      for (int i : byTag(t)) {
        auto &d = pack->mats[(size_t)i];
        float3 c = d.emissive;
        if (c.x + c.y + c.z < 0.01f) c = !strcmp(t, "tail") ? float3(1, 0.03f, 0.02f) : !strncmp(t, "blink", 5) ? float3(1, 0.42f, 0.03f) : float3(1, 0.96f, 0.88f);
        if (strcmp(d.mi->getMaterial()->getName(), "unlit")) d.mi->setParameter("emissive", float4(c * k, 0));
      }
    };
    lit("tail", f.brake ? 4.5f : f.lights ? 1.0f : 0.02f);
    lit("reverse", f.reverse ? 3 : 0);
    lit("blinkL", st & 16 ? 6 : 0), lit("blinkR", st & 32 ? 6 : 0);
    lit("head", f.lights ? (f.lights == 2 ? 9 : 6) : 0.03f);
  }
  auto &lm = G.engine->getLightManager();
  if (glow) {
    auto li = lm.getInstance(glow);
    lm.setPosition(li, xform(bodyM, float3(0, eye.y + 0.12f, eye.z + 0.15f)));
    lm.setIntensity(li, !f.inside ? 0 : G.env.daylight() ? (G.env.weather == Weather::Clear ? 60000.f : 16000.f) : G.env.time == TimeOfDay::Night ? 1.2f : 1500.f);
  }
  float night = G.env.night(), k = f.lights ? (bike && id.find("bicycle") != std::string::npos ? 0.3f : 1.f) : 0;
  for (int i = 0; i < 2; i++) {
    auto li = lm.getInstance(lampE[i]);
    float s = bike ? 0 : (i ? -1 : 1) * width * 0.36f;
    lm.setPosition(li, xform(bodyM, {s, bike ? 0.95f : 0.68f, zc + length / 2 + 0.05f}));
    float3 d = (bodyM * float4(0, f.lights == 2 ? -0.012f : -0.075f, 1, 0)).xyz;
    lm.setDirection(li, normalize(d));
    lm.setFalloff(li, f.lights == 2 ? 130 : 65);
    lm.setIntensity(li, k * (f.lights == 2 ? 52000 : 30000) * (night > 0.9f ? 1.f : 8.f) * (bike && i ? 0 : 1));
  }
}
/** One mirror after another, when a new picture is due; one that has none yet gets it at once. */
void MyVehicle::aimMirrors(bool on, bool due, int tick, float yawTrim, float pitchTrim) {
  int n = 0;
  for (auto *m : mirrors) n += m != nullptr;
  int k = 0;
  for (size_t i = 0; i < mirrors.size(); i++) {
    Mirror *m = mirrors[i];
    if (!m) continue;
    bool turn = tick % std::max(1, n) == k++;
    m->on = on && ((due && turn) || !m->seen);
    if (!m->on) continue;
    float3 p, d;
    if (i == 0) p = float3(0, roof - 0.18f, eye.z + 0.55f), d = float3(0, -0.045f, -1), p.z = zc - length / 2 + 0.4f, p.y = roof - 0.25f;
    else {
      float3 q = mirrorAt.size() >= i ? mirrorAt[i - 1] : float3(i == 1 ? 1 : -1, 1.1f, 0.3f);
      float s = q.x > 0 ? 1.f : -1.f;
      p = q + float3(s * 0.06f, 0, -0.05f);
      d = float3(s * (bike ? 0.10f : 0.14f) + s * yawTrim, -0.05f + pitchTrim, -1);
      if (flip) p.x = -p.x, d.x = -d.x;
    }
    float3 w = xform(bodyM, p), wd = normalize((bodyM * float4(normalize(d), 0)).xyz);
    m->cam->lookAt(double3(w), double3(w + wd), double3(0, 1, 0));
    m->cam->setExposure(G.cam->getAperture(), G.cam->getShutterSpeed(), G.cam->getSensitivity());
  }
}

// ── Other vehicles and people ──────────────────────────────────────────────

void Others::load() {
  cast.load();
  if (ai) return;
  ai = G.load("ai.pk");
  size_t n = ai->mats.size();
  for (auto *v : {&tail[0], &tail[1], &tail[2], &blink[0], &blink[1], &head[0], &head[1], &bar[0], &bar[1]}) v->assign(n, nullptr);
  for (size_t i = 0; i < n; i++) {
    auto &d = ai->mats[i];
    auto make = [&](float3 c, float k) {
      auto *m = MaterialInstance::duplicate(d.mi);
      m->setParameter("emissive", float4(c * k, 0));
      return m;
    };
    if (!strcmp(d.mi->getMaterial()->getName(), "unlit")) continue;
    float3 r(1, 0.03f, 0.02f), a(1, 0.42f, 0.03f), w(1, 0.96f, 0.88f);
    if (d.tag == "tail") tail[0][i] = make(r, 0.02f), tail[1][i] = make(r, 1), tail[2][i] = make(r, 4.5f);
    if (d.tag == "blinkL" || d.tag == "blinkR") blink[0][i] = make(a, 0), blink[1][i] = make(a, 6);
    if (d.tag == "bar") bar[0][i] = make(r, 0.03f), bar[1][i] = make(r, 9);
    if (d.tag == "head") head[0][i] = make(w, 0.03f), head[1][i] = make(w, 6);
  }
}
void Others::clear() {
  for (auto &c : cars) {
    c.rider.destroy(), c.teacher.destroy();
    for (auto &e : c.parts) drop(e);
    for (auto &e : c.turning) if (e) drop(e);
    drop(c.root);
    if (c.paint) G.engine->destroy(c.paint);
  }
  cars.clear();
  for (auto &w : walkers) {
    w.body.destroy();
    for (Prop *p : {&w.bag, &w.cap, &w.stick, &w.phone, &w.umbrella}) p->destroy();
  }
  walkers.clear();
}
static const uint32_t TINTS[8] = {0xffffff, 0xe2d7c8, 0xc2cede, 0xd9c4c4, 0xc4d2c0, 0xa9adb5, 0xf1e6cf, 0xb8c4d8};
static const uint32_t BAGS[4] = {0xb01c22, 0x1c1c1e, 0x6b2a4a, 0x24406b};
static const uint32_t UMBRELLAS[7] = {0x1f2a44, 0xe9e9e9, 0x7a1e2b, 0x2f5d3a, 0x3b3b3b, 0xc8d7e6, 0xe9e1f2};

void Others::begin(const sim::Drive &d) {
  load();
  clear();
  const Json &types = ai->extra()["types"], &nj = ai->head["nodes"];
  int signNode = -1;
  for (size_t i = 0; i < nj.size(); i++)
    if (nj[i]["name"].str() == "sign") signNode = (int)i;
  for (auto &a : d.traffic.agents) {
    std::vector<int> fit;
    for (size_t i = 0; i < types.size(); i++)
      if (types[i]["style"].str() == a.style) fit.push_back((int)i);
    if (fit.empty()) fit.push_back(7);
    Car c;
    c.type = fit[(size_t)a.id % fit.size()];
    const Json &t = types[(size_t)c.type];
    std::string node = t["style"].str() + "|" + t["real"].str();
    c.root = G.node({}, mat4f());
    float top = 0;
    for (auto &m : ai->meshes) {
      const std::string &nm = nj[(size_t)m.node]["name"].str();
      int axle = nm == node + "#frontL" ? 0 : nm == node + "#frontR" ? 1 : nm == node + "#rear" ? 2 : -1;
      if (nm != node && axle < 0) continue;
      Entity under = c.root;
      if (axle >= 0) {
        const Json &q = nj[(size_t)m.node];
        c.axle[axle] = float3(q["p"][0].f(), q["p"][1].f(), q["p"][2].f()), c.radius = q["radius"].f();
        if (!c.turning[axle]) c.turning[axle] = G.node(c.root, mat4f::translation(c.axle[axle]));
        under = c.turning[axle];
      }
      std::vector<MaterialInstance *> use(ai->mats.size(), nullptr);
      const std::string &role = m.j->operator[]("role").str();
      int mat0 = m.mats[0];
      if (role == "paint") {
        if (!c.paint) c.paint = MaterialInstance::duplicate(ai->mats[(size_t)mat0].mi), c.paint->setParameter("baseColor", float4(srgb(a.paint), 1));
        use[(size_t)mat0] = c.paint;
      }
      Entity e = G.mesh(*ai, m, under, m.m, &use);
      int r = role == "tail" ? 1 : role == "blinkL" ? 2 : role == "blinkR" ? 3 : role == "head" ? 4 : role == "bar" ? 5 : 0;
      c.parts.push_back(e), c.role.push_back(r), c.tailM.push_back(mat0);
      const Box &b = ai->geos[(size_t)m.geo].box;
      if (axle < 0) top = std::max(top, xform(m.m, b.center).y + b.halfExtent.y);
    }
    if (a.trainer && signNode >= 0)
      for (auto &m : ai->meshes)
        if (m.node == signNode) c.parts.push_back(G.mesh(*ai, m, c.root, mat4f::translation(float3(0, top, -0.25f)) * m.m)), c.role.push_back(0), c.tailM.push_back(0);
    if (t["riders"].size()) c.rider.make(*ai, t["riders"][(size_t)a.id % t["riders"].size()], c.root), c.rider.set(0);
    if (a.trainer && t["teachers"].size()) c.teacher.make(*ai, t["teachers"][0], c.root), c.teacher.set(0);
    cars.push_back(std::move(c));
  }
  std::unordered_map<int, int> seen;
  for (auto &p : d.people.peds) {
    static const std::vector<std::string> C[4][2] = {{{"Male_Child_01", "Male_Child_01", "Male_Child_02"}, {"Female_Child_01", "Female_Child_01", "Female_Child_02"}},
                                                     {{"Male_Adult_10"}, {"Female_Adult_12", "Female_Adult_03"}},
                                                     {{"Business_Male_02", "Male_Adult_02", "Male_Adult_08"}, {"Female_Adult_05", "Business_Female_03", "Female_Adult_03"}},
                                                     {{"Male_Adult_03", "Business_Male_07"}, {"Business_Female_02", "Female_Adult_14"}}};
    auto &list = C[(int)p.kind][p.female];
    int &k = seen[(int)p.kind * 2 + p.female];
    Walker w;
    w.who = &cast.people[list[(size_t)(k++) % list.size()]];
    w.scale = (float)p.height / w.who->height;
    w.body.make(w.who->id, srgb(TINTS[(size_t)(p.id * 3 + p.look) % 8]));
    w.phase = (float)(p.look % 100) / 100;
    w.child = p.kind == sim::PedKind::Child;
    w.cane = p.kind == sim::PedKind::Elderly && p.look % 3 == 0;
    float3 c = srgb(BAGS[p.id % 4]), u = srgb(UMBRELLAS[p.id % 7]);
    if (w.child) w.bag.make("bag", &c), w.cap.make("cap", nullptr);
    if (w.cane) w.stick.make("cane", nullptr);
    if (p.distracted) w.phone.make("phone", nullptr);
    if (p.id % 4) w.umbrella.make("umbrella", &u);
    walkers.push_back(std::move(w));
  }
}

/** Mix two clips and give the bones and the marks (hand, head, back) of the result. */
struct Mixed {
  float bones[NB * 12];
  float marks[27];
  void clip(const Cast::Clip &c, float u, float k, bool first) {
    float f = (u - std::floor(u)) * c.n, t = f - std::floor(f);
    int a = (int)f % c.n, b = (a + 1) % c.n;
    auto mix = [&](float *out, const float *src, int n) {
      for (int i = 0; i < n; i++) {
        float v = src[a * n + i] * (1 - t) + src[b * n + i] * t;
        out[i] = first ? v * k : out[i] + v * k;
      }
    };
    mix(bones, c.bones, NB * 12);
    if (c.marks) mix(marks, c.marks, 9);
  }
};

void Others::update(const sim::Drive &d, float alpha, float dt, float3 eye, bool rain, float night) {
  clock += dt;
  auto &rm = G.engine->getRenderableManager();
  float far = G.quality == 0 ? 130.f : G.quality == 1 ? 200.f : 300.f;
  bool blinkOn = (int)std::floor(d.time * 2.5) % 2 == 0;
  for (size_t i = 0; i < cars.size(); i++) {
    Car &c = cars[i];
    const sim::Agent &a = d.traffic.agents[i];
    float x = (float)(a.prev.x + (a.pose.x - a.prev.x) * alpha), z = (float)(a.prev.z + (a.pose.z - a.prev.z) * alpha);
    float yaw = (float)(a.prev.yaw + sim::wrap(a.pose.yaw - a.prev.yaw) * alpha);
    float ds = std::hypot(x - eye.x, z - eye.z);
    bool show = ds < far, near = ds < far * 0.45f;
    if (show != c.shown) {
      c.shown = show;
      for (Entity e : c.parts) G.show(e, show);
    }
    c.rider.show(show && (a.two || near));
    if (c.teacher.bones) c.teacher.show(show && near);
    if (!show) continue;
    mat4f m = yawAt(x, (float)(a.prevY + (a.y - a.prevY) * alpha), z, yaw) * mat4f::rotation(-(float)a.slope, float3(1, 0, 0));
    if (a.two) m = m * mat4f::rotation(-(float)a.lean, float3(0, 0, 1));
    G.setPose(c.root, m);
    if (near && c.radius > 0)
      for (int k = 0; k < 3; k++)
        if (c.turning[k]) G.setPose(c.turning[k], mat4f::translation(c.axle[k]) * mat4f::rotation(k < 2 ? (float)a.steer : 0.f, float3(0, 1, 0)) * mat4f::rotation((float)std::fmod(a.wheel / c.radius, 6.2831853), float3(1, 0, 0)));
    if (a.style == "bicycle") c.rider.set(a.v > 0.4 ? std::fmod((float)a.wheel / 5.2f, 1.f) * 16 : 16, a.v > 0.4);
    else if (a.two) c.rider.set(a.v > 0.4 ? 0 : 1);
    int st = (a.braking ? 2 : night > 0.2f ? 1 : 0) | ((a.indicator & 1) && blinkOn ? 4 : 0) | ((a.indicator & 2) && blinkOn ? 8 : 0) | (night > 0.2f || G.env.raining() || G.env.weather == Weather::Fog ? 16 : 0) | (a.call && (int)std::floor(d.time * 5) % 2 == 0 ? 32 : 0);
    if (st == c.state) continue;
    c.state = st;
    for (size_t k = 0; k < c.parts.size(); k++) {
      size_t q = (size_t)c.tailM[k];
      MaterialInstance *mi = c.role[k] == 1 ? tail[st & 3][q] : c.role[k] == 2 ? blink[(st >> 2) & 1][q] : c.role[k] == 3 ? blink[(st >> 3) & 1][q] : c.role[k] == 4 ? head[(st >> 4) & 1][q] : c.role[k] == 5 ? bar[(st >> 5) & 1][q] : nullptr;
      if (mi)
        if (auto in = rm.getInstance(c.parts[k])) rm.setMaterialInstanceAt(in, 0, mi);
    }
  }
  float farP = far * 0.62f;
  for (size_t i = 0; i < walkers.size(); i++) {
    Walker &w = walkers[i];
    const sim::Ped &p = d.people.peds[i];
    float x = (float)(p.prev.x + (p.pose.x - p.prev.x) * alpha), z = (float)(p.prev.z + (p.pose.z - p.prev.z) * alpha);
    bool show = std::hypot(x - eye.x, z - eye.z) < farP;
    w.body.show(show);
    if (!show) {
      for (Prop *q : {&w.bag, &w.cap, &w.stick, &w.phone, &w.umbrella}) q->set(mat4f(), false);
      w.placed = false;
      continue;
    }
    using M = sim::PedMode;
    bool moving = !p.blocked && (p.mode == M::Walk || p.mode == M::Cross || p.mode == M::Return);
    float speed = moving ? (float)(p.speed * (p.mode == M::Cross && p.rushing ? p.hurry : 1)) : 0;
    float ease = std::min(1.f, dt * 6);
    w.move += ((moving ? 1.f : 0.f) - w.move) * ease;
    w.run += ((speed > 1.9f ? 1.f : 0.f) - w.run) * ease;
    float want = (float)p.pose.yaw;
    if (!w.placed || p.fall > 0.01) w.yaw = want, w.placed = true;
    else {
      float mt = (p.mode == M::Wait ? 2.f : 3.5f) * dt;
      w.yaw += std::max(-mt, std::min(mt, (float)sim::wrap(want - w.yaw)));
    }
    auto &C = w.who->clips;
    bool umb = rain && w.umbrella.root && p.fall < 0.1;
    bool phone = p.distracted && !moving && !umb && p.fall < 0.1;
    const Cast::Clip &walk = C[umb ? "walkU" : w.child && p.mode == M::Cross && !p.rushing ? "cross" : "walk"], &run = C["run"], &still = C[umb ? "idleU" : phone ? "phone" : p.mode == M::Wait ? "wait" : "idle"];
    float stride = (walk.stride * (1 - w.run) + run.stride * w.run) * w.scale;
    w.phase = std::fmod(w.phase + speed * dt / std::max(0.2f, stride), 1.f);
    float su = (clock + p.id * 3.7f) / still.dur;
    Mixed mx;
    bool first = true;
    if (w.move > 0.01f && w.run < 0.99f) mx.clip(walk, w.phase, w.move * (1 - w.run), first), first = false;
    if (w.move > 0.01f && w.run >= 0.01f) mx.clip(run, w.phase, w.move * w.run, first), first = false;
    if (w.move <= 0.99f || first) {
      float k = first ? 1 : 1 - w.move;
      mx.clip(still, su, k, first);
    }
    float tot = 0;
    if (w.move > 0.01f) tot += w.move * ((w.run < 0.99f ? 1 - w.run : 0) + (w.run >= 0.01f ? w.run : 0));
    if (w.move <= 0.99f || tot == 0) tot += tot == 0 ? 1 : 1 - w.move;
    if (std::abs(tot - 1) > 1e-3f) {
      for (float &q : mx.bones) q /= tot;
      for (int q = 0; q < 9; q++) mx.marks[q] /= tot;
    }
    w.body.rows(mx.bones, mx.bones, 0);
    bool road = p.mode == M::Cross || p.mode == M::Down || p.mode == M::Stagger || p.mode == M::Rising || (p.mode == M::Return && p.link >= 0);
    if (p.link >= 0 && !d.people.links[(size_t)p.link].over.empty()) road = false; // on a footbridge
    float fall = (float)p.fall;
    mat4f r = mat4f::translation(float3(x, (float)p.y + (road ? 0 : 0.15f) + fall * 0.13f, z)) * mat4f::rotation(fall > 0.01f ? (float)p.fallYaw : w.yaw, float3(0, 1, 0)) * mat4f::rotation(fall * 1.52f, float3(1, 0, 0)) * mat4f::scaling(float3(w.scale));
    G.setPose(w.body.root, r);
    float3 hand(mx.marks[0], mx.marks[1], mx.marks[2]), hd(mx.marks[3], mx.marks[4], mx.marks[5]), back(mx.marks[6], mx.marks[7], mx.marks[8]);
    auto at = [&](float3 q, float rx = 0) { return r * mat4f::translation(q) * mat4f::rotation(rx, float3(1, 0, 0)); };
    if (w.child) w.bag.set(at(back + float3(0, -0.02f, -0.17f)), true), w.cap.set(at(hd + float3(0, 0.135f, 0.02f)), true);
    if (w.cane) w.stick.set(at(hand + float3(-0.02f, -0.06f, 0.05f), -0.05f + std::sin(w.phase * 6.283f) * 0.12f * w.move), fall < 0.1f && !umb);
    if (p.distracted) w.phone.set(at(hand + float3(0, 0, 0.07f), -0.6f), phone);
    if (w.umbrella.root) w.umbrella.set(at(hand + float3(0, 0, 0.03f)), umb);
  }
}

void Me::update(bool on, float3 at, float yaw, float v, float dt, bool firstPerson) {
  if (on && !made) {
    who = &cast.people["Male_Adult_02"];
    body.make(who->id, float3(1));
    made = true;
  }
  if (!made) return;
  body.show(on && !firstPerson);
  if (!on || firstPerson) return;
  bool mv = std::abs(v) > 0.05f;
  move += ((mv ? 1.f : 0.f) - move) * std::min(1.f, dt * 8);
  auto &walk = who->clips[v > 2.2f ? "run" : "walk"], &idle = who->clips["idle"];
  static float t = 0;
  t += dt;
  float s = 1.72f / who->height;
  phase = std::fmod(phase + v * dt / (walk.stride * s) + 1.f, 1.f);
  Mixed m;
  m.clip(walk, phase, move, true);
  m.clip(idle, t / idle.dur, 1 - move, false);
  body.rows(m.bones, m.bones, 0);
  G.setPose(body.root, yawAt(at.x, at.y, at.z, yaw) * mat4f::scaling(float3(s)));
}
