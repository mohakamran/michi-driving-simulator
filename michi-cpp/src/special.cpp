#include "special.h"
static void drop(Entity &e) {
  if (!e) return;
  G.scene->remove(e), G.engine->destroy(e), utils::EntityManager::get().destroy(e);
  e = {};
}
void Model::make(Pack &p, const std::string &kind) {
  destroy();
  root = G.node({}, mat4f());
  const Json &nj = p.head["nodes"];
  std::vector<bool> mine(nj.size());
  auto vec = [](const Json &j) { return float3(j[0].f(), j[1].f(), j[2].f()); };
  for (size_t i = 0; i < nj.size(); i++) {
    const Json &n = nj[i];
    int up = n["parent"].i(-1);
    mine[i] = kind.empty() || n["name"].str() == kind || (up >= 0 && mine[(size_t)up]);
    local.push_back(mat4f::translation(vec(n["p"])) * mat4f(quatf(n["q"][3].f(), n["q"][0].f(), n["q"][1].f(), n["q"][2].f())) * mat4f::scaling(vec(n["s"])));
    nodes.push_back(mine[i] ? G.node(up >= 0 ? nodes[(size_t)up] : root, local.back()) : Entity{});
  }
  std::vector<MaterialInstance *> use(p.mats.size(), nullptr);
  for (size_t i = 0; i < p.mats.size(); i++)
    if (!p.mats[i].tag.empty()) {
      use[i] = MaterialInstance::duplicate(p.mats[i].mi), own.push_back(use[i]);
      lamps[p.mats[i].tag].push_back(use[i]);
    }
  for (auto &m : p.meshes)
    if (m.node < 0 || mine[(size_t)m.node]) parts.push_back(G.mesh(p, m, m.node >= 0 ? nodes[(size_t)m.node] : root, m.m, &use));
  shown = true;
}
void Model::lit(const char *tag, float3 c, float k) {
  for (auto *m : lamps[tag]) m->setParameter("emissive", float4(c * k, 0));
}
void Model::show(bool on) {
  if (on == shown) return;
  shown = on;
  for (Entity e : parts) G.show(e, on);
}
void Model::destroy() {
  for (auto &e : parts) drop(e);
  for (size_t i = nodes.size(); i-- > 0;) drop(nodes[i]);
  drop(root);
  for (auto *m : own) G.engine->destroy(m);
  parts.clear(), nodes.clear(), local.clear(), own.clear(), lamps.clear();
}

void Special::build(const sim::Train &t, std::vector<Model> &v) {
  const sim::Livery &l = sim::Railway::liveries()[(size_t)t.look];
  if (const int i = (int)v.size(); i < t.cars) {
    bool end = i == 0 || i == t.cars - 1;
    std::string kind = l.kind == sim::Livery::Steam ? i == 0 ? "steam" : "coach" : l.freight ? i == 0 ? "loco" : "wagon" + std::to_string((i * 7 + t.cars) % 3) : std::string(l.model) + (end || l.rural ? "_cab" : "_mid");
    v.emplace_back().make(*trains, kind), v.back().show(false);
  }
}
void Special::begin(const sim::Drive &d) {
  auto &R = d.railway;
  for (auto &t : cars) for (auto &c : t) c.destroy();
  cars.clear();
  if (R.has && !trains) trains = G.load("train.pk");
  madeOf.clear();
  cars.resize(R.trains.size());
  for (auto &t : R.trains) madeOf.push_back(t.made);
  for (size_t k = 0; k < cars.size(); k++) while ((int)cars[k].size() < R.trains[k].cars) build(R.trains[k], cars[k]);
  if (d.police.allowed && !made) {
    made = true;
    cast.load();
    police = G.load("police.pk");
    patrol.make(*police, "");
    const Json &nj = police->head["nodes"];
    for (size_t i = 0; i < nj.size(); i++) {
      const std::string &n = nj[i]["name"].str();
      if (n.rfind("wheel", 0) == 0) wheels.push_back((int)i);
      if (n.rfind("pivot", 0) == 0) pivots.push_back((int)i);
    }
    officer.make(*police, police->extra()["driver"], patrol.root);
    officer.set(0);
  }
  if (made) patrol.show(false), officer.show(false);
}
void Special::update(const sim::Drive &d, float alpha, float3 eye, float night) {
  auto &R = d.railway;
  float dim = G.env.daylight() ? 1.f : .35f;
  for (size_t k = 0; k < cars.size() && k < R.trains.size(); k++) {
    auto &t = R.trains[k];
    if (madeOf[k] != t.made) { // another train has taken its place: one carriage per picture, so that nothing jerks
      for (auto &c : cars[k]) c.destroy();
      cars[k].clear(), madeOf[k] = t.made;
    }
    if ((int)cars[k].size() < t.cars) build(t, cars[k]);
    bool freight = R.liveries()[(size_t)t.look].freight;
    for (size_t i = 0; i < cars[k].size(); i++) {
      Model &m = cars[k][i];
      sim::Pose p = R.carriage(t, (int)i, alpha);
      bool on = std::hypot(p.x - eye.x, p.z - eye.z) < 900;
      m.show(on);
      if (!on) continue;
      bool last = (int)i + 1 == t.cars && i > 0;
      G.setPose(m.root, yawAt((float)p.x, (float)R.line(t).y + .1f, (float)p.z, (float)p.yaw + (last && !freight ? 3.14159265f : 0)));
      m.lit("trainHead", {1, .95f, .85f}, i == 0 ? 14 * dim : 0);
      m.lit("trainTail", {1, .04f, .02f}, last ? 7 * dim : 0);
      m.lit("trainWin", {1, 1, 1}, night > .2f ? .9f * night : 0);
    }
  }
  if (!made) return;
  auto &P = d.police;
  bool on = P.out && std::hypot(P.pose.x - eye.x, P.pose.z - eye.z) < 320;
  patrol.show(on), officer.show(on);
  if (!on) return;
  float x = (float)(P.prev.x + (P.pose.x - P.prev.x) * alpha), z = (float)(P.prev.z + (P.pose.z - P.prev.z) * alpha), y = (float)(P.prevY + (P.y - P.prevY) * alpha);
  G.setPose(patrol.root, yawAt(x, y, z, (float)(P.prev.yaw + sim::wrap(P.pose.yaw - P.prev.yaw) * alpha)) * mat4f::rotation(-(float)P.slope, float3(1, 0, 0)));
  float turn = (float)std::fmod(P.wheel / .32, 6.2831853);
  for (int n : wheels) G.setPose(patrol.nodes[(size_t)n], patrol.local[(size_t)n] * mat4f::rotation(turn, float3(1, 0, 0)));
  float steer = P.v > .5 ? (float)std::max(-.5, std::min(.5, sim::wrap(P.pose.yaw - P.prev.yaw) * 120 / P.v * 2.7)) : 0;
  for (int n : pivots) G.setPose(patrol.nodes[(size_t)n], patrol.local[(size_t)n] * mat4f::rotation(steer, float3(0, 1, 0)));
  float phase = (float)std::fmod(d.time * 6, 4);
  for (int i = 0; i < 4; i++) {
    float a = std::abs(phase - i), k = std::min(a, 4 - a);
    char tag[8];
    snprintf(tag, sizeof tag, "bar%d", i);
    patrol.lit(tag, {1, .02f, .03f}, std::max(.3f, 12 * (1 - k / 1.5f)) * dim);
  }
  patrol.lit("head", {1, .96f, .88f}, 6 * dim), patrol.lit("tail", {1, .03f, .02f}, P.v < 1 ? 4 * dim : 1);
}
