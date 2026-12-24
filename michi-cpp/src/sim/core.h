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
};
struct SpatialHash {
  std::vector<Obstacle> all;
  std::unordered_map<int64_t, std::vector<int>> cells;
  void insert(const std::string &tag, const Shape &s);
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
  int arrow; // 0 none, 1 = A, 2 = B
};
struct Signal {
  std::string id;
  bool push = false;
  std::vector<Phase> phases;
  double cycle = 0, offset = 0;
  bool hasArrow = false;
  double cycleStart = -1, carGreenSince = -INF;
  int requests = 0;
  Phase phaseAt(double t, int *index = nullptr, double *remaining = nullptr) const;
  Aspect aspect(int group, double t) const { auto p = phaseAt(t); return group == 0 ? p.a : p.b; }
  bool arrow(int group, double t) const { return phaseAt(t).arrow == group + 1; }
  double timeToChange(int group, double t) const;
  bool pending(double t) const { return cycleStart >= 0 && t < cycleStart + 21; }
  bool request(double t);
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
  std::string id, from, to, name, nameJa, kind;
  Vec2 dir, left, start, end, fullStart;
  double length = 0, fullLength = 0, halfWidth = 0, laneHalfWidth = 0, flareStart = 0, flareEnd = 0;
  int lanes = 1;
  double laneWidth = 3, shoulder = 0, sidewalk = 0, limit = 40;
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

struct Map {
  Json j; // what all maps share (vehicles, lessons, rules…) stays in it when another map is loaded
  std::vector<Road> roads;
  std::vector<Junction> junctions;
  std::vector<Corner> corners;
  std::vector<ApproachDef> approaches;
  std::vector<Crosswalk> crosswalks;
  std::vector<PathEl> lanes;
  std::vector<CoursePiece> course;
  std::vector<GroundArea> areas;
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
  Location locate(Vec2 p) const;
  Location locateAny(Vec2 p) const; // course and car parks included
  double groundHeight(Vec2 p) const;
  /** What a wheel stands on, hills left out: the road 0, pavement and grass 0.15, the kerb stones of the practice course higher. */
  double wheelHeight(Vec2 p, bool &soft) const;
  bool lawn(double x, double z) const;
  bool courseAt(Vec2 p, CourseHit &out) const;
  static double hillHeight(const CoursePiece &c, double s);
  double gradeAt(Vec2 p, double yaw) const;

private:
  int cornerAt(Vec2 p, int &on) const; // on: 0 road, 1 walk, 2 off
};
constexpr double CURB = 0.15;
} // namespace sim
