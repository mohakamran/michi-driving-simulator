#include "core.h"

namespace sim {

void Polyline::build() {
  cum.assign(1, 0);
  for (size_t i = 1; i < pts.size(); i++) cum.push_back(cum.back() + dist(pts[i], pts[i - 1]));
  length = cum.back();
}
static Pose segPose(Vec2 a, Vec2 b, double t) { return {a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t, std::atan2(b.x - a.x, b.z - a.z)}; }
Pose Polyline::at(double s) const {
  if (s <= 0) return segPose(pts[0], pts[1], 0);
  if (s >= length) return segPose(pts[pts.size() - 2], pts.back(), 1);
  size_t lo = 0, hi = cum.size() - 1;
  while (hi - lo > 1) {
    size_t m = (lo + hi) / 2;
    if (cum[m] <= s) lo = m; else hi = m;
  }
  double d = cum[hi] - cum[lo];
  return segPose(pts[lo], pts[hi], (s - cum[lo]) / (d ? d : 1));
}
std::pair<double, double> Polyline::project(Vec2 q) const {
  double bs = 0, bd = INF;
  for (size_t i = 0; i + 1 < pts.size(); i++) {
    Vec2 a = pts[i], d = pts[i + 1] - a;
    double l2 = dot(d, d);
    if (l2 == 0) l2 = 1e-9;
    double t = clampd(dot(q - a, d) / l2, 0, 1);
    double e = dist(q, a + d * t);
    if (e < bd) bd = e, bs = cum[i] + t * std::sqrt(l2);
  }
  return {bs, bd};
}
static bool segX(Vec2 a, Vec2 b, Vec2 c, Vec2 d) {
  auto o = [](Vec2 p, Vec2 q, Vec2 r) { return (q.x - p.x) * (r.z - p.z) - (q.z - p.z) * (r.x - p.x); };
  return o(c, d, a) * o(c, d, b) < -1e-9 && o(a, b, c) * o(a, b, d) < -1e-9;
}
bool cross(const Polyline &a, const Polyline &b) {
  for (size_t i = 0; i + 1 < a.pts.size(); i++)
    for (size_t j = 0; j + 1 < b.pts.size(); j++)
      if (segX(a.pts[i], a.pts[i + 1], b.pts[j], b.pts[j + 1])) return true;
  return false;
}

// ── Shapes ─────────────────────────────────────────────────────────────────
std::array<Vec2, 4> corners(const Shape &b) {
  Vec2 u = fwd(b.yaw) * b.u, v = leftOfYaw(b.yaw) * b.v;
  return {b.c + u + v, b.c + u - v, b.c - u - v, b.c - u + v};
}
bool inBox(Vec2 p, const Shape &b, double eps) {
  Vec2 r = p - b.c;
  return std::abs(dot(r, fwd(b.yaw))) <= b.u + eps && std::abs(dot(r, leftOfYaw(b.yaw))) <= b.v + eps;
}
Vec2 closestOnBox(Vec2 p, const Shape &b) {
  Vec2 u = fwd(b.yaw), v = leftOfYaw(b.yaw), r = p - b.c;
  return b.c + u * clampd(dot(r, u), -b.u, b.u) + v * clampd(dot(r, v), -b.v, b.v);
}
static bool boxBox(const Shape &a, const Shape &b, Contact &out) {
  Vec2 ax[4] = {fwd(a.yaw), leftOfYaw(a.yaw), fwd(b.yaw), leftOfYaw(b.yaw)};
  double best = INF;
  Vec2 n;
  auto span = [](const Shape &s, Vec2 x) { return std::abs(dot(fwd(s.yaw), x)) * s.u + std::abs(dot(leftOfYaw(s.yaw), x)) * s.v; };
  for (Vec2 x : ax) {
    double ca = dot(a.c, x), cb = dot(b.c, x), ra = span(a, x), rb = span(b, x);
    double o = std::min(ca + ra, cb + rb) - std::max(ca - ra, cb - rb);
    if (o <= 0) return false;
    if (o < best) best = o, n = x;
  }
  if (dot(a.c - b.c, n) < 0) n = n * -1;
  auto ca = corners(a);
  Vec2 p = ca[0];
  double m = INF;
  for (Vec2 c : ca)
    if (dot(c, n) < m) m = dot(c, n), p = c;
  if (!inBox(p, b)) {
    double q = -INF;
    for (Vec2 c : corners(b))
      if (dot(c, n) > q && inBox(c, a)) q = dot(c, n), p = c;
  }
  out = {n, p, best};
  return true;
}
bool collide(const Shape &a, const Shape &s, Contact &out) {
  if (!s.circle) return boxBox(a, s, out);
  Vec2 q = closestOnBox(s.c, a), d = q - s.c;
  double e = len(d);
  if (e >= s.r) return false;
  if (e > 1e-9) { out = {d * (1 / e), q, s.r - e}; return true; }
  Vec2 u = fwd(a.yaw), v = leftOfYaw(a.yaw), r = s.c - a.c;
  double pu = dot(r, u), pv = dot(r, v), du = a.u - std::abs(pu), dv = a.v - std::abs(pv);
  if (du < dv) out = {u * (pu > 0 ? -1 : 1), s.c, du + s.r};
  else out = {v * (pv > 0 ? -1 : 1), s.c, dv + s.r};
  return true;
}
void SpatialHash::insert(const std::string &tag, const Shape &s, double y0, double y1) {
  int id = (int)all.size();
  all.push_back({id + 1, tag, s, y0, y1});
  double r = s.bound();
  for (int i = (int)std::floor((s.c.x - r) / 16); i <= (int)std::floor((s.c.x + r) / 16); i++)
    for (int j = (int)std::floor((s.c.z - r) / 16); j <= (int)std::floor((s.c.z + r) / 16); j++) cells[((int64_t)i << 32) ^ (uint32_t)j].push_back(id);
}

// ── Signals ────────────────────────────────────────────────────────────────
static const Phase PUSH_IDLE{INF, Aspect::Green, Aspect::Red, 0};
static const Phase PUSH_SEQ[4] = {{3, Aspect::Yellow, Aspect::Red, 0}, {2, Aspect::Red, Aspect::Red, 0}, {14, Aspect::Red, Aspect::Green, 0}, {2, Aspect::Red, Aspect::Red, 0}};
Phase Signal::phaseAt(double t, int *index, double *remaining) const {
  auto give = [&](int i, const Phase &p, double r) { if (index) *index = i; if (remaining) *remaining = r; return p; };
  if (push) {
    if (cycleStart < 0) return give(0, PUSH_IDLE, INF);
    if (t < cycleStart) return give(0, PUSH_IDLE, cycleStart - t);
    double c = t - cycleStart;
    for (int i = 0; i < 4; i++) {
      if (c < PUSH_SEQ[i].dur) return give(i + 1, PUSH_SEQ[i], PUSH_SEQ[i].dur - c);
      c -= PUSH_SEQ[i].dur;
    }
    return give(0, PUSH_IDLE, INF);
  }
  double c = std::fmod(t + offset, cycle);
  if (c < 0) c += cycle;
  for (size_t i = 0; i < phases.size(); i++) {
    if (c < phases[i].dur) return give((int)i, phases[i], phases[i].dur - c);
    c -= phases[i].dur;
  }
  return give(0, phases[0], phases[0].dur);
}
double Signal::timeToChange(int g, double t) const {
  int i;
  double r;
  Phase p = phaseAt(t, &i, &r);
  auto of = [g](const Phase &q) { return seen(q, g); };
  Aspect now = of(p);
  if (push) {
    if (r == INF) return INF;
    double acc = r;
    for (int k = i; k < 4; k++) {
      if (of(PUSH_SEQ[k]) != now) return acc;
      acc += PUSH_SEQ[k].dur;
    }
    return of(PUSH_IDLE) != now ? acc : INF;
  }
  double acc = r;
  for (size_t k = 1; k <= phases.size(); k++) {
    const Phase &q = phases[((size_t)i + k) % phases.size()];
    if (of(q) != now) return acc;
    acc += q.dur;
  }
  return INF;
}
bool Signal::request(double t) {
  if (!push || pending(t)) return false;
  if (cycleStart >= 0) carGreenSince = cycleStart + 21;
  cycleStart = std::max(t + 3, carGreenSince + 25);
  requests++;
  return true;
}
bool Signal::press(int g, double t) {
  if (wanted >> g & 1 || aspect(g, t) == Aspect::Green) return false;
  wanted |= 1 << g, requests += !push;
  serve(t);
  return true;
}
void Signal::serve(double t) {
  for (int g = 0; g < 5; g++) if (wanted >> g & 1 && aspect(g, t) == Aspect::Green) wanted &= ~(1 << g);
  if (!wanted) return;
  if (push) { request(t); return; }
  double left;
  const Phase p = phaseAt(t, nullptr, &left);
  const int go = p.a == Aspect::Green || (p.arrow == 1 && p.ways & 1) ? 1 : p.b == Aspect::Green || (p.arrow == 2 && p.ways & 1) ? 2 : 0; // whose main green it is
  if (!go) return;
  bool inWay = false;
  for (int g = 2; g < 5; g++) inWay |= (wanted >> g & 1) && g - 2 != go;
  const double fair = std::max(10.0, p.dur * 0.6), rest = std::max(3.0, fair - (p.dur - left));
  if (inWay && left > rest) offset += left - rest;
}

// ── Map ────────────────────────────────────────────────────────────────────
static Vec2 v2(const Json &j) { return {j["x"].num(), j["z"].num()}; }
void Map::load(const std::string &text) {
  std::vector<std::pair<std::string, Json>> shared;
  for (auto &p : j.o)
    for (const char *k : {"rules", "fines", "advice", "vehicles", "lessons", "quiz", "signNames"})
      if (p.first == k) shared.push_back(std::move(p));
  *this = Map{};
  j = Json::parse(text.data(), text.size());
  for (auto &p : shared)
    if (!j.has(p.first.c_str())) j.o.push_back(std::move(p));
  const Json &m = j["map"];
  min = v2(m["bounds"]["min"]);
  max = v2(m["bounds"]["max"]);
  spawn = v2(m["spawn"]["position"]);
  spawnYaw = m["spawn"]["yaw"].num();
  for (auto &h : m["hills"].a) {
    Hill q{h["h"].num(), h.has("x"), h.has("z"), {}, {}};
    for (size_t i = 0; i < 4; i++) q.x[i] = h["x"][i].num(), q.z[i] = h["z"][i].num();
    hills.push_back(q);
  }
  for (auto &r : j["roads"].a) {
    Road q;
    const Json &d = r["def"];
    q.id = d["id"].str(), q.from = d["from"].str(), q.to = d["to"].str(), q.name = d["name"].str(), q.nameJa = d["nameJa"].str(), q.kind = d["kind"].str();
    q.dir = v2(r["dir"]), q.left = v2(r["left"]), q.start = v2(r["start"]), q.end = v2(r["end"]), q.fullStart = v2(r["fullStart"]);
    q.length = r["length"].num(), q.fullLength = r["fullLength"].num(), q.halfWidth = r["halfWidth"].num(), q.laneHalfWidth = r["laneHalfWidth"].num();
    q.flareStart = r["flareStart"].num(), q.flareEnd = r["flareEnd"].num();
    q.lanes = d["lanesPerDirection"].i(1), q.laneWidth = d["laneWidth"].num(), q.shoulder = d["shoulderWidth"].num(), q.sidewalk = d["sidewalkWidth"].num(), q.limit = d["speedLimitKmh"].num(), q.busy = d["busy"].num(1), q.yellow = d["centreLine"].str() == "yellow-solid";
    if (const Json &o = d["over"]) q.over = true, q.rise = o["h"].num(), q.up0 = o["up0"].num(), q.up1 = o["up1"].num(), q.down0 = o["down0"].num(), q.down1 = o["down1"].num();
    roads.push_back(q);
  }
  for (auto &i : j["intersections"].a) {
    Junction q;
    q.id = i["id"].str(), q.c = v2(i["def"]["position"]);
    q.halfX = i["halfX"].num(), q.halfZ = i["halfZ"].num(), q.coreX = i["coreX"].num(), q.coreZ = i["coreZ"].num();
    for (auto &a : i["arms"].a) (a.s == "+x" ? q.px : a.s == "-x" ? q.nx : a.s == "+z" ? q.pz : q.nz) = true;
    q.limit = INF;
    for (auto &r : i["roads"].a) {
      q.roads.push_back(r.s);
      if (auto *rd = road(r.s)) q.limit = std::min(q.limit, rd->limit);
    }
    junctions.push_back(q);
    const Json &t = i["def"]["signalTiming"];
    if (i["def"]["control"].str() == "signal" && t) {
      Signal s;
      s.id = q.id;
      s.offset = s.offset0 = t["offset"].num();
      double ar = t["rightArrow"].num();
      const bool all = t["arrows"].b();
      auto go = [&](int g, double dur) { return all ? Phase{dur, Aspect::Red, Aspect::Red, g + 1, false, 3} : Phase{dur, g ? Aspect::Red : Aspect::Green, g ? Aspect::Green : Aspect::Red, 0}; };
      // The arrow ends with a yellow of its own, as it does on the road: nobody can stop on the spot
      const double red = t["allRed"].num(), warn = ar > 2 && red >= 2 ? 2 : 0;
      auto off = [&](int g) { return Phase{warn, g ? Aspect::Red : Aspect::Yellow, g ? Aspect::Yellow : Aspect::Red, 0}; };
      Phase p[] = {go(0, t["greenA"].num()), {t["yellow"].num(), Aspect::Yellow, Aspect::Red, 0}, {ar, Aspect::Red, Aspect::Red, 1}, off(0), {red - warn / 2, Aspect::Red, Aspect::Red, 0},
                    go(1, t["greenB"].num()), {t["yellow"].num(), Aspect::Red, Aspect::Yellow, 0}, {ar, Aspect::Red, Aspect::Red, 2}, off(1), {red - warn / 2, Aspect::Red, Aspect::Red, 0}, {t["scramble"].num(0), Aspect::Red, Aspect::Red, 0, true}, {t["scramble"].num(0) > 0 ? 3.0 : 0.0, Aspect::Red, Aspect::Red, 0}};
      for (auto &x : p)
        if (x.dur > 0) s.phases.push_back(x), s.cycle += x.dur;
      s.allArrows = all, s.hasArrow = ar > 0, s.scramble = t["scramble"].num(0) > 0;
      signals[q.id] = s;
    }
  }
  for (auto &c : j["corners"].a) {
    Corner q;
    q.ix = c["ix"].str(), q.sx = c["sx"].i(), q.sz = c["sz"].i(), q.r = c["r"].num(), q.walk = c["walk"].num(), q.c = v2(c["centre"]);
    if (c["outer"]) q.outer = true, q.ox = c["outer"]["x"].num(), q.oz = c["outer"]["z"].num();
    corners.push_back(q);
  }
  for (auto &a : j["approaches"].a) {
    ApproachDef q;
    q.id = a["id"].str(), q.ix = a["intersectionId"].str(), q.road = a["roadId"].str();
    q.signal = a["control"].str() == "signal", q.stop = a["control"].str() == "stop";
    q.hasGroup = a.has("signalGroup"), q.group = a["signalGroup"].str() == "B";
    q.dir = v2(a["inboundDir"]), q.line = v2(a["stopLineCenter"]), q.box = v2(a["boxEdgeCenter"]);
    q.half = a["stopLineHalfSpan"].num(), q.lanes = a["lanes"].i(), q.laneWidth = a["laneWidth"].num();
    approaches.push_back(q);
  }
  for (auto &c : j["crosswalks"].a) {
    Crosswalk q{c["id"].str(), c["intersectionId"].str(), c["roadId"].str(), v2(c["center"]), v2(c["roadDir"]), c["width"].num(), c["halfSpan"].num(), c["midblock"].b(), c["pushButton"].b()};
    crosswalks.push_back(q);
    if (q.push) {
      Signal s;
      s.id = q.id;
      s.push = true;
      signals[q.id] = s;
    }
  }
  for (auto &l : j["lanes"].a) {
    PathEl e;
    for (auto &p : l["points"].a) e.pts.push_back(v2(p));
    e.build();
    e.id = l["id"].i(), e.lane = l["kind"].str() == "lane", e.limit = l["speedLimit"].num();
    for (auto &n : l["next"].a) e.next.push_back(n.i());
    for (auto &n : l["conflicts"].a) e.conflicts.push_back(n.i());
    for (auto &n : l["yieldsTo"].a) e.yields.push_back(n.i());
    e.road = l["roadId"].str(), e.toIx = l["toIx"].str(), e.ix = l["intersectionId"].str();
    e.side = l["side"].str() == "against" ? -1 : 1, e.laneNo = l["lane"].i(1), e.lanes = l["lanes"].i(1);
    if (l.has("approach"))
      for (size_t k = 0; k < approaches.size(); k++)
        if (approaches[k].id == l["approach"].str()) e.approach = (int)k;
    if (l.has("stopS")) e.stopS = l["stopS"].num();
    for (auto &c : l["crosswalks"].a) e.cws.push_back({c["id"].str(), c["s0"].num(), c["s1"].num()});
    e.turn = l["turn"].str() == "left" ? 1 : l["turn"].str() == "right" ? 2 : 0;
    e.bend = l["bend"].num();
    for (size_t k = 0; k < roads.size(); k++)
      if (roads[k].over && roads[k].id == e.road) e.over = (int)k;
    e.fromLane = l["fromLane"].i(-1), e.toLane = l["toLane"].i(-1);
    lanes.push_back(std::move(e));
  }
  for (auto &c : j["course"].a) {
    CoursePiece q;
    const Json &d = c["def"];
    q.j = &d;
    q.id = d["id"].str(), q.kind = d["kind"].str(), q.name = d["name"].str(), q.nameJa = d["nameJa"].str(), q.width = d["width"].num(), q.limit = d["speedLimitKmh"].num();
    for (auto &p : d["points"].a) q.line.pts.push_back(v2(p));
    q.line.build();
    if (const Json &h = d["hill"]) q.hill = true, q.up0 = h["up0"].num(), q.up1 = h["up1"].num(), q.down0 = h["down0"].num(), q.down1 = h["down1"].num(), q.rise = h["rise"].num();
    course.push_back(q);
  }
  green = j["map"]["id"].str() == "jp-school-01" || j["map"]["id"].str() == "jp-country-01";
  for (auto &a : j["groundAreas"].a) areas.push_back({a["kind"].str(), a["minX"].num(), a["maxX"].num(), a["minZ"].num(), a["maxZ"].num()});
  for (auto &r : j["rivers"].a) water.push_back({r["minX"].num(), r["maxX"].num(), r["minZ"].num(), r["maxZ"].num()});
  for (auto &t : m["tunnels"].a)
    if (auto *r = road(t["roadId"].str())) tunnels.push_back({r->fullStart + r->dir * ((t["s0"].num() + t["s1"].num()) / 2), r->dir, (t["s1"].num() - t["s0"].num()) / 2, r->halfWidth + r->sidewalk + 1});
  for (auto &b : j["buildings"].a) if (b["type"].str() == "konbini") stores.push_back({b["minX"].num(), b["maxX"].num(), b["minZ"].num(), b["maxZ"].num()});
  for (auto &q : j["entrances"].a) entrances.push_back({v2(q["c"]), v2(q["along"]), v2(q["out"]), q["half"].num(), q["deep"].num()});
  for (auto &q : j["services"].a) {
    Service v;
    const std::string &k = q["kind"].str();
    v.kind = k == "fuel" ? Service::Fuel : k == "konbini" ? Service::Konbini : k == "vending" ? Service::Vending : Service::Phone;
    v.p = v2(q["pos"]), v.name = {q["nameJa"].str(), q["name"].str()}, v.price = q["price"].i(170);
    services.push_back(v);
  }
  for (auto &o : j["obstacles"].a) {
    const Json &s = o["shape"];
    Shape q;
    q.circle = s["kind"].str() == "circle";
    q.c = v2(s["center"]);
    if (q.circle) q.r = s["radius"].num();
    else q.u = s["halfU"].num(), q.v = s["halfV"].num(), q.yaw = s["yaw"].num();
    const std::string &tag = o["tag"].str();
    obstacles.insert(tag, q, -INF, tag == "building" ? INF : land(q.c) + 5);
  }
  // Flyovers: parapets on both sides, the solid ends of the ramps and the pillars
  for (auto &r : roads) {
    if (!r.over) continue;
    constexpr double OPEN = 4.2, DECK = 0.9;
    auto at = [&](double s, double t) { return r.fullStart + r.dir * s + r.left * t; };
    const double yaw = yawOf(r.dir), s0 = dot(r.start - r.fullStart, r.dir);
    double ends[2] = {0, 0};
    for (double s = std::max(s0, r.up0); s < std::min(s0 + r.length, r.down1); s += 3) {
      double e = overHeight(r, s + 1.5), y = land(at(s + 1.5, 0));
      if (e >= OPEN) ends[1] = s + 3, ends[0] = ends[0] ? ends[0] : s;
      if (e < 0.25) continue;
      for (int t : {-1, 1}) obstacles.insert("guardrail", {false, at(s + 1.5, t * (r.halfWidth - 0.125)), 1.55, 0.125, yaw}, e >= OPEN ? y + e - DECK - 0.4 : -INF, y + e + 1.2);
    }
    for (int i = 0; i < 2; i++) obstacles.insert("guardrail", {false, at(ends[i], 0), 0.2, r.halfWidth, yaw}, -INF, land(at(ends[i], 0)) + OPEN - DECK - 0.5);
    for (auto &q : roads) {
      if (&q == &r || std::abs(dot(q.dir, r.dir)) > 0.5) continue;
      double s = dot(q.fullStart - r.fullStart, r.dir), u = dot(r.fullStart - q.fullStart, q.dir);
      if (s < ends[0] || s > ends[1] || u < 0 || u > q.fullLength) continue;
      for (int f : {-1, 1}) {
        double c = s + f * (q.halfWidth + q.sidewalk + 1), e = std::min(overHeight(r, c - 0.8), overHeight(r, c + 0.8));
        if (e >= OPEN) obstacles.insert("pole", {false, at(c, 0), 0.55, r.halfWidth - 0.9, yaw}, -INF, land(at(c, 0)) + e - DECK);
      }
    }
  }
  bridges.clear();
  for (auto &p : j["props"].a) if (p["kind"].str() == "footbridge") bridges.push_back({{p["pos"]["x"].num(), p["pos"]["z"].num()}, p["yaw"].num(), p["span"].num() / 2 - 0.9});
}
double Map::inTunnel(Vec2 p) const {
  double k = 0;
  for (auto &t : tunnels) {
    double s = t.half - std::abs(dot(p - t.c, t.dir));
    if (s > 0 && std::abs(dot(p - t.c, leftOf(t.dir))) < t.side) k = std::max(k, std::min(1.0, s / 14));
  }
  return k;
}
const Road *Map::road(const std::string &id) const {
  for (auto &r : roads)
    if (r.id == id) return &r;
  return nullptr;
}
int Map::cornerAt(Vec2 p, int &on) const {
  for (size_t i = 0; i < corners.size(); i++) {
    const Corner &c = corners[i];
    double du = c.sx * (c.c.x - p.x), dv = c.sz * (c.c.z - p.z);
    if (du < 0 || dv < 0) continue;
    double d = std::hypot(du, dv);
    if (c.outer) {
      if (du > c.ox || dv > c.oz) continue;
      if (d < c.r) { on = d > c.r - c.walk ? 1 : 2; return (int)i; }
      double e = std::hypot(du / c.ox, dv / c.oz);
      on = e <= 1 ? 0 : (e - 1) * c.ox < c.walk ? 1 : 2;
      return (int)i;
    }
    if (du < c.r && dv < c.r && d >= c.r) { on = 0; return (int)i; }
  }
  return -1;
}
const Road *Map::deckAt(Vec2 p, double y, double &e) const {
  for (auto &r : roads) {
    if (!r.over || std::abs(dot(p - r.fullStart, r.left)) > r.halfWidth) continue;
    double s = dot(p - r.start, r.dir);
    if (s < 0 || s > r.length) continue;
    e = overHeight(r, dot(p - r.fullStart, r.dir));
    if (e < 2.5 || y - land(p) > e - 2.5) return &r;
  }
  return nullptr;
}
Location Map::locate(Vec2 p, double y) const {
  Location l;
  auto on1 = [&](const Road &r, double t) {
    double at = std::abs(t);
    l.kind = Place::Road;
    l.road = r.id;
    l.side = t >= 0 ? 1 : -1;
    l.lane = at <= r.laneHalfWidth ? r.lanes - (int)std::floor(at / r.laneWidth) : 0;
    l.limit = r.limit;
    l.lateral = t;
    return l;
  };
  double e;
  if (const Road *r = deckAt(p, y, e)) return on1(*r, dot(p - r->start, r->left));
  int on = 0, k = cornerAt(p, on);
  if (k >= 0) {
    if (on == 0) {
      l.kind = Place::Intersection;
      l.ix = corners[(size_t)k].ix;
      for (auto &x : junctions)
        if (x.id == l.ix) l.limit = x.limit;
      l.bend = corners[(size_t)k].outer;
    } else if (on == 1) l.kind = Place::Sidewalk;
    return l;
  }
  for (auto &x : junctions) {
    double dx = std::abs(p.x - x.c.x), dz = std::abs(p.z - x.c.z);
    if (dx > x.halfX || dz > x.halfZ) continue;
    bool core = dx <= x.coreX && dz <= x.coreZ;
    bool mouth = (dx > x.coreX && dz <= x.coreZ && (p.x > x.c.x ? x.px : x.nx)) || (dz > x.coreZ && dx <= x.coreX && (p.z > x.c.z ? x.pz : x.nz));
    if (!core && !mouth) continue;
    l.kind = Place::Intersection;
    l.ix = x.id;
    l.limit = x.limit;
    return l;
  }
  for (auto &r : roads) {
    Vec2 q = p - r.start;
    double s = dot(q, r.dir);
    if (s < -r.flareStart || s > r.length + r.flareEnd) continue;
    double t = dot(q, r.left), at = std::abs(t);
    if (at <= r.halfWidth && s >= 0 && s <= r.length) {
      if (r.over) continue; // you are under it
      return on1(r, t);
    }
    if (at <= r.halfWidth + r.sidewalk) {
      if (r.over) { // another road may pass here, below
        if (l.kind == Place::Offroad) l.kind = Place::Sidewalk, l.road = r.id, l.lateral = t;
        continue;
      }
      l.kind = Place::Sidewalk;
      l.road = r.id;
      l.lateral = t;
      return l;
    }
  }
  return l;
}
static double halfWidthAt(const CoursePiece &c, double s) {
  constexpr double R = 3.5;
  double d = std::max(0.0, std::min(s, c.line.length - s));
  return c.width / 2 + (d < R ? R - std::sqrt(R * R - (R - d) * (R - d)) : 0);
}
bool Map::courseAt(Vec2 p, CourseHit &out) const {
  bool any = false;
  for (auto &c : course) {
    auto [s, d] = c.line.project(p);
    if (c.kind == "crank")
      for (size_t i = 1; i + 1 < c.line.pts.size(); i++) d = std::min(d, std::max(std::abs(p.x - c.line.pts[i].x), std::abs(p.z - c.line.pts[i].z)));
    double h = halfWidthAt(c, s);
    if (d > h + 1.6) continue;
    if ((s <= 0.01 || s >= c.line.length - 0.01) && d > h) continue;
    if (!any || d - c.width / 2 < out.dist - out.piece->width / 2) out = {&c, s, d, std::max(0.0, d - h), d <= h}, any = true;
  }
  return any;
}
double Map::hillHeight(const CoursePiece &c, double s) {
  if (!c.hill || s < c.up0) return 0;
  auto ease = [](double t) { return 0.5 - 0.5 * std::cos(PI * clampd(t, 0, 1)); };
  if (s < c.up1) return c.rise * ease((s - c.up0) / (c.up1 - c.up0));
  if (s < c.down0) return c.rise;
  if (s < c.down1) return c.rise * (1 - ease((s - c.down0) / (c.down1 - c.down0)));
  return 0;
}
double Map::entrance(Vec2 p) const {
  for (auto &m : entrances)
    if (Vec2 r = p - m.c; std::abs(r.x) + std::abs(r.z) < 60 && std::abs(dot(r, m.along)) < m.half)
      if (double d = dot(r, m.out); d > -0.5 && d < m.deep + 0.5) return d;
  return NAN;
}
const Service *Map::service(Vec2 p, int kind, double within) const {
  const Service *best = nullptr;
  for (auto &v : services)
    if (double d = dist(v.p, p); v.kind == kind && d < within) within = d, best = &v;
  return best;
}
bool Footbridge::step(Vec2 from, Vec2 &to) const {
  Vec2 a = local(from), b = local(to);
  if (b.z < FOOT - 0.35) return false;
  const double R = 0.26, side = b.x < 0 ? -1 : 1, land = DECK - HALF; // land: where the landing meets the deck
  const bool before = a.z >= land + R;                                  // came from the deck
  bool stair = b.z < land + R;
  if (stair && before && std::abs(std::abs(b.x) - sx) > STAIR - R) b.z = land + R, stair = false;
  if (stair) b.x = side * clampd(std::abs(b.x), sx - STAIR + R, sx + STAIR - R);
  else b.z = std::min(b.z, DECK + HALF - R), b.x = clampd(b.x, -sx - STAIR + R, sx + STAIR - R);
  to = world(b);
  return true;
}
double Map::groundHeight(Vec2 p, double y) const {
  CourseHit h;
  double e;
  if (deckAt(p, y, e)) return land(p) + e;
  if (courseAt(p, h) && h.paved) return land(p) + CURB * clampd(std::min(h.s, h.piece->line.length - h.s) / 3, 0, 1) + hillHeight(*h.piece, h.s);
  auto l = locate(p);
  return land(p) + (l.kind == Place::Road || l.kind == Place::Intersection ? 0 : CURB);
}
double Map::wheelHeight(Vec2 p, bool &soft, double y) const {
  soft = false;
  auto l = locate(p, y);
  if (l.kind == Place::Road || l.kind == Place::Intersection) {
    const double d = l.kind == Place::Road && !entrances.empty() ? entrance(p) : NAN;
    return std::isnan(d) ? 0 : CURB * clampd((d + 0.5) / 0.5, 0, 1);
  }
  CourseHit h;
  if (courseAt(p, h)) {
    double in = clampd(std::min(h.s, h.piece->line.length - h.s) / 3, 0, 1);
    if (h.paved) return CURB * in;
    if (h.over < 0.28) return CURB + 0.11 * in;
  }
  if (l.kind != Place::Sidewalk) soft = lawn(p.x, p.z);
  return CURB;
}
double Map::gradeAt(Vec2 p, double yaw, double y) const {
  CourseHit h;
  Vec2 f = fwd(yaw) * 0.5;
  double e = 0, rise = hills.empty() ? 0 : land(p + f) - land(p - f);
  if (const Road *r = deckAt(p, y, e)) {
    double s = dot(p - r->fullStart, r->dir);
    rise += (overHeight(*r, s + 0.5) - overHeight(*r, s - 0.5)) * dot(f, r->dir) * 2;
  }
  if (!courseAt(p, h) || !h.piece->hill) return std::atan(rise);
  double dh = hillHeight(*h.piece, h.s + 0.5) - hillHeight(*h.piece, h.s - 0.5);
  return std::atan(rise + dh * std::cos(yaw - h.piece->line.at(h.s).yaw));
}
Location Map::locateAny(Vec2 p, double y) const {
  CourseHit h;
  if (courseAt(p, h) && h.paved) {
    Location l;
    l.kind = Place::Course;
    l.limit = h.piece->limit;
    l.course = h.piece->id;
    return l;
  }
  Location l = locate(p, y);
  if (l.kind == Place::Offroad || l.kind == Place::Sidewalk)
    for (auto &a : areas)
      if (a.kind == "asphalt_lot" && p.x >= a.x0 && p.x <= a.x1 && p.z >= a.z0 && p.z <= a.z1) {
        l.kind = Place::ParkingLot;
        l.limit = -1;
        break;
      }
  return l;
}
bool Map::lawn(double x, double z) const {
  if (x < min.x || x > max.x || z < min.z || z > max.z) return false;
  Vec2 p{x, z};
  Location l = locateAny(p);
  if (l.kind != Place::Offroad) return false;
  CourseHit h;
  if (courseAt(p, h)) return false;
  // The driving school and the countryside are green all over; in the towns the plots are paved, and only parks are lawns.
  bool lawn = green;
  for (auto &a : areas) {
    if (a.kind == "park_grass") lawn |= x >= a.x0 + 0.3 && x <= a.x1 - 0.3 && z >= a.z0 + 0.3 && z <= a.z1 - 0.3;
    else if (x >= a.x0 - 0.4 && x <= a.x1 + 0.4 && z >= a.z0 - 0.4 && z <= a.z1 + 0.4) return false;
  }
  if (!lawn) return false;
  for (auto &w : water)
    if (x > w[0] - 1.5 && x < w[1] + 1.5 && z > w[2] - 1.5 && z < w[3] + 1.5) return false;
  bool hit = false;
  obstacles.query(p, 1.0, [&](const Obstacle &o) { if (!o.shape.circle && inBox(p, o.shape, 0.6)) hit = true; });
  return !hit;
}
} // namespace sim
