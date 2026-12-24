// Checks the rules without graphics: build with tests/run.sh
#include "../src/sim/drive.h"
#include "../src/sim/wheel.h"
#include <chrono>
#include <cstdio>
#include <cstring>
#include <fstream>
#include <map>
#include <sstream>
using namespace sim;
static int bad = 0, good = 0;
#define CHECK(c, ...) do { if (c) good++; else { bad++; printf("FAIL %s:%d ", __FILE__, __LINE__); printf(__VA_ARGS__); puts(""); } } while (0)

/** Drives by itself: follows points, obeys speed, signals, stop lines and people. */
struct Bot {
  Drive &d;
  std::vector<Vec2> way;
  size_t at = 0;
  double top = 25;
  double tick() { // returns distance to the last point
    Vec2 p = d.car.pos;
    double ahead = 4 + d.car.speed() * 0.6;
    while (at + 1 < way.size() && dist(way[at], p) < ahead) at++;
    double y = wrap(yawOf(way[at] - p) - d.car.yaw);
    Input in;
    in.steer = clampd(std::atan(2 * (d.par.cgToFront + d.par.cgToRear) * std::sin(y) / std::max(2.0, dist(way[at], p))) / steerLimit(d.par, d.car.speed()), -1, 1);
    double turn = 0;
    for (size_t k = at; k + 1 < way.size() && dist(way[k], p) < 22; k++) turn = std::max(turn, std::abs(wrap(yawOf(way[k + 1] - way[k]) - d.car.yaw)));
    double want = std::min(top, turn > 0.4 ? 13.0 : top) / 3.6;
    double e = want - d.car.vx;
    in.throttle = clampd(e * 0.6, 0, 0.6), in.brake = clampd(-e * 0.5, 0, 0.7);
    in.gear = 'D';
    d.analogOn = true, d.analog = in;
    d.step();
    return dist(way.back(), d.car.pos);
  }
};

/** Three minutes of busy traffic. */
static void busy(Map &m, const char *name) {
  Drive d;
  Setup s;
  s.traffic = 3, s.people = 3, s.seed = 5;
  d.init(m, s);
  int red = 0, touch = 0, crossed = 0;
  std::map<int, double> prevS;
  std::map<int, int> prevEl, prevMode;
  std::map<std::pair<int, int>, bool> pairs;
  double dist0 = 0;
  auto t0 = std::chrono::steady_clock::now();
  for (int n = 0; n < 120 * 180; n++) {
    d.step();
    for (auto &a : d.traffic.agents) {
      const PathEl &e = m.lanes[(size_t)a.el];
      dist0 += a.v / 120;
      double nose = a.s + a.length / 2;
      if (e.lane && e.approach >= 0 && prevEl[a.id] == a.el && prevS[a.id] < e.stopS && nose >= e.stopS) {
        auto &ap = m.approaches[(size_t)e.approach];
        if (ap.signal && m.signals[ap.ix].aspect(ap.group, d.time) == Aspect::Red && !m.signals[ap.ix].arrow(ap.group, d.time)) red++, printf("  %s ran %s at %.1f km/h, decided %d, turn %d\n", a.style.c_str(), ap.id.c_str(), a.v * 3.6, a.yellow, a.planned < 0 ? -1 : m.lanes[(size_t)a.planned].turn);
      }
      prevS[a.id] = nose, prevEl[a.id] = a.el;
      if (n % 30 == 0)
        for (auto &o : d.traffic.agents) {
          Contact c;
          if (o.id > a.id && dist(o.pose.p(), a.pose.p()) < 11 && collide({false, a.pose.p(), a.length / 2 - 0.1, a.width / 2 - 0.1, a.pose.yaw}, {false, o.pose.p(), o.length / 2 - 0.1, o.width / 2 - 0.1, o.pose.yaw}, c)) pairs[{a.id, o.id}] = true;
        }
    }
    for (auto &p : d.people.peds) crossed += prevMode[p.id] == (int)PedMode::Wait && p.mode == PedMode::Cross, prevMode[p.id] = (int)p.mode;
  }
  touch = (int)pairs.size();
  double ms = std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now() - t0).count();
  printf("%s: %zu vehicles, %zu people, %.1f km driven, %d crossed the road, %d on red, %d pairs touched, %.3f ms per step\n", name, d.traffic.agents.size(), d.people.peds.size(), dist0 / 1000, crossed, red, touch, ms / (120 * 180));
  CHECK(dist0 > 210 * (double)d.traffic.agents.size(), "%s: traffic stuck: %.0f m", name, dist0);
  for (auto &a : d.traffic.agents) CHECK(m.locate(a.pose.p()).kind == Place::Road || m.locate(a.pose.p()).kind == Place::Intersection, "%s: a %s left the road", name, a.style.c_str());
  CHECK(red == 0, "%s: %d AI vehicles ran a red light", name, red);
  CHECK(touch <= 2, "%s: %d pairs touched", name, touch);
  CHECK(crossed * 3 > (int)d.people.peds.size(), "%s: only %d crossings", name, crossed);
  }
static std::string slurp(const std::string &f) {
  std::ifstream i(f, std::ios::binary);
  std::stringstream b;
  b << i.rdbuf();
  return b.str();
}

/** Pretend steering wheels, for the layouts, the paddles and the set-up steps. */
static void wheels() {
  auto pad = [](const char *key, std::vector<std::pair<int, float>> ax) {
    RawPad p;
    p.key = key;
    for (auto &[a, v] : ax) p.axis[a] = v, p.has[a] = true;
    return p;
  };
  { // Logitech G29: works as it is
    std::vector<RawPad> v{pad("046d:c24f", {{0, 0}, {2, 0}, {5, 0}})};
    WheelSettings s;
    WheelReader r;
    WheelOut o = r.read(s, v, false);
    CHECK(o.present && s.ready && o.gas == 0 && o.brake == 0, "G29: pedals must not count before they were let go");
    v[0].axis[2] = v[0].axis[5] = 1, r.read(s, v, false);
    v[0].axis[2] = -1, v[0].axis[0] = -.5f;
    o = r.read(s, v, false);
    CHECK(o.gas > .99f && o.brake == 0 && std::abs(o.steer - .5f) < .01f, "G29: accelerator %.2f brake %.2f steer %.2f", o.gas, o.brake, o.steer);
    v[0].button[4] = true;
    o = r.read(s, v, false);
    CHECK(o.edges.size() == 1 && o.edges[0].first == Act::IndR, "automatic: the right paddle signals");
    v[0].button[4] = false, o = r.read(s, v, true), v[0].button[4] = true, o = r.read(s, v, true);
    CHECK(o.edges.size() == 1 && o.edges[0].first == Act::GearUp, "manual: the right paddle changes up");
    v[0].button[14] = true;
    CHECK(r.read(s, v, true).gear == 3, "shifter: third gear");
    v[0].button[14] = false, v[0].button[18] = true;
    CHECK(r.read(s, v, true).gear == -1, "shifter: reverse");
    v[0].button[HAT] = true;
    CHECK(r.read(s, v, true).held[(int)Act::Lights], "hat");
    // Your own buttons
    s.assign(Act::Horn, 4);
    CHECK(s.bind[(int)Act::Horn] == 4 && s.bind[(int)Act::GearUp] == -1 && s.bind[(int)Act::IndR] == -1, "a button does one thing");
    s.assign(Act::GearUp, 20), s.assign(Act::IndR, 20);
    CHECK(s.bind[(int)Act::GearUp] == 20 && s.bind[(int)Act::IndR] == 20, "a paddle may do gear and signal");
    WheelSettings t;
    t.read(s.write());
    CHECK(t.write() == s.write(), "wheel settings are kept");
    t.read("steer 99 5 0\nbind 3 900 -7 2\nmodel 50\n");
    CHECK(t.steer == 0 && t.range == 1 && t.invert == 1 && t.bind[0] == -1 && t.bind[2] == 2 && t.model == -1, "a damaged file does no harm");
    v.clear();
    CHECK(!r.read(s, v, true).present, "unplugged");
  }
  { // Fanatec: recognised, and taught its pedals, which are a second USB device here
    std::vector<RawPad> v{pad("0eb7:0020", {{0, 0}, {1, 1}, {2, 1}}), pad("0eb7:6204", {{1, -1}, {2, 1}})};
    CHECK(modelOf(v[0]) == 3, "Fanatec is known");
    WheelSettings s;
    WheelReader r;
    r.read(s, v, false);
    CHECK(s.device == "0eb7:0020" && !s.ready, "Fanatec asks for the set-up steps");
    WheelLearner l;
    l.begin(s.device);
    auto move = [&](int d, int a, float to, float rest) {
      float from = v[d].axis[a];
      for (int i = 1; i <= 30; i++) v[d].axis[a] = from + (to - from) * i / 30, l.update(v, 1 / 60.f);
      for (float t = 0; t < rest; t += 1 / 60.f) l.update(v, 1 / 60.f);
    };
    l.update(v, 1 / 60.f);
    move(0, 0, -.6f, 1);
    CHECK(l.step == WheelLearner::Centre, "learned the steering");
    move(0, 0, 0, .1f);
    CHECK(l.step == WheelLearner::Gas, "back in the middle");
    l.update(v, 1 / 60.f), move(1, 1, 1, .2f), move(1, 1, -1, .6f);
    CHECK(l.step == WheelLearner::Brake, "learned the accelerator");
    l.update(v, 1 / 60.f), move(1, 2, -.5f, .2f), move(1, 2, 1, .6f);
    CHECK(l.step == WheelLearner::Done, "learned the brake");
    l.apply(s), r.read(s, v, false);
    v[0].axis[0] = -.6f, v[1].axis[1] = 1;
    auto o = r.read(s, v, false);
    CHECK(o.steer > .99f && o.gas > .99f && o.brake == 0, "Fanatec drives: steer %.2f accelerator %.2f brake %.2f", o.steer, o.gas, o.brake);
    v[1].axis[1] = -1, v[1].axis[2] = -.5f;
    o = r.read(s, v, false);
    CHECK(o.gas == 0 && o.brake > .99f, "Fanatec brakes");
  }
  CHECK(modelOf(pad("dead:beef", {})) == -1, "other things on USB are left alone");
}
/** Kerbs, cones, people you walk into, paid jobs. */
static void street(Map &m) {
  auto fresh = [&](int people) {
    auto d = std::make_unique<Drive>();
    Setup s;
    s.traffic = 0, s.people = people, s.seed = 11;
    d->init(m, s);
    return d;
  };
  const CoursePiece *sc = nullptr;
  for (auto &c : m.course) if (c.id == "scurve") sc = &c;
  CHECK(sc, "S-curve");
  Pose q = sc->line.at(12);
  auto put = [&](Drive &d, double yaw, double v) { d.reset(), d.car.pos = q.p(), d.car.yaw = yaw, d.car.vx = v, d.car.height = m.groundHeight(q.p()); };
  { // crawling into the kerb: it holds. With the accelerator down: over it goes, slower than before
    auto d = fresh(0);
    put(*d, q.yaw + 1.35, 0);
    d->analogOn = true, d->analog.gear = 'D', d->analog.throttle = .06;
    for (int i = 0; i < 120 * 6; i++) { if (d->car.vx > .9) d->analog.throttle = 0; else d->analog.throttle = .06; d->step(); }
    CHECK(dist(d->car.pos, q.p()) < 2.2, "a slow car must not climb the kerb (%.2f m)", dist(d->car.pos, q.p()));
    put(*d, q.yaw + 1.35, 7), d->analog.throttle = 0;
    int bumps = 0;
    double tilt = 0;
    d->onEvent = [&](const std::string &e) { bumps += e == "kerb"; };
    for (int i = 0; i < 120 * 2; i++) d->step(), tilt = std::max(tilt, std::abs(d->car.pitch) + std::abs(d->car.roll));
    CHECK(bumps >= 2 && tilt > .02 && d->car.speed() < 5.5, "a fast car jumps over the kerb: %d bumps, %.3f rad, %.1f m/s", bumps, tilt, d->car.speed());
  }
  { // roadworks: cones fly, barriers stop
    auto d = fresh(0);
    int marks = 0, boards = 0;
    for (auto &b : d->barriers) (b.kind ? marks : boards)++;
    CHECK(marks > 5 && boards >= 6 && d->cones.size() >= 15, "%d bend markers, %d barriers, %d cones", marks, boards, (int)d->cones.size());
    for (auto &b : d->barriers) CHECK(m.locate(b.pos).kind != Place::Road && m.locate(b.pos).kind != Place::Intersection, "a barrier stands on the road");
    Cone &c = d->cones[0];
    d->car.pos = c.pos - fwd(1) * 5, d->car.yaw = 1, d->car.vx = 8;
    for (int i = 0; i < 90; i++) d->step();
    CHECK(c.hit && c.fall > .9, "the cone falls");
  }
  { // on foot
    auto d = fresh(3);
    d->car.vx = 0;
    Say why;
    CHECK(d->getOut(why), "get out: %s", why.en.c_str());
    int pen = 0, said = 0;
    std::string code;
    d->onPenalty = [&](const Penalty &p) { pen++, code = p.code; };
    double closest = 9;
    for (int k = 0; k < 12; k++) { // walk straight at people
      Ped *t = nullptr;
      for (auto &p : d->people.peds) if (p.id == k * 3 && p.mode == PedMode::Walk && m.locate(p.pose.p()).kind == Place::Sidewalk) t = &p;
      if (!t) continue;
      d->walker.pos = t->pose.p() + fwd(t->pose.yaw) * 2.4, d->walker.yaw = t->pose.yaw + PI;
      d->keys.up = true, d->keys.hand = k % 2;
      for (int i = 0; i < 300; i++) {
        d->walker.yaw = yawOf(t->pose.p() - d->walker.pos);
        d->step();
        closest = std::min(closest, dist(t->pose.p(), d->walker.pos)), said |= t->talk > 0 ? 1 << t->line : 0;
      }
    }
    CHECK(closest > .4, "you walk through people (%.2f m)", closest);
    CHECK((said & 6) == 6, "people say excuse me and hey (%d)", said);
    CHECK(!pen || code == "walk_on_red", "a driver's penalty on foot: %s", code.c_str());
    // a parked car that somebody touches is not your accident
    d->set.time = 4;
    for (int i = 0; i < 120 * 20; i++) d->step();
    CHECK(d->points == 0 && d->collisions == 0, "points on foot");
  }
  { // a job, from the offer to the money
    auto d = fresh(0);
    d->jobs = true;
    int money = 0;
    d->onPay = [&](int y, const Say &) { money += y; };
    for (int i = 0; i < 120 * 30 && d->job.stage == Job::None; i++) d->step();
    CHECK(d->job.stage == Job::Offer && d->job.pay > 500, "a job is offered");
    CHECK(d->jobKey(), "take it");
    for (int leg = 0; leg < 2; leg++) {
      d->car.pos = d->job.target(), d->car.vx = 0;
      for (int i = 0; i < 160; i++) d->step();
    }
    CHECK(money > 800 && d->job.stage == Job::None && d->jobsDone == 1, "paid %d yen", money);
  }
}
int main(int argc, char **argv) {
  wheels();
  if (argc > 1 && !strcmp(argv[1], "--lines")) { // for tools/record-voice.py
    for (auto &s : coachLines()) printf("%s\t%s\n", s.ja.c_str(), s.en.c_str());
    return 0;
  }
  Map m;
  m.load(slurp("assets/data/map.json"));
  street(m);
  printf("map: %zu roads, %zu lanes, %zu obstacles, %zu signals, %zu course pieces\n", m.roads.size(), m.lanes.size(), m.obstacles.all.size(), m.signals.size(), m.course.size());
  // Places
  CHECK(m.locateAny({-110, -1.75}).kind == Place::Road, "spawn is on a road");
  CHECK(m.locateAny({-110, -1.75}).side == 1 || m.locateAny({-110, -1.75}).side == -1, "side");
  CHECK(m.locateAny({0, 0}).kind == Place::Intersection, "centre junction");
  CHECK(!m.lawn(-110, -1.75), "road is no lawn");
  // Signals: never green both ways
  for (auto &kv : m.signals) {
    if (kv.second.push) continue;
    for (double t = 0; t < 200; t += 0.5) CHECK(!(kv.second.aspect(0, t) != Aspect::Red && kv.second.aspect(1, t) != Aspect::Red), "%s conflicting greens", kv.first.c_str());
  }
  // Every vehicle: speeds up, brakes, stays put when parked
  for (auto &v : m.j["vehicles"].a) {
    Drive d;
    Setup s;
    s.vehicle = v["id"].str(), s.traffic = 0, s.people = 0;
    d.init(m, s);
    d.car.pos = {-100, 88.25}, d.car.yaw = PI / 2;
    d.keys.up = true;
    int n = 0;
    while (n++ < 120 * 3) d.step();
    double top = d.car.vx * 3.6, x0 = d.car.pos.x;
    d.keys = {}, d.keys.down = true;
    n = 0;
    while (d.car.vx > 0.05 && n++ < 120 * 12) d.step();
    double stop = d.car.pos.x - x0;
    d.keys = {};
    while (m.locateAny(d.car.pos).kind == Place::Intersection) d.car.pos.x += 5; // nobody may get out in a junction
    for (n = 0; n < 60; n++) d.step();
    Say why;
    bool out = d.getOut(why);
    Vec2 q = d.car.pos;
    d.keys.down = true;
    for (n = 0; n < 240; n++) d.step();
    d.keys = {}, d.walker.pos = d.car.pos + leftOfYaw(d.car.yaw) * 1.2;
    bool in = d.getIn();
    d.keys.down = true;
    for (n = 0; n < 240; n++) d.step();
    CHECK(top > 5 && top < 130, "%s reaches %.0f km/h", s.vehicle.c_str(), top);
    CHECK(stop > 0.5 && stop < 60, "%s stops in %.1f m", s.vehicle.c_str(), stop);
    CHECK(out && in, "%s get out %d, in %d: %s", s.vehicle.c_str(), out, in, why.en.c_str());
    CHECK(dist(q, d.car.pos) < 0.02, "%s moved %.2f m while its driver was away", s.vehicle.c_str(), dist(q, d.car.pos));
  }
  { // Not out while moving
    Drive d;
    Setup s;
    s.traffic = s.people = 0;
    d.init(m, s);
    d.keys.up = true;
    for (int n = 0; n < 240; n++) d.step();
    Say why;
    CHECK(!d.getOut(why), "left a moving car");
  }
  busy(m, "school");
  // Lessons
  auto L = loadLessons(m);
  int stages = 0;
  Rng r(3);
  for (auto &l : L) {
    if (!l.map.empty()) continue; // on public roads: below
    CHECK(!l.steps.empty(), "%s has steps", l.id.c_str());
    CHECK((int)questions(m, L, l, r).size() == l.quiz, "%s: %zu questions of %d", l.id.c_str(), questions(m, L, l, r).size(), l.quiz);
    stages += l.stage == "第1段階";
    Drive d;
    Setup s;
    s.lesson = &l;
    d.init(m, s);
    int fails = 0;
    d.onPenalty = [&](const Penalty &) { fails++; };
    for (int n = 0; n < 120 * 3; n++) d.step();
    CHECK(d.collisions == 0 && fails == 0 && d.course.status == 0, "%s: trouble at the start (%d hits, %d penalties)", l.id.c_str(), d.collisions, fails);
  }
  printf("lessons: %zu, %d in stage 1\n", L.size(), stages);
  auto find = [&](const char *id) { for (auto &l : L) if (l.id == id) return &l; return (Lesson *)nullptr; };
  { // A clean drive round the four bends passes; the same drive too wide does not
    for (double wide : {0.0, 1.6}) {
      Drive d;
      Setup s;
      s.lesson = find("scurve");
      d.init(m, s);
      Bot bot{d, {}};
      bot.top = 11;
      for (auto &st : s.lesson->steps)
        if (st.kind == "indicate") d.setIndicator(st.side), bot.way.push_back(st.target);
      const CoursePiece *c = nullptr;
      for (auto &p : m.course) if (p.id == "scurve") c = &p;
      for (double q = 0; q <= c->line.length; q += 2) { Pose a = c->line.at(q); bot.way.push_back(a.p() + leftOfYaw(a.yaw) * wide); }
      for (auto &st : s.lesson->steps)
        if (st.kind == "goto") bot.way.push_back(st.target);
      d.headYaw = 1.2;
      int n = 0;
      while (d.course.status == 0 && n++ < 120 * 150) {
        if (d.car.pos.z < c->line.pts.back().z + 8) d.setIndicator(1);
        else if (d.course.step == 0) d.setIndicator(s.lesson->steps[0].side);
        bot.tick();
      }
      printf("S-curve %s: status %d, %d points, step %d, %.0f s\n", wide ? "too wide" : "clean", d.course.status, d.course.score, d.course.step, d.time);
      for (auto &x : d.course.deductions) printf("   -%d %s\n", x.points, x.why.en.c_str());
      if (!wide) CHECK(d.course.status == 1, "clean S-curve must pass");
      else CHECK(d.course.score < 80, "wide S-curve must cost points");
    }
  }
  { // Running the centre red light ends a lesson and costs 9,000 yen on a free drive
    Drive d;
    Setup s;
    s.traffic = s.people = 0;
    d.init(m, s);
    const ApproachDef *a = nullptr;
    for (auto &q : m.approaches) if (q.id == "X:cw") a = &q;
    while (m.signals["X"].aspect(a->group, d.time) != Aspect::Red || m.signals["X"].arrow(a->group, d.time)) d.step();
    d.car.pos = a->line - a->dir * 14, d.car.yaw = yawOf(a->dir), d.car.vx = 8;
    d.keys.up = true;
    std::vector<std::string> heard;
    d.say = [&](const Say &x, SayKind k) { if (k == SayKind::Warning) heard.push_back(x.en); };
    for (int n = 0; n < 240; n++) d.step();
    CHECK(heard.size() >= 2 && heard[0].find("The light is red") == 0, "warned before the red light");
    CHECK(std::any_of(heard.begin(), heard.end(), [](auto &t) { return t.find("You ran a red light. At a red light") == 0; }), "taught after the red light");
    CHECK(d.penalties.size() >= 1 && d.penalties[0].code == "signal_disregard" && d.penalties[0].fine == 9000, "red light penalty (%zu)", d.penalties.size());
  }
  { // Routine in order
    Drive d;
    Setup s;
    s.lesson = find("getting-started");
    d.init(m, s);
    CHECK(d.hasRoutine, "routine");
    d.routine.action('i', 1);
    CHECK(d.routine.mistakes == 1 && d.course.score == 95, "engine before belt costs points (%d)", d.course.score);
    for (double y : {1.2, -1.2, 2.5}) { d.headYaw = y; for (int i = 0; i < 20; i++) d.step(); }
    d.headYaw = 0;
    d.routine.action('b', 0);
    d.keys.down = true;
    for (int i = 0; i < 120; i++) d.step();
    d.routine.action('i', 1), d.routine.action('s', 1);
    d.keys.hand = true;
    for (int i = 0; i < 10; i++) d.step();
    d.keys = {};
    d.setIndicator(2), d.headYaw = -1.2;
    for (int i = 0; i < 10; i++) d.step();
    d.headYaw = 0, d.keys.up = true;
    for (int i = 0; i < 400; i++) d.step();
    CHECK(d.routine.complete() && d.course.started, "routine finished (at %d)", d.routine.index);
  }
  for (int coach = 0; coach < 3; coach++) // Speeding: told about the limit, and again if it goes on; silent when switched off
    for (const char *l : {"", "speed"}) {
      Drive d;
      Setup s;
      s.traffic = s.people = 0, s.coach = coach;
      if (*l) s.lesson = find(l);
      if (*l && !s.lesson) { CHECK(false, "lesson %s", l); continue; }
      int n = 0;
      d.init(m, s);
      d.say = [&](const Say &x, SayKind k) { n += k == SayKind::Warning && x.en.find("The limit here is") != std::string::npos; };
      if (d.hasRoutine) d.routine.autoComplete();
      d.keys = {};
      for (int i = 0; i < 120 * 14; i++) {
        d.car.pos = {-100, -1.75}, d.car.yaw = PI / 2, d.car.vx = 14;
        d.step();
      }
      int want = coach == 0 || (coach == 1 && !*l) ? 0 : 1;
      CHECK(want ? n >= 1 && n <= 3 : n == 0, "speed advice: coach %d, %s: %d times", coach, *l ? l : "free", n);
    }
  { // On foot: red counts as a mistake, green does not
    for (int want : {0, 2}) {
      Drive d;
      Setup s;
      s.traffic = s.people = 0;
      d.init(m, s);
      const Link *l = nullptr;
      for (auto &q : d.people.links) if (!q.signal.empty() && q.signal == "X") l = &q;
      CHECK(l, "a crossing with a signal");
      Vec2 side = leftOf(l->cw.dir);
      d.walking = true;
      d.walker.pos = l->cw.c - side * (l->cw.halfSpan + 1), d.walker.yaw = yawOf(side);
      for (int i = 0; i < 120 * 200 && d.people.signalFor(*l, d.time) != want; i++) d.step();
      std::string heard;
      d.say = [&](const Say &x, SayKind) { heard += x.en; };
      d.keys.up = true;
      for (int i = 0; i < 120 * 2; i++) d.step();
      bool fault = std::any_of(d.penalties.begin(), d.penalties.end(), [](auto &p) { return p.code == "walk_on_red"; });
      CHECK(d.onCrossing, "walker is on the crossing");
      CHECK(fault == (want == 0), "crossing on %s", want ? "green" : "red");
      CHECK((heard.find("crossing on red") != std::string::npos) == (want == 0), "told about it: %s", heard.c_str());
    }
  }
  // The public roads
  for (const char *name : {"town", "country", "city"}) {
    m.load(slurp(std::string("assets/data/map_") + name + ".json"));
    printf("%s: %zu roads, %zu lanes, %zu obstacles, %zu signals\n", name, m.roads.size(), m.lanes.size(), m.obstacles.all.size(), m.signals.size());
    CHECK(m.locateAny(m.spawn).kind == Place::Road, "%s: starts on a road", name);
    CHECK(m.j["vehicles"].size() == 20 && m.j["rules"].size() > 10, "%s: vehicles and rules carried over", name);
    for (auto &kv : m.signals)
      if (!kv.second.push)
        for (double t = 0; t < 200; t += 0.5) CHECK(!(kv.second.aspect(0, t) != Aspect::Red && kv.second.aspect(1, t) != Aspect::Red), "%s: %s conflicting greens", name, kv.first.c_str());
    int blocked = 0, astray = 0; // nothing stands in any lane
    for (auto &l : m.lanes)
      for (double q = 0; q <= l.length; q += 1) {
        Pose a = l.at(q);
        auto k = m.locate(a.p()).kind;
        astray += k != Place::Road && k != Place::Intersection;
        Contact c;
        m.obstacles.query(a.p(), 3, [&](const Obstacle &o) { if (collide({false, a.p(), 2.3, 0.9, a.yaw}, o.shape, c)) { if (!blocked) printf("  %s in the way at %.1f %.1f\n", o.tag.c_str(), a.x, a.z); blocked++; } });
      }
    CHECK(!blocked && !astray, "%s: %d places blocked, %d off the road", name, blocked, astray);
    busy(m, name);
    int n = 0;
    for (auto &l : L) {
      if (l.map != m.j["map"]["id"].str()) continue;
      n++;
      CHECK((int)questions(m, L, l, r).size() == l.quiz, "%s: questions", l.id.c_str());
      Drive d;
      Setup s;
      s.lesson = &l;
      d.init(m, s);
      int fails = 0;
      d.onPenalty = [&](const Penalty &) { fails++; };
      for (int i = 0; i < 120 * 3; i++) d.step();
      CHECK(d.collisions == 0 && fails == 0 && d.course.status == 0, "%s: trouble at the start (%d hits, %d penalties)", l.id.c_str(), d.collisions, fails);
      for (auto &q : l.steps)
        if (q.kind == "goto" || q.kind == "stop_at") CHECK(m.locate(q.target).kind == Place::Road || m.locate(q.target).kind == Place::Intersection, "%s: target off the road", l.id.c_str());
    }
    printf("%s: %d lessons\n", name, n);
  }
  printf("%d checks passed, %d failed\n", good, bad);
  return bad ? 1 : 0;
}
