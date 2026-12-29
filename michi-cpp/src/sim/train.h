// The railway: one train at a time runs across the map; the crossings ring, close, and open again behind it.
#pragma once
#include "core.h"
namespace sim {
struct RailCrossing {
  std::string road;
  Vec2 c, dir;       // the middle of the track on the road, and the road's direction
  double s = 0;      // metres from the beginning of the road
  double half = 3, walk = 5, band = 2; // half the carriageway, that with its pavements, half the strip nothing may stand on
  double reach = 3;  // the barriers stand this far from the track
  bool real = false; // false: the practice crossing on the course, where no train ever comes
  bool closed = false;
  double since = 0;  // seconds the bell has been ringing
  double arm[2] = {0, 0}; // the barriers on the way in and on the way out: 0 up … 1 down
  /** Must everybody stay outside? */
  bool shut() const { return closed || arm[0] > 0.35; }
};
struct Railway {
  std::vector<RailCrossing> crossings;
  bool has = false, rural = false;
  double z = 0, y = 0, x0 = 0, x1 = 0; // where the line lies, and its two ends
  int cars = 3, dir = 1;
  double top = 15, v = 0, head = 0, prevHead = 0; // m/s; the front of the train
  bool running = false, stopping = false;
  double wait = 20; // until the next one sets out
  static constexpr double CAR = 19.5, GAP = 0.55, WIDTH = 2.8, WARN = 20; // seconds of bell before the train is there
  double length() const { return cars * CAR + (cars - 1) * GAP; }
  void init(const Map &m, uint32_t seed);
  /** `busy(c)`: is something standing on that crossing? Then the driver is warned and brakes (障害物検知装置). */
  void update(double dt, const std::function<bool(const RailCrossing &)> &busy);
  Shape box() const { return {false, {head - dir * length() / 2, z}, WIDTH / 2, length() / 2, 0}; }
  /** May nobody step from here onto the track now? */
  const RailCrossing *at(Vec2 p, double wide) const;

private:
  Rng rng{1};
  double clear = 0;
  double gapTo(const RailCrossing &c) const { return (c.c.x - head) * dir - c.walk; }
};
} // namespace sim
