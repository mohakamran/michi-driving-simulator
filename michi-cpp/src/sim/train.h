// The railways: closed loops of one or two tracks, on the ground or on viaducts. Trains run round them all the time; the
// crossings on the ground ring, close, and open again.
#pragma once
#include "core.h"
namespace sim {
struct RailCrossing {
  std::string road;
  Vec2 c, dir;       // the middle of the line on the road, and the road's direction
  double s = 0;      // metres from the beginning of the road
  double half = 3, walk = 5, band = 2; // half the carriageway, that with its pavements, half the strip nothing may stand on
  double reach = 3;  // the barriers stand this far from the middle of the line
  double at[2] = {0, 0}; // where it lies on each track of its line
  int line = 0;
  double y = 0;      // height of the rails
  bool real = false; // false: the practice crossing on the course, where no train ever comes
  bool closed = false;
  double since = 0;  // seconds the bell has been ringing
  double arm[2] = {0, 0}; // the barriers on the way in and on the way out: 0 up … 1 down
  /** The four bars, two for each way in (`go`): even ones over the lane into the crossing, odd ones over the lane out of it. */
  struct Bar {
    bool over = false;           // it came down on a vehicle and rests there
    bool broken = false;         // knocked aside; mended when nobody is near
    double swing = 0, rate = 0;  // how far it has swung away (rad)
    int way = 1;                 // 1 along go, -1 against it
  } bar[4];
  Vec2 go(int i) const { return dir * (i < 2 ? 1 : -1); }
  double barLength() const { return half + 0.35; }
  /** How much of it is low enough to touch something `high` metres tall. */
  double barReach(int i, double high) const;
  Shape barBox(int i, double length) const;
  /** Must everybody stay outside? */
  bool shut() const { return closed || arm[0] > 0.35; }
};
/** A closed loop of straights and bends. `back`: the trains go round it the other way. */
struct Track {
  struct Part { Vec2 p; double yaw, from, length, r; }; // r: radius of a bend, > 0 to the left, < 0 to the right, 0 straight on
  int line = 0, side = 0; // side: 0 the outer, 1 the inner track
  std::vector<Part> parts;
  double length = 0;
  bool back = false;
  /** Round these corners, clockwise on the map, `o` metres outside them. */
  void loop(const std::vector<Vec2> &corners, double radius, double o);
  Pose at(double s) const;
  double near(Vec2 p) const; // where the track comes closest to p
};
/** What a train looks like. The models are in train.pk: <model>_cab, _mid; freight and steam trains have a locomotive. */
struct Livery {
  const char *model;
  int least, most; // carriages
  uint32_t colour; // on the small map
  bool rural, freight; // rural: needs no overhead wires
  enum Kind { Passenger, Shinkansen, Cargo, Railcar, Steam } kind = Passenger;
};
struct Train {
  int track = 0, look = 0, cars = 3;
  double s = 0, prev = 0, v = 0, clear = 9; // the front, now and one step ago
  bool stopping = false;
  double age = 0; // seconds since it came
  int made = 0;   // counts up when another train takes its place
};
/** One loop with its one or two tracks. */
struct RailLine {
  bool wires = true;                // electric trains can run here
  double y = 0, top = 15, half = 0; // height of the rails, m/s, half the distance between the tracks
  bool high = false;                // on a viaduct: no crossings, and nobody can get in its way
};
struct Railway {
  std::vector<std::pair<bool, std::vector<Vec2>>> links; // the tracks from loop to loop (on a viaduct?), for the maps
  std::vector<RailLine> lines;
  std::vector<RailCrossing> crossings;
  std::vector<Track> tracks;
  std::vector<Train> trains;
  bool has = false;
  double reach = 0; // how far the lines on the ground go beyond the edge of the map
  std::vector<std::array<Vec2, 2>> shape; // the middle of every loop in short pieces, for the small map
  static constexpr double CAR = 19.5, GAP = 0.55, WIDTH = 2.8, WARN = 20; // seconds of bell before the train is there
  static const std::vector<Livery> &liveries();
  static double length(const Train &t) { return t.cars * CAR + (t.cars - 1) * GAP; }
  void init(const Map &m, uint32_t seed);
  /** `busy(c)`: is something standing on that crossing? Then the driver is warned and brakes (障害物検知装置). */
  void update(double dt, const std::function<bool(const RailCrossing &)> &busy);
  /** Far behind somebody at p who looks along yaw, a train that has run for a while becomes another one. */
  void change(Vec2 p, double yaw);
  /** The middle of a carriage (0 = the first one), standing on its two bogies. */
  Pose carriage(const Train &t, int i, double alpha = 1) const;
  Shape box(const Train &t, int i) const { Pose p = carriage(t, i); return {false, p.p(), CAR / 2, WIDTH / 2, p.yaw}; }
  const RailLine &line(const Train &t) const { return lines[(size_t)tracks[(size_t)t.track].line]; }
  /** The carriage nearest to p, and how far away its side is; `high`: those on the viaducts count as well. */
  double nearest(Vec2 p, const Train *&t, int &i, bool high = false) const;
  /** The crossing that p is on, or null. */
  const RailCrossing *at(Vec2 p, double wide) const;

  /** Is this train on the crossing, or less than `before` metres away from it? */
  bool at(const Train &t, const RailCrossing &c, double before) const;
private:
  Rng rng{1};
  std::vector<int> seen;  // how often each kind of train has come
  void choose(Train &t);
  int longest(const Train &t) const; // carriages
  double top(const Train &t) const;
  double ahead(const Train &t, double at) const; // metres from the front of the train to a point on its track
};
} // namespace sim
