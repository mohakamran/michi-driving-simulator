// Pedestrians: pavement loops, crossings, push buttons, being hit and getting up again.
#pragma once
#include "train.h"
namespace sim {
enum class PedMode { Walk, Wait, Cross, Stagger, Down, Rising, Return, Queue, Board, Ride }; // the last three: waiting at a bus stop, getting on, in the bus
enum class PedKind { Child, Teen, Adult, Elderly };
struct Link {
  Crosswalk cw;
  Vec2 kerb[2];
  int path[2];
  double s[2];
  std::string signal; // controller id, empty = none
  int group = 1;
  std::vector<std::pair<Vec2, double>> over; // 歩道橋: the way over it with the height of each point; empty: a crossing
  double length = 0;
};
struct Ped {
  int id;
  PedMode mode = PedMode::Walk, resume = PedMode::Walk;
  int path = 0, dir = 1;
  double s = 0, speed = 1.3, offset = 0;
  Pose pose, prev;
  double y = 0, up = 0; // height there; how much of it is a footbridge
  double height = 1.65, phase = 0;
  int link = -1, from = 0;
  double t = 0, cooldown = 0, waitTime = 0;
  PedKind kind = PedKind::Adult;
  bool female = false;
  double patience, redRisk, gapS, reaction, dash, hurry;
  bool distracted = false, willRisk = false, rushing = false;
  double react = 0;
  int look = 0;
  Vec2 vel;
  double modeTime = 0, fall = 0, fallYaw = 0, blockedFor = 0;
  bool blocked = false, grave = false; // grave: does not get up; an ambulance comes later
  bool pressed = false; // the button at the kerb, this time
  double talk = 0, faceYaw = 0, quiet = 0; // speaking to the player: time left, looking where; then silent for a while
  int stop = -1, bus = -1; // the bus stop where they wait, the bus they sit in
  double leave = 0;        // seconds until they get off
  int line = 0; // 0 hello, 1 excuse me, 2 hey!, 3 thank you
  double mass() const { return kind == PedKind::Adult ? 70 : kind == PedKind::Teen ? 58 : kind == PedKind::Child ? 30 : 62; }
  double stride() const { return height * (0.72 + 0.1 * std::min(2.0, speed)); }
};
struct Mover { Vec2 pos, vel; };
struct BusAt { int id; Pose door; bool open; }; // the front door of a bus; its yaw is the bus's
struct Pedestrians {
  Map *map = nullptr;
  std::vector<Polyline> paths;
  std::vector<bool> closed;
  std::vector<Link> links;
  std::vector<Ped> peds;
  std::unordered_map<std::string, int> busy;
  Rng rng{1};
  double crossP = 0.55;
  const Railway *railway = nullptr;
  void init(Map &m, int count, uint32_t seed);
  void update(double dt, double t, const std::vector<Mover> &vehicles, const std::vector<Shape> &boxes);
  int signalFor(const Link &l, double t) const; // −1 none, 0 don't walk, 1 flash, 2 walk
  bool crosswalkBusy(const std::string &id) const { return busy.count(id) > 0; }
  /** Buses at their stops: people get off and on. Call it before update. */
  void serve(const std::vector<BusAt> &buses, double dt);
  bool boarding(int bus) const;
  /** The player on foot touches or greets somebody. */
  void speak(Ped &p, int line, Vec2 to);
  bool impact(Ped &p, Vec2 dv); // true = knocked down
  std::vector<const Ped *> at(size_t link) const;

private:
  struct Stop { Pose at; int waiting = 0; };
  std::vector<Stop> stops;
  Vec2 place(const Stop &s, int k) const { return s.at.p() + fwd(s.at.yaw) * 0.75 + leftOfYaw(s.at.yaw) * (1.0 + 0.75 * k); }
  bool go(Ped &p, Vec2 to, double dt); // straight there; true: arrived
  std::vector<Vec2> poles;
  std::vector<double> poleR;
  std::unordered_map<int64_t, std::vector<int>> grid;
  const std::vector<Shape> *boxes = nullptr;
  void place(Ped &p);
  void walk(Ped &p, double dt);
  void wait(Ped &p, double dt, double t, const std::vector<Mover> &v);
  void crossing(Ped &p, double dt, double t);
  void incident(Ped &p, double dt);
  bool heldUp(Ped &p, Vec2 ahead, Vec2 side, double maxOff, double dt);
  bool approaching(const Crosswalk &c, const std::vector<Mover> &v, double gap) const;
};
} // namespace sim
