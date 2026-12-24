#include "script.h"
#include "game.h"
#include "platform.h"
#include <cstdlib>
#include <sstream>

/** key words of a test script */
static Key word(const std::string &s) {
  static const std::unordered_map<std::string, Key> M = {{"up", Key::Up}, {"down", Key::Down}, {"left", Key::Left}, {"right", Key::Right}, {"hand", Key::Hand}, {"lookl", Key::LookL}, {"lookr", Key::LookR}, {"lookb", Key::LookB}, {"horn", Key::Horn}, {"shift", Key::Shift}, {"q", Key::IndL}, {"e", Key::IndR}, {"lights", Key::Lights}, {"high", Key::High}, {"c", Key::Camera}, {"r", Key::Reset}, {"f", Key::Leave}, {"i", Key::Ignition}, {"esc", Key::Pause}, {"enter", Key::Enter}, {"t", Key::Time}, {"y", Key::Weather}, {"h", Key::Help}, {"rev", Key::Reverse}, {"o", Key::BackCam}, {"j", Key::Job}, {"next", Key::Next}, {"prev", Key::Prev}};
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
  std::stringstream s(script);
  std::string c;
  while (std::getline(s, c, ';')) {
    std::stringstream q(c);
    std::string a, b, v;
    q >> a >> b >> v;
    if (a == "wait") run(atof(b.c_str()));
    else if (a == "tap") game.key(word(b), true), run(dt), game.key(word(b), false), run(dt);
    else if (a == "hold") game.key(word(b), true);
    else if (a == "free") game.key(word(b), false);
    else if (a == "mouse") ImGui::GetIO().AddMousePosEvent((float)atof(b.c_str()), (float)atof(v.c_str())), run(.3);
    else if (a == "click") ImGui::GetIO().AddMouseButtonEvent(0, true), run(dt), ImGui::GetIO().AddMouseButtonEvent(0, false), run(dt);
    else if (a == "shot") game.shot = b, run(dt);
    else if (a == "cam") game.setCamera(atoi(b.c_str())), run(.6);
    else if (a == "lesson") game.startDrive(atoi(b.c_str()));
    else if (a == "page") game.openPage(atoi(b.c_str()));
    else if (a == "set") {
      auto &S = game.set;
      int x = atoi(v.c_str());
      if (b == "vehicle") S.vehicle = x, S.colour = 0;
      else if (b == "colour") S.colour = x;
      else if (b == "lhd") S.lhd = x;
      else if (b == "time") S.time = x;
      else if (b == "weather") S.weather = x;
      else if (b == "traffic") S.traffic = x;
      else if (b == "people") S.people = x;
      else if (b == "quality") S.quality = x, G.setQuality(x);
      else if (b == "ja") S.ja = ui::ja = x;
      else if (b == "manual") S.manual = x;
      else if (b == "place") S.place = x;
      else if (b == "bare") game.bare = x;
    } else if (a == "at") { // put the car: x z yaw
      std::string yw;
      q >> yw;
      auto &car = game.drive()->car;
      car.pos = {atof(b.c_str()), atof(v.c_str())}, car.yaw = atof(yw.c_str()), car.vx = car.vy = 0;
      game.drive()->prev = {car.pos.x, car.pos.z, car.yaw};
      game.setCamera(game.set.camera);
    } else if (a == "foot") { // stand here on foot: x z yaw
      std::string yw;
      q >> yw;
      auto &d = *game.drive();
      d.walking = true, d.walker.pos = {atof(b.c_str()), atof(v.c_str())}, d.walker.yaw = atof(yw.c_str());
    } else if (a == "meet") { // on foot, face to face with somebody, this far apart
      auto &d = *game.drive();
      for (auto &p : d.people.peds)
        if (p.mode == sim::PedMode::Walk && p.kind == sim::PedKind::Adult && !p.distracted) {
          d.walking = true, d.walker.pos = p.pose.p() + sim::fwd(p.pose.yaw) * atof(b.c_str()), d.walker.yaw = p.pose.yaw + sim::PI;
          break;
        }
    } else if (a == "works") { // drive up to the first roadworks
      auto &d = *game.drive();
      auto &c = d.cones[0], &e = d.cones[1];
      double y = sim::yawOf(e.pos - c.pos);
      d.car.pos = c.pos - sim::fwd(y) * atof(b.c_str()) + sim::leftOfYaw(y) * -1.3, d.car.yaw = y, d.car.vx = d.car.vy = 0, d.prev = {d.car.pos.x, d.car.pos.z, y};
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
      printf("pos %.1f %.1f yaw %.2f  %.1f km/h gear %s  points %d fines %d hits %d  score %d status %d step %d\n", d.car.pos.x, d.car.pos.z, d.car.yaw, d.car.speed() * 3.6, d.gear().c_str(), d.points, d.fines, d.collisions, d.course.score, d.course.status, d.course.step);
      fflush(stdout);
    } else if (a == "pass") game.drive()->course.status = 1;
    else if (a == "memory") {
      printf("memory %.0f MB\n", memoryMB()), fflush(stdout);
    } else if (!a.empty()) fprintf(stderr, "unknown word %s\n", a.c_str()), exit(2);
  }
  fflush(stdout);
  std::_Exit(0);
}

