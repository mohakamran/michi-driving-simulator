// AI road users: car following, signals, stop lines, giving way, overtaking bicycles, the level crossing.
#pragma once
#include "train.h"
namespace sim {
struct Profile {
  double speed, headway, following, accel, decel, minGap, yellow, stop, gap, turn;
};
struct Agent {
  int id;
  std::string style;
  int color = 0;
  uint32_t paint = 0xffffff;
  bool two = false, trainer = false;
  double length = 4, width = 1.7;
  const Profile *p = nullptr;
  int el = 0, planned = -1;
  double s = 0, v = 0, acc = 0;
  Pose pose, prev;
  double y = 0, prevY = 0, slope = 0; // height and gradient of the road under it
  bool braking = false;
  int indicator = 0; // 1 left, 2 right
  double stunned = 0, stopTimer = 0, held = 0; // held: how long it has stood behind somebody who is in its way
  bool stopCleared = false;
  int yellow = 0; // 0 none, 1 stop, 2 go
  int railCleared = -1; // the level crossing that was looked at, and may be crossed
  double busServed = -1, doors = 0; // the stop a bus has served on this lane, and how long its doors have been open
  bool boarding = false; // people are still getting on or off
  bool call = false;     // an ambulance on its way to somebody: lamps and siren
  double duty = 0;       // seconds until that changes
  double stuck = 0;
  bool aside = false;    // it has pulled over for a siren
  bool parked = false; // broken down at the kerb, hazard lights on
  int around = -1;     // the parked vehicle it is driving round
  double railTimer = 0, lateral = 0, lateralTarget = 0, keepLeft = 0, vmax = 0, lean = 0, wheel = 0;
  // Two axles: the front wheels steer along the way, the rear ones trail behind them
  int last = -1;       // the path element it came from
  Vec2 rear;           // the middle of the rear axle
  bool rolling = false; // `rear` is known
  double veer = 0;    // metres to the side for each metre ahead
  double base = 0, steer = 0; // between the axles (m); angle of the front wheels, to the left positive
};
struct Traffic {
  struct Player { Vec2 pos; double yaw, speed, length; std::string ix; bool bicycle; double y; };
  struct Hazard { Vec2 p; double y; };
  Map *map = nullptr;
  std::vector<Agent> agents;
  Rng rng{1};
  int weather = 0;
  double intensity = 0.5;
  bool stranded = false; // some vehicles stand broken down at the kerb
  bool siren = false; // the patrol car is coming: everybody makes room
  Pose sirenAt;
  double sirenV = 0;
  const Railway *railway = nullptr;
  bool clearToPass(const Agent &a, double shift, const Player &pl) const;
  void init(Map &m, int count, uint32_t seed, Vec2 avoid);
  void update(double dt, double t, const Player &pl, const std::function<bool(const std::string &)> &busy, const std::vector<Hazard> &hazards);

private:
  std::unordered_map<int, std::vector<Agent *>> on;
  struct Rail { std::string road; double s, width; size_t ix; };
  struct Blue { Pose at; double v; int id; }; // 緊急自動車, everybody makes room for it
  std::vector<Blue> urgent;
  std::vector<char> campus; // roads of the driving school's own course
  std::vector<Rail> rails;
  std::unordered_map<int, std::vector<double>> stops; // bus stops on each lane
  int choose(const PathEl &lane, const Agent &a);
  double decide(Agent &a, double t, const Player &pl, const std::function<bool(const std::string &)> &busy, const std::vector<Hazard> &hz);
  void integrate(Agent &a, double dt);
  Pose way(const Agent &a, double s) const; // the path at `s`, also a little before and after its element
  bool blocked(const Agent &a, const PathEl &c, const Player *pl);
  double bikeLateral(const Agent &a, const PathEl &e) const;
};
double guideGap(double kmh, double wet = 1);
} // namespace sim
