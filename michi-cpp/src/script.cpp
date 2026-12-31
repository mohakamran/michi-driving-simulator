#include "script.h"
#include "game.h"
#include "platform.h"
#include "update.h"
#include <thread>
#include <cstdlib>
#include <sstream>

/** key words of a test script */
static Key word(const std::string &s) {
  static const std::unordered_map<std::string, Key> M = {{"up", Key::Up}, {"down", Key::Down}, {"left", Key::Left}, {"right", Key::Right}, {"hand", Key::Hand}, {"lookl", Key::LookL}, {"lookr", Key::LookR}, {"lookb", Key::LookB}, {"horn", Key::Horn}, {"shift", Key::Shift}, {"q", Key::IndL}, {"e", Key::IndR}, {"lights", Key::Lights}, {"high", Key::High}, {"c", Key::Camera}, {"m", Key::Map}, {"r", Key::Reset}, {"f", Key::Leave}, {"i", Key::Ignition}, {"esc", Key::Pause}, {"enter", Key::Enter}, {"t", Key::Time}, {"y", Key::Weather}, {"h", Key::Help}, {"rev", Key::Reverse}, {"o", Key::BackCam}, {"j", Key::Job}, {"next", Key::Next}, {"prev", Key::Prev}};
  auto i = M.find(s);
  if (i == M.end()) fprintf(stderr, "unknown key %s\n", s.c_str()), exit(2);
  return i->second;
}
int play(Game &game, const std::string &script, const std::string &assets, uint32_t w, uint32_t h, float scale) {
  G.init(nullptr, w, h, assets);
  G.uiInit();
  game.init(assets);
  float dt = 1 / 60.f;
  auto run = [&](double sec) {
    for (double t = 0; t < sec; t += dt) {
      game.frame(dt, w / scale, h / scale, scale);
      G.engine->flushAndWait();
    }
  };
  while (game.loading()) run(dt);
  game.set.prepare = 0; // scripts drive at once; "set prepare 1" for the steps before you drive
  std::stringstream s(script);
  std::string c;
  while (std::getline(s, c, ';')) {
    std::stringstream q(c);
    std::string a, b, v;
    q >> a >> b >> v;
    if (a == "update") { // as if you had pressed "Check for updates"; until there is something to press
      game.openUpdate();
      int was = -1;
      if (b != "go") do { // update go: do not wait
        run(dt), std::this_thread::sleep_for(std::chrono::milliseconds(20));
        if (int now = updater.state; now != was) printf("update %d %s\n", was = now, updater.error.en.c_str()), fflush(stdout);
      } while (updater.busy());
      run(.3);
    } else if (a == "restart") printf("restart %d\n", updater.install(ui::ja)), fflush(stdout);
    else if (a == "wait") run(atof(b.c_str()));
    else if (a == "tap") game.key(word(b), true), run(dt), game.key(word(b), false), run(dt);
    else if (a == "hold") game.key(word(b), true);
    else if (a == "free") game.key(word(b), false);
    else if (a == "mouse") ImGui::GetIO().AddMousePosEvent((float)atof(b.c_str()), (float)atof(v.c_str())), run(.3);
    else if (a == "click") ImGui::GetIO().AddMouseButtonEvent(0, true), run(dt), ImGui::GetIO().AddMouseButtonEvent(0, false), run(dt);
    else if (a == "shot") game.shot = b, run(dt);
    else if (a == "cam") game.setCamera(atoi(b.c_str())), run(.6);
    else if (a == "lesson") game.startDrive(atoi(b.c_str()));
    else if (a == "fuel") game.setFuel(atof(b.c_str()) / 100); // per cent
    else if (a == "type") game.type(b);
    else if (a == "page") game.openPage(atoi(b.c_str()), atoi(v.c_str()));
    else if (a == "set") {
      auto &S = game.set;
      int x = atoi(v.c_str());
      if (b == "vehicle") S.vehicle = x, S.colour = 0;
      else if (b == "colour") S.colour = x;
      else if (b == "lhd") S.lhd = x;
      else if (b == "prepare") S.prepare = x;
      else if (b == "clutch") S.clutch = x;
      else if (b == "headtrack") S.headTrack = x;
      else if (b == "telemetry") S.telemetry = x;
      else if (b == "time") S.time = x;
      else if (b == "weather") S.weather = x;
      else if (b == "change") S.change = x;
      else if (b == "traffic") S.traffic = x;
      else if (b == "people") S.people = x;
      else if (b == "quality") S.quality = x, G.setQuality(x);
      else if (b == "ja") S.ja = ui::ja = x;
      else if (b == "manual") S.manual = x;
      else if (b == "place") S.place = x;
      else if (b == "money") S.money = x;
      else if (b == "bare") game.bare = x;
      else if (b == "research") S.research = x;
      else if (b == "rate") S.rate = x;
      else if (b == "same") S.same = x;
    } else if (a == "eye") { // look from x y z towards x y z; alone: your own view again
      std::string r[4];
      for (auto &x : r) q >> x;
      game.watch = !b.empty();
      if (game.watch) game.watchFrom = {atof(b.c_str()), atof(v.c_str()), atof(r[0].c_str())}, game.watchAt = {atof(r[1].c_str()), atof(r[2].c_str()), atof(r[3].c_str())};
    } else if (a == "at") { // put the car: x z yaw, and "up" for the upper of two roads
      std::string yw, up;
      q >> yw >> up;
      auto &car = game.drive()->car;
      car.pos = {atof(b.c_str()), atof(v.c_str())}, car.yaw = atof(yw.c_str()), car.vx = car.vy = 0;
      auto &D = *game.drive();
      car.height = D.map->groundHeight(car.pos, up == "up" ? sim::Map::ABOVE : sim::Map::BELOW), car.heightVel = 0;
      D.prev = {car.pos.x, car.pos.z, car.yaw}, D.prevHeight = car.height;
      game.setCamera(game.set.camera);
    } else if (a == "foot") { // stand here on foot: x z yaw
      std::string yw;
      q >> yw;
      auto &d = *game.drive();
      d.walking = true, d.walker.pos = {atof(b.c_str()), atof(v.c_str())}, d.walker.yaw = atof(yw.c_str()), d.walker.y = d.map->groundHeight(d.walker.pos);
    } else if (a == "meet") { // on foot, face to face with somebody, this far apart
      auto &d = *game.drive();
      for (auto &p : d.people.peds)
        if (p.mode == sim::PedMode::Walk && p.kind == sim::PedKind::Adult && !p.distracted) {
          d.walking = true, d.walker.pos = p.pose.p() + sim::fwd(p.pose.yaw) * atof(b.c_str()), d.walker.yaw = p.pose.yaw + sim::PI, d.walker.y = p.y;
          break;
        }
    } else if (a == "works") { // drive up to the first roadworks
      auto &d = *game.drive();
      auto &c = d.cones[0], &e = d.cones[1];
      double y = sim::yawOf(e.pos - c.pos);
      d.car.pos = c.pos - sim::fwd(y) * atof(b.c_str()) + sim::leftOfYaw(y) * -1.3, d.car.yaw = y, d.car.vx = d.car.vy = 0, d.car.height = d.prevHeight = d.map->groundHeight(d.car.pos), d.prev = {d.car.pos.x, d.car.pos.z, y};
      game.setCamera(game.set.camera);
    } else if (a == "rig") { // a pretend wheel: rig new 046d:c24f · rig axis 0 -0.5 · rig button 4 1
      static std::vector<sim::RawPad> rigs;
      std::string x;
      if (b == "new") rigs.push_back({v, "Test wheel"});
      else q >> x;
      if (b == "axis") rigs.back().axis[atoi(v.c_str())] = (float)atof(x.c_str()), rigs.back().has[atoi(v.c_str())] = true;
      if (b == "button") rigs.back().button[atoi(v.c_str())] = atoi(x.c_str());
      game.hardware(rigs, dt), run(dt);
    } else if (a == "signal") { // wait until the crossing beside you shows 0 red, 1 flashing, 2 green
      for (int i = 0; i < 60 * 90 && game.drive()->walkSignal != atoi(b.c_str()); i++) game.drive()->step(), game.drive()->step();
    } else if (a == "speed") game.drive()->car.vx = atof(b.c_str());
    else if (a == "info") {
      auto &d = *game.drive();
      printf("pos %.1f %.1f yaw %.2f  %.1f km/h gear %s  earned %d fines %d hits %d  score %d status %d step %d\n", d.car.pos.x, d.car.pos.z, d.car.yaw, d.car.speed() * 3.6, d.gear().c_str(), d.earned, d.fines, d.collisions, d.course.score, d.course.status, d.course.step);
      fflush(stdout);
    } else if (a == "train") { // the next one is this many seconds away from the crossing nearest to you
      auto &d = *game.drive();
      auto &R = d.railway;
      const sim::RailCrossing *best = nullptr;
      for (auto &c : R.crossings) if (c.real && (!best || dist(c.c, d.car.pos) < dist(best->c, d.car.pos))) best = &c;
      if (best) {
        auto &t = R.trains[v.empty() ? 0 : (size_t)atoi(v.c_str()) % R.trains.size()];
        auto &k = R.tracks[(size_t)t.track];
        // On a viaduct: this many seconds away from the place where it passes you.
        double at = k.line == best->line ? best->at[k.side] - best->walk : k.near(d.car.pos);
        t.v = R.line(t).top, t.s = t.prev = std::fmod(at - atof(b.c_str()) * t.v + 2 * k.length, k.length);
      }
    } else if (a == "fleet") { // these trains instead: numbers of Railway::liveries()
      auto &R = game.drive()->railway;
      std::vector<int> l = {atoi(b.c_str())};
      if (!v.empty()) l.push_back(atoi(v.c_str()));
      for (int x; q >> x;) l.push_back(x);
      for (size_t i = 0; i < R.trains.size() && i < l.size(); i++) R.trains[i].look = l[i], R.trains[i].cars = std::clamp(R.trains[i].cars, R.liveries()[(size_t)l[i]].least, R.liveries()[(size_t)l[i]].most);
      game.newTrains();
    } else if (a == "stranded") { // drive up behind a broken-down vehicle, this far away
      auto &d = *game.drive();
      for (auto &o : d.traffic.agents)
        if (o.parked) {
          auto &l = d.map->lanes[(size_t)o.el];
          sim::Pose p = l.at(o.s - atof(b.c_str()));
          d.car.pos = p.p(), d.car.yaw = p.yaw, d.car.vx = d.car.vy = 0, d.car.height = d.prevHeight = d.map->groundHeight(p.p()), d.prev = p;
          game.setCamera(game.set.camera);
          break;
        }
    } else if (a == "seek") { // go on until something happens, and look at it: seek turn left|right · seek bus · seek ambulance · seek police
      auto &d = *game.drive();
      const sim::Agent *hit = nullptr;
      for (int i = 0; i < 120 * 200 && !hit; i++) {
        d.step();
        for (auto &o : d.traffic.agents) {
          if (o.parked) continue;
          auto &l = d.map->lanes[(size_t)o.el];
          if (b == "turn" ? !l.lane && l.turn == (v == "right" ? 2 : 1) && o.s > l.length * .45 && o.v > 2 && o.length < 6 && o.style != "bicycle" : b == "bus" ? o.boarding && d.time > 5 : o.style == b && o.v > 3) { hit = &o; break; }
        }
      }
      if (!hit) { printf("nothing found\n"), fflush(stdout); continue; }
      const sim::Vec2 f = sim::fwd(hit->pose.yaw), l = sim::leftOf(f), p = hit->pose.p() + f * (b == "bus" ? 9 : 6) + l * (b == "bus" ? 7 : 5);
      game.watch = true;
      game.watchFrom = {p.x, hit->y + 2.4, p.z}, game.watchAt = {hit->pose.x, hit->y + .9, hit->pose.z};
    } else if (a == "police") { // somebody has been hurt
      auto &d = *game.drive();
      d.police.call({"歩行者をはねた重大な人身事故", "You struck a pedestrian: a serious injury accident"});
    } else if (a == "pass") game.drive()->course.status = 1;
    else if (a == "event") game.drive()->emit(sim::Event(b.c_str())); // as if this had just happened: event stop_sign_compliance
    else if (a == "good") game.drive()->goodT = atof(b.c_str()), game.drive()->car.odometer += 400; // so many seconds without a mistake
    else if (a == "fps") printf("%.1f fps\n", game.fps), fflush(stdout);
    else if (a == "memory") {
      printf("memory %.0f MB\n", memoryMB()), fflush(stdout);
    } else if (!a.empty()) fprintf(stderr, "unknown word %s\n", a.c_str()), exit(2);
  }
  fflush(stdout);
  std::_Exit(0);
}

