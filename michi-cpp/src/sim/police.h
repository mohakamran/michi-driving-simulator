// The police: they come after a serious accident with a person, or a hit and run, and follow the way you drove.
#pragma once
#include "lessons.h"
#include "people.h"
#include "traffic.h"
#include <deque>
namespace sim {
struct Police {
  enum State { Idle, Called, Chase, Arrested } state = Idle;
  bool allowed = false; // free driving on public roads; never in the driving school
  bool out = false;     // the patrol car is on the road
  Pose pose, prev;
  double y = 0, prevY = 0, slope = 0;
  double v = 0, wheel = 0, gap = INF, chased = 0;
  Say reason, how;
  static constexpr double LENGTH = 4.69, WIDTH = 1.8;

  void init(Map &m, bool allow, const Pose &start, double height);
  bool active() const { return state == Called || state == Chase; }
  /** Calls them; false when they are on their way already or may not come. */
  bool call(const Say &why);
  /** One step. `foot`: you have got out. True at the moment you are arrested. */
  bool update(double dt, const Pose &you, double speed, double height, bool foot, const std::vector<Agent> &cars, const std::vector<Ped> &people);
  bool arrest(const Say &x);
  Shape box() const { return {false, pose.p(), LENGTH / 2, WIDTH / 2, pose.yaw}; }

private:
  Map *map = nullptr;
  struct Step { Vec2 p; double y; operator Vec2() const { return p; } };
  std::deque<Step> trail; // where you have driven, a point each metre, and how high the road was
  size_t at = 0;
  Vec2 line; // on the trail; the car itself may drive beside it to pass
  double yaw = 0, side = 0, slow = 0, tail = 0, stuck = 0, wait = 0;
  void behind(const Pose &p, double height); // the road that leads here
  void place();
};
} // namespace sim
