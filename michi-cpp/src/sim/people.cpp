#include "people.h"
namespace sim {
static Vec2 v2(const Json &j) { return {j["x"].num(), j["z"].num()}; }
void Pedestrians::init(Map &m, int count, uint32_t seed) {
  map = &m;
  rng = Rng(seed);
  paths.clear(), closed.clear(), links.clear(), peds.clear(), poles.clear(), poleR.clear(), grid.clear(), busy.clear();
  double total = 0;
  for (auto &p : m.j["pedPaths"]["paths"].a) {
    Polyline q;
    for (auto &v : p["points"].a) q.pts.push_back(v2(v));
    q.build();
    total += q.length;
    paths.push_back(q);
    closed.push_back(p["closed"].b());
  }
  for (auto &l : m.j["links"].a) {
    Link q;
    const std::string &id = l["crosswalk"]["id"].str();
    for (auto &c : m.crosswalks)
      if (c.id == id) q.cw = c;
    for (int e = 0; e < 2; e++) q.kerb[e] = v2(l["ends"][(size_t)e]["kerb"]), q.path[e] = l["ends"][(size_t)e]["path"].i(), q.s[e] = l["ends"][(size_t)e]["s"].num();
    if (l["signal"].kind == Json::Obj) q.signal = l["signal"]["intersectionId"].str(), q.group = m.signals[q.signal].scramble ? 2 : 3 + (l["signal"]["group"].str() == "B");
    links.push_back(q);
  }
  for (auto &o : m.obstacles.all)
    if (o.shape.circle && (o.tag == "pole" || o.tag == "signal_pole" || o.tag == "sign" || o.tag == "tree")) {
      int k = (int)poles.size();
      poles.push_back(o.shape.c), poleR.push_back(o.shape.r);
      int ci = (int)std::floor(o.shape.c.x / 2), cj = (int)std::floor(o.shape.c.z / 2);
      for (int i = ci - 1; i <= ci + 1; i++)
        for (int j = cj - 1; j <= cj + 1; j++) grid[((int64_t)i << 32) ^ (uint32_t)j].push_back(k);
    }
  for (int i = 0; i < count && total > 0; i++) {
    double r = rng.range(0, total);
    size_t k = 0;
    for (; k + 1 < paths.size(); k++)
      if ((r -= paths[k].length) <= 0) break;
    Ped p;
    p.id = i;
    p.path = (int)k;
    p.s = rng.range(0, paths[k].length);
    double kr = rng.next();
    p.kind = kr < 0.13 ? PedKind::Child : kr < 0.25 ? PedKind::Teen : kr < 0.47 ? PedKind::Elderly : PedKind::Adult;
    p.female = rng.next() < 0.5;
    bool f = p.female;
    auto R = [&](double a, double b) { return rng.range(a, b); };
    p.distracted = rng.next() < (p.kind == PedKind::Teen ? 0.35 : p.kind == PedKind::Adult ? 0.22 : p.kind == PedKind::Elderly ? 0.03 : 0);
    p.dash = 0;
    switch (p.kind) {
    case PedKind::Child: p.patience = R(20, 60), p.redRisk = 0.08, p.gapS = R(2.8, 4), p.reaction = R(0.2, 0.6), p.dash = 0.25, p.hurry = 1.7, p.speed = R(1.1, 1.45), p.height = R(1.15, 1.45); break;
    case PedKind::Teen: p.patience = R(12, 35), p.redRisk = f ? 0.18 : 0.3, p.gapS = R(3, 4.2), p.reaction = R(0.3, 0.7), p.hurry = 1.5, p.speed = f ? R(1.25, 1.5) : R(1.3, 1.6), p.height = f ? R(1.5, 1.64) : R(1.58, 1.78); break;
    case PedKind::Elderly: p.patience = R(40, 90), p.redRisk = f ? 0.03 : 0.05, p.gapS = R(5.5, 7.5), p.reaction = R(0.9, 1.6), p.hurry = 1.1, p.speed = f ? R(0.78, 1.02) : R(0.85, 1.1), p.height = f ? R(1.45, 1.58) : R(1.55, 1.7); break;
    default: p.patience = R(18, 50), p.redRisk = f ? 0.08 : 0.16, p.gapS = R(3.8, 5.2), p.reaction = R(0.4, 0.9), p.hurry = 1.35, p.speed = f ? R(1.15, 1.45) : R(1.25, 1.55), p.height = f ? R(1.52, 1.68) : R(1.63, 1.84);
    }
    if (p.distracted) p.reaction += 1.2, p.gapS -= 0.8, p.speed *= 0.88;
    p.dir = rng.next() < 0.5 ? 1 : -1;
    p.offset = R(-0.45, 0.45);
    p.phase = R(0, 2 * PI);
    p.cooldown = R(0, 10);
    p.look = rng.below(1000000);
    place(p);
    p.prev = p.pose, p.y = m.land(p.pose.p());
    peds.push_back(p);
  }
}
void Pedestrians::place(Ped &p) {
  p.pose = paths[(size_t)p.path].at(p.s);
  Vec2 l = leftOfYaw(p.pose.yaw);
  p.pose.x += l.x * p.offset, p.pose.z += l.z * p.offset;
  if (p.dir < 0) p.pose.yaw += PI;
}
int Pedestrians::signalFor(const Link &l, double t) const {
  if (l.signal.empty()) return -1;
  auto it = map->signals.find(l.signal);
  if (it == map->signals.end()) return -1;
  if (it->second.aspect(l.group, t) != Aspect::Green) return 0;
  return it->second.timeToChange(l.group, t) > 6 ? 2 : 1;
}
bool Pedestrians::approaching(const Crosswalk &c, const std::vector<Mover> &vs, double gap) const {
  for (auto &v : vs) {
    Vec2 r = c.c - v.pos;
    if (std::abs(dot(r, leftOf(c.dir))) > c.halfSpan + 1) continue;
    double al = dot(r, c.dir), to = dot(v.vel, c.dir) * (al < 0 ? -1 : 1), d = std::abs(al) - c.width / 2;
    if (d < 4 || (to > 0.5 && d < 45 && d / to < gap)) return true;
  }
  return false;
}
bool Pedestrians::heldUp(Ped &p, Vec2 q, Vec2 side, double maxOff, double dt) {
  const Shape *hit = nullptr;
  for (auto &b : *boxes) {
    Vec2 d = q - b.c;
    if (dot(d, d) > 36) continue;
    double u = std::max(0.0, std::abs(dot(d, fwd(b.yaw))) - b.u), v = std::max(0.0, std::abs(dot(d, leftOfYaw(b.yaw))) - b.v);
    if (std::hypot(u, v) < 0.53) { hit = &b; break; }
  }
  if (!hit) { p.blockedFor = 0; return false; }
  p.blockedFor += dt;
  if (p.blockedFor > 5) return false;
  if (p.blockedFor > 1.5) {
    double away = dot(p.pose.p() - hit->c, side) < 0 ? -1 : 1;
    p.offset = clampd(p.offset + away * 0.7 * dt, -maxOff, maxOff);
  }
  return true;
}
void Pedestrians::walk(Ped &p, double dt) {
  const Polyline &path = paths[(size_t)p.path];
  p.blocked = heldUp(p, p.pose.p() + fwd(p.pose.yaw) * 0.45, leftOfYaw(p.pose.yaw) * p.dir, 1.1, dt);
  if (p.blocked) return;
  if (railway) { // 遮断機: wait outside until the train has gone; whoever is on the track walks on
    Vec2 q = p.pose.p() + fwd(p.pose.yaw) * 0.4;
    if (auto *c = railway->at(q, 0.5); c && c->shut())
      if (double off = std::abs(dot(p.pose.p() - c->c, c->dir)) - (c->band - 2); off < 5.4 && off > 4.4 && std::abs(dot(q - c->c, c->dir)) - (c->band - 2) < off) { p.blocked = true; return; }
  }
  if (p.blockedFor == 0 && std::abs(p.offset) > 0.45) p.offset -= sgn(p.offset) * std::min(std::abs(p.offset) - 0.45, 0.3 * dt);
  double before = p.s;
  p.s += p.dir * p.speed * dt;
  p.phase += p.speed * dt * 2 * PI / p.stride();
  if (closed[(size_t)p.path]) p.s = std::fmod(std::fmod(p.s, path.length) + path.length, path.length);
  else if (p.s < 0 || p.s > path.length) p.dir = -p.dir, p.s = clampd(p.s, 0, path.length);
  if (p.cooldown <= 0)
    for (size_t i = 0; i < links.size(); i++)
      for (int e = 0; e < 2; e++) {
        const Link &l = links[i];
        if (l.path[e] != p.path || (before - l.s[e]) * (p.s - l.s[e]) > 0 || std::abs(before - p.s) >= 5) continue;
        p.cooldown = 10;
        if (rng.next() < crossP) {
          p.mode = PedMode::Wait;
          p.waitTime = 0, p.link = (int)i, p.from = e, p.t = 0;
          p.pose = {l.kerb[e].x, l.kerb[e].z, yawOf(l.kerb[1 - e] - l.kerb[e])};
          return;
        }
      }
  place(p);
}
void Pedestrians::wait(Ped &p, double dt, double t, const std::vector<Mover> &vs) {
  const Link &l = links[(size_t)p.link];
  if (p.waitTime == 0) p.willRisk = rng.next() < p.redRisk, p.react = 0, p.rushing = false, p.pressed = rng.next() < 0.25; // some just wait
  p.waitTime += dt;
  bool go = false;
  if (!l.signal.empty()) {
    int sig = signalFor(l, t);
    if (sig == 2) p.react += dt, go = p.react >= p.reaction;
    else {
      p.react = 0;
      if (sig == 1 && p.willRisk && p.waitTime < 1.5) go = p.rushing = true;
      else if (sig == 0 && p.willRisk && p.waitTime > p.patience && !approaching(l.cw, vs, p.gapS + 1)) go = p.rushing = true;
    }
    auto &c = map->signals[l.signal];
    if (!go && sig == 0 && p.waitTime > 1 && (!p.pressed || c.push)) p.pressed = true, c.press(l.group, t);
  } else if (p.waitTime <= dt && rng.next() < p.dash) go = p.rushing = true;
  else go = !approaching(l.cw, vs, p.gapS) || p.waitTime > 45;
  if (go) p.mode = PedMode::Cross;
}
void Pedestrians::crossing(Ped &p, double dt, double t) {
  const Link &l = links[(size_t)p.link];
  Vec2 a = l.kerb[p.from], b = l.kerb[1 - p.from];
  double L = dist(a, b);
  int sig = signalFor(l, t);
  double h = p.rushing || (sig >= 0 && sig != 2) ? p.hurry : 1;
  p.blocked = p.t > 0 && heldUp(p, p.pose.p() + fwd(p.pose.yaw) * 0.45, l.cw.dir, l.cw.width / 2 + 1.2, dt);
  if (p.blocked) return;
  p.t += p.speed * h * dt / L;
  p.phase += p.speed * h * dt * 2 * PI / p.stride();
  Vec2 q = a + (b - a) * std::min(p.t, 1.0) + l.cw.dir * p.offset;
  p.pose = {q.x, q.z, yawOf(b - a)};
  if (p.t >= 1) {
    int e = 1 - p.from;
    p.path = l.path[e], p.s = l.s[e], p.dir = rng.next() < 0.5 ? 1 : -1;
    p.mode = PedMode::Walk, p.link = -1, p.cooldown = 12, p.offset = clampd(p.offset, -0.45, 0.45), p.blockedFor = 0;
    place(p);
  }
}
void Pedestrians::speak(Ped &p, int line, Vec2 to) {
  if (p.mode == PedMode::Down || p.mode == PedMode::Rising || (p.talk > 0 && p.line == line)) return;
  p.line = line, p.talk = line == 2 ? 2.6 : 2.2, p.quiet = 6;
  p.faceYaw = yawOf(to - p.pose.p());
}
bool Pedestrians::impact(Ped &p, Vec2 dv) {
  p.vel = p.vel + dv;
  if (p.mode != PedMode::Down && p.mode != PedMode::Stagger) p.resume = p.mode == PedMode::Rising ? PedMode::Return : p.mode;
  bool down = len(p.vel) > 2.2 || p.mode == PedMode::Down;
  if (down && p.mode != PedMode::Down) p.fallYaw = yawOf(p.vel);
  p.mode = down ? PedMode::Down : PedMode::Stagger;
  p.modeTime = 0;
  return down;
}
void Pedestrians::incident(Ped &p, double dt) {
  double sp = len(p.vel);
  if (sp > 0) {
    p.vel = p.vel * (std::max(0.0, sp - (p.mode == PedMode::Down ? 6.5 : 4.5) * dt) / sp);
    p.pose.x += p.vel.x * dt, p.pose.z += p.vel.z * dt;
  }
  auto to = [&](PedMode m) { p.mode = m, p.modeTime = 0; };
  if (p.mode == PedMode::Stagger && p.modeTime > 1.2) to(PedMode::Return);
  else if (p.mode == PedMode::Down && p.modeTime > (p.grave ? 60 : 12)) p.grave = false, to(PedMode::Rising);
  else if (p.mode == PedMode::Rising && p.modeTime > 2.5) to(PedMode::Return);
  else if (p.mode == PedMode::Return) {
    if (p.resume == PedMode::Cross && p.link >= 0) { p.mode = PedMode::Cross; return; }
    auto [s, dd] = paths[(size_t)p.path].project(p.pose.p());
    Vec2 d = paths[(size_t)p.path].at(s).p() - p.pose.p();
    double L = len(d);
    if (L < 0.3) { p.s = s, p.link = -1, p.mode = PedMode::Walk, p.vel = {}; return; }
    double st = std::min(L, p.speed * dt);
    p.pose = {p.pose.x + d.x / L * st, p.pose.z + d.z / L * st, yawOf(d)};
    p.phase += p.speed * dt * 2 * PI / p.stride();
  }
}
void Pedestrians::update(double dt, double t, const std::vector<Mover> &vs, const std::vector<Shape> &bx) {
  boxes = &bx;
  for (auto &p : peds) {
    p.prev = p.pose;
    p.cooldown = std::max(0.0, p.cooldown - dt);
    p.modeTime += dt;
    p.quiet = std::max(0.0, p.quiet - dt);
    if (p.talk > 0) {
      p.talk -= dt;
      if (p.mode == PedMode::Walk || p.mode == PedMode::Wait) { // stands still and looks at you
        p.pose.yaw = p.faceYaw, p.blocked = true;
        if (p.talk <= 0) p.blocked = false;
        if (p.mode == PedMode::Walk && p.talk <= 0) place(p);
        continue;
      }
    }
    if (p.mode == PedMode::Walk) walk(p, dt);
    else if (p.mode == PedMode::Wait) wait(p, dt, t, vs);
    else if (p.mode == PedMode::Cross) crossing(p, dt, t);
    else incident(p, dt);
    if (p.mode == PedMode::Walk || p.mode == PedMode::Wait) {
      auto it = grid.find(((int64_t)(int)std::floor(p.pose.x / 2) << 32) ^ (uint32_t)(int)std::floor(p.pose.z / 2));
      if (it != grid.end())
        for (int k : it->second) {
          double need = poleR[(size_t)k] + 0.33;
          Vec2 d = p.pose.p() - poles[(size_t)k];
          double L = len(d);
          if (L >= need) continue;
          if (L < 1e-3) d = leftOfYaw(p.pose.yaw), L = 1;
          Vec2 q = poles[(size_t)k] + d * (need / L);
          p.pose.x = q.x, p.pose.z = q.z;
        }
    }
    p.fall = p.mode == PedMode::Down ? std::min(1.0, p.fall + dt * 3.5) : std::max(0.0, p.fall - dt * (p.mode == PedMode::Rising ? 0.8 : 3));
  }
  if (!map->hills.empty())
    for (auto &p : peds) p.y = map->land(p.pose.p());
  busy.clear();
  for (auto &p : peds)
    if (p.link >= 0 && p.mode != PedMode::Walk && p.mode != PedMode::Return && (p.mode != PedMode::Wait || links[(size_t)p.link].signal.empty())) busy[links[(size_t)p.link].cw.id] = 1;
}
std::vector<const Ped *> Pedestrians::at(size_t k) const {
  std::vector<const Ped *> o;
  for (auto &p : peds)
    if (p.link == (int)k) o.push_back(&p);
  return o;
}
} // namespace sim
