#include "train.h"
namespace sim {
static double round(double s, double L) { s = std::fmod(s, L); return s < 0 ? s + L : s; }
Pose Track::at(double s) const {
  s = round(back ? length - s : s, length);
  const double w = x1 - x0 - 2 * r, h = z1 - z0 - 2 * r, q = PI / 2 * r;
  auto out = [&](double x, double z, double yaw) { return Pose{x, z, wrap(back ? yaw + PI : yaw)}; };
  if (s < w) return out(x0 + r + s, z0, PI / 2);
  if ((s -= w) < q) return out(x1 - r + std::sin(s / r) * r, z0 + r - std::cos(s / r) * r, PI / 2 - s / r);
  if ((s -= q) < h) return out(x1, z0 + r + s, 0);
  if ((s -= h) < q) return out(x1 - r + std::cos(s / r) * r, z1 - r + std::sin(s / r) * r, -s / r);
  if ((s -= q) < w) return out(x1 - r - s, z1, -PI / 2);
  if ((s -= w) < q) return out(x0 + r - std::sin(s / r) * r, z1 - r + std::cos(s / r) * r, -PI / 2 - s / r);
  if ((s -= q) < h) return out(x0, z1 - r - s, PI);
  s -= h;
  return out(x0 + r - std::cos(s / r) * r, z0 + r - std::sin(s / r) * r, PI - s / r);
}
double Track::on(double x, bool south) const {
  const double w = x1 - x0 - 2 * r, h = z1 - z0 - 2 * r;
  double s = south ? w + PI * r + h + (x1 - r - x) : x - x0 - r;
  return round(back ? length - s : s, length);
}
const std::vector<Livery> &Railway::liveries() {
  static const std::vector<Livery> L = {
      {"green", 3, 8, 0x1fae6b, false, false},  {"orange", 4, 8, 0xf07a1e, false, false}, {"sky", 3, 6, 0x35b4ea, false, false},
      {"yellow", 2, 5, 0xf2c51d, false, false}, {"red", 4, 8, 0xe0342b, false, false},    {"purple", 3, 6, 0x8a4fd0, false, false},
      {"express", 5, 8, 0xe9f1fb, false, false}, {"freight", 6, 9, 0x9a6a4a, false, true}, {"cream", 1, 2, 0xe8c98a, true, false},
      {"lake", 1, 3, 0x3f8fd6, true, false},    {"leaf", 1, 2, 0x5fae4a, true, false},    {"freight", 4, 6, 0x9a6a4a, true, true}};
  return L;
}
void Railway::init(const Map &m, uint32_t seed) {
  *this = {};
  rng = Rng(seed);
  const Json &j = m.j["map"], &w = j["railway"];
  has = w["lines"].size() == 2;
  const double n = w["lines"][0].num(), s = w["lines"][1].num(), out = w["out"].num(), r = w["radius"].num();
  half = w["double"].b() ? 2 : 0, rural = w["rural"].b(), top = w["kmh"].num(54) / 3.6;
  if (has) // the same loop as railEnd() in workshop/src/simulation/world/railway.ts
    for (int k = 0; k < (half ? 2 : 1); k++) {
      double o = half ? (k ? -half : half) : 0; // trains keep left, so the outer track goes clockwise
      Track t;
      t.x0 = m.min.x - out - o, t.x1 = m.max.x + out + o, t.z0 = n - o, t.z1 = s + o, t.r = r + o, t.back = k == 1;
      t.length = 2 * (t.x1 - t.x0 + t.z1 - t.z0) - 8 * t.r + 2 * PI * t.r;
      tracks.push_back(t);
    }
  for (auto &q : j["railCrossings"].a) {
    const Road *rd = m.road(q["roadId"].str());
    if (!rd) continue;
    RailCrossing c;
    c.road = rd->id, c.s = q["s"].num(), c.c = rd->fullStart + rd->dir * c.s, c.dir = rd->dir;
    c.half = rd->halfWidth, c.walk = rd->halfWidth + rd->sidewalk, c.reach = q["width"].num() / 2 + 1.5, c.band = 2 + half;
    c.real = has && (std::abs(c.c.z - n) < 1 || std::abs(c.c.z - s) < 1);
    if (c.real)
      for (size_t k = 0; k < tracks.size(); k++) c.at[k] = tracks[k].on(c.c.x, std::abs(c.c.z - s) < 1);
    crossings.push_back(c);
  }
  if (!has) return;
  y = m.land({m.min.x, n});
  const Track &mid = tracks[0];
  for (double u = 0; u < mid.length; u += 12) {
    auto p = [&](double a) { Pose q = mid.at(a); return q.p() - leftOfYaw(q.yaw) * half; };
    shape.push_back({p(u), p(std::min(u + 12, mid.length))});
  }
  // Each drive has other trains. They start on the longest stretches without a crossing, so nobody is surprised by one.
  std::vector<int> looks;
  for (size_t i = 0; i < liveries().size(); i++) if (liveries()[i].rural == rural) looks.push_back((int)i);
  const int count = w["trains"].i(2);
  std::vector<int> used(tracks.size());
  for (int i = 0; i < count; i++) {
    Train t;
    t.track = i % (int)tracks.size();
    size_t pick = (size_t)rng.below((int)looks.size());
    t.look = looks[pick];
    if (looks.size() > 1) looks.erase(looks.begin() + (long)pick);
    const Livery &l = liveries()[(size_t)t.look];
    t.cars = l.least + rng.below(l.most - l.least + 1);
    std::vector<std::pair<double, double>> free; // length, beginning
    std::vector<std::pair<double, double>> at;
    for (auto &c : crossings) if (c.real) at.push_back({c.at[t.track], c.walk});
    std::sort(at.begin(), at.end());
    for (size_t k = 0; k < at.size(); k++) {
      auto &a = at[k], &b = at[(k + 1) % at.size()];
      free.push_back({round(b.first - a.first, tracks[(size_t)t.track].length) - a.second - b.second, a.first + a.second});
    }
    std::sort(free.begin(), free.end(), std::greater<>());
    auto &f = free[(size_t)used[(size_t)t.track]++ % free.size()];
    while (t.cars > l.least && f.first < length(t) + 6 + WARN * top) t.cars--;
    t.s = t.prev = f.second + length(t) + 4 + rng.next() * std::max(0.0, f.first - length(t) - 6 - (WARN + 2) * top);
    t.v = top;
    trains.push_back(t);
  }
}
double Railway::ahead(const Train &t, double at) const { return round(at - t.s, tracks[(size_t)t.track].length); }
Pose Railway::carriage(const Train &t, int i, double alpha) const {
  const Track &k = tracks[(size_t)t.track];
  double c = t.prev + (t.s - t.prev) * alpha - CAR / 2 - i * (CAR + GAP);
  Pose a = k.at(c + 6.5), b = k.at(c - 6.5);
  return {(a.x + b.x) / 2, (a.z + b.z) / 2, yawOf(a.p() - b.p())};
}
double Railway::nearest(Vec2 p, const Train *&t, int &i) const {
  double best = INF;
  for (auto &q : trains)
    for (int k = 0; k < q.cars; k++)
      if (double d = dist(carriage(q, k).p(), p); d < best + CAR) // the middle first: it is quick
        if (d = dist(closestOnBox(p, box(q, k)), p); d < best) best = d, t = &q, i = k;
  return best;
}
const RailCrossing *Railway::at(Vec2 p, double wide) const {
  for (auto &c : crossings)
    if (c.real && std::abs(p.z - c.c.z) < 8 + half && std::abs(p.x - c.c.x) < c.walk + wide) return &c;
  return nullptr;
}
void Railway::update(double dt, const std::function<bool(const RailCrossing &)> &busy) {
  if (!has) return;
  for (auto &t : trains) {
    const double L = tracks[(size_t)t.track].length, brake = t.v * t.v / (2 * 1.7);
    t.prev = t.s, t.stopping = false;
    for (auto &c : crossings)
      if (c.real && !t.stopping)
        if (double g = ahead(t, c.at[t.track] - c.walk); g < brake + 14 && busy(c)) t.stopping = true;
    for (auto &o : trains) // never too close to the train in front
      if (&o != &t && o.track == t.track && ahead(t, o.s - length(o)) < brake + 60) t.stopping = true;
    t.clear = t.stopping ? 0 : t.clear + dt;
    t.v = t.stopping ? std::max(0.0, t.v - 2.2 * dt) : t.clear > 2 || t.v > 1 ? std::min(top, t.v + 0.8 * dt) : t.v;
    t.s += t.v * dt;
    if (t.s >= L) t.s -= L, t.prev -= L;
  }
  for (auto &c : crossings) {
    if (!c.real) continue;
    bool close = false;
    for (auto &t : trains) {
      const double L = tracks[(size_t)t.track].length, g = ahead(t, c.at[t.track] - c.walk);
      bool here = L - g < 2 * c.walk + length(t) + 2; // some of it is still on the road
      close |= here || g / std::max(t.v, 7.0) < WARN + (c.closed ? 10 : 0); // stays shut when the next one is almost here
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
