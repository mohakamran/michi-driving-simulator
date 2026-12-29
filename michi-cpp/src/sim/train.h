// The railway: a closed loop of one or two tracks. Trains run round it all the time; the crossings ring, close, and open again.
#pragma once
#include "core.h"
namespace sim {
struct RailCrossing {
  std::string road;
  Vec2 c, dir;       // the middle of the line on the road, and the road's direction
  double s = 0;      // metres from the beginning of the road
  double half = 3, walk = 5, band = 2; // half the carriageway, that with its pavements, half the strip nothing may stand on
  double reach = 3;  // the barriers stand this far from the middle of the line
  double at[2] = {0, 0}; // where it lies on each track
  bool real = false; // false: the practice crossing on the course, where no train ever comes
  bool closed = false;
  double since = 0;  // seconds the bell has been ringing
  double arm[2] = {0, 0}; // the barriers on the way in and on the way out: 0 up … 1 down
  /** Must everybody stay outside? */
  bool shut() const { return closed || arm[0] > 0.35; }
};
/** A loop with straight sides and round corners. `back`: the trains go round it the other way. */
struct Track {
  double x0 = 0, x1 = 0, z0 = 0, z1 = 0, r = 1, length = 1;
  bool back = false;
  Pose at(double s) const;
  double on(double x, bool south) const; // where the track passes x on its northern or southern side
};
/** What a train looks like. The models are in train.pk: <model>_cab, _mid; freight trains have a locomotive and wagons. */
struct Livery {
  const char *model;
  int least, most; // carriages
  uint32_t colour; // on the small map
  bool rural, freight;
};
struct Train {
  int track = 0, look = 0, cars = 3;
  double s = 0, prev = 0, v = 0, clear = 9; // the front, now and one step ago
  bool stopping = false;
};
struct Railway {
  std::vector<RailCrossing> crossings;
  std::vector<Track> tracks;
  std::vector<Train> trains;
  bool has = false, rural = false;
  double y = 0, top = 15, half = 0; // height of the line, m/s, half the distance between the tracks
  std::vector<std::array<Vec2, 2>> shape; // the middle of the loop in short pieces, for the small map
  static constexpr double CAR = 19.5, GAP = 0.55, WIDTH = 2.8, WARN = 20; // seconds of bell before the train is there
  static const std::vector<Livery> &liveries();
  static double length(const Train &t) { return t.cars * CAR + (t.cars - 1) * GAP; }
  void init(const Map &m, uint32_t seed);
  /** `busy(c)`: is something standing on that crossing? Then the driver is warned and brakes (障害物検知装置). */
  void update(double dt, const std::function<bool(const RailCrossing &)> &busy);
  /** The middle of a carriage (0 = the first one), standing on its two bogies. */
  Pose carriage(const Train &t, int i, double alpha = 1) const;
  Shape box(const Train &t, int i) const { Pose p = carriage(t, i); return {false, p.p(), CAR / 2, WIDTH / 2, p.yaw}; }
  /** The carriage nearest to p, and how far away its side is. */
  double nearest(Vec2 p, const Train *&t, int &i) const;
  /** The crossing that p is on, or null. */
  const RailCrossing *at(Vec2 p, double wide) const;

private:
  Rng rng{1};
  double ahead(const Train &t, double at) const; // metres from the front of the train to a point on its track
};
} // namespace sim
