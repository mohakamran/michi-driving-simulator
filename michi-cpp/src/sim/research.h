// Data for research: writes down a drive (or a walk) many times a second, and makes a CSV and a PDF of it.
// To add a column of your own, add one line to the table in Research::table() (research.cpp).
#pragma once
#include "drive.h"
#include "pdf.h"
#include <filesystem>
#include <fstream>
#include <map>
namespace sim {
/** Everything a column may use: the drive itself, and what was worked out for this moment. Lengths in metres, speeds in m/s; NaN = nothing there. */
struct Now {
  const Drive &d;
  const struct Research &r;
  bool foot;
  Vec2 pos;
  double y, yaw, v, ax, ay, jerk, yawRate, limit;
  double laneOff, headway, ttc, leadGap, leadV, behindGap, behindV, nearCar, nearBike, nearPed;
  const Agent *lead, *behind;
  int cars50, peds30;
  const ApproachDef *ap; // the next stop line with a signal or a stop sign
  double apD, change, cross, rail, train;
  bool crossBusy, overLine, shut;
  const RailCrossing *railAt;
  Aspect aspect;
  Location loc;
};
struct Column {
  std::string name, unit, about;
  int digits;                                  // after the point
  std::function<double(const Now &)> num;      // either a number
  std::function<std::string(const Now &)> txt; // or words
};
struct Research {
  /** What does not change during a drive. */
  struct Info { std::string map, vehicle; Say place, car, lesson; bool leftHand = false; } info;
  static constexpr int RATES[5] = {1, 5, 10, 20, 60}; // lines a second
  int rate = 10;
  static std::vector<Column> table();
  /** The columns that go into the file. columns.txt in the folder explains them all; a # in front leaves one out. */
  std::vector<Column> columns;

  ~Research();
  void begin(const Drive &d, const Info &i, int rate, const std::filesystem::path &folder);
  void event(const Event &e, const Drive &d);
  void step(const Drive &d); // after every step of the drive
  bool any() const { return time >= 2; }
  /** Both give back the name of the file, or nothing if it could not be written. */
  std::filesystem::path csv(const Drive &d, const std::string &who);
  std::filesystem::path pdf(const Drive &d, const std::string &who, bool ja);

  // Sums over the whole drive
  std::unordered_map<std::string, int> count;
  int n(const std::string &e) const { auto i = count.find(e); return i == count.end() ? 0 : i->second; }
  double time = 0, footTime = 0, moving = 0, footDist = 0, maxV = 0, maxWalk = 0, maxAx = 0, minAx = 0, maxAy = 0;
  double speeding = 0, closeTime = 0, following = 0, headwaySum = 0, minHeadway = INF, minTtc = INF, minCar = INF, minPed = INF, wrongSide = 0, offRoad = 0, roadWalk = 0, stopped = 0, speedSum = 0, speedSq = 0, drove = 0, overTime = 0;
  int signals = 0, walksGreen = 0, walks = 0, jaywalks = 0, reversals = 0, laneN = 0;
  double laneSum = 0, laneSq = 0;
  double laneSd() const { return laneN > 1 ? std::sqrt(std::max(0.0, laneSq / laneN - laneSum / laneN * (laneSum / laneN))) : 0; }
  double metres(const Drive &d) const { return d.car.odometer - odo0; }
  std::string started; // 2026-12-29T22:15:00
private:
  std::filesystem::path folder, part;
  std::string session;
  std::ofstream f;
  std::string events; // since the last line
  long k = 0;
  int every = 12, lines = 1, lineAt = 0;
  double odo0 = 0, lastAx = 0, steerTop = 0;
  int steerWay = 0;
  bool wasCrossing = false, had = false;
  const ApproachDef *lastAp = nullptr;
  double lastD = 0;
  Vec2 lastWalk;
  struct Point { float t, v, limit, x, z; bool foot; };
  std::vector<Point> path;             // twice a second, for the pictures in the PDF
  std::vector<std::pair<float, float>> marks; // when and how fast: rules broken
  size_t penalties = 0;
  Now look(const Drive &d);
  void add(const Now &n, double dt);
  std::string name(const std::string &who) const;
  void sessionLine(const Drive &d, const std::string &who);
};
} // namespace sim
