#include "train.h"
namespace sim {
void Railway::init(const Map &m, uint32_t seed) {
  *this = {};
  rng = Rng(seed);
  const Json &j = m.j["map"];
  has = j["railZ"].kind == Json::Num;
  z = j["railZ"].num();
  for (auto &r : j["railCrossings"].a) {
    const Road *rd = m.road(r["roadId"].str());
    if (!rd) continue;
    RailCrossing c;
    c.road = rd->id, c.s = r["s"].num(), c.c = rd->fullStart + rd->dir * c.s, c.dir = rd->dir;
    c.half = rd->halfWidth, c.walk = rd->halfWidth + rd->sidewalk, c.reach = r["width"].num() / 2 + 1.5;
    c.real = has && std::abs(c.c.z - z) < 1;
    crossings.push_back(c);
  }
  if (!has) return;
  const Json &t = j["trains"];
  cars = t["cars"].i(3), top = t["kmh"].num(54) / 3.6, rural = t["rural"].b();
  x0 = m.min.x - 200, x1 = m.max.x + 200, y = m.land({(x0 + x1) / 2, z});
  dir = rng.next() < 0.5 ? 1 : -1;
  head = prevHead = dir > 0 ? x0 + length() : x1 - length();
  wait = rng.range(24, 40);
}
const RailCrossing *Railway::at(Vec2 p, double wide) const {
  if (!has || std::abs(p.z - z) > 8) return nullptr;
  for (auto &c : crossings)
    if (c.real && std::abs(p.x - c.c.x) < c.walk + wide) return &c;
  return nullptr;
}
void Railway::update(double dt, const std::function<bool(const RailCrossing &)> &busy) {
  prevHead = head;
  if (!has) return;
  if (!running) {
    if ((wait -= dt) <= 0) running = true, v = top;
  } else {
    stopping = false;
    for (auto &c : crossings) {
      double g = c.real ? gapTo(c) : -1;
      if (g > 0 && g < v * v / (2 * 1.7) + 14 && busy(c)) stopping = true;
    }
    clear = stopping ? 0 : clear + dt;
    v = stopping ? std::max(0.0, v - 2.2 * dt) : clear > 2 || v > 1 ? std::min(top, v + 0.8 * dt) : v;
    head += dir * v * dt;
    if (dir > 0 ? head >= x1 : head <= x0) { // gone; the next one comes the other way
      running = false, dir = -dir, wait = rng.range(26, 60);
      head = prevHead = dir > 0 ? x0 + length() : x1 - length();
    }
  }
  for (auto &c : crossings) {
    if (!c.real) continue;
    double g = gapTo(c);
    bool passed = g + 2 * c.walk + length() + 2 < 0;
    bool near = g / std::max(running ? v : top, 7.0) + (running ? 0 : wait) < WARN;
    c.closed = near && !passed;
    c.since = c.closed ? c.since + dt : 0;
    for (int k = 0; k < 2; k++) { // the way in closes first, so that nobody is locked in
      bool down = c.closed && c.since > (k ? 9.5 : 5.5);
      c.arm[k] = clampd(c.arm[k] + (down ? dt / 4.5 : -dt / 3.5), 0, 1);
    }
  }
}
} // namespace sim
