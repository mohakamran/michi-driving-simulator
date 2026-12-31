#include <set>
// Checks the rules without graphics: build with tests/run.sh
#include "../src/sim/research.h"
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

/** The bars at level crossings are solid; every kind of train comes along sooner or later. */
static void bars(Map &m, const char *name) {
  Drive d;
  Setup s;
  s.traffic = s.people = 0, s.seed = 5;
  struct { double v; const char *what; } T[] = {{3, "slow from outside"}, {14, "fast from outside"}, {2, "out from inside"}, {0, "waiting underneath"}};
  for (int k = 0; k < 4; k++) {
    d.init(m, s);
    auto &c = *std::find_if(d.railway.crossings.begin(), d.railway.crossings.end(), [](auto &x) { return x.real; });
    const Road *r = m.road(c.road);
    const double lane = (r->lanes - 0.5) * r->laneWidth;
    auto put = [&](double back, double v) { d.car.pos = c.c - c.dir * back + r->left * lane, d.car.yaw = yawOf(c.dir), d.car.vx = v, d.car.vy = d.car.yawRate = 0; };
    d.analogOn = true, d.analog.handbrake = true;
    put(40, 0);
    for (int i = 0; i < 120 * 300 && (k == 3 ? c.arm[0] > 0 : c.arm[1] < 1); i++) d.step(), put(40, 0);
    CHECK(k == 3 || c.arm[1] == 1, "%s: the crossing never closed", name);
    d.railway.trains.clear(); // only the bars here
    d.damage = 0, d.collisions = 0;
    put(k == 2 ? 0 : k == 3 ? c.reach : c.reach + d.par.length / 2 + 1.5, T[k].v);
    d.analog = {};
    for (int i = 0; i < 120 * 5; i++) {
      c.closed = true, c.since = 20, c.arm[0] = std::min(1.0, c.arm[0] + (k == 3 ? 1 / 540.0 : 1)), c.arm[1] = 1;
      if (k == 2 || !k) d.car.vx = std::max(d.car.vx, i < 60 || k == 2 ? T[k].v : 0.0);
      if (k == 3) put(c.reach, 0);
      d.step();
    }
    const double at = dot(d.car.pos - c.c, c.dir);
    const bool broken = std::any_of(c.bar, c.bar + 4, [](auto &b) { return b.broken; });
    if (k == 0) CHECK(!broken && at < -c.reach && d.damage > 0 && d.collisions == 1, "%s: %s: broken %d, at %.1f, %d hits", name, T[k].what, broken, at, d.collisions);
    if (k == 1) CHECK(broken && at > -c.reach + 1 && d.damage > 5 && d.damage < 60 && !d.dead(), "%s: %s: broken %d, at %.1f, damage %.0f", name, T[k].what, broken, at, d.damage);
    if (k == 2) CHECK(broken && at > c.reach && d.collisions == 0, "%s: %s: broken %d, at %.1f, %d hits", name, T[k].what, broken, at, d.collisions);
    if (k == 3) CHECK(!broken && d.damage == 0, "%s: %s: broken %d, damage %.0f", name, T[k].what, broken, d.damage);
    if (k == 1) for (auto &b : c.bar) CHECK(b.swing >= 0 && b.swing < 1.9, "%s: the bar swings %.1f", name, b.swing);
  }
  // Half an hour of trains, seen from one place and looking round now and then
  auto &R = d.railway;
  R.init(m, 9);
  std::vector<bool> kinds(5), looks(Railway::liveries().size());
  std::vector<int> made(R.trains.size());
  auto see = [&] { for (auto &t : R.trains) looks[(size_t)t.look] = true, kinds[(size_t)Railway::liveries()[(size_t)t.look].kind] = true; };
  see();
  const long first = std::count(kinds.begin(), kinds.end(), true);
  for (int i = 0; i < 20 * 1800; i++) {
    if (i % 20 == 0) R.change(m.spawn, i / 600 * 1.3);
    R.update(0.05, [](auto &) { return false; });
    for (size_t k = 0; k < R.trains.size(); k++)
      if (auto &t = R.trains[k]; t.made != made[k]) {
        made[k] = t.made, see();
        for (int j = 0; j < t.cars; j++) CHECK(dist(R.carriage(t, j).p(), m.spawn) > 240, "%s: a train changed in front of you", name);
        for (auto &c : R.crossings) if (c.real) CHECK(!R.at(t, c, 0) || c.shut(), "%s: a train appeared on an open crossing", name);
      }
  }
  printf("%s: %ld kinds of train at the start, %ld kinds and %ld different trains in half an hour\n", name, first, std::count(kinds.begin(), kinds.end(), true), std::count(looks.begin(), looks.end(), true));
  CHECK(first >= 4 && std::count(kinds.begin(), kinds.end(), true) >= 4 && std::count(looks.begin(), looks.end(), true) >= 10, "%s: too few kinds of train", name);
}

/** Buttons at the crossings: the green man comes sooner, the cars keep a fair share, and nothing else about the signal changes. */
static void buttons(Map &m, const char *name) {
  Drive d;
  Setup s;
  s.traffic = s.people = 0;
  d.init(m, s);
  int tried = 0, sooner = 0;
  double saved = 0;
  for (auto &l : d.people.links) {
    if (l.signal.empty()) continue;
    Signal &c = m.signals[l.signal];
    c.reset();
    // Pressed two seconds after the cars that cross here have got green
    double t = 100, a, b;
    for (; t < 400 && !c.push; t += .1) {
      Phase p = c.phaseAt(t), q = c.phaseAt(t - 2.1);
      auto go = [](const Phase &x) { return x.a == Aspect::Green || x.b == Aspect::Green || (x.arrow && x.ways & 1); };
      if (go(p) && !go(q) && c.aspect(l.group, t) == Aspect::Red) break;
    }
    if (t >= 400) continue;
    tried++;
    Signal plain = c;
    if (c.push) plain.request(t);
    for (a = t; a < t + 200 && plain.aspect(l.group, a) != Aspect::Green;) a += .1;
    CHECK(c.press(l.group, t) && !c.press(l.group, t), "%s: a button counts once until green comes", name);
    Aspect was[2] = {c.aspect(0, t), c.aspect(1, t)};
    for (b = t; b < t + 200 && c.aspect(l.group, b) != Aspect::Green;) {
      b += .1, c.serve(b);
      for (int g = 0; g < 2; g++) {
        Aspect n = c.aspect(g, b);
        CHECK(!(was[g] == Aspect::Green && n == Aspect::Red), "%s: no yellow after green at %s", name, l.signal.c_str());
        was[g] = n;
      }
    }
    CHECK(b <= a + .15 && b >= t + 3 && b < t + 90, "%s: %s pressed at %.0f, green at %.1f instead of %.1f", name, l.signal.c_str(), t, b, a);
    c.serve(b), sooner += b < a - .5, saved += a - b;
    CHECK(!c.wanted, "%s: the light on the button goes out", name);
    c.reset();
  }
  CHECK(tried > 10 && sooner > tried / 2, "%s: %d crossings tried, %d sooner", name, tried, sooner);
  for (auto &l : d.people.links) { // the player at the kerb
    if (l.signal.empty()) continue;
    d.init(m, s), d.walking = true;
    d.walker.pos = l.kerb[0], d.walker.y = m.groundHeight(l.kerb[0]);
    for (int i = 0; i < 120 * 90 && !(d.walkSignal == 0 && d.button()); i++) d.step(), d.walker.pos = l.kerb[0], d.walker.v = 0;
    int told = 0;
    d.watch = [&](const Event &e) { told += e.type == "button_pressed"; };
    CHECK(d.button() && d.pressButton() && told == 1 && d.buttonLit(), "%s: the player presses the button at %s", name, l.cw.id.c_str());
    break;
  }
  printf("%s: %d crossings with a button, %d get green sooner, %.0f s on average\n", name, tried, sooner, tried ? saved / tried : 0);
}

/** Weather and hours that go on by themselves: every kind comes, one after another, and the same seed gives the same day. */
static void skies(Map &m) {
  Drive a, b;
  Setup s;
  s.traffic = s.people = 0, s.change = 3, s.seed = 5;
  a.init(m, s), b.init(m, s);
  int seen[6] = {1}, hours[5] = {0, 1}, changes = 0;
  double grip = a.friction();
  for (int i = 0; i < 120 * 60 * 90; i++) {
    const int w = a.set.weather, h = a.set.time;
    a.skyStep(1.0 / 120), b.skyStep(1.0 / 120);
    const int v = a.set.weather;
    seen[v]++, hours[a.set.time]++;
    if (std::abs(a.friction() - grip) >= .002) CHECK(false, "the road changes its grip at once: %.3f to %.3f", grip, a.friction());
    grip = a.friction();
    if (v != w) changes++;
    if (v != w) CHECK( w == 4 || v == 4 || (rainy(v) && rainy(w)), "the weather jumps from %d to %d", w, v);
    if (a.set.time != h) CHECK( a.set.time == (h + 1) % 5, "the clock jumps");
    if (i % 1200 == 0) CHECK(v == b.set.weather && a.set.time == b.set.time, "the same seed, the same day");
    if (bad > 20) return;
  }
  for (int i = 0; i < 6; i++) CHECK(seen[i] > 1, "weather %d never came", i);
  for (int i = 0; i < 5; i++) CHECK(hours[i] > 1, "hour %d never came", i);
  s.change = 0, a.init(m, s);
  for (int i = 0; i < 120 * 900; i++) a.skyStep(1.0 / 120);
  CHECK(!a.set.weather && a.set.time == 1, "nothing changes when you do not want it");
  s.weather = 5, a.init(m, s), a.car.vx = 14, a.keys.up = true; // a storm pushes, but the car stays yours
  const Vec2 p = a.car.pos, l = leftOfYaw(a.car.yaw);
  for (int i = 0; i < 240; i++) a.step();
  const double off = std::abs(dot(a.car.pos - p, l));
  CHECK(off < 1 && a.dark(), "the storm blew the car %.2f m aside", off);
  printf("%d changes of weather in 90 minutes, a gust moves the car %.2f m\n", changes, off);
}

/** Petrol, shops and the money for them. */
static void services(Map &m, const char *name) {
  int n[4] = {};
  for (auto &v : m.services) n[v.kind]++;
  CHECK(n[Service::Fuel] >= 4 && n[Service::Konbini] >= 2 && n[Service::Vending] >= 10 && n[Service::Phone] >= 3, "%s: %d pumps, %d stores, %d machines, %d phones", name, n[0], n[1], n[2], n[3]);
  auto free = [&](const Shape &s) { Contact c; bool ok = true; m.obstacles.query(s.c, 4, [&](const Obstacle &o) { ok &= !(o.at(m.land(s.c)) && collide(s, o.shape, c)); }); return ok; };
  Setup s;
  s.traffic = s.people = 0;
  auto fresh = [&](const char *vehicle, double full) {
    auto d = std::make_unique<Drive>();
    s.vehicle = vehicle, d->useFuel = true, d->fuel = full;
    d->init(m, s);
    return d;
  };
  auto hold = [](Drive &d, double sec) { for (int i = 0; i < sec * 120; i++) d.step(); };
  int stations = 0;
  for (auto &e : m.entrances) { // drive in from the road, past the pumps
    const Service *pump = m.service(e.c, Service::Fuel, 16);
    if (!pump) continue;
    stations++;
    auto d = fresh("compact-rhd", .4);
    int fined = 0;
    d->onPenalty = [&](const Penalty &p) { fined++, printf("  %s: %s\n", name, p.detail.en.c_str()); };
    d->watch = [&](const Event &q) { if (q.type == "collision") printf("  %s: hit %s at %.1f\n", name, q.t("what").c_str(), q.g("impact")); };
    const double u = -e.half + 1.6, yaw = std::atan2(e.out.x, e.out.z);
    d->car.pos = e.c + e.along * u - e.out * 1.5, d->car.yaw = yaw, d->car.vx = 4;
    d->keys.up = true;
    for (int i = 0; i < 120 * 4 && dot(d->car.pos - e.c, e.out) < e.deep + 3; i++) d->car.vx = std::max(d->car.vx, 3.), d->step();
    CHECK(!fined && d->collisions == 0 && dot(d->car.pos - e.c, e.out) >= e.deep + 3, "%s: into the station at %.0f %.0f: %d fines, %d hits, %.1f m in", name, d->car.pos.x, d->car.pos.z, fined, d->collisions, dot(d->car.pos - e.c, e.out));
    const double row = dot(pump->p - e.c, e.out);
    for (double side : {-1.95, 1.95})
      for (double a = -e.half + 1; a < e.half - 2; a += 1) CHECK(free({false, e.c + e.along * a + e.out * (row + side), 2, .85, std::atan2(e.along.x, e.along.z)}), "%s: something beside the pumps at %.1f %.1f", name, (e.c + e.along * a).x, (e.c + e.along * a).z);
  }
  CHECK(stations >= 2, "%s: %d stations", name, stations);
  for (auto &z : m.stores) { // on foot from outside to the till, a circle of 0.32 m
    const Service *till = nullptr;
    for (auto &v : m.services) if (v.kind == Service::Konbini && v.p.x > z[0] && v.p.x < z[1] && v.p.z > z[2] && v.p.z < z[3]) till = &v;
    CHECK(till, "%s: a store without a till", name);
    if (!till) continue;
    std::vector<Vec2> way = {till->p};
    std::set<std::pair<int, int>> seen = {{0, 0}};
    bool out = false;
    for (size_t i = 0; i < way.size() && !out && i < 9000; i++) {
      const Vec2 at = way[i];
      out = !m.inStore(at);
      for (auto [a, b] : {std::pair{1, 0}, {-1, 0}, {0, 1}, {0, -1}}) {
        Vec2 q = at + Vec2{a * .2, b * .2};
        if (Shape c; seen.insert({(int)std::lround((q.x - till->p.x) * 5), (int)std::lround((q.z - till->p.z) * 5)}).second && (c.circle = true, c.c = q, c.r = .32, free(c))) way.push_back(q);
      }
    }
    CHECK(out, "%s: no way from the till at %.0f %.0f to the street", name, till->p.x, till->p.z);
  }
  { // it empties, tells you in time, and ends the drive only when the car stands
    auto d = fresh("compact-rhd", .152);
    std::vector<std::string> told;
    d->watch = [&](const Event &e) { if (e.type.rfind("fuel", 0) == 0) told.push_back(e.type); };
    const double was = d->fuel;
    d->car.odometer += 1000, d->step();
    CHECK(std::abs(was - d->fuel - d->tank / 20) < .02 && d->lowFuel() && told.size() == 1, "%s: a kilometre takes %.2f of %.0f litres", name, was - d->fuel, d->tank);
    d->car.odometer += 1000, d->step();
    CHECK(d->fuel > 0 && !d->ended(), "%s: %.2f litres left after two kilometres", name, d->fuel);
    d->car.odometer += 1600, d->step();
    CHECK(d->fuel == 0 && told.back() == "fuel_empty" && !d->engineOn(), "%s: empty", name);
    hold(*d, 3);
    CHECK(d->dry && d->ended(), "%s: out of fuel ends the drive", name);
  }
  { // the pump
    const Service *pump = m.service(m.spawn, Service::Fuel);
    auto d = fresh("compact-rhd", .3);
    Say why;
    CHECK(!d->canFill(*pump, why) && !why.en.empty(), "%s: the car is far away", name);
    const Map::Mouth *e = nullptr;
    for (auto &q : m.entrances) if (!e || dist(q.c, pump->p) < dist(e->c, pump->p)) e = &q;
    d->car.pos = pump->p - e->out * 1.95, d->car.yaw = std::atan2(e->along.x, e->along.z), d->car.vx = 0;
    CHECK(d->canFill(*pump, why), "%s: beside the pump: %s", name, why.en.c_str());
    d->walking = true, d->walker.pos = pump->p + e->out * 1.4;
    CHECK(d->service() == pump, "%s: the pump is in reach on foot", name);
    const double was = d->fuel;
    d->fill(5), hold(*d, 1);
    CHECK(d->fuel > was && d->fuel < was + 5 && d->toFill > 0, "%s: it takes a moment", name);
    d->walker.pos = d->car.pos + leftOfYaw(d->car.yaw) * 1.4;
    CHECK(d->getIn() && d->walking, "%s: not away with the hose", name);
    hold(*d, 4);
    CHECK(std::abs(d->fuel - was - 5) < .01, "%s: five litres are five litres: %.2f", name, d->fuel - was);
    d->fill(500), hold(*d, 16);
    CHECK(std::abs(d->fuel - d->tank) < .01 && !d->canFill(*pump, why), "%s: never more than full: %.1f", name, d->fuel);
    d->keys = {}, d->fuel = 0, d->walking = false, hold(*d, 4);
    CHECK(!d->dry, "%s: beside a pump an empty tank is no end", name);
  }
  { // bicycles and lessons need none; a scooter does
    auto b = fresh("bicycle", .1), k = fresh("scooter", .1);
    b->car.odometer += 9000, k->car.odometer += 100, b->step(), k->step();
    CHECK(!b->needsFuel() && b->fuel > 0 && !b->ended() && k->needsFuel() && k->tank == 5, "%s: bicycle needs %d left %.2f ended %d, scooter needs %d tank %.1f", name, b->needsFuel(), b->fuel, b->ended(), k->needsFuel(), k->tank);
  }
  { // money for each minute of good driving, more while fresh, nothing after a mistake; damage is paid for
    auto d = fresh("compact-rhd", 1);
    int yen = 0;
    d->paying = true;
    d->onPay = [&](int y, const Say &, bool) { yen += y; };
    auto minute = [&](double secs) { const int had = yen; const Pose at = {d->car.pos.x, d->car.pos.z, d->car.yaw}; for (int i = 0; i < 120 * secs; i++) d->car.pos = at.p(), d->car.yaw = at.yaw, d->car.vx = 8, d->damage = d->damage, d->step(); return yen - had; };
    d->goodT = 0;
    d->emit(Event("cone"));
    CHECK(d->goodT == 0, "%s: a mistake starts the minute again", name);
    d->goodT = 59.9, d->car.odometer += 400, minute(.5);
    const int plain = yen;
    d->eat(1), d->goodT = 59.9, d->car.odometer += 400, minute(.5);
    const int awake = yen - plain;
    CHECK(plain == Drive::GOOD_MINUTE && awake == Drive::FRESH_MINUTE, "%s: %d yen for a good minute, %d while fresh", name, plain, awake);
    yen = 0, d->emit(Event("stop_sign_compliance")), d->emit(Event("stop_sign_compliance"));
    CHECK(yen == Drive::GOOD_ACT, "%s: one stop paid %d", name, yen);
    yen = 0, d->fines = 0, d->emit(Event("red_light_violation").num("kmh", 30));
    CHECK(d->fines == 9000 && d->penalties.back().cost == 9000, "%s: red light costs %d", name, d->fines);
    yen = 0, d->damage += 20, d->car.vx = 0, d->step();
    CHECK(yen == -60000 && d->repairs == 60000, "%s: repairs %d", name, yen);
    d->paying = false, yen = 0, d->emit(Event("railroad_stop_compliance"));
    CHECK(!yen, "%s: the exam and the menu pay nothing", name);
  }
}

/** Research data: every line complete, values in range, the files readable. */
static void research(Map &m, const char *name) {
  namespace fs = std::filesystem;
  fs::path dir = fs::path("build/t") / (std::string("data-") + name);
  fs::remove_all(dir), fs::create_directories(dir);
  std::ofstream(dir / "columns.txt") << "#engine_rpm 1/min off\n";
  Drive d;
  Setup s;
  s.traffic = 3, s.people = 3, s.seed = 3;
  d.init(m, s);
  Research r;
  Research::Info info;
  info.map = "test", info.vehicle = "compact-rhd", info.place = {"試験", "Test"}, info.car = {"車", "Car"};
  r.begin(d, info, 10, dir);
  d.watch = [&](const Event &e) { r.event(e, d); };
  d.keys.up = true;
  auto t0 = std::chrono::steady_clock::now();
  double cost = 0;
  auto step = [&] {
    d.step();
    t0 = std::chrono::steady_clock::now(), r.step(d), cost += std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now() - t0).count();
  };
  for (int i = 0; i < 120 * 20; i++) d.keys.left = i % 400 < 60, d.keys.right = i % 400 > 200 && i % 400 < 250, step();
  d.death = Drive::Death::None, d.walking = true, d.walker.pos = d.car.pos + leftOfYaw(d.car.yaw) * 2;
  for (int i = 0; i < 120 * 10; i++) step();
  auto csv = r.csv(d, "山田, \"Taro\"/1"), pdf = r.pdf(d, "山田 Taro", true), en = r.pdf(d, "Smith", false);
  auto fields = [](const std::string &l) { int n = 1; bool q = false; for (char c : l) q ^= c == '"', n += c == ',' && !q; return n; };
  std::ifstream f(csv);
  std::string head, l;
  std::getline(f, head);
  int lines = 0, wrong = 0;
  while (std::getline(f, l)) lines++, wrong += fields(l) != fields(head) || l.find("nan") != std::string::npos || l.find("inf,") != std::string::npos;
  CHECK(fields(head) > 100 && lines == 300 && wrong == 0, "%s: research data has %d columns, %d lines, %d wrong", name, fields(head), lines, wrong);
  CHECK(head.find("speed_kmh") != std::string::npos && head.find("engine_rpm") == std::string::npos, "a column switched off in columns.txt stays out");
  CHECK(r.maxV > 3 && r.footTime > 9 && std::abs(r.time - 30) < .2, "%s: sums %.1f m/s, %.1f s on foot, %.1f s", name, r.maxV, r.footTime, r.time);
  CHECK(cost / 3600 < .2, "recording takes %.3f ms per step", cost / 3600);
  for (auto &p : {pdf, en}) {
    std::ifstream g(p, std::ios::binary);
    std::stringstream b;
    b << g.rdbuf();
    std::string t = b.str();
    size_t x = t.rfind("startxref\n");
    CHECK(t.rfind("%PDF", 0) == 0 && x != std::string::npos && t.compare((size_t)atol(t.c_str() + x + 10), 4, "xref") == 0, "the PDF is whole");
  }
  r.csv(d, "Second");
  std::ifstream q(dir / "sessions.csv");
  int n = 0;
  for (std::string one; std::getline(q, one);) n++, head = n == 1 ? one : head, wrong += fields(one) != fields(head);
  CHECK(n == 3 && !wrong, "sessions.csv has a line for each drive (%d)", n);
  printf("%s: research data %.4f ms per step\n", name, cost / 3600);
}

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
  std::map<std::pair<int, int>, bool> passed;
  double dist0 = 0, jerk = 0, slip = 0; // the sharpest jump of a turn, and how far a rear axle is pushed sideways
  std::map<int, double> rate;
  auto t0 = std::chrono::steady_clock::now();
  for (int n = 0; n < 120 * 180; n++) {
    d.step();
    for (auto &a : d.traffic.agents) {
      const PathEl &e = m.lanes[(size_t)a.el];
      dist0 += a.v / 120;
      if (a.rolling && n > 2 && a.v > 1 && !a.stunned) {
        const double w = wrap(a.pose.yaw - a.prev.yaw) * 120;
        if (rate.count(a.id)) {
          const double j = std::abs(w - rate[a.id]) / a.v;
          if (getenv("DBG") && j > .04) printf("  jerk %.3f %s v %.1f el %s s %.2f/%.2f turn %d bend %.1f lat %.2f\n", j, a.style.c_str(), a.v, e.lane ? "lane" : "conn", a.s, e.length, e.turn, e.bend, a.lateral);
          jerk = std::max(jerk, j);
        }
        rate[a.id] = w;
        const Vec2 was = a.prev.p() - fwd(a.prev.yaw) * (a.base / 2), now = a.pose.p() - fwd(a.pose.yaw) * (a.base / 2);
        slip = std::max(slip, std::abs(dot(now - was, leftOfYaw(a.pose.yaw))) * 120 / a.v);
      } else rate.erase(a.id);
      if (a.around >= 0 && std::abs(a.lateral - a.lateralTarget) < 0.3) passed[{a.id, a.around}] = true;
      double nose = a.s + a.length / 2;
      if (e.lane && e.approach >= 0 && prevEl[a.id] == a.el && prevS[a.id] < e.stopS && nose >= e.stopS) {
        auto &ap = m.approaches[(size_t)e.approach];
        if (getenv("DBG") && a.style == "bus" && ap.id == getenv("DBG")) printf("   crossing at %.1f\n", d.time);
        if (ap.signal && !a.call && m.signals[ap.ix].aspect(ap.group, d.time) == Aspect::Red && !m.signals[ap.ix].arrow(ap.group, d.time, a.planned < 0 ? 0 : 1 << m.lanes[(size_t)a.planned].turn)) red++, printf("  %s ran %s at %.1f km/h, decided %d, turn %d\n", a.style.c_str(), ap.id.c_str(), a.v * 3.6, a.yellow, a.planned < 0 ? -1 : m.lanes[(size_t)a.planned].turn);
      }
      if (getenv("DBG") && n % 60 == 0 && a.style == "bus" && e.lane && e.approach >= 0 && m.approaches[(size_t)e.approach].id == getenv("DBG")) printf("   %.1f bus s %.1f of %.1f stop %.1f v %.1f acc %.2f as %d y %d\n", d.time, nose, e.length, e.stopS, a.v, a.acc, (int)m.signals[m.approaches[(size_t)e.approach].ix].aspect(m.approaches[(size_t)e.approach].group, d.time), a.yellow);
      prevS[a.id] = nose, prevEl[a.id] = a.el;
      if (n % 30 == 0)
        for (auto &o : d.traffic.agents) {
          Contact c;
          if (o.id > a.id && std::abs(o.y - a.y) < 2.5 && dist(o.pose.p(), a.pose.p()) < 11 && collide({false, a.pose.p(), a.length / 2 - 0.1, a.width / 2 - 0.1, a.pose.yaw}, {false, o.pose.p(), o.length / 2 - 0.1, o.width / 2 - 0.1, o.pose.yaw}, c) && !pairs[{a.id, o.id}]) pairs[{a.id, o.id}] = true, printf("  touched at %.0f s: %s %.1f km/h turn %d lateral %.1f and %s %.1f km/h turn %d lateral %.1f at %.0f %.0f %s\n", d.time, a.style.c_str(), a.v * 3.6, e.lane ? -1 : e.turn, a.lateral, o.style.c_str(), o.v * 3.6, m.lanes[(size_t)o.el].lane ? -1 : m.lanes[(size_t)o.el].turn, o.lateral, a.pose.x, a.pose.z, e.lane ? e.road.c_str() : e.ix.c_str()); if (getenv("DBG")) for (auto *k : {&a, &o}) { auto &z = m.lanes[(size_t)k->el]; printf("     id %d el %d lane %d no %d s %.1f of %.1f from %d planned %d around %d stopS %.1f acc %.1f held %.1f\n", k->id, k->el, z.lane, z.laneNo, k->s, z.length, z.fromLane, k->planned, k->around, z.stopS, k->acc, k->held); }
        }
    }
    for (auto &p : d.people.peds) crossed += prevMode[p.id] == (int)PedMode::Wait && p.mode == PedMode::Cross, prevMode[p.id] = (int)p.mode;
  }
  touch = (int)pairs.size();
  double ms = std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now() - t0).count();
  printf("%s: %zu vehicles, %zu people, %.1f km driven, %d crossed the road, %d on red, %d pairs touched, %.3f ms per step\n", name, d.traffic.agents.size(), d.people.peds.size(), dist0 / 1000, crossed, red, touch, ms / (120 * 180));
  CHECK(dist0 > 210 * (double)d.traffic.agents.size(), "%s: traffic stuck: %.0f m", name, dist0);
  for (auto &a : d.traffic.agents) CHECK(m.locate(a.pose.p(), a.y).kind == Place::Road || m.locate(a.pose.p(), a.y).kind == Place::Intersection, "%s: a %s left the road", name, a.style.c_str());
  printf("%s: turns: largest jump %.3f rad/m, rear axle sideways %.3f of the speed\n", name, jerk, slip);
  CHECK(jerk < .06, "%s: a vehicle turns with a jerk (%.3f rad/m)", name, jerk);
  CHECK(slip < .05, "%s: a rear axle slides sideways (%.3f)", name, slip);
  CHECK(red == 0, "%s: %d AI vehicles ran a red light", name, red);
  printf("%s: driven round a broken-down car %zu times\n", name, passed.size());
  CHECK(touch <= 2, "%s: %d pairs touched", name, touch);
  CHECK(crossed * 8 > (int)d.people.peds.size(), "%s: only %d crossings", name, crossed);
  }

/** A person is hit hard: the police must come and catch you, on every map but the driving school. */
static void law(Map &m, const char *name, bool school) {
  enum { Stops, Flees, OnFoot, HitAndRun, Stays };
  for (int how : {Stops, Flees, OnFoot, HitAndRun, Stays})
    for (uint32_t seed : {3u, 11u}) {
      Drive d;
      Setup s;
      s.traffic = 2, s.people = 2, s.seed = seed;
      d.init(m, s);
      int calls = 0, arrests = 0;
      d.onEvent = [&](const std::string &e) { calls += e == "police_called", arrests += e == "police_arrest"; };
      Bot bot{d, {}};
      bot.top = 45;
      const PathEl *el = nullptr; // along the lanes, straight on where possible
      double best = INF;
      for (auto &l : m.lanes) if (auto [q, e] = l.project(d.car.pos); l.lane && e < best && std::cos(l.at(q).yaw - d.car.yaw) > .5) best = e, el = &l;
      double from = el->project(d.car.pos).first;
      for (int i = 0; i < 40 && el; i++) {
        for (double q = i ? 0 : from + 4; q < el->length; q += 3) bot.way.push_back(el->at(q).p());
        const PathEl *n = nullptr;
        for (int k : el->next) if (!n || !m.lanes[(size_t)k].turn) n = &m.lanes[(size_t)k];
        el = n;
      }
      for (int n = 0; n < 120 * 5; n++) bot.tick();
      Ped &p = d.people.peds[0];
      p.mode = PedMode::Stagger, p.modeTime = 0, p.vel = {}, p.pose.x = d.car.pos.x + std::sin(d.car.yaw) * (d.par.length / 2 + d.par.bodyCentre + .2), p.pose.z = d.car.pos.z + std::cos(d.car.yaw) * (d.par.length / 2 + d.par.bodyCentre + .2);
      if (how >= HitAndRun) d.car.vx = 4.2; else d.car.vx = std::max(d.car.vx, 9.0);
      double hit = d.time;
      int n = 0;
      while (!d.ended() && n++ < 120 * 90) {
        if (how == Flees || how == HitAndRun) {
          bot.tick();
          if (d.collisions > 4) break;
        } else {
          d.analogOn = true, d.analog = {0, 1, 0, false, 'D'}, d.step();
          Say why;
          if (how == OnFoot && !d.walking) d.getOut(why);
          if (how == OnFoot && d.walking && d.time - hit < 12) d.keys.up = true;
        }
      }
      if (d.dead()) { printf("  %s, case %d: killed %s\n", name, how, d.death == Drive::Death::Train ? "by a train" : d.death == Drive::Death::Struck ? "by a vehicle, on foot" : "in a crash"); continue; }
      bool come = !school && how != Stays;
      CHECK(calls == come && arrests == come && (d.police.state == Police::Arrested) == come, "%s, case %d seed %u: %d calls, %d arrests, state %d, gap %.0f after %.0f s", name, how, seed, calls, arrests, d.police.state, d.police.gap, d.time - hit);
      if (come && how != Flees && how != HitAndRun) CHECK(d.time - hit < 45, "%s, case %d: they took %.0f s", name, how, d.time - hit);
      if (come && seed == 3) printf("  %s, case %d: arrested after %.0f s (%s)\n", name, how, d.time - hit, d.police.how.en.c_str());
    }
}
/** The brake key: an ordinary stop is no harsh braking; standing on it at speed for nothing is. */
static void brakes(Map &m) {
  for (double kmh : {30.0, 40.0, 50.0, 60.0}) {
    Drive d;
    Setup s;
    s.traffic = s.people = 0;
    d.init(m, s);
    int harsh = 0;
    d.onEvent = [&](const std::string &e) { harsh += e == "hard_braking"; };
    d.car.vx = kmh / 3.6, d.keys.down = true;
    double x = d.car.odometer, t = d.time;
    while (d.car.vx > .1 && d.time - t < 15) d.step();
    CHECK(!harsh, "the brake key at %.0f km/h counts as harsh", kmh);
    CHECK(d.car.odometer - x < kmh * kmh / 65, "the brake key needs %.0f m from %.0f km/h", d.car.odometer - x, kmh);
    Drive e;
    e.init(m, s);
    harsh = 0, e.onEvent = d.onEvent;
    e.car.vx = kmh / 3.6, e.keys.down = e.keys.hand = true;
    for (int n = 0; n < 120 * 6; n++) e.step();
    if (kmh >= 50 && !e.mustBrake()) CHECK(harsh == 1, "an emergency stop from %.0f km/h for nothing: %d", kmh, harsh);
  }
}
/** 歩車分離: while people walk every car has red, and the other way round. */
static void scrambles(Map &m, const char *name) {
  int k = 0;
  for (auto &kv : m.signals) {
    auto &s = kv.second;
    if (!s.scramble) continue;
    k++;
    bool walked = false;
    for (double t = 0; t < 2 * s.cycle; t += .25) {
      bool walk = s.aspect(2, t) == Aspect::Green;
      walked |= walk;
      CHECK(!walk || (s.aspect(0, t) == Aspect::Red && s.aspect(1, t) == Aspect::Red), "%s: %s: cars and people green together", name, kv.first.c_str());
    }
    CHECK(walked, "%s: %s never lets people walk", name, kv.first.c_str());
  }
  printf("%s: %d junctions with one green for all people\n", name, k);
}
/** Slopes, and roads that pass over others: the car stays on its own level, in both directions, over and under. */
static void heights(Map &m, const char *name) {
  int n = 0;
  auto drive = [&](const PathEl &l, double from, double to, bool above, double kmh) {
    Drive d;
    Setup s;
    s.traffic = s.people = 0;
    d.init(m, s);
    d.police.allowed = false;
    Pose a = l.at(from);
    d.car.pos = a.p(), d.car.yaw = a.yaw, d.car.height = m.laneHeight(l, a.p()), d.car.vx = kmh / 3.6;
    Bot bot{d, {}};
    bot.top = kmh;
    for (double q = from; q <= to; q += 4) bot.way.push_back(l.at(q).p());
    double worst = 0, t = 0, top = 0;
    while (bot.tick() > 6 && (t += Drive::DT) < 60) worst = std::max(worst, std::abs(d.car.height - m.laneHeight(l, d.car.pos))), top = std::max(top, std::abs(d.car.slope));
    CHECK(t < 60 && worst < 0.08 && !d.collisions && d.penalties.empty(), "%s: %s %s: %.0f s, %.2f m off the road, %d hits, %zu penalties", name, l.road.c_str(), above ? "over" : "under", t, worst, d.collisions, d.penalties.size());
    if (above) CHECK(top > 0.05 && top < 0.115, "%s: %s: slope %.3f", name, l.road.c_str(), top);
    n++;
  };
  for (auto &l : m.lanes)
    if (l.lane && l.over >= 0) {
      const Road &r = m.roads[(size_t)l.over]; // only the flyover itself: there may be a level crossing or a junction further along
      double a = l.length, b = 0;
      for (double q = 6; q < l.length - 8; q += 1) if (double u = dot(l.at(q).p() - r.fullStart, r.dir); u > r.up0 - 2 && u < r.down1 + 2) a = std::min(a, q), b = std::max(b, q);
      drive(l, a, b, true, 38);
    }
  for (auto &r : m.roads)
    if (r.over)
      for (auto &l : m.lanes) {
        if (!l.lane || l.over >= 0) continue;
        double s = -1;
        for (double q = 0; q < l.length && s < 0; q += 1)
          if (double u = dot(l.at(q).p() - r.fullStart, r.dir); std::abs(dot(l.at(q).p() - r.fullStart, r.left)) < 1 && u > r.up1 && u < r.down0) s = q;
        if (s > 0) drive(l, std::max(4.0, s - 40), std::min(l.length - 12, s + 40), false, 38);
      }
  // A steep street: the handbrake holds, and a car that rolls downhill gathers speed
  double best = 0;
  const PathEl *steep = nullptr;
  double at = 0;
  for (auto &l : m.lanes)
    if (l.lane && !m.hills.empty())
      for (double q = 5; q < l.length - 5; q += 2)
        if (double g = std::abs(m.gradeAt(l.at(q).p(), l.at(q).yaw)); g > best) best = g, steep = &l, at = q;
  if (steep) {
    Drive d;
    Setup s;
    s.traffic = s.people = 0;
    d.init(m, s);
    Pose a = steep->at(at);
    d.car.pos = a.p(), d.car.yaw = a.yaw, d.car.height = m.groundHeight(a.p());
    d.analogOn = true, d.analog = {0, 0, 0, true, 'D'};
    for (int i = 0; i < 240; i++) d.step();
    CHECK(dist(d.car.pos, a.p()) < 0.05, "%s: the handbrake slips %.2f m on a slope of %.0f %%", name, dist(d.car.pos, a.p()), best * 100);
    d.analog.handbrake = false;
    for (int i = 0; i < 240; i++) d.step();
    CHECK(d.car.speed() > 0.5, "%s: nothing rolls on a slope of %.0f %%", name, best * 100);
  }
  double hi = 0;
  for (auto &l : m.lanes) for (auto &p : l.pts) hi = std::max(hi, m.laneHeight(l, p));
  printf("%s: %d drives over and under, roads up to %.1f m high, %.0f %% steep\n", name, n, hi, best * 100);
}
/** ← ↑ and → arrows: go only the way the arrow points. */
static void arrows(Map &m, const char *name) {
  int k = 0;
  for (auto &a : m.approaches) {
    if (!a.signal || !m.signals[a.ix].allArrows) continue;
    const Signal &s = m.signals[a.ix];
    for (int turn : {0, 1, 2})
      for (int ways : {3, 4, 13, 14}) { // 10 more: with eight seconds of waiting inside the junction
        const bool waits = ways > 10;
        ways %= 10;
        const PathEl *in = nullptr, *mid = nullptr;
        for (auto &l : m.lanes)
          if (l.lane && l.approach >= 0 && &m.approaches[(size_t)l.approach] == &a)
            for (int q : l.next) if (m.lanes[(size_t)q].turn == turn) in = &l, mid = &m.lanes[(size_t)q];
        if (!mid) continue;
        Drive d;
        Setup set;
        set.traffic = set.people = 0;
        d.init(m, set);
        d.police.allowed = false;
        Pose p = in->at(in->stopS - 14);
        d.car.pos = p.p(), d.car.yaw = p.yaw, d.car.vx = 5, d.car.height = m.groundHeight(p.p());
        double t = 0; // the arrow has just come on
        while (!(s.arrow(a.group, t, ways) && s.arrow(a.group, t + 4.5, ways) && !s.arrow(a.group, t - .3, ways)) && t < 2000) t += .25;
        d.steps = (long)(t * 120), d.time = t;
        int red = 0;
        d.onPenalty = [&](const Penalty &x) { red += x.code == "signal_disregard"; };
        Bot bot{d, {}};
        bot.top = 18;
        for (double q = in->stopS - 10; q < in->length; q += 2) bot.way.push_back(in->at(q).p());
        for (double q = 0; q < mid->length; q += 2) bot.way.push_back(mid->at(q).p());
        for (double q = 0; q < 30; q += 2) bot.way.push_back(m.lanes[(size_t)mid->next[0]].at(q).p());
        int stand = waits ? 120 * 8 : 0;
        for (int i = 0; i < 120 * (waits ? 26 : 14) && dist(d.car.pos, bot.way.back()) > 12; i++) { // not as far as the next signals
          if (stand && dot(d.front() - a.line, a.dir) > 1.5) stand--, d.car.vx = d.car.vy = 0, d.keys = {}, d.step();
          else bot.tick();
        }
        bool may = ways & (1 << turn);
        CHECK((red == 0) == may && red <= 1, "%s: %s turn %d with arrows %d%s: %d red-light penalties", name, a.id.c_str(), turn, ways, waits ? ", waiting inside" : "", red);
        k++;
      }
  }
  printf("%s: %d drives at junctions with arrow signals\n", name, k);
}
/** Trains: the crossings close in time, nobody is on the track, and everything flows again afterwards. */
static void trains(Map &m, const char *name) {
  Drive d;
  Setup s;
  s.traffic = 3, s.people = 3, s.seed = 11;
  d.init(m, s);
  auto &R = d.railway;
  CHECK(R.has, "%s: no railway", name);
  size_t real = 0;
  for (auto &c : R.crossings) real += c.real;
  CHECK(R.lines.size() >= 3 && R.tracks.size() >= 6, "%s: only %zu railways with %zu tracks", name, R.lines.size(), R.tracks.size());
  auto close = [&](Vec2 p, double d) { return std::any_of(R.crossings.begin(), R.crossings.end(), [&](auto &c) { return c.real && dist(c.c, p) < d; }); };
  for (auto &r : m.roads) // every road that meets a railway on the ground has its crossing
    for (auto &t : R.tracks) if (!t.side && !R.lines[(size_t)t.line].high)
      for (double s = 4; s < dist(r.fullStart, r.start) * 2 + r.length; s += 1)
        if (Vec2 p = r.fullStart + r.dir * s; dist(t.at(t.near(p)).p(), p) < 0.8) CHECK(close(p, 6), "%s: %s meets a railway without a crossing at %.0f %.0f", name, r.id.c_str(), p.x, p.z);
  for (auto &t : R.tracks) {
    const RailLine &line = R.lines[(size_t)t.line];
    // a closed loop: no gap, no kink, the two ends are the same point, and level all the way
    Pose a = t.at(0);
    double way = 0, turn = 0;
    for (double u = 1; u <= t.length + 1; u++) {
      Pose b = t.at(std::min(u, t.length));
      double step = dist(a.p(), b.p());
      CHECK(step < 1.01 && std::abs(wrap(b.yaw - a.yaw)) < 0.05, "%s: the track jumps at %.0f m", name, u);
      CHECK(line.high ? line.y - m.land(b.p()) > 3 : std::abs(m.land(b.p()) - line.y) < 0.01, "%s: the line is not level at %.0f %.0f", name, b.x, b.z);
      way += step, turn += wrap(b.yaw - a.yaw), a = b;
      if (!line.high) for (auto &o : m.obstacles.all) // nothing stands on the track, inside or outside the map
        if (dist(o.shape.c, b.p()) < o.shape.bound() + 2) {
          Contact k;
          CHECK(!collide({false, b.p(), 0.5, Railway::WIDTH / 2, b.yaw}, o.shape, k), "%s: %s stands on the track at %.1f %.1f", name, o.tag.c_str(), b.x, b.z);
        }
    }
    CHECK(dist(t.at(0).p(), t.at(t.length).p()) < 0.01 && std::abs(way - t.length) < 1 && std::abs(std::abs(turn) - 2 * PI) < 0.05, "%s: the track does not close (%.1f of %.1f m)", name, way, t.length);
  }
  for (auto &t : R.tracks) // viaducts: lorries and signals fit under them, and trains on the lines below as well
    if (const RailLine &l = R.lines[(size_t)t.line]; l.high)
      for (double u = 0; u < t.length; u += 1) {
        const Vec2 p = t.at(u).p();
        if (m.locate(p).kind != Place::Offroad) CHECK(l.y - 1.6 - m.groundHeight(p) > 4.7, "%s: a viaduct is only %.1f m above the road at %.0f %.0f", name, l.y - 1.6 - m.groundHeight(p), p.x, p.z);
      }
  for (auto &t : R.tracks) for (auto &o : R.tracks) if (o.line != t.line) // no railway meets or crosses another
    for (double u = 0; u < t.length; u += 10) CHECK(dist(o.at(o.near(t.at(u).p())).p(), t.at(u).p()) > 14, "%s: two railways are too close at %.0f %.0f", name, t.at(u).x, t.at(u).z);
  int hits = 0, shut = 0, stops = 0, waited = 0, passed = 0;
  const size_t count = R.trains.size();
  std::vector<bool> closed(R.crossings.size()), stood(count);
  std::vector<double> gone(count), open(R.crossings.size());
  double least = 99, most = 0;
  const int N = 120 * 240;
  for (int n = 0; n < N; n++) {
    d.step();
    for (size_t k = 0; k < count; k++) {
      auto &t = R.trains[k];
      gone[k] += t.s - t.prev;
      if (t.v < 0.1 && !stood[k]) stops++, stood[k] = true;
      if (t.v > 5) stood[k] = false;
    }
    for (size_t i = 0; i < R.crossings.size(); i++) {
      auto &c = R.crossings[i];
      if (!c.real) continue;
      shut += c.closed && !closed[i], closed[i] = c.closed, open[i] += !c.shut() * Drive::DT;
      for (auto &t : R.trains) {
        const Track &k = R.tracks[(size_t)t.track];
        if (k.line != c.line) continue;
        double L = k.length, nose = std::fmod(t.s - c.at[k.side] + c.walk + 2 * L, L);
        if (nose >= t.v * Drive::DT || t.v <= 0) continue;
        passed++, least = std::min(least, c.since);
        CHECK(c.arm[0] == 1 && c.arm[1] == 1, "%s: a train at an open crossing (%s)", name, c.road.c_str());
      }
    }
    if (n % 10) continue;
    Contact k;
    for (size_t x = 0; x < count; x++) for (size_t y = x + 1; y < count; y++) for (int i = 0; i < R.trains[x].cars; i++) for (int j = 0; j < R.trains[y].cars; j++)
      if (R.line(R.trains[x]).y == R.line(R.trains[y]).y && dist(R.carriage(R.trains[x], i).p(), R.carriage(R.trains[y], j).p()) < 21) CHECK(!collide(R.box(R.trains[x], i), R.box(R.trains[y], j), k), "%s: two trains touch", name);
    for (auto &a : d.traffic.agents) {
      const Train *t = nullptr;
      int i = 0;
      if (!close(a.pose.p(), 20)) continue;
      waited += a.v < 0.1;
      if (R.nearest(a.pose.p(), t, i) < 6 && collide(R.box(*t, i), {false, a.pose.p(), a.length / 2, a.width / 2, a.pose.yaw}, k)) { if (!hits++) printf("  %.0f s: %s on %s in front of the train at %.1f %.1f, train %.1f m/s\n", d.time, a.style.c_str(), m.lanes[(size_t)a.el].road.c_str(), a.pose.x, a.pose.z, t->v); }
    }
    for (auto &p : d.people.peds) {
      const Train *t = nullptr;
      int i = 0;
      if (close(p.pose.p(), 14) && R.nearest(p.pose.p(), t, i) < 0.2) { if (!hits++) printf("  %.0f s: a person in front of the train at %.1f %.1f, mode %d, %.1f m/s\n", d.time, p.pose.x, p.pose.z, (int)p.mode, len(p.vel)); }
    }
  }
  double slow = INF, free = 1;
  for (size_t k = 0; k < count; k++) slow = std::min(slow, gone[k] / (N * Drive::DT) / R.line(R.trains[k]).top), most = std::max(most, gone[k]);
  for (size_t i = 0; i < open.size(); i++) if (R.crossings[i].real) free = std::min(free, open[i] / (N * Drive::DT));
  printf("%s: %zu crossings, %zu trains, %d passed in 4 min, %d closings, bell %.0f s before, slowest train %.0f %% of its speed, busiest crossing open %.0f %% of the time, %d emergency stops, %d touched\n", name, real, count, passed, shut, least, slow * 100, free * 100, stops, hits);
  for (size_t i = 0; i < open.size(); i++) if (R.crossings[i].real && open[i] / (N * Drive::DT) < .3) printf("  %s at %.0f %.0f open %.0f %%\n", R.crossings[i].road.c_str(), R.crossings[i].c.x, R.crossings[i].c.z, 100 * open[i] / (N * Drive::DT));
  CHECK(hits == 0 && waited > 0 && passed >= 4 && count >= 2, "%s: touched %d, passed %d", name, hits, passed);
  CHECK(least > 14, "%s: bell only %.1f s", name, least);
  CHECK(slow > 0.6 && stops <= 4, "%s: the trains stand too often (%d stops, %.0f %%)", name, stops, slow * 100);
  CHECK(free > 0.25, "%s: a crossing is open only %.0f %% of the time", name, free * 100);
  // You: waiting costs nothing; driving in costs money; standing on the track stops the train; running in front of it ends the game
  bool caught = false;
  for (int k = 0; k < 6; k++) { // 3, 4, 5: in front of the train, each time a second later
    if (k > 3 && caught) break;
    Drive q;
    s.traffic = s.people = 0;
    q.init(m, s);
    auto &c = *std::find_if(q.railway.crossings.begin(), q.railway.crossings.end(), [](auto &x) { return x.real; });
    const Road *r = m.road(c.road);
    double lane = (r->lanes - 0.5) * r->laneWidth;
    auto put = [&](double back) { q.car.pos = c.c - c.dir * back + r->left * lane, q.car.yaw = yawOf(c.dir), q.car.vx = 0; };
    for (int i = 0; i < 120 * 200 && c.closed; i++) q.step(); // begin while it is open
    put(k == 2 ? 0 : 22);
    q.analogOn = true, q.analog.handbrake = true;
    int closedFine = 0, stopFine = 0, onTrack = 0;
    q.onPenalty = [&](const Penalty &p) { if (getenv("DBG")) printf("   %d %s\n", k, p.code.c_str()); closedFine += p.code == "railroad_closed" && p.fine == 12000 && p.cost == 12000, stopFine += p.code == "railroad_stop", onTrack += p.code == "junction_blocking"; };
    int n = 0;
    while (n++ < 120 * 300 && !(c.closed && c.since > (k > 2 ? 14.3 + k : 3))) q.step(), k == 2 ? void() : (q.car.vx = 0, void());
    if (k == 1 || k > 2) q.analog.handbrake = false, q.analog.throttle = 1;
    for (n = 0; n < 120 * (k == 2 ? 26 : 14) && !q.dead(); n++) {
      if (k > 2) q.car.vx = 7; // no way to stop any more
      if (k == 1 && dot(q.car.pos - c.c, c.dir) > 9) break; // the next crossing is not far
      q.step();
    }
    if (k == 0) CHECK(closedFine == 0 && !q.dead() && q.penalties.empty(), "%s: fined while waiting at the barrier: %s", name, q.penalties.empty() ? "" : q.penalties[0].code.c_str());
    if (k == 1) CHECK(closedFine == 1 && stopFine == 0, "%s: drove into a closing crossing: %d fines", name, closedFine);
    if (k == 2) {
      double v = INF;
      for (auto &t : q.railway.trains) v = std::min(v, t.v);
      CHECK(!q.dead() && v < 1 && onTrack == 1, "%s: the train did not stop for you (%.1f m/s, told %d)", name, v, onTrack);
    }
    if (k > 2) caught |= q.dead() && q.ended();
  }
  CHECK(caught, "%s: drove in front of the train and nothing happened", name);
}
/** Only crashes that nobody survives kill: a train, a very fast crash, a car at speed when you are on foot. Others damage the vehicle. */
static void deaths(Map &m, const char *name) {
  for (const char *v : {"sedan-fr", "motorcycle", "bicycle"})
    for (double kmh : {25., 40., 60., 90.}) {
      Drive d;
      Setup s;
      s.traffic = s.people = 0, s.vehicle = v;
      d.init(m, s);
      const double was = d.damage;
      d.hit("test", kmh / 3.6, "vehicle");
      const bool die = kmh > (d.par.kind == Kind::Car ? 70 : 45);
      CHECK(d.dead() == die && d.ended() == die && d.damage > was, "%s: %s at %.0f km/h: dead %d, damage %.0f", name, v, kmh, d.dead(), d.damage);
    }
  for (double kmh : {15., 50.}) { // on foot, a car comes from behind and does not brake
    Drive d;
    Setup s;
    s.traffic = 1, s.people = 0;
    d.init(m, s);
    Say why;
    if (!d.getOut(why) || d.traffic.agents.empty()) continue;
    for (int n = 0; n < 240 && !d.dead(); n++) {
      Agent &a = d.traffic.agents[0];
      const Vec2 back = fwd(d.walker.yaw);
      if (!n) a.pose = {d.walker.pos.x - back.x * (a.length / 2 + 1), d.walker.pos.z - back.z * (a.length / 2 + 1), d.walker.yaw};
      a.y = d.walker.y, a.v = kmh / 3.6;
      a.pose.x += back.x * a.v / 120, a.pose.z += back.z * a.v / 120;
      d.walk(Drive::DT);
    }
    CHECK(d.dead() == (kmh > 30), "%s: on foot, hit at %.0f km/h: dead %d", name, kmh, d.dead());
  }
}
/** New rules on public roads: where nobody may park. */
static void parking(Map &m, const char *name) {
  Drive d;
  Setup s;
  s.traffic = s.people = 0;
  d.init(m, s);
  const Crosswalk &c = m.crosswalks[m.crosswalks.size() / 2];
  std::string got;
  int fine = 0;
  d.onPenalty = [&](const Penalty &p) { got = p.code, fine = p.fine; };
  d.car.pos = c.c + leftOf(c.dir) * (c.halfSpan / 2) - c.dir * 6, d.car.yaw = yawOf(c.dir);
  for (int i = 0; i < 60; i++) d.step();
  Say why;
  if (!d.getOut(why)) { printf("%s: no getting out there: %s\n", name, why.en.c_str()); return; }
  d.walker.pos = d.car.pos - c.dir * 14;
  for (int i = 0; i < 10; i++) d.step();
  CHECK(got == "parking_left" && fine == 18000, "%s: left the car at a crosswalk: '%s' %d", name, got.c_str(), fine);
}
static std::string slurp(const std::string &f) {
  std::ifstream i(f, std::ios::binary);
  std::stringstream b;
  b << i.rdbuf();
  return b.str();
}

/** Pretend steering wheels, for the layouts, the paddles and the set-up steps. */
/** 運転免許試験: every way can be driven, a careful driver passes, and a careless one does not. */
struct Candidate {
  Drive &d;
  std::set<std::string> stood;
  std::string left, passed;
  double shiftT = 0, offT = 0;
  bool careless = false;
  void why() {
    double q = -9;
    Aspect as{};
    auto *a = d.upcoming(q, as);
    printf("    yaw %.2f v %.2f %s line %.2f signal %d aspect %d group %d, next turn %d in %.0f, %zu lanes, lead %.1f\n", d.car.yaw, d.car.speed(), a ? a->id.c_str() : "-", q, a && a->signal, (int)as, a ? a->group : -1, d.way.next.way, d.way.next.away, d.way.path.size(), d.leadGap);
  }
  void step() {
    Input in;
    in.gear = 'D';
    const Step *s = d.course.cur();
    const Vec2 p = d.car.pos, f = fwd(d.car.yaw);
    double want = d.loc.limit > 20 ? d.loc.limit - 5. : d.loc.limit > 0 ? d.loc.limit - 3. : 25, v = d.car.speed(), room = INF;
    auto &L = d.map->lanes;
    auto &path = d.way.path;
    size_t at = 0;
    double best = 5, s0 = 0;
    for (size_t i = 0; i < path.size() && i < 4; i++)
      if (auto [q, x] = L[(size_t)path[i]].project(p); x < best - .2 && std::cos(L[(size_t)path[i]].at(q).yaw - d.car.yaw) > .2) best = x, at = i, s0 = q;
    const auto &n = d.way.next;
    int side = 0;
    d.headYaw = 0;
    const bool shift = at + 1 < path.size() && L[(size_t)path[at]].lane && L[(size_t)path[at + 1]].lane;
    if (shift) side = n.side, shiftT += Drive::DT; else shiftT = 0;
    if (shift && shiftT > 3.2) s0 = L[(size_t)path[at + 1]].project(p).first, at++;
    if (!side && n.way && n.away < 38) side = n.way;
    double go = n.way == 1 && n.away < 26 ? 3.4 : 4.5 + v * .55;
    Pose aim{};
    for (size_t i = at; i < path.size(); i++) {
      const auto &e = L[(size_t)path[i]];
      const bool change = i + 1 < path.size() && e.lane && L[(size_t)path[i + 1]].lane;
      aim = e.at(std::min(e.length, s0 + go));
      if (s0 + go <= e.length || change) break;
      go -= e.length - s0, s0 = 0;
    }
    if (n.way && n.away < 26) want = std::min(want, n.way == 1 ? 11. : 17.);
    if (d.loc.kind == Place::Intersection || d.loc.bend) want = std::min(want, 14.);
    Vec2 to = aim.p();
    if (s && (s->kind == "pull_over" || s->kind == "finish")) {
      const Vec2 g = fwd(s->yaw);
      const double ahead = dot(s->target - p, g);
      if (std::cos(d.car.yaw - s->yaw) > .7 && ahead < 45 && ahead > -4 && std::abs(dot(s->target - p, leftOf(g))) < 7) {
        side = 1, room = std::min(room, ahead);
        const double off = clampd((40 - ahead) / 25, 0, 1) * (s->edge - d.par.width / 2 - .3);
        to = s->target - g * (ahead - 5 - v * .5) + leftOf(g) * off;
        in.handbrake = ahead < 2.5 && v < .1;
      }
    }
    if (s && s->kind == "move_off") {
      side = 2, offT += Drive::DT;
      if (offT < 3.4) want = 0;
      if (offT > 1 && offT < 2) d.headYaw = -1;
    } else offT = 0;
    if (side && !d.headYaw && std::fmod(d.time, 1.) < .35) d.headYaw = side == 1 ? 1 : -1;
    if (d.indicator != side) d.setIndicator(side);
    double dd;
    Aspect as;
    if (auto *a = d.upcoming(dd, as); a && !careless && dot(f, a->dir) > .9) {
      if (!passed.empty() && passed != a->id) stood.erase(passed);
      passed = a->id;
      const Signal *sig = a->signal ? &d.map->signals.at(a->ix) : nullptr;
      const bool lit = sig && sig->arrow(a->group, d.time, 1 << (n.ix == a->ix ? n.way : 0)); // some junctions work with arrows alone
      if (a->signal ? !lit && as != Aspect::Green && (as == Aspect::Red || dd > v * v / 5) : !stood.count(a->id)) room = std::min(room, dd - .7);
      if (!a->signal && dd < 1.6 && v < .05) stood.insert(a->id);
    }
    for (auto &c : d.railway.crossings) {
      const double x = std::abs(dot(d.front() - c.c, c.dir)), y = std::abs(dot(d.front() - c.c, leftOf(c.dir))), before = dot(c.c - p, f);
      if (before < 0 || y > 6 || std::abs(dot(f, c.dir)) < .7) continue;
      const std::string key = "rail" + std::to_string(&c - d.railway.crossings.data());
      const double gap = x - d.map->j["map"]["railCrossings"][(size_t)(&c - d.railway.crossings.data())]["width"].num() / 2 - 3.7;
      if (gap > -.8 && (!stood.count(key) || c.shut())) room = std::min(room, gap);
      // Never onto the rails before there is room behind them
      double beyond;
      Aspect then{};
      if (auto *a = d.upcoming(beyond, then); gap > -.8 && a && a->signal && beyond < gap + 15 && then != Aspect::Green && !d.map->signals.at(a->ix).arrow(a->group, d.time, 1 << (n.ix == a->ix ? n.way : 0))) room = std::min(room, gap);
      if (gap < 1.4 && v < .05) stood.insert(key);
      if (gap < -.8) left = key;
    }
    if (!left.empty() && d.railway.at(p, 9) == nullptr) stood.erase(left), left.clear();
    double target = want / 3.6;
    if (room < INF) target = std::min(target, room < .4 ? 0 : std::sqrt(2 * 1.3 * (room - .3)));
    const double e = target - d.car.vx, y = wrap(yawOf(to - p) - d.car.yaw);
    in.steer = clampd(std::atan(2 * (d.par.cgToFront + d.par.cgToRear) * std::sin(y) / std::max(2.0, dist(to, p))) / steerLimit(d.par, v), -1, 1);
    in.throttle = target > .05 ? clampd(e * .5, 0, .5) : 0, in.brake = target <= .05 ? .5 : clampd(-e * .45, 0, .6);
    d.analogOn = true, d.analog = in;
    d.step();
  }
};
static void exams(Map &m, const char *name) {
  Rng r{77};
  CHECK(theory().size() >= 100, "only %zu theory questions", theory().size());
  int n = 0, passed = 0;
  for (auto l : loadLessons(m)) { // nobody gets out or buys anything in a lesson, a challenge or an exam
    if ((l.map.empty() ? "jp-school-01" : l.map) != m.j["map"]["id"].str() || (l.tour && !planTour(m, l, r, 1.7))) continue;
    Setup s;
    s.lesson = &l, s.traffic = s.people = 0;
    Drive d;
    d.init(m, s);
    Say why;
    CHECK(!d.getOut(why) && !why.en.empty(), "%s: you can get out", l.id.c_str());
    if (m.services.empty()) continue;
    d.walking = true, d.walker.pos = m.services[0].p;
    CHECK(!d.service(), "%s: you can buy something", l.id.c_str());
  }
  for (auto &l0 : loadLessons(m)) {
    if (!l0.tour || (l0.map.empty() ? "jp-school-01" : l0.map) != m.j["map"]["id"].str()) continue;
    n++;
    std::set<std::string> ways;
    for (int k = 0; k < 6; k++) {
      Lesson l = l0;
      const bool ok = planTour(m, l, r, 1.7);
      CHECK(ok, "%s: no way found", l.id.c_str());
      if (!ok) break;
      CHECK(m.locate(l.start).kind == Place::Road, "%s: starts off the road", l.id.c_str());
      CHECK(l.exam ? l.metres > 900 && l.metres < 2700 : l.metres > 150 && l.metres < 5000, "%s: %.0f m long", l.id.c_str(), l.metres);
      ways.insert(std::to_string((int)l.start.x) + "/" + std::to_string((int)l.metres));
      if (k > (l.exam ? 1 : 0)) continue;
      Setup s;
      l.traffic = l.people = 0, s.lesson = &l, s.seed = 5 + (uint32_t)k;
      Drive d;
      d.init(m, s);
      if (d.hasRoutine) d.routine.autoComplete();
      if (d.dark()) d.setLights(1);
      Candidate c{d};
      d.watch = [&](const Event &e) { if (e.type == "kerb" && !d.loc.bend) printf("  kerb at %.1f %.1f yaw %.2f, turn %d\n", d.car.pos.x, d.car.pos.z, d.car.yaw, d.way.next.way); };
      int doubts = 0, lane = -1, step = -1; // the guide may not go back to a way it has just given up
      std::vector<std::string> said;
      while (!d.course.status && d.time < 1000 && !d.ended()) {
        c.step();
        if (d.steps % 24 || d.way.path.empty() || d.loc.kind != Place::Road) continue;
        if (lane != d.way.path[0] || step != d.course.step) lane = d.way.path[0], step = d.course.step, said.clear();
        const std::string now = d.way.next.ix + "/" + std::to_string(d.way.next.way);
        if (said.empty() || said.back() != now) doubts += std::find(said.begin(), said.end(), now) != said.end(), said.push_back(now);
      }
      CHECK(!doubts, "%s: the guide changed its mind %d times", l.id.c_str(), doubts);
      if (!l.exam) printf("  %s: %.0f m, %.0f s, target %.0f s\n", l.id.c_str(), l.metres, d.time, l.par);
      if (d.course.status != 1) printf("  %s %d: stuck at step %d, %.0f s, at %.0f %.0f, %s\n", l.id.c_str(), k, d.course.step, d.time, d.car.pos.x, d.car.pos.z, d.course.failReason.en.c_str()), c.why();
      for (auto &x : d.course.deductions) printf("  %s %d: %.0f s -%d %s\n", l.id.c_str(), k, x.t, x.points, x.why.en.c_str());
      CHECK(d.course.status == 1, "%s: a careful driver does not pass (%d points)", l.id.c_str(), d.course.score);
      passed += d.course.status == 1;
      if (l.exam && !k) {
        Drive b;
        b.init(m, s), b.routine.autoComplete();
        if (b.dark()) b.setLights(1);
        Candidate x{b};
        x.careless = true;
        while (!b.course.status && b.time < 300 && !b.ended()) x.step();
        CHECK(b.course.status != 1, "%s: passed without stopping anywhere", l.id.c_str());
        // The papers: other questions each time, and a file at the end
        std::vector<int> asked;
        for (int i = 0; i < 3; i++) {
          Paper q = Paper::draw(r, asked);
          CHECK((int)q.which.size() == Paper::COUNT && !q.passed(), "paper of %zu", q.which.size());
          for (int w : q.which) { CHECK(std::find(asked.begin(), asked.end(), w) == asked.end(), "question %d again", w); asked.push_back(w); }
          for (size_t w = 0; w < q.which.size(); w++) q.pick[w] = (int)(std::find(q.order[w].begin(), q.order[w].end(), 0) - q.order[w].begin());
          CHECK(q.passed() && q.score() == Paper::COUNT, "all right, but not passed");
          for (int w = 0; w < 2; w++) q.pick[(size_t)w] = (q.pick[(size_t)w] + 1) % 4;
          CHECK(q.passed(), "18 of 20 is a pass");
          q.pick[2] = (q.pick[2] + 1) % 4;
          CHECK(!q.passed(), "17 of 20 is not");
          if (i) q.pick[2] = (q.pick[2] + 3) % 4; // right again: this one passes
          if (i < 2) for (bool ja : {false, true}) {
            ExamSheet e;
            e.name = "山田 Tarō", e.date = "2026-12-30", e.number = std::string("test-") + name + (i ? "-pass" : "") + (ja ? "-ja" : "-en"), e.map = {"街", "Town"}, e.vehicle = {"車", "Car"}, e.licence = {"普通免許", "Ordinary car"}, e.course = i ? &d.course : &b.course, e.paper = &q;
            const auto file = examPdf(e, "build/t/exam", ja);
            CHECK(!file.empty() && std::filesystem::file_size(file) > 2000, "no PDF");
          }
        }
      }
    }
    CHECK(ways.size() > (l0.exam ? 3u : 0u), "%s: the same way each time", l0.id.c_str());
  }
  printf("%s: %d drives between places, %d driven to the end\n", name, n, passed);
  for (auto &q : theory()) {
    std::set<std::string> a;
    for (auto &x : q.a) { a.insert(x.en); CHECK(!x.en.empty() && !x.ja.empty(), "empty answer: %s", q.q.en.c_str()); }
    if (*q.sign) CHECK(std::any_of(m.j["signNames"].a.begin(), m.j["signNames"].a.end(), [&](auto &x) { return x.str() == q.sign; }), "no picture of the sign %s", q.sign);
    CHECK(a.size() == 4, "the same answer twice: %s", q.q.en.c_str());
  }
}
/** 歩道橋: people walk over it, and so can you. */
static void bridges(Map &m, const char *name) {
  CHECK(!m.bridges.empty(), "%s: no footbridge", name);
  int parks = 0, wrong = 0; // lawns grow in the parks, and in a town nowhere else
  for (double x = m.min.x + 1; x < m.max.x; x += 3)
    for (double z = m.min.z + 1; z < m.max.z; z += 3)
      if (m.lawn(x, z)) {
        bool park = false;
        for (auto &a : m.areas) park |= a.kind == "park_grass" && x > a.x0 && x < a.x1 && z > a.z0 && z < a.z1;
        parks += park, wrong += !park && !m.green;
      }
  CHECK(parks > 50 && !wrong, "%s: grass at %d places in parks and %d on paving", name, parks, wrong);
  Setup s;
  s.traffic = 0, s.people = 3;
  Drive d;
  d.init(m, s);
  int links = 0, over = 0;
  for (auto &l : d.people.links) links += !l.over.empty();
  CHECK(links == (int)m.bridges.size(), "%s: %d of %zu footbridges joined to the pavements", name, links, m.bridges.size());
  double high = 0;
  // Some of them are sent up at once
  for (size_t i = 0, k = 0; i < d.people.links.size(); i++)
    if (!d.people.links[i].over.empty()) for (int e = 0; e < 2 && k < d.people.peds.size(); e++, k++) d.people.peds[k].mode = PedMode::Cross, d.people.peds[k].link = (int)i, d.people.peds[k].from = e, d.people.peds[k].t = 0;
  std::set<int> up;
  for (int i = 0; i < 120 * 100; i++) {
    d.step();
    for (auto &p : d.people.peds) if (p.up > 5) up.insert(p.id), high = std::max(high, p.up); else if (p.up == 0 && up.erase(p.id)) over++;
  }
  CHECK(over >= links && high > 5.4, "%s: %d people came over the footbridges (%.1f m high)", name, over, high);
  for (auto &b : m.bridges) for (int side : {1, -1}) {
    d.walking = true, d.people.peds.clear();
    Walker &w = d.walker;
    w = {}, w.pos = b.world({side * b.sx, Footbridge::FOOT - 1.5}), w.yaw = b.yaw, w.y = m.groundHeight(w.pos);
    const std::vector<Vec2> way{{side * b.sx, 0.2}, {-side * b.sx, 0.4}, {-side * b.sx, Footbridge::FOOT - 1.5}};
    size_t at = 0;
    double top = 0;
    for (int i = 0; i < 120 * 90 && at < way.size(); i++) {
      const Vec2 to = b.world(way[at]);
      if (dist(to, w.pos) < .5) { at++; continue; }
      d.keys = {}, d.keys.up = true, w.yaw = yawOf(to - w.pos);
      d.step(), top = std::max(top, w.y - m.land(w.pos));
    }
    CHECK(at == way.size() && std::abs(top - Footbridge::TOP) < .01 && w.bridge < 0, "%s: you get only to point %zu, %.1f m high, at %.1f %.1f", name, at, top, w.pos.x, w.pos.z);
    // The railings hold
    w.pos = b.world({0, .4}), w.bridge = (int)(&b - m.bridges.data()), w.yaw = b.yaw, w.y = m.land(w.pos) + Footbridge::TOP;
    for (int i = 0; i < 360; i++) d.keys = {}, d.keys.up = d.keys.hand = true, d.step();
    CHECK(w.y - m.land(w.pos) > 5, "%s: fell off the footbridge", name);
  }
  printf("%s: %zu footbridges, %d people crossed\n", name, m.bridges.size(), over);
}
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
    CHECK(d->fines == pen * 5000 && d->collisions == 0, "money lost on foot: %d for %d", d->fines, pen);
  }
  { // a job, from the offer to the money
    auto d = fresh(0);
    d->jobs = true;
    int money = 0;
    d->onPay = [&](int y, const Say &, bool) { money += y; };
    for (int i = 0; i < 120 * 30 && d->job.stage == Job::None; i++) d->step();
    CHECK(d->job.stage == Job::Offer && d->job.pay > 5000, "a job is offered");
    CHECK(d->jobKey(), "take it");
    for (int leg = 0; leg < 2; leg++) {
      d->car.pos = d->job.target(), d->car.vx = 0;
      for (int i = 0; i < 160; i++) d->step();
    }
    CHECK(money > 8000 && d->job.stage == Job::None && d->jobsDone == 1, "paid %d yen", money);
  }
}
/** The driving school, its course and all lessons there. */
static void school(Map &m) {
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
  law(m, "school", true);
  scrambles(m, "school");
  // Lessons
  auto L = loadLessons(m);
  int stages = 0;
  Rng r(3);
  for (auto &l : L) {
    if (!l.map.empty()) continue; // on public roads: below
    if (l.tour) CHECK(planTour(m, l, r, 1.7), "%s: no way", l.id.c_str());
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
    while (m.signals["X"].aspect(a->group, d.time) != Aspect::Red || m.signals["X"].arrow(a->group, d.time, 7) || m.signals["X"].arrow(a->group, d.time + 3, 7)) d.step();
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
  // Before any other drive: belt or helmet, key, engine and gear, for every vehicle; it stands still until then
  for (int v = 0; v < (int)m.j["vehicles"].size(); v++)
    for (int gears = 0; gears < 3; gears++) { // automatic, manual, manual with a clutch of your own
      Drive d;
      Setup s;
      s.vehicle = m.j["vehicles"][(size_t)v]["id"].str(), s.traffic = s.people = 0, s.prepare = true, s.manual = gears > 0, s.clutch = gears == 2;
      d.init(m, s);
      const char *id = s.vehicle.c_str();
      const bool cycle = d.par.kind == Kind::Bicycle;
      CHECK(d.hasRoutine && d.routine.quick && !d.routine.complete(), "%s begins with the start-up steps", id);
      auto run = [&](double sec) { for (int i = 0; i < sec * 120; i++) d.step(); };
      d.keys.up = true, run(1.5);
      CHECK(d.car.speed() < 0.02 && (cycle || !d.engineOn()), "%s stands still before the engine runs (%.2f m/s)", id, d.car.speed());
      d.keys = {};
      d.routine.action('i', 1);
      CHECK(!d.routine.key && !d.routine.engine, "%s: no key before belt or helmet", id);
      d.routine.action('b', 0);
      if (!cycle) {
        d.routine.action('i', 0), d.routine.action('i', 0);
        CHECK(d.powered() && !d.engineOn(), "%s: the engine needs the brake", id);
        d.keys.down = true, run(0.5);
        d.routine.action('i', d.last.brake);
        CHECK(d.engineOn(), "%s: the engine runs", id);
      }
      d.routine.action('s', d.last.brake), run(0.2);
      if (!d.routine.complete()) d.routine.action('r', 0);
      run(1);
      CHECK(d.routine.complete() && d.car.gear != 'R' && d.car.speed() < 0.05, "%s: ready, and not in reverse (step %d, gear %c)", id, d.routine.index, d.car.gear);
      d.keys = {}, run(0.2);
      if (d.ownClutch()) {
        d.shift(1);
        CHECK(d.car.mt == 0, "%s: no gear without the clutch", id);
        d.keys.clutch = true, run(0.4), d.shift(1);
        CHECK(d.car.mt == 1, "%s: first gear with the clutch", id);
        d.keys.clutch = false, run(1.5);
        CHECK(d.cut && !d.engineOn(), "%s: without gas it stalls", id);
        d.keys.up = true, run(0.5), d.keys.up = false;
        CHECK(d.car.speed() < 0.05, "%s: nothing moves with the engine off", id);
        CHECK(!d.ignition(), "%s: no start in gear without the clutch", id);
        d.keys.clutch = true, run(0.4);
        CHECK(d.ignition() && d.engineOn(), "%s: it starts again with the clutch", id);
        d.keys.up = true, run(0.4), d.keys.clutch = false;
      } else d.keys.up = true;
      run(3);
      CHECK(d.car.vx > 2 && (cycle || d.engineOn()), "%s pulls away (%.1f m/s)", id, d.car.vx);
      if (!cycle && gears == 0) {
        CHECK(!d.ignition() && !d.cut, "%s: the engine is not turned off while moving", id);
        d.keys = {}, d.keys.down = true;
        for (int i = 0; i < 1800 && d.car.speed() > 0.05; i++) d.step();
        d.keys = {};
        d.ignition();
        CHECK(d.cut && !d.engineOn(), "%s: turned off standing still", id);
        d.keys.down = true, run(0.3);
        CHECK(d.ignition() && d.engineOn(), "%s: and on again", id);
      }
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
}
int main(int argc, char **argv) {
  setvbuf(stdout, nullptr, _IOLBF, 0); // what was printed is kept, whatever happens
  if (argc > 1 && !strcmp(argv[1], "--lines")) { // for tools/record-voice.py
    for (auto &s : coachLines()) printf("%s\t%s\n", s.ja.c_str(), s.en.c_str());
    return 0;
  }
  const bool quick = argc > 2 && !strcmp(argv[2], "exam"); // only the exams and footbridges
  const char *only = argc > 1 ? argv[1] : ""; // one map alone, so that all five can be checked side by side
  Map m;
  m.load(slurp("assets/data/map.json"));
  auto L = loadLessons(m);
  Rng r(3);
  if (quick && !strcmp(only, "school")) exams(m, "school"), bridges(m, "school");
  else if (!*only || !strcmp(only, "school")) exams(m, "school"), bridges(m, "school"), wheels(), school(m), heights(m, "school"), arrows(m, "school"), trains(m, "school"), bars(m, "school"), buttons(m, "school"), services(m, "school"), skies(m), research(m, "school");
  // The public roads
  for (const char *name : {"town", "country", "city", "old"}) {
    if (*only && strcmp(only, name)) continue;
    m.load(slurp(std::string("assets/data/map_") + name + ".json"));
    if (quick) { exams(m, name), bridges(m, name); continue; }
    printf("%s: %zu roads, %zu lanes, %zu obstacles, %zu signals\n", name, m.roads.size(), m.lanes.size(), m.obstacles.all.size(), m.signals.size());
    CHECK(m.locateAny(m.spawn).kind == Place::Road, "%s: starts on a road", name);
    CHECK(m.j["vehicles"].size() == 20 && m.j["rules"].size() > 10 && m.j["signNames"].size() > 20, "%s: vehicles and rules carried over", name);
    for (auto &kv : m.signals)
      if (!kv.second.push)
        for (double t = 0; t < 200; t += 0.5) CHECK(!(kv.second.aspect(0, t) != Aspect::Red && kv.second.aspect(1, t) != Aspect::Red), "%s: %s conflicting greens", name, kv.first.c_str());
    int blocked = 0, astray = 0; // nothing stands in any lane
    for (auto &l : m.lanes)
      for (double q = 0; q <= l.length; q += 1) {
        Pose a = l.at(q);
        double y = m.laneHeight(l, a.p());
        auto k = m.locate(a.p(), y).kind;
        astray += k != Place::Road && k != Place::Intersection;
        Contact c;
        m.obstacles.query(a.p(), 3, [&](const Obstacle &o) { if (o.at(y) && collide({false, a.p(), 2.3, 0.9, a.yaw}, o.shape, c)) { if (!blocked) printf("  %s in the way at %.1f %.1f\n", o.tag.c_str(), a.x, a.z); blocked++; } });
      }
    CHECK(!blocked && !astray, "%s: %d places blocked, %d off the road", name, blocked, astray);
    busy(m, name);
    law(m, name, false);
    scrambles(m, name), heights(m, name), arrows(m, name), trains(m, name), exams(m, name), bridges(m, name), parking(m, name), deaths(m, name), bars(m, name), buttons(m, name), services(m, name), research(m, name);
    brakes(m);
    int n = 0;
    for (auto &l : L) {
      if (l.map != m.j["map"]["id"].str()) continue;
      n++;
      if (l.tour) CHECK(planTour(m, l, r, 1.7), "%s: no way", l.id.c_str());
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
