// The driving school: lessons, tests and challenges, the instructor's words, scoring and the start-up routine.
#pragma once
#include "vehicle.h"
namespace sim {
struct Event { // something that happened on the road
  std::string type;
  std::unordered_map<std::string, double> n;
  std::unordered_map<std::string, std::string> s;
  Event(std::string t) : type(std::move(t)) {}
  Event &num(const char *k, double v) { n[k] = v; return *this; }
  Event &str(const char *k, std::string v) { s[k] = std::move(v); return *this; }
  double g(const char *k) const { auto i = n.find(k); return i == n.end() ? 0 : i->second; }
  std::string t(const char *k) const { auto i = s.find(k); return i == s.end() ? "" : i->second; }
};
struct Step {
  std::string kind, id, facing; // id = course piece, bay or crossing
  Say say;
  Vec2 target;
  double radius = 5, min = 0, max = 0, hold = 0;
  int side = 0; // 1 left, 2 right
  double yaw = 0, edge = 0; // a place on the road: which way it runs, and from the middle of the lane to the kerb
  Say name;
};
struct Lesson {
  std::string id, stage, map; // map: empty = the driving school
  Say title, summary, intro;
  Vec2 start;
  double yaw = 0;
  int traffic = 0, people = 0, pass = 70, quiz = 0;
  bool predrive = false, hasEnv = false;
  double par = 0; // challenge: target time
  int time = 1, weather = 0; // TimeOfDay, Weather as in gfx.h
  std::vector<Step> steps;
  // A drive between places of a map (sim/exam.h): start, steps and par are filled in when it begins
  struct Via { std::string at; Say name; };
  std::vector<Via> via;
  bool exam = false, tour = false;
  double metres = 0;
  bool test() const { return stage == "検定" || exam; }
  bool challenge() const { return !exam && (tour || par > 0); }
};
struct Question {
  Say q, why;
  bool answer;
};
std::vector<Lesson> loadLessons(const Map &m); // those on the school course
std::vector<Question> questions(const Map &m, const std::vector<Lesson> &all, const Lesson &l, Rng &rng);

struct Deduction {
  double t;
  int points;
  Say why;
  std::string key;
};
enum class SayKind { Instruction, Feedback, Result, Warning };
struct Area { int faults = 0, rating = 0; }; // 0 excellent, 1 good, 2 practise, 3 repeat
struct Review {
  Area areas[5]; // rules, speed, distance, observation, control
  bool retake = false;
};
constexpr double EXAM_SECONDS = 720; // a wrong turn costs no marks, only time
struct Course {
  const Lesson *def = nullptr;
  const Map *map = nullptr;
  int step = 0, score = 100, status = 0; // 0 active, 1 passed, 2 failed
  bool started = false;
  double elapsed = 0;
  char rank = 0;
  Say failReason;
  std::vector<Deduction> deductions;
  std::function<void(const Say &, SayKind)> say;
  struct Car { Vec2 pos; double yaw, vx, speed; int indicator; char gear; std::array<Vec2, 4> corners; bool hand = false; double lookRight = 99; };
  bool teach = true; // explain each mistake, not only name it
  void begin(const Lesson &l, const Map &m);
  void start();
  void event(const Event &e, double t);
  void update(double dt, double t, const Car &c);
  void penalise(double t, int pts, Say why, const std::string &key, bool speak = true);
  void applyQuiz(int wrong, int total);
  bool target(Vec2 &out) const;
  const Step *cur() const { return step < (int)def->steps.size() ? &def->steps[(size_t)step] : nullptr; }
  Review review() const;

private:
  struct Later { double at; Say s; };
  std::vector<Later> later;
  SayKind lastKind = SayKind::Instruction;
  double limitNow = 0;
  std::string failKey;
  size_t praised = 0;
  double stepTime = 0, hold = 0, sinceEmergency = 1e9;
  bool indicated = false, railDone = false, laneChanged = false;
  bool entered = false;
  double maxS = 0;
  bool hStopped = false;
  double hStop = 0, hMin = 0, hRolled = 0;
  double still = 0;
  int reversals = 0;
  char lastGear = 'D';
  double fast = 0;
  bool braking = false, bySide = false;
  double waited = 0, stopAt = 0, kerbAt = -99;
  Vec2 stood;
  void examine(const Event &e, double t);
  Vec2 brakeAt;
  struct On { std::string key; double t; Say why; int pts; };
  std::vector<On> ongoing;
  void speak(const Say &s, SayKind k);
  void fail(double t, Say why);
  void next(double t);
  void judge(const Event &e, double t);
};

/** Getting ready to drive. In lessons and exams the whole routine of a driving school, in order: look round, belt, brake, engine, D,
    parking brake, signal, go. Before every other drive the short one: belt or helmet, key, engine, gear. */
struct Routine {
  enum Kit { Car, Motorbike, Scooter, Bicycle };
  struct Item { const char *id; Say label, keys; };
  static const std::vector<Item> &items(Kit kit = Car, bool quick = false, bool manual = false, bool clutch = false);
  Kit kit = Car;
  bool quick = false, manual = false, clutch = false; // clutch: the driver has a clutch pedal
  const std::vector<Item> &list() const { return items(kit, quick, manual, clutch); }
  const Item *now() const { return complete() ? nullptr : &list()[(size_t)index]; }
  bool needsBrake() const { return now() && (std::string(now()->id) == "ignition" || (kit != Bicycle && std::string(now()->id) == "shift")); }
  int index = 0;
  bool key = false, engine = false, belt = false, inD = false, parking = true; // key: in the lock and turned on
  int mistakes = 0;
  bool left = false, right = false, back = false;
  std::function<void(const Say &, SayKind)> say;
  std::function<void(const Say &)> mistake;
  void start();
  bool complete() const { return index >= (int)list().size(); }
  bool holds() const { return !complete() && (quick || index < (int)list().size() - 1); }
  void action(char what, double brake); // b belt, i ignition, s shift, r release
  void next(double brake); // whatever comes next, with one button (controller or wheel)
  void update(double dt, double brake, double speed, int indicator, double headYaw);
  void nudge(double t);
  void autoComplete();

private:
  double brakeHeld = 0, since = -1, lastNudge = -99;
  void advance();
  bool done(const std::string &id) const;
  void wrong(const Say &s);
};
} // namespace sim
