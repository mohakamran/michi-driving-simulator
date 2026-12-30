#include "traffic.h"
namespace sim {
static const Profile PROFILES[3] = {{0.88, 1.9, 1.3, 1.3, 2.0, 3.0, 3.0, 1.5, 5.0, 4.0}, {0.98, 1.4, 1.0, 1.7, 2.4, 2.5, 4.0, 0.8, 4.0, 4.8}, {1.12, 0.9, 1.0, 2.5, 3.2, 2.0, 6.0, 0.3, 2.8, 5.8}};
double guideGap(double kmh, double wet) { return std::max(5.0, kmh <= 60 ? kmh - 15 : kmh) * wet; }
static const uint32_t SCHOOL_PAINT[8] = {0xf2f2ef, 0xa7adb3, 0x2f6db5, 0x1f3463, 0xa3161c, 0x3d6b45, 0x7fb2d9, 0xe7c13a};
static const uint32_t BIKE_PAINT[8] = {0xb4b9bf, 0xefe6cf, 0x7fb2d9, 0x1d1e21, 0xe7a4b4, 0x9fd3c0, 0xc8282d, 0xeeeeea};
static const uint32_t ROAD_PAINT[20] = {0xf2f2ef, 0x17181b, 0xa7adb3, 0x5b6168, 0xa3161c, 0xc8282d, 0x1f3463, 0x2f6db5, 0x7fb2d9, 0x3d6b45, 0x2a7a78, 0xe7c13a, 0xd9702a, 0xe7a4b4, 0x6b4a32, 0xd6c9a8, 0x5c1a2b, 0x9fd3c0, 0x4a3f6b, 0x8a9a3a};
static const uint32_t HEAVY_PAINT[5] = {0x2f7d4f, 0x1f5fa8, 0xc8462d, 0xe0a22e, 0x3f6f8f}, TAXI_PAINT[3] = {0x1b1c1f, 0xe8c33a, 0x2c5f3a};
static bool heavy(const std::string &s) { return s == "bus" || s == "minibus" || s == "truck" || s == "ambulance"; }
static void dims(const std::string &s, double &l, double &w) {
  static const std::unordered_map<std::string, std::pair<double, double>> D = {{"sedan", {4.6, 1.75}}, {"hatch", {3.99, 1.695}}, {"liftback", {4.54, 1.76}}, {"wagon", {4.6, 1.75}}, {"kei", {3.395, 1.475}}, {"bicycle", {1.8, 0.6}}, {"scooter", {1.75, 0.68}}, {"motorcycle", {2.05, 0.8}}, {"sport", {2.1, 0.75}}, {"cruiser", {2.45, 0.95}},
                                                                                {"taxi", {4.6, 1.75}}, {"minivan", {4.69, 1.695}}, {"suv", {4.6, 1.855}}, {"kei_truck", {3.395, 1.475}}, {"kei_van", {3.395, 1.475}}, {"sports", {4.3, 1.78}}, {"bus", {9, 2.3}}, {"minibus", {7, 2}}, {"truck", {6.25, 1.9}}, {"ambulance", {5.65, 1.9}}, {"police", {4.69, 1.8}}};
  auto it = D.find(s);
  if (it != D.end()) l = it->second.first, w = it->second.second;
}
void Traffic::init(Map &m, int count, uint32_t seed, Vec2 avoid) {
  map = &m;
  rng = Rng(seed);
  agents.clear();
  agents.reserve((size_t)count);
  rails.clear(), stops.clear();
  for (auto &r : m.j["map"]["railCrossings"].a) {
    const Road *rd = m.road(r["roadId"].str());
    rails.push_back({rd->id, r["s"].num() - dot(rd->start - rd->fullStart, rd->dir), r["width"].num(), rails.size()});
  }
  const bool school = m.j["map"]["kind"].str() == "school";
  const double share = m.j["map"]["heavyShare"].num(0.18);
  campus.assign(m.lanes.size(), 0);
  if (const Json &c = m.j["map"]["campus"]; school && c.kind == Json::Obj)
    for (auto &l : m.lanes) {
      Vec2 a = l.pts.front(), b = l.pts.back();
      auto in = [&](Vec2 p) { return p.x > c["min"]["x"].num() && p.x < c["max"]["x"].num() && p.z > c["min"]["z"].num() && p.z < c["max"]["z"].num(); };
      campus[(size_t)l.id] = in(a) && in(b);
    }
  for (auto &p : m.j["props"].a) { // bus stops belong to the kerb lane beside them
    if (p["kind"].str() != "bus_stop") continue;
    Vec2 q{p["pos"]["x"].num(), p["pos"]["z"].num()};
    int best = -1;
    double bs = 0, bd = 9;
    for (auto &l : m.lanes) {
      if (!l.lane || l.laneNo != 1) continue;
      auto [s, d] = l.project(q);
      Pose at = l.at(s);
      if (d < bd && s > 15 && s < l.length - 15 && dot(q - at.p(), leftOfYaw(at.yaw)) > 0) best = l.id, bs = s, bd = d;
    }
    if (best >= 0) stops[best].push_back(bs);
  }
  std::vector<int> lanes;
  double total = 0, metres = 0;
  auto weight = [&](const PathEl &l) { const Road *r = m.road(l.road); return l.length * (r ? r->busy : 1); };
  for (auto &l : m.lanes)
    if (l.lane) lanes.push_back(l.id), total += weight(l), metres += l.length;
  count = (int)std::lround(count * std::min(1.4, total / std::max(metres, 1.0))); // main roads are full, side streets as before
  static const std::vector<std::string> CARS = {"sedan", "sedan", "hatch", "hatch", "liftback", "wagon", "kei"}, MOTO = {"motorcycle", "motorcycle", "sport", "cruiser"},
                                        ROAD = {"hatch", "hatch", "kei", "kei", "kei", "kei_van", "sedan", "sedan", "taxi", "liftback", "minivan", "minivan", "suv", "suv", "wagon", "kei_truck", "sports"};
  int special = 0;
  for (int tries = 0; (int)agents.size() < count && tries < count * 50; tries++) {
    double r = rng.range(0, total);
    int id = lanes[0];
    for (int l : lanes)
      if ((r -= weight(m.lanes[(size_t)l])) <= 0) { id = l; break; }
    const PathEl &l = m.lanes[(size_t)id];
    if (l.length < 30) continue;
    double s = rng.range(8, l.length - 20);
    Pose q = l.at(s);
    if (dist(q.p(), avoid) < 35) continue;
    bool near = false;
    for (auto &a : agents) near |= a.el == id && std::abs(a.s - s) < 18;
    if (near) continue;
    Agent a;
    a.id = (int)agents.size();
    double k = rng.next(), tw = rng.next();
    a.p = &PROFILES[k < 0.25 ? 0 : k < 0.85 ? 1 : 2];
    const bool course = school && campus[(size_t)id];
    if (course) {
      a.style = tw < 0.1 ? "bicycle" : tw < 0.16 ? "scooter" : tw < 0.3 ? rng.pick(MOTO) : rng.pick(CARS);
      a.two = tw < 0.3;
      a.trainer = !a.two;
    } else { // slow two-wheelers keep to the kerb lane
      bool kerb = l.laneNo == 1;
      double u = (tw - 0.3) / 0.62;
      a.style = kerb && tw < 0.12 ? "bicycle" : kerb && tw < 0.2 ? "scooter" : tw > 0.92 ? rng.pick(MOTO) : u >= 0 && u < share ? (u < share * 0.3 ? "bus" : u < share * 0.45 ? "minibus" : "truck") : rng.pick(ROAD);
      a.two = a.style == "bicycle" || a.style == "scooter" || tw > 0.92;
      // A road without a single bus or truck looks empty.
      static const char *want[6] = {"bus", "truck", "ambulance", "police", "minibus", "bus"};
      size_t n = agents.size();
      if (!a.two && kerb && n >= 2 && special < 6) a.style = want[special++];
    }
    a.color = rng.below(20);
    a.paint = a.two ? BIKE_PAINT[a.color % 8] : course ? SCHOOL_PAINT[a.color % 8] : a.style == "taxi" ? TAXI_PAINT[a.color % 3] : heavy(a.style) ? HEAVY_PAINT[a.color % 5] : ROAD_PAINT[a.color];
    if (a.style == "ambulance" || a.style == "police") a.paint = 0xffffff;
    dims(a.style, a.length, a.width);
    a.el = id, a.s = s, a.v = std::min(l.limit * 0.5, std::sqrt(2 * std::max(0.0, l.length - s - 14))), a.pose = a.prev = q, a.y = a.prevY = m.laneHeight(l, q.p());
    if (a.style == "bicycle") a.vmax = rng.range(12, 20) / 3.6, a.lateral = 1.0;
    else if (a.style == "scooter") a.vmax = rng.range(27, 31) / 3.6, a.lateral = 0.75;
    else if (a.two) a.lateral = 0.35;
    if (a.style == "ambulance") a.duty = rng.range(15, 50);
    a.lateralTarget = a.keepLeft = a.lateral;
    a.planned = choose(l, a);
    agents.push_back(a);
  }
  // 故障車: broken down at the kerb of a quiet road; you wait for oncoming traffic and go round
  if (!stranded || !count) return;
  int want = 3;
  for (int tries = 0; tries < 400 && want; tries++) {
    const PathEl &l = m.lanes[(size_t)rng.pick(lanes)];
    const Road *r = m.road(l.road);
    if (!r || r->lanes != 1 || r->over || r->yellow || r->busy > 1 || l.length < 96) continue;
    double s = rng.range(46, l.length - 42);
    Pose q = l.at(s);
    bool ok = dist(q.p(), avoid) > 45 && std::abs(wrap(l.at(s - 30).yaw - l.at(s + 30).yaw)) < 0.05;
    for (auto &c : m.crosswalks) ok &= dist(c.c, q.p()) > 32;
    for (auto &c : rails) ok &= c.road != l.road || std::abs((l.side > 0 ? c.s : r->length - c.s) - s) > 45;
    for (auto &[id, v] : stops) ok &= m.road(m.lanes[(size_t)id].road) != r;
    for (auto &a : agents) ok &= m.lanes[(size_t)a.el].road != l.road || (a.el == l.id ? std::abs(a.s - s) > 24 && !a.parked : !a.parked && dist(a.pose.p(), q.p()) > 24);
    if (!ok) continue;
    Agent a;
    a.id = (int)agents.size(), a.p = &PROFILES[1], a.parked = true, a.indicator = 3;
    static const std::vector<std::string> WHAT = {"kei_van", "hatch", "kei_truck", "wagon"};
    a.style = school ? "hatch" : rng.pick(WHAT);
    a.color = rng.below(20), a.paint = ROAD_PAINT[a.color];
    dims(a.style, a.length, a.width);
    a.el = l.id, a.s = s, a.planned = choose(l, a);
    a.lateral = a.lateralTarget = a.keepLeft = r->laneWidth / 2 + std::min(r->shoulder, 0.8) - a.width / 2 - 0.1;
    Vec2 p = q.p() + leftOfYaw(q.yaw) * a.lateral;
    a.pose = a.prev = {p.x, p.z, q.yaw}, a.y = a.prevY = m.laneHeight(l, p);
    agents.push_back(a), want--;
  }
}
bool Traffic::clearToPass(const Agent &a, double shift, const Player &pl) const {
  Vec2 f = fwd(a.pose.yaw), left = leftOf(f);
  auto bad = [&](Vec2 p, double yaw, double v) {
    Vec2 r = p - a.pose.p();
    double al = dot(r, f), side = dot(r, left) + a.lateral - shift;
    if (std::abs(side) > 2.3) return false;
    return std::cos(yaw - a.pose.yaw) < -0.3 ? al > -6 && al < 46 + v * 6.5 : al < 0 && al > -10 - v * 2;
  };
  for (auto &o : agents)
    if (&o != &a && !o.parked && std::abs(o.y - a.y) < 2.5 && o.el != a.el && bad(o.pose.p(), o.pose.yaw, o.v)) return false;
  return std::abs(pl.y - a.y) > 2.5 || !bad(pl.pos, pl.yaw, pl.speed);
}
int Traffic::choose(const PathEl &lane, const Agent &a) {
  bool slow = a.style == "bicycle" || a.style == "scooter";
  double sum = 0;
  // The school's own course is for its cars; everybody else stays in the town.
  auto keepOut = [&](int id) { const PathEl &e = map->lanes[(size_t)id]; return !a.trainer && !e.next.empty() && campus[(size_t)e.next[0]] && !campus[(size_t)lane.id]; };
  const bool some = std::any_of(lane.next.begin(), lane.next.end(), [&](int n) { return !keepOut(n); });
  auto w = [&](int id) {
    if (some && keepOut(id)) return 0.0;
    const PathEl &e = map->lanes[(size_t)id];
    const Road *r = e.next.empty() ? nullptr : map->road(map->lanes[(size_t)e.next[0]].road);
    return (e.turn == 0 ? 0.5 : slow && e.turn == 2 ? 0.03 : 0.25) * (r ? r->busy : 1);
  };
  for (int n : lane.next) sum += w(n);
  double r = rng.range(0, sum);
  int last = -1;
  for (int n : lane.next)
    if (const double k = w(n); k > 0) {
      last = n;
      if ((r -= k) <= 0) return n;
    }
  return last;
}
double Traffic::bikeLateral(const Agent &a, const PathEl &e) const {
  if (!e.lane) return 1.0;
  const Road *r = map->road(e.road);
  (void)a;
  return std::min(1.0, r ? r->laneWidth / 2 - 0.45 : 1.0);
}
void Traffic::update(double dt, double t, const Player &pl, const std::function<bool(const std::string &)> &busy, const std::vector<Hazard> &hz) {
  on.clear();
  for (auto &a : agents) on[a.el].push_back(&a), a.prev = a.pose, a.prevY = a.y;
  urgent.clear();
  if (siren) urgent.push_back({sirenAt, sirenV, -1});
  for (auto &a : agents) {
    if (a.style != "ambulance" || a.parked) continue;
    a.stuck = a.call && a.v < 0.3 ? a.stuck + dt : 0;
    if ((a.duty -= dt) < 0 || a.stuck > 14) a.call = !a.call && !siren, a.duty = a.call ? rng.range(45, 75) : rng.range(50, 100), a.stuck = 0; // nobody waits for it for ever
    if (a.call) urgent.push_back({a.pose, a.v, a.id});
  }
  for (auto &a : agents) a.acc = decide(a, t, pl, busy, hz);
  for (auto &a : agents) integrate(a, dt);
}
double Traffic::decide(Agent &a, double t, const Player &pl, const std::function<bool(const std::string &)> &busy, const std::vector<Hazard> &hz) {
  if (a.stunned > 0 || a.parked) return -9;
  const Profile &p = *a.p;
  const PathEl &el = map->lanes[(size_t)a.el];
  const double half = a.length / 2;
  auto turnV = [&](const PathEl &c) { return c.bend ? std::max(p.turn, std::sqrt(1.8 * c.bend)) : p.turn; };
  double k = intensity, wf = weather == 5 ? 0.78 : weather == 1 ? 0.95 - 0.1 * k : weather == 3 ? 0.8 - 0.2 * k : weather == 2 ? 0.92 - 0.14 * k : 1;
  // FIRST CHANGE: the speed a driver would like. p.speed is their character, about 1. Write `* 1.3` at the end, build and look.
  double v0 = (a.call ? std::min(el.limit * 1.2, 80 / 3.6) : el.limit * p.speed) * wf;
  if (a.vmax) v0 = std::min(v0, a.vmax * (wf < 1 ? 0.9 : 1));
  if (!el.lane && el.turn) v0 = std::min(v0, turnV(el));
  v0 = std::max(v0, 1.0);
  double acc = p.accel * (1 - std::pow(a.v / v0, 4));
  a.indicator = 0;
  bool passing = false;

  struct Ahead { const PathEl *e; double off; } seq[3];
  int ns = 0;
  seq[ns++] = {&el, -a.s};
  if (el.lane && a.planned >= 0) {
    const PathEl &c = map->lanes[(size_t)a.planned];
    seq[ns++] = {&c, el.length - a.s};
    if (!c.next.empty()) seq[ns++] = {&map->lanes[(size_t)c.next[0]], el.length - a.s + c.length};
    if (c.turn && !c.bend && el.length - a.s < 35) a.indicator = c.turn;
  } else if (!el.lane && !el.next.empty()) {
    seq[ns++] = {&map->lanes[(size_t)el.next[0]], el.length - a.s};
    if (el.turn && !el.bend) a.indicator = el.turn;
  }
  double T = p.headway * (weather == 0 || weather == 4 ? 1 : weather == 3 ? 1.6 : weather == 5 ? 1.45 : 1.25);
  auto idm = [&](double vd, double gap, double dv, double keep = -1) {
    double st = p.minGap + std::max(0.0, (keep >= 0 ? keep - p.minGap : a.v * T) + a.v * dv / (2 * std::sqrt(p.accel * p.decel)));
    double g = std::max(gap, 0.1);
    return p.accel * (1 - std::pow(a.v / vd, 4) - (st / g) * (st / g));
  };
  double keep = std::max(p.minGap + a.v * 2 * p.following, a.v > 5.5 ? guideGap(a.v * 3.6) * p.following : 0) * (weather == 0 || weather == 4 ? 1 : weather == 3 ? 2 : 1.4);
  auto consider = [&](double gap, double dv) { acc = std::min(acc, idm(v0, gap, dv)); };
  auto line = [&](double d) { consider(d + p.minGap - 0.5, a.v); };

  if (el.lane && a.planned >= 0) {
    const PathEl &c = map->lanes[(size_t)a.planned];
    if (c.turn) {
      double tv = turnV(c);
      if (a.v > std::sqrt(tv * tv + 2 * p.decel * std::max(0.0, el.length - a.s - 2))) acc = std::min(acc, -p.decel);
    }
  }
  // Others in front (cars pass bicycles with room)
  auto room = [&](const PathEl &e, double along) { return !a.two && e.lane && el.lane && along < 25 && el.length - a.s > 20; };
  for (int i = 0; i < ns; i++) {
    auto it = on.find(seq[i].e->id);
    if (it == on.end()) continue;
    for (Agent *o : it->second) {
      if (o == &a) continue;
      double al = seq[i].off + o->s;
      if ((o->parked || (a.call && o->aside && o->v < 0.4)) && i == 0 && al > -(half + o->length / 2 + 2) && al < 80) {
        double shift = o->lateral - (o->width + a.width) / 2 - 0.6, gap = al - half - o->length / 2;
        if (a.around != o->id && shift < a.lateral && gap > 1 && gap < 22 && clearToPass(a, shift, pl)) a.around = o->id;
        if (shift >= a.lateral + 0.1 && a.two) continue;
        if (a.around != o->id) { if (al > 0) acc = std::min(acc, idm(v0, gap - 3, a.v, p.minGap)); continue; }
        passing = true, a.lateralTarget = shift;
        if (al > 0) a.indicator = 2;
        acc = std::min(acc, idm(std::min(v0, 20 / 3.6), std::abs(a.lateral - shift) > 0.35 && al > 0 ? gap : 200, a.lateral - shift > 0.35 && al > 0 ? a.v : 0, 1));
        continue;
      }
      if (al <= 0 || al > 80) continue;
      if (o->style == "bicycle" && room(*seq[i].e, al)) {
        passing = true;
        a.lateralTarget = -0.7;
        acc = std::min(acc, idm(std::min(v0, o->v + 20 / 3.6), 200, 0));
        continue;
      }
      acc = std::min(acc, idm(v0, al - half - o->length / 2, a.v - o->v, keep));
    }
  }
  for (int i = 0; i < ns; i++) {
    if (dist(pl.pos, a.pose.p()) > 110) break;
    auto [s, d] = seq[i].e->project(pl.pos);
    if (d > 1.9) continue;
    double al = seq[i].off + s;
    if (al <= -half || al > 80 || std::abs(map->laneHeight(*seq[i].e, pl.pos) - pl.y) > 2.5) continue;
    Pose lp = seq[i].e->at(s);
    if (pl.bicycle && dot(pl.pos - lp.p(), leftOfYaw(lp.yaw)) > 0.55 && al > 0 && room(*seq[i].e, al)) {
      passing = true;
      a.lateralTarget = -0.7;
      acc = std::min(acc, idm(std::min(v0, pl.speed + 20 / 3.6), 200, 0));
      break;
    }
    acc = std::min(acc, idm(v0, al - half - pl.length / 2, a.v - pl.speed * std::cos(pl.yaw - lp.yaw), keep));
    break;
  }
  if (a.two && a.style != "bicycle") a.lateralTarget = a.keepLeft;
  for (auto &[h, hy] : hz) {
    if (std::abs(h.x - a.pose.x) > 60 || std::abs(h.z - a.pose.z) > 60) continue;
    for (int i = 0; i < ns; i++) {
      auto [s, d] = seq[i].e->project(h);
      if (d > 1.8 || std::abs(map->laneHeight(*seq[i].e, h) - hy) > 2.5) continue;
      double al = seq[i].off + s;
      if (al > -0.5 && al < 60) consider(al - half - 0.4, a.v);
      break;
    }
  }
  // Somebody stands across the way, half in another lane or in the middle of a junction
  if ((!el.lane || el.length - a.s < 14) && a.held < 5) {
    bool stop = false;
    for (auto &o : agents) {
      if (o.id == a.id || o.v > 2 || o.el == a.el || std::abs(o.pose.x - a.pose.x) > 24 || std::abs(o.pose.z - a.pose.z) > 24 || std::abs(o.y - a.y) > 2.5) continue;
      double first = INF;
      for (int i = 0; i < ns; i++) {
        if (o.el == seq[i].e->id) { first = INF; break; } // followed already
        for (double k : {-0.45, 0.0, 0.45}) {
          Vec2 q = o.pose.p() + fwd(o.pose.yaw) * (o.length * k);
          auto [s, d] = seq[i].e->project(q);
          double al = seq[i].off + s;
          if (d < (a.width + o.width) / 2 + 0.25 && al > half + 0.2 && s > 0.1 && s < seq[i].e->length - 0.1) first = std::min(first, al);
        }
      }
      if (first < 24) consider(first - half - 1.2, a.v), stop = true;
    }
    a.held = stop && a.v < 0.2 ? a.held + 1.0 / 120 : 0;
  }
  // Signals and stop lines
  // (in a junction already for the next one: a long bus would reach a line close behind it too late)
  const PathEl &sl = el.lane || el.next.empty() ? el : map->lanes[(size_t)el.next[0]];
  if (sl.lane && sl.approach >= 0 && sl.stopS >= 0) {
    const ApproachDef &ap = map->approaches[(size_t)sl.approach];
    double d = sl.stopS - a.s - half + (el.lane ? 0 : el.length);
    if (d > -half) {
      bool stop = false;
      if (ap.signal && ap.hasGroup) {
        const Signal &c = map->signals[ap.ix];
        Aspect as = c.aspect(ap.group, t);
        if (as == Aspect::Green) a.yellow = 0;
        else if (as == Aspect::Red) {
          double left = 0;
          c.phaseAt(t, nullptr, &left);
          // No yellow follows the arrow →: only those who will make it go. After ← ↑ comes the yellow lamp.
          int turn = a.planned >= 0 ? map->lanes[(size_t)a.planned].turn : 0;
          bool arrow = c.arrow(ap.group, t, 1 << turn) && (turn != 2 || d < 0 || left > d / std::max(a.v, 2.0) + 0.3);
          if (arrow && turn != 2) a.yellow = 0;
          if (arrow && turn == 2 && d > -0.5 && d < a.v * a.v / (2 * p.yellow) + 0.5) a.yellow = 2;
          if (a.call && !arrow && a.yellow != 2 && d > -0.5 && d < 5 && a.v < 3) { // 救急車: slowly over the red light, once everybody stands
            const Vec2 at = el.pts.back();
            bool still = dist(pl.pos, at) > 32 || std::abs(pl.speed) < 1.5;
            for (auto &o : agents) still &= &o == &a || o.v < 1.5 || dist(o.pose.p(), at) > 32 || dot(at - o.pose.p(), fwd(o.pose.yaw)) < -4;
            if (still) a.yellow = 2;
          }
          stop = !arrow && a.yellow != 2 && d > -0.5;
        } else {
          if (!el.lane) stop = true;
          else if (!a.yellow) a.yellow = d > 0 && a.v * a.v / (2 * std::max(d, 0.1)) <= p.yellow ? 1 : 2;
          stop |= a.yellow == 1;
        }
      } else if (ap.stop && !a.stopCleared) stop = true;
      if (stop) line(d);
    }
  }
  if (auto it = stops.find(a.el); it != stops.end() && el.lane && (a.style == "bus" || a.style == "minibus")) {
    for (double s : it->second) { // the front door stops at the post
      double d = s + 1 - a.s - half;
      if (s <= a.busServed || d < -1 || d > 60) continue;
      a.indicator = 1;
      if (d < 2 && a.v < 0.3 && (a.doors += 1.0 / 120) > 7 && (!a.boarding || a.doors > 16)) a.busServed = s, a.doors = 0;
      else line(std::max(d, 0.0));
      break;
    }
  }
  for (auto &r : rails) {
    if (!sl.lane || r.road != sl.road) continue; // seen from the junction before it too: it may lie close behind
    const double here = el.lane ? a.s : a.s - el.length; // along the lane that has the crossing
    double sc = sl.side > 0 ? r.s : map->road(r.road)->length - r.s, d = sc - (r.width / 2 + 3) - here - half;
    if (d < -1) continue;
    bool shut = railway && r.ix < railway->crossings.size() && railway->crossings[r.ix].shut();
    if (shut && d > -0.4 && (a.v < 1 || a.v * a.v / (2 * std::max(d, 0.1)) < 6)) a.railCleared = -1, a.railTimer = 0;
    if (a.railCleared == (int)r.ix) continue;
    if (d < 2.5 && a.v < 0.3) {
      // Stop, look, listen; and go only when there is room for you on the other side
      double need = sc + r.width / 2 + a.length + 2;
      bool room = true;
      if (auto it = on.find(sl.id); it != on.end())
        for (Agent *o : it->second) room &= !(o->s > here && o->s - o->length / 2 < need && o->v < 2.5 && !o->two);
      if (std::abs(pl.speed) < 2.5 && dist(pl.pos, a.pose.p()) < 40) {
        auto [ps, pd] = sl.project(pl.pos);
        room &= !(pd < 1.8 && ps > here && ps - pl.length / 2 < need);
      }
      if (shut || !room) a.railTimer = std::min(a.railTimer, 0.6);
      else a.railTimer += 1.0 / 120;
    }
    if (a.railTimer > 1.5) a.railCleared = (int)r.ix, a.railTimer = 0;
    else line(std::max(d, 0.0));
  }
  for (int i = 0; i < ns; i++)
    if (seq[i].e->lane)
      for (auto &cw : seq[i].e->cws) {
        double f = seq[i].off + cw.s0 - half - 1;
        if (f < -0.5 || f > 50) continue;
        if (busy(cw.id)) line(f);
        auto it = map->signals.find(cw.id);
        if (it == map->signals.end()) continue;
        Aspect as = it->second.aspect(0, t);
        double d = f - 1.5;
        if ((as == Aspect::Red && d > -0.5) || (as == Aspect::Yellow && d > 0 && a.v * a.v / (2 * d) <= p.yellow)) line(d);
      }
  if (el.lane && a.planned >= 0) {
    double d = el.length - a.s - half;
    bool arm = el.approach >= 0 && map->approaches[(size_t)el.approach].stop && !a.stopCleared;
    if (d < 30 && !arm && blocked(a, map->lanes[(size_t)a.planned], &pl)) line(std::max(d, 0.05));
  }
  if (!passing) a.around = -1;
  for (auto &o : agents) { // somebody comes round a parked vehicle on your side
    if (o.around < 0 || &o == &a || std::abs(o.y - a.y) > 2.5 || std::cos(o.pose.yaw - a.pose.yaw) > -0.5) continue;
    Vec2 r = o.pose.p() - a.pose.p(), f = fwd(a.pose.yaw);
    double al = dot(r, f);
    if (al > 0 && al < 45 && std::abs(dot(r, leftOf(f))) < (a.width + o.width) / 2 + 0.3) consider(al - half - o.length / 2 - 4, a.v + o.v);
  }
  if (!passing && !a.two) a.lateralTarget = 0;
  a.aside = false;
  for (auto &u : urgent) { // 緊急自動車: keep left, stop, and stay out of the junction
    if (!el.lane || u.id == a.id || a.call) continue;
    Vec2 r = a.pose.p() - u.at.p(), f = fwd(u.at.yaw);
    double al = dot(r, f);
    if (al > -4 && al < 30 + u.v * 2 && std::abs(dot(r, leftOf(f))) < 9) {
      a.aside = true;
      if (a.style != "bicycle") a.lateralTarget = el.laneNo == el.lanes ? 0.7 : 0.4;
      acc = std::min(acc, idm(1.5, 200, 0));
    }
    if (double d = el.length - a.s - half; d > 0 && d < 30 && dist(el.pts.back(), u.at.p()) < 60) line(std::max(d, 0.05));
  }
  return std::max(-9.0, std::min(acc, p.accel));
}
bool Traffic::blocked(const Agent &a, const PathEl &c, const Player *pl) {
  for (int id : c.conflicts) {
    auto it = on.find(id);
    if (it != on.end())
      for (Agent *o : it->second)
        if (o != &a) return true;
    // Two who may both go now: the one nearer to the junction first
    const PathEl &from = map->lanes[(size_t)map->lanes[(size_t)id].fromLane];
    if (auto w = on.find(from.id); w != on.end() && map->lanes[(size_t)a.el].lane)
      for (Agent *o : w->second) {
        const double mine = map->lanes[(size_t)a.el].length - a.s, his = from.length - o->s;
        if (o->planned == id && his < 7 && o->v > 0.5 && (std::abs(his - mine) < 0.5 ? o->id < a.id : his < mine)) return true;
      }
  }
  for (int id : c.yields) {
    const PathEl &src = map->lanes[(size_t)map->lanes[(size_t)id].fromLane];
    auto it = on.find(src.id);
    if (it != on.end())
      for (Agent *o : it->second) {
        if (o->planned != id) continue;
        double d = src.length - o->s;
        if (d < 60 && d / std::max(o->v, 0.5) < a.p->gap && (o->v > 0.5 || !pl)) return true;
        if (pl && d < 6) return true;
      }
    if (pl && dist(pl->pos, src.pts.back()) < 70) {
      auto [s, d] = src.project(pl->pos);
      if (d < 1.9) {
        double r = src.length - s;
        if (std::cos(pl->yaw - src.at(s).yaw) > 0.5 && r < 60 && (r < 6 || r / std::max(pl->speed, 0.5) < a.p->gap)) return true;
      }
    }
  }
  if (!pl) return false;
  if (!pl->ix.empty() && pl->ix == c.ix && c.project(pl->pos).second < 2.6) return true;
  auto it = c.next.empty() ? on.end() : on.find(c.next[0]);
  if (it != on.end())
    for (Agent *o : it->second)
      if (o->s < o->length / 2 + a.length + 1 && o->v < 1) return true;
  return false;
}
Pose Traffic::way(const Agent &a, double s) const {
  const PathEl *e = &map->lanes[(size_t)a.el];
  if (s < 0 && a.last >= 0) e = &map->lanes[(size_t)a.last], s += e->length;
  else if (s > e->length)
    if (int n = e->lane ? a.planned : e->next.empty() ? -1 : e->next[0]; n >= 0) s -= e->length, e = &map->lanes[(size_t)n];
  Pose q = e->at(s);
  if (double over = s < 0 ? s : std::max(0.0, s - e->length); over != 0) q.x += std::sin(q.yaw) * over, q.z += std::cos(q.yaw) * over;
  return q;
}
void Traffic::integrate(Agent &a, double dt) {
  if (a.stunned > 0) {
    a.stunned = std::max(0.0, a.stunned - dt);
    a.v = 0;
    a.braking = true;
    return;
  }
  if (a.parked) {
    a.v = 0, a.braking = false, a.indicator = 3;
    return;
  }
  const PathEl *el = &map->lanes[(size_t)a.el];
  if (el->lane && el->approach >= 0 && map->approaches[(size_t)el->approach].stop && !a.stopCleared) {
    if ((el->stopS >= 0 ? el->stopS : el->length) - a.s - a.length / 2 < 2.5 && a.v < 0.3 && (a.stopTimer += dt) >= a.p->stop && (a.planned < 0 || !blocked(a, map->lanes[(size_t)a.planned], nullptr))) a.stopCleared = true;
  }
  a.braking = a.acc < -0.6 || (a.v < 0.1 && a.acc <= 0);
  a.v = std::max(0.0, a.v + a.acc * dt);
  a.s += a.v * dt;
  while (a.s > el->length) {
    a.s -= el->length;
    int next = el->lane && a.planned >= 0 ? a.planned : el->next.empty() ? el->id : el->next[0];
    a.planned = -1;
    a.last = a.el, a.el = next;
    el = &map->lanes[(size_t)next];
    a.held = 0;
    if (el->lane) {
      a.planned = choose(*el, a);
      a.stopCleared = false;
      if (map->lanes[(size_t)a.last].lane) a.railCleared = -1; // else it was looked at from the junction
      a.stopTimer = a.railTimer = a.doors = 0;
      a.busServed = -1;
      a.yellow = 0;
    }
  }
  if (a.style == "bicycle") a.lateralTarget = bikeLateral(a, *el);
  // To the side only while it rolls ahead, as wheels allow: it steers out gently and straightens up again.
  const double ds = a.v * dt;
  a.veer += (clampd((a.lateralTarget - a.lateral) * 0.32, -0.32, 0.32) - a.veer) * std::min(1.0, ds * 0.9);
  a.lateral += a.veer * ds;
  // A point between the axles is led along the path; the rear axle only ever rolls towards it, never sideways.
  // So the body turns in smoothly, its back cuts the corner a little and it straightens up after the turn.
  if (!a.base) a.base = a.length * (a.two ? 0.68 : 0.58);
  const double lead = a.base * 0.72, ahead = lead - a.base / 2;
  // The path is made of short straight pieces: the mean of a few points of it is a round curve.
  Vec2 mean{}, back{}, front{};
  double sum = 0;
  // On a straight lane one point before and one after are enough.
  const int R = el->lane && el->pts.size() == 2 && a.s + ahead > 2 && a.s + ahead < el->length - 2 ? 1 : 5;
  for (int k = -R; k <= R; k++) {
    const Vec2 p = way(a, a.s + ahead + k * 0.36).p();
    const double w = R + 1 - std::abs(k);
    mean = mean + p * w, sum += w;
    if (k < 0) back = back + p; else if (k > 0) front = front + p;
  }
  const double along = yawOf(front - back);
  const Vec2 head = mean * (1 / sum) + leftOfYaw(along) * a.lateral;
  if (!a.rolling) a.rolling = true, a.rear = head - fwd(along) * lead;
  const Vec2 d = head - a.rear;
  const double yaw = yawOf(d);
  a.rear = head - fwd(yaw) * lead;
  const Vec2 mid = a.rear + fwd(yaw) * (a.base / 2);
  a.pose = {mid.x, mid.z, yaw};
  if (a.v > 0.3) { // what the front wheels must do for this bend
    const double want = clampd(std::atan(a.base * wrap(yaw - a.prev.yaw) / (a.v * dt)), -0.62, 0.62);
    a.steer += (want - a.steer) * std::min(1.0, dt * 9);
  }
  a.wheel += a.v * dt;
  a.y = map->laneHeight(*el, a.pose.p());
  Vec2 f = fwd(a.pose.yaw);
  a.slope = std::atan(map->laneHeight(*el, a.pose.p() + f * 0.5) - map->laneHeight(*el, a.pose.p() - f * 0.5));
  if (a.two) a.lean += (clampd(std::atan(a.v * wrap(a.pose.yaw - a.prev.yaw) / dt / 9.81), -0.5, 0.5) - a.lean) * std::min(1.0, dt * 6);
}
} // namespace sim
