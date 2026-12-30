// Plain geometry, random numbers and the road map (exported from the web game) used by all rules and road users.
#pragma once
#include "../json.h"
#include <algorithm>
#include <array>
#include <cmath>
#include <cstdint>
#include <functional>
#include <limits>
#include <string>
#include <unordered_map>
#include <unordered_set>
#include <vector>

namespace sim {
constexpr double INF = std::numeric_limits<double>::infinity();
constexpr double PI = 3.14159265358979323846;
struct Vec2 {
  double x = 0, z = 0;
};
inline Vec2 operator+(Vec2 a, Vec2 b) { return {a.x + b.x, a.z + b.z}; }
inline Vec2 operator-(Vec2 a, Vec2 b) { return {a.x - b.x, a.z - b.z}; }
inline Vec2 operator*(Vec2 a, double k) { return {a.x * k, a.z * k}; }
inline double dot(Vec2 a, Vec2 b) { return a.x * b.x + a.z * b.z; }
inline double len(Vec2 a) { return std::hypot(a.x, a.z); }
inline double dist(Vec2 a, Vec2 b) { return len(a - b); }
inline double crossY(Vec2 r, Vec2 f) { return r.z * f.x - r.x * f.z; }
inline Vec2 fwd(double yaw) { return {std::sin(yaw), std::cos(yaw)}; }
inline Vec2 leftOfYaw(double yaw) { return {std::cos(yaw), -std::sin(yaw)}; }
inline Vec2 leftOf(Vec2 d) { return {d.z, -d.x}; }
inline double yawOf(Vec2 d) { return std::atan2(d.x, d.z); }
inline double clampd(double v, double a, double b) { return v < a ? a : v > b ? b : v; }
inline double sgn(double v) { return v > 0 ? 1 : v < 0 ? -1 : 0; }
inline double wrap(double a) {
  while (a > PI) a -= 2 * PI;
  while (a < -PI) a += 2 * PI;
  return a;
}
inline double approach(double v, double to, double step) { return v < to ? std::min(v + step, to) : std::max(v - step, to); }
struct Pose {
  double x = 0, z = 0, yaw = 0;
  Vec2 p() const { return {x, z}; }
};

struct Rng {
  uint32_t s;
  explicit Rng(uint32_t seed = 1) : s(seed) {}
  double next() {
    s += 0x6d2b79f5u;
    uint32_t t = s;
    t = (t ^ (t >> 15)) * (t | 1u);
    t ^= t + (t ^ (t >> 7)) * (t | 61u);
    return (double)(t ^ (t >> 14)) / 4294967296.0;
  }
  double range(double a, double b) { return a + (b - a) * next(); }
  int below(int n) { return std::min(n - 1, (int)(next() * n)); }
  template <class T> const T &pick(const std::vector<T> &v) { return v[(size_t)below((int)v.size())]; }
};

struct Polyline {
  std::vector<Vec2> pts;
  std::vector<double> cum;
  double length = 0;
  void build();
  Pose at(double s) const;
  std::pair<double, double> project(Vec2 q) const; // s, distance
};
bool cross(const Polyline &a, const Polyline &b);

// ── Collision shapes ───────────────────────────────────────────────────────
struct Shape {
  bool circle = false;
  Vec2 c;
  double u = 0, v = 0, yaw = 0; // box: half length along the heading, half width
  double r = 0;
  double bound() const { return circle ? r : std::hypot(u, v); }
};
struct Contact {
  Vec2 normal, point;
  double depth = 0;
};
bool collide(const Shape &box, const Shape &s, Contact &out);
Vec2 closestOnBox(Vec2 p, const Shape &b);
bool inBox(Vec2 p, const Shape &b, double eps = 1e-6);
std::array<Vec2, 4> corners(const Shape &b);
struct Obstacle {
  int id;
  std::string tag;
  Shape shape;
  double y0 = -INF, y1 = INF; // from this height to that one: a flyover has things above and below it
  bool at(double y) const { return y + 1 > y0 && y < y1; }
};
struct SpatialHash {
  std::vector<Obstacle> all;
  std::unordered_map<int64_t, std::vector<int>> cells;
  void insert(const std::string &tag, const Shape &s, double y0 = -INF, double y1 = INF);
  template <class F> void query(Vec2 c, double r, F f) const {
    thread_local std::vector<int> seen;
    seen.clear();
    for (int i = (int)std::floor((c.x - r) / 16); i <= (int)std::floor((c.x + r) / 16); i++)
      for (int j = (int)std::floor((c.z - r) / 16); j <= (int)std::floor((c.z + r) / 16); j++) {
        auto it = cells.find(((int64_t)i << 32) ^ (uint32_t)j);
        if (it == cells.end()) continue;
        for (int k : it->second)
          if (std::find(seen.begin(), seen.end(), k) == seen.end()) {
            seen.push_back(k);
            f(all[(size_t)k]);
          }
      }
  }
};

// ── Signals ────────────────────────────────────────────────────────────────
enum class Aspect { Green, Yellow, Red };
struct Phase {
  double dur;
  Aspect a, b;
  int arrow; // green arrows under the red lamp: 0 none, 1 = A, 2 = B
  bool walk = false; // 歩車分離: green for everybody on foot, red for every car
  int ways = 4;      // which arrows: 1 straight on, 2 left, 4 right
};
struct Signal {
  std::string id;
  bool push = false;
  std::vector<Phase> phases;
  double cycle = 0, offset = 0;
  bool hasArrow = false, scramble = false, allArrows = false;
  double cycleStart = -1, carGreenSince = -INF;
  int requests = 0;
  Phase phaseAt(double t, int *index = nullptr, double *remaining = nullptr) const;
  Aspect aspect(int group, double t) const { auto p = phaseAt(t); return seen(p, group); }
  /** Group 0 A, 1 B; on foot: 2 with 歩車分離, 3 and 4 beside the cars of A and B, which go on green or on the arrow ↑. */
  static Aspect seen(const Phase &p, int group) {
    if (group == 2) return p.walk ? Aspect::Green : Aspect::Red;
    if (group > 2) return seen(p, group - 3) == Aspect::Green || (p.arrow == group - 2 && (p.ways & 1)) ? Aspect::Green : Aspect::Red;
    return group == 0 ? p.a : p.b;
  }
  /** Is one of these green arrows lit? 1 straight on, 2 left, 4 right; `turn` as in PathEl: 1 << turn. */
  bool arrow(int group, double t, int ways = 4) const { auto p = phaseAt(t); return p.arrow == group + 1 && (p.ways & ways); }
  double timeToChange(int group, double t) const;
  bool pending(double t) const { return cycleStart >= 0 && t < cycleStart + 21; }
  bool request(double t);
  /** 歩行者用押ボタン: whoever presses it gets green sooner. At a junction the cars' green that is in the way ends early, but
      never before they have had a fair share of it. */
  int wanted = 0; // who has pressed and is waiting: 1 << group
  double offset0 = 0; // as the map gives it; offset itself moves when a green ends early
  bool press(int group, double t);
  void serve(double t); // called all the time while somebody waits
  void reset() { cycleStart = -1, carGreenSince = -INF, requests = wanted = 0, offset = offset0; }
};

// ── The road map ───────────────────────────────────────────────────────────
enum class Place { Road, Intersection, Sidewalk, ParkingLot, Course, Offroad };
struct Location {
  Place kind = Place::Offroad;
  std::string road, ix, course;
  int side = 0; // +1 with the road's direction (left half), −1 against
  int lane = 0; // 0 = none
  double limit = -1; // km/h, −1 = none
  double lateral = 0;
  bool bend = false;
};
struct Road {
  bool yellow = false; // yellow centre line: nobody may cross it to overtake
  std::string id, from, to, name, nameJa, kind;
  Vec2 dir, left, start, end, fullStart;
  double length = 0, fullLength = 0, halfWidth = 0, laneHalfWidth = 0, flareStart = 0, flareEnd = 0;
  int lanes = 1;
  double laneWidth = 3, shoulder = 0, sidewalk = 0, limit = 40, busy = 1;
  bool over = false; // a flyover: its surface climbs, `rise` high between up1 and down0 (metres from the start of the full road)
  double rise = 0, up0 = 0, up1 = 0, down0 = 0, down1 = 0;
};
struct Junction {
  std::string id;
  Vec2 c;
  double halfX, halfZ, coreX, coreZ;
  bool px = false, nx = false, pz = false, nz = false;
  std::vector<std::string> roads;
  double limit = 40;
};
struct Corner {
  std::string ix;
  int sx, sz;
  double r, walk;
  Vec2 c;
  bool outer = false;
  double ox = 0, oz = 0;
};
struct ApproachDef {
  std::string id, ix, road;
  bool signal = false, stop = false, rail = false;
  int group = 0; // 0 A, 1 B
  bool hasGroup = false;
  Vec2 dir, line, box;
  double half = 0;
  int lanes = 1;
  double laneWidth = 3;
};
struct Crosswalk {
  std::string id, ix, road;
  Vec2 c, dir;
  double width, halfSpan;
  bool midblock, push;
};
struct PathEl : Polyline {
  int id = 0;
  bool lane = true;
  int over = -1; // the road, when it is a flyover
  double limit = 10; // m/s
  std::vector<int> next, conflicts, yields;
  std::string road, toIx, ix;
  int side = 1, laneNo = 1, lanes = 1;
  int approach = -1;
  double stopS = -1;
  struct Cw { std::string id; double s0, s1; };
  std::vector<Cw> cws;
  int turn = 0; // 0 straight, 1 left, 2 right
  double bend = 0;
  int fromLane = -1, toLane = -1;
};
struct CoursePiece {
  std::string id, kind, name, nameJa;
  Polyline line;
  double width = 3.5, limit = 20;
  bool hill = false;
  double up0 = 0, up1 = 0, down0 = 0, down1 = 0, rise = 0;
  const Json *j = nullptr;
};
struct CourseHit {
  const CoursePiece *piece = nullptr;
  double s = 0, dist = 0, over = 0;
  bool paved = false;
};
struct Bay {
  Vec2 c;
  double yaw = 0, len = 5, width = 2.5;
  const Json *j = nullptr;
};
struct GroundArea {
  std::string kind;
  double x0, x1, z0, z1;
};

struct Say {
  std::string ja, en;
};
/** Where money can be spent: a petrol pump, the till of a convenience store, a vending machine, a phone booth. */
struct Service {
  enum Kind { Fuel, Konbini, Vending, Phone } kind = Fuel;
  Vec2 p;
  Say name;
  int price = 0; // yen for a litre
};
/** 歩道橋: stairs behind the footway on both sides and a deck over the road. The sizes are those of workshop footbridge.ts. */
struct Footbridge {
  static constexpr double TOP = 5.5, DECK = 0.4, HALF = 1, STAIR = 0.7, UP = -0.5, FOOT = -9.9; // UP, FOOT: where the stairs end and begin, along the road
  Vec2 pos;
  double yaw = 0, sx = 11;
  Vec2 local(Vec2 p) const { Vec2 r = p - pos; return {dot(r, leftOfYaw(yaw)), dot(r, fwd(yaw))}; } // x: over the road, z: along it
  Vec2 world(Vec2 l) const { return pos + leftOfYaw(yaw) * l.x + fwd(yaw) * l.z; }
  double height(double z) const { return clampd((z - FOOT) / (UP - FOOT), 0, 1) * TOP; }
  bool foot(Vec2 p) const { Vec2 l = local(p); return std::abs(std::abs(l.x) - sx) < STAIR - 0.05 && l.z > FOOT - 0.35 && l.z < FOOT + 0.6; }
  /** A step from a to b on the stairs or the deck, kept between the railings. False: back on the pavement. */
  bool step(Vec2 a, Vec2 &b) const;
};
struct Map {
  std::vector<Footbridge> bridges;
  Json j; // what all maps share (vehicles, lessons, rules…) stays in it when another map is loaded
  std::vector<Road> roads;
  std::vector<Junction> junctions;
  std::vector<Corner> corners;
  std::vector<ApproachDef> approaches;
  std::vector<Crosswalk> crosswalks;
  std::vector<PathEl> lanes;
  std::vector<CoursePiece> course;
  std::vector<GroundArea> areas;
  bool green = false; // grass grows wherever nothing is built (or only in the parks)
  std::vector<std::array<double, 4>> water; // minX maxX minZ maxZ
  struct Tunnel { Vec2 c, dir; double half, side; };
  std::vector<Tunnel> tunnels;
  double inTunnel(Vec2 p) const; // 0 outside … 1 well inside
  SpatialHash obstacles;
  std::unordered_map<std::string, Signal> signals;
  Vec2 min, max, spawn;
  double spawnYaw = 0;
  void load(const std::string &json);
  const Road *road(const std::string &id) const;
  // Heights: `y` says which level you are on where a road passes over another; without it, the lower one.
  static constexpr double BELOW = -1e6, ABOVE = 1e6;
  struct Hill { double h; bool hasX, hasZ; double x[4], z[4]; };
  std::vector<Hill> hills;
  /** Height of the land itself: slopes and mountains. */
  double land(double x, double z) const {
    double y = 0;
    for (auto &h : hills) y += h.h * (h.hasX ? bump(x, h.x) : 1) * (h.hasZ ? bump(z, h.z) : 1);
    return y;
  }
  double land(Vec2 p) const { return land(p.x, p.z); }
  static double ramp(double t) { return t <= 0 ? 0 : t >= 1 ? 1 : t < 0.25 ? t * t / 0.375 : t > 0.75 ? 1 - (1 - t) * (1 - t) / 0.375 : (t - 0.125) / 0.75; }
  static double bump(double v, const double *r) { return ramp((v - r[0]) / (r[1] - r[0])) * (1 - ramp((v - r[2]) / (r[3] - r[2]))); }
  static double overHeight(const Road &r, double s) { const double q[4] = {r.up0, r.up1, r.down0, r.down1}; return r.rise * bump(s, q); }
  /** The flyover you are on at p, and how high it is there above the land. */
  const Road *deckAt(Vec2 p, double y, double &e) const;
  double laneHeight(const PathEl &l, Vec2 p) const { return land(p) + (l.over < 0 ? 0 : overHeight(roads[(size_t)l.over], dot(p - roads[(size_t)l.over].fullStart, roads[(size_t)l.over].dir))); }
  Location locate(Vec2 p, double y = BELOW) const;
  Location locateAny(Vec2 p, double y = BELOW) const; // course and car parks included
  /** Entrances over the pavement to petrol stations and stores, with ramps at the kerb. */
  struct Mouth { Vec2 c, along, out; double half, deep; };
  std::vector<Mouth> entrances;
  /** Metres past the kerb line of an entrance (on the ramp: below 0), or NaN when p is not in one. */
  double entrance(Vec2 p) const;
  std::vector<Service> services;
  std::vector<std::array<double, 4>> stores; // x0, x1, z0, z1 of the shops you can walk into
  bool inStore(Vec2 p) const { for (auto &s : stores) if (p.x > s[0] && p.x < s[1] && p.z > s[2] && p.z < s[3]) return true; return false; }
  /** The closest place of this kind, or null. */
  const Service *service(Vec2 p, int kind, double within = INF) const;
  double groundHeight(Vec2 p, double y = BELOW) const;
  /** What a wheel stands on, hills left out: the road 0, pavement and grass 0.15, the kerb stones of the practice course higher. */
  double wheelHeight(Vec2 p, bool &soft, double y = BELOW) const;
  bool lawn(double x, double z) const;
  bool courseAt(Vec2 p, CourseHit &out) const;
  static double hillHeight(const CoursePiece &c, double s);
  double gradeAt(Vec2 p, double yaw, double y = BELOW) const;

private:
  int cornerAt(Vec2 p, int &on) const; // on: 0 road, 1 walk, 2 off
};
constexpr double CURB = 0.15;
} // namespace sim
