#include "train.h"
namespace sim {
static double round(double s, double L) { s = std::fmod(s, L); return s < 0 ? s + L : s; }
void Track::loop(const std::vector<Vec2> &c, double radius, double o) { // the same as railPath() in workshop/src/simulation/world/railway.ts
  const size_t n = c.size();
  std::vector<Part> bends(n);
  std::vector<Vec2> ends(n);
  for (size_t i = 0; i < n; i++) {
    const Vec2 a = c[(i + n - 1) % n], p = c[i], b = c[(i + 1) % n];
    const double l0 = dist(a, p), l1 = dist(p, b), y0 = yawOf(p - a), y1 = yawOf(b - p), turn = wrap(y1 - y0), k = std::tan(std::abs(turn) / 2);
    const double r = std::min(radius, std::min(l0, l1) / 2 / k), R = turn < 0 ? r + o : r - o; // the outside lies to the left
    bends[i] = {p - fwd(y0) * (r * k) + leftOfYaw(y0) * o, y0, 0, R * std::abs(turn), turn < 0 ? -R : R};
    ends[i] = p + fwd(y1) * (r * k) + leftOfYaw(y1) * o;
  }
  parts.clear(), length = 0;
  auto add = [&](Part q) { q.from = length, length += q.length; if (q.length > 1e-6) parts.push_back(q); };
  for (size_t i = 0; i < n; i++) {
    const Part &next = bends[(i + 1) % n];
    add({ends[i], next.yaw, 0, dist(ends[i], next.p), 0}), add(next);
  }
}
Pose Track::at(double s) const {
  s = round(back ? length - s : s, length);
  size_t i = parts.size() - 1;
  while (i > 0 && parts[i].from > s) i--;
  const Part &q = parts[i];
  s -= q.from;
  const double yaw = q.r ? q.yaw + s / q.r : q.yaw;
  const Vec2 p = q.r ? q.p + (leftOfYaw(q.yaw) - leftOfYaw(yaw)) * q.r : q.p + fwd(yaw) * s;
  return {p.x, p.z, wrap(back ? yaw + PI : yaw)};
}
double Track::near(Vec2 p) const {
  double best = 0, d = INF;
  auto look = [&](double s) { if (double e = dist(at(s).p(), p); e < d) d = e, best = s; };
  for (double s = 0; s < length; s += 2) look(s);
  for (double w = 1; w > 1e-4; w /= 2) { const double b = best; look(b - w), look(b + w); }
  return round(best, length);
}
const std::vector<Livery> &Railway::liveries() {
  static const std::vector<Livery> L = {
      {"green", 5, 14, 0x1fae6b, false, false},  {"orange", 5, 14, 0xf07a1e, false, false}, {"sky", 5, 12, 0x35b4ea, false, false},
      {"yellow", 5, 11, 0xf2c51d, false, false}, {"red", 5, 14, 0xe0342b, false, false},    {"purple", 5, 12, 0x8a4fd0, false, false},
      {"express", 5, 14, 0xe9f1fb, false, false}, {"freight", 5, 16, 0x9a6a4a, false, true, Livery::Cargo}, {"cream", 4, 5, 0xe8c98a, true, false, Livery::Railcar},
      {"lake", 4, 6, 0x3f8fd6, true, false, Livery::Railcar},    {"leaf", 4, 5, 0x5fae4a, true, false, Livery::Railcar},    {"freight", 5, 11, 0x9a6a4a, true, true, Livery::Cargo},
      {"shonan", 5, 14, 0xf08a24, false, false}, {"crimson", 5, 12, 0xb5253a, false, false}, {"blue", 5, 14, 0x1f63c0, false, false},
      {"retro", 5, 13, 0xe5cf9a, false, false}, {"shinkansen", 8, 16, 0xf5f7f9, false, false, Livery::Shinkansen}, {"hayate", 8, 16, 0x0f8a72, false, false, Livery::Shinkansen},
      {"komachi", 7, 16, 0xb8192b, false, false, Livery::Shinkansen}, {"steam", 5, 8, 0x5b2f22, true, false, Livery::Steam}};
  return L;
}
void Railway::init(const Map &m, uint32_t seed) {
  *this = {};
  rng = Rng(seed);
  const Json &j = m.j["map"];
  for (auto &w : j["railways"].a) {
    RailLine l;
    l.half = w["double"].b() ? 2 : 0, l.top = w["kmh"].num(54) / 3.6, l.high = w["deck"].num(0) > 0, l.wires = !w["rural"].b();
    std::vector<Vec2> corners;
    for (auto &q : w["path"].a) corners.push_back({q[0].num(), q[1].num()});
    l.y = l.high ? w["deck"].num() : m.land(corners[0]);
    if (!l.high) for (Vec2 q : corners) reach = std::max({reach, q.x + l.half - m.max.x, m.min.x - q.x + l.half});
    for (int k = 0; k < (l.half ? 2 : 1); k++) {
      Track t;
      t.line = (int)lines.size(), t.side = k, t.back = k == 1; // trains keep left, so the outer track goes clockwise
      t.loop(corners, w["radius"].num(), k ? -l.half : l.half);
      tracks.push_back(t);
      if (k) continue;
      for (double u = 0; u < t.length; u += 12) {
        auto p = [&](double a) { Pose q = t.at(a); return q.p() - leftOfYaw(q.yaw) * l.half; };
        shape.push_back({p(u), p(std::min(u + 12, t.length))});
      }
    }
    lines.push_back(l);
  }
  has = !lines.empty();
  for (auto &w : j["railLinks"].a) {
    links.push_back({w["deck"].num(0) > 0, {}});
    for (auto &q : w["line"].a) links.back().second.push_back({q["x"].num(), q["z"].num()});
  }
  for (auto &q : j["railCrossings"].a) {
    const Road *rd = m.road(q["roadId"].str());
    if (!rd) continue;
    RailCrossing c;
    c.road = rd->id, c.s = q["s"].num(), c.c = rd->fullStart + rd->dir * c.s, c.dir = rd->dir;
    c.half = rd->halfWidth, c.walk = rd->halfWidth + rd->sidewalk, c.reach = q["width"].num() / 2 + 1.5;
    for (auto &t : tracks) {
      const RailLine &l = lines[(size_t)t.line];
      const double at = l.high ? 0 : t.near(c.c);
      if (l.high || dist(t.at(at).p(), c.c) > l.half + 1) continue;
      c.real = true, c.line = t.line, c.y = l.y, c.band = 2 + l.half, c.at[t.side] = at;
    }
    crossings.push_back(c);
  }
  if (!has) return;
  seen.assign(liveries().size(), 0);
  // Each drive has other trains.
  size_t first = 0; // track of the line
  for (size_t w = 0; w < lines.size(); w++) {
    const Json &def = j["railways"][w];
    const size_t wide = lines[w].half ? 2 : 1;
    const int count = def["trains"].i(2);
    std::vector<int> used(wide), on(wide);
    for (int i = 0; i < count; i++) on[(size_t)i % wide]++;
    for (int i = 0; i < count; i++) {
      Train t;
      const size_t side = (size_t)i % wide;
      t.track = (int)(first + side);
      const double L = tracks[(size_t)t.track].length;
      choose(t);
      t.s = t.prev = L * (used[side]++ + rng.next() * 0.5) / on[side];
      trains.push_back(t);
    }
    first += wide;
  }
  for (auto &t : trains) t.v = top(t), t.age = rng.next() * 40;
  for (int i = 0; i < 1600; i++) update(0.05, [](auto &) { return false; }); // they have been running for a while: every barrier is where it belongs
}
/** Another kind each time: first those that are not on the map now, then those that have not come for the longest time. */
void Railway::choose(Train &t) {
  const auto &L = liveries();
  int now[5] = {};
  for (auto &o : trains) if (&o != &t) now[L[(size_t)o.look].kind]++;
  double best = INF;
  int pick = 0;
  for (size_t i = 0; i < L.size(); i++) {
    if (line(t).wires ? L[i].rural && L[i].kind != Livery::Steam : !L[i].rural) continue;
    if (t.made && (int)i == t.look) continue;
    if (double q = now[L[i].kind] * 30 + seen[i] * 12 + rng.next() * 20; q < best) best = q, pick = (int)i;
  }
  t.look = pick, seen[(size_t)pick]++;
  const Livery &l = L[(size_t)pick];
  const int fit = std::min(l.most, longest(t)); // as long as its loop allows, or a little shorter
  t.cars = std::max(l.least, fit - rng.below(1 + fit / 5));
}
int Railway::longest(const Train &t) const { // not so long that the crossings hardly open; trains on viaducts are in nobody's way
  return std::min(16, (int)(tracks[(size_t)t.track].length / (line(t).high ? 4.2 : line(t).wires ? 7 : 8) / (CAR + GAP)));
}
double Railway::top(const Train &t) const { // on a track of its own, each kind has its own speed
  static const double K[] = {1, 1.3, .85, 1, .85};
  for (auto &o : trains) if (&o != &t && o.track == t.track) return line(t).top;
  return line(t).top * K[liveries()[(size_t)t.look].kind];
}
void Railway::change(Vec2 p, double yaw) {
  for (auto &t : trains) {
    if (t.age < 45 || t.stopping) continue;
    const Track &k = tracks[(size_t)t.track];
    const int most = std::max(8, longest(t));
    bool ok = true;
    for (int i = 0; i < most && ok; i++) { // where it is, and where the longest train would reach
      const Vec2 q = k.at(t.s - i * (CAR + GAP)).p() - p;
      ok = len(q) > 260 && dot(q, fwd(yaw)) < 0;
    }
    for (auto &c : crossings) if (c.real && c.line == k.line) { const double g = ahead(t, c.at[k.side] - c.walk); ok &= g > 40 && k.length - g > most * (CAR + GAP) + 40; }
    for (auto &o : trains) if (&o != &t && o.track == t.track) ok &= round(t.s - o.s, k.length) > most * (CAR + GAP) + 200;
    if (!ok) continue;
    t.made++, t.age = 0, choose(t);
    return; // one at a time
  }
}
double RailCrossing::barReach(int i, double high) const {
  const double a = (1 - arm[i & 1]) * 1.48, L = barLength();
  return a < 0.02 ? L : std::clamp((high - 1.0) / std::tan(a), 0.0, L);
}
Shape RailCrossing::barBox(int i, double length) const {
  const Vec2 g = go(i), in = leftOf(g) * (i & 1 ? 1 : -1); // from the post to the middle of the road
  return {false, c - g * (reach - 0.27) - in * (half + 0.6) + in * (length / 2), 0.05, length / 2, yawOf(g)};
}
double Railway::ahead(const Train &t, double at) const { return round(at - t.s, tracks[(size_t)t.track].length); }
bool Railway::at(const Train &t, const RailCrossing &c, double before) const {
  const Track &k = tracks[(size_t)t.track];
  const double g = ahead(t, c.at[k.side] - c.walk);
  return k.line == c.line && (g < before || k.length - g < 2 * c.walk + length(t) + 2);
}
Pose Railway::carriage(const Train &t, int i, double alpha) const {
  const Track &k = tracks[(size_t)t.track];
  double c = t.prev + (t.s - t.prev) * alpha - CAR / 2 - i * (CAR + GAP);
  Pose a = k.at(c + 6.5), b = k.at(c - 6.5);
  return {(a.x + b.x) / 2, (a.z + b.z) / 2, yawOf(a.p() - b.p())};
}
double Railway::nearest(Vec2 p, const Train *&t, int &i, bool high) const {
  double best = INF;
  for (auto &q : trains)
    for (int k = 0; k < q.cars && (high || !line(q).high); k++)
      if (double d = dist(carriage(q, k).p(), p); d < best + CAR) // the middle first: it is quick
        if (d = dist(closestOnBox(p, box(q, k)), p); d < best) best = d, t = &q, i = k;
  return best;
}
const RailCrossing *Railway::at(Vec2 p, double wide) const {
  for (auto &c : crossings)
    if (c.real && std::abs(dot(p - c.c, c.dir)) < 6 + c.band && std::abs(dot(p - c.c, leftOf(c.dir))) < c.walk + wide) return &c;
  return nullptr;
}
void Railway::update(double dt, const std::function<bool(const RailCrossing &)> &busy) {
  if (!has) return;
  for (auto &t : trains) {
    const Track &k = tracks[(size_t)t.track];
    const double L = k.length, top = this->top(t), brake = t.v * t.v / (2 * 1.7);
    t.prev = t.s, t.stopping = false, t.age += dt;
    for (auto &c : crossings)
      if (c.real && c.line == k.line && !t.stopping)
        if (double g = ahead(t, c.at[k.side] - c.walk); g < brake + 14 && busy(c)) t.stopping = true;
    for (auto &o : trains) // never too close to the train in front
      if (&o != &t && o.track == t.track && ahead(t, o.s - length(o)) < brake + 60) t.stopping = true;
    t.clear = t.stopping ? 0 : t.clear + dt;
    t.v = t.stopping ? std::max(0.0, t.v - 2.2 * dt) : t.clear > 2 || t.v > 1 ? std::min(std::max(top, t.v - 0.8 * dt), t.v + 0.8 * dt) : t.v;
    t.s += t.v * dt;
    if (t.s >= L) t.s -= L, t.prev -= L;
  }
  for (auto &c : crossings) {
    if (!c.real) continue;
    bool close = false;
    for (auto &t : trains) {
      const Track &k = tracks[(size_t)t.track];
      if (k.line != c.line) continue;
      const double L = k.length, g = ahead(t, c.at[k.side] - c.walk);
      bool here = L - g < 2 * c.walk + length(t) + 2; // some of it is still on the road
      const double T = WARN + (c.closed ? 10 : 0), fast = std::max(top(t), t.v), up = std::min(T, (fast - t.v) / 0.8);
      const double way = std::max(7 * T, t.v * up + 0.4 * up * up + fast * (T - up)); // how far it can come in that time, gathering speed
      close |= here || g < way; // stays shut when the next one is almost here
    }
    c.closed = close;
    c.since = c.closed ? c.since + dt : 0;
    for (int k = 0; k < 2; k++) { // the way in closes first, so that nobody is locked in
      bool down = c.closed && c.since > (k ? 9.5 : 5.5);
      c.arm[k] = clampd(c.arm[k] + (down ? dt / 4.5 : -dt / 3.5), 0, 1);
    }
  }
}
} // namespace sim
