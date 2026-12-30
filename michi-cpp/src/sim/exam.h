// The licence exam and the drives between places: a way over the real lanes, planned anew whenever you leave it.
#pragma once
#include "lessons.h"
#include <filesystem>
namespace sim {
struct Guide {
  struct Spot { int lane = -1; double s = 0; };
  struct Next { double away = 0; int way = 0; bool shift = false; int side = 0; std::string ix; bool signal = false; }; // way: 1 left, 2 right, 0 none; shift: another lane first, on this side
  const Map *map = nullptr;
  std::vector<Spot> spots; // places where a car may stop at the kerb
  std::vector<int> path;   // the lanes and junctions still to come
  Vec2 aim{1e9, 1e9}; // the target of this way
  double left = 0;         // metres to the target
  Next next;
  void init(const Map &m);
  Spot under(Vec2 p, double yaw, double y) const; // the lane you are on
  Spot near(Vec2 p) const;                        // where to stop close to p
  Pose kerb(Spot s, double width) const;          // a vehicle of this width standing there
  double edge(Spot s) const;                      // metres from the middle of the lane to the kerb
  bool plan(Spot a, Spot b, std::vector<int> &out, double &metres) const;
  /** Called while you drive. `on`: you are on a road, not inside a junction. */
  void update(Vec2 p, double yaw, double y, bool on, Vec2 target);
  /** What the examiner says about it. */
  Say words(const Next &n) const;
private:
  std::vector<std::vector<int>> beside; // lanes in the same direction, next to this one
};
/** Fills in the start and the steps of a drive between places, or of an exam (another one for each seed). */
bool planTour(const Map &m, Lesson &l, Rng &rng, double width);

// ── Theory ─────────────────────────────────────────────────────────────────
struct Mcq { Say q, a[4], why; const char *sign = ""; }; // the first answer is the right one; sign: its picture beside the question
const std::vector<Mcq> &theory();
struct Paper {
  static constexpr int COUNT = 20, NEED = 18; // 90 %, as in the real test
  std::vector<int> which;               // numbers in theory()
  std::vector<std::array<int, 4>> order; // how the answers are shuffled
  std::vector<int> pick;                // what was chosen, −1 nothing yet
  /** Other questions each time: none of `asked`, as long as there are enough others. */
  static Paper draw(Rng &rng, const std::vector<int> &asked);
  bool right(size_t i) const { return pick[i] >= 0 && order[i][(size_t)pick[i]] == 0; }
  int score() const { int n = 0; for (size_t i = 0; i < which.size(); i++) n += right(i); return n; }
  bool passed() const { return !which.empty() && score() * 10 >= (int)which.size() * 9; }
};

struct ExamSheet { // everything the certificate says
  std::string name, date, number;
  Say map, vehicle, licence;
  const Course *course = nullptr;
  const Paper *paper = nullptr;
  bool passed() const { return course->status == 1 && paper->passed(); }
};
/** The certificate, or the list of what to practise. Returns the file, or an empty path. */
std::filesystem::path examPdf(const ExamSheet &x, const std::string &dir, bool ja);
} // namespace sim
