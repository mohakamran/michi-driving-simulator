// Films the game for the trailer: reads a shot list, drives and flies the camera by it, and writes each shot as a
// ProRes film (with motion blur) and a sound file. film --assets DIR --shots FILE --out DIR [--draft] [names…]
#include "game.h"
#include "platform.h"
#import <AVFoundation/AVFoundation.h>
#include <sstream>
#include <fstream>
#include <random>
static Game game;
double filmT = 0;
void filmSound(const std::string &log); // where this shot's spoken lines are noted
void filmRender(float *l, float *r, uint32_t n);

constexpr int FPS = 30;
struct Kf { double t; std::vector<float> v; };
static std::vector<float> at(const std::vector<Kf> &k, double t) { // smooth through all points
  if (t <= k.front().t) return k.front().v;
  if (t >= k.back().t) return k.back().v;
  size_t i = 1;
  while (k[i].t < t) i++;
  double h = k[i].t - k[i - 1].t, u = (t - k[i - 1].t) / h;
  auto slope = [&](size_t a, size_t c) { return a == 0 || a + 1 >= k.size() ? (k[std::min(a + 1, k.size() - 1)].v[c] - k[a ? a - 1 : 0].v[c]) / (k[std::min(a + 1, k.size() - 1)].t - k[a ? a - 1 : 0].t) : (k[a + 1].v[c] - k[a - 1].v[c]) / (k[a + 1].t - k[a - 1].t); };
  std::vector<float> o(k[i].v.size());
  double u2 = u * u, u3 = u2 * u;
  for (size_t c = 0; c < o.size(); c++) o[c] = (float)((2 * u3 - 3 * u2 + 1) * k[i - 1].v[c] + (u3 - 2 * u2 + u) * h * slope(i - 1, c) + (3 * u2 - 2 * u3) * k[i].v[c] + (u3 - u2) * h * slope(i, c));
  return o;
}
struct Shot {
  std::string name;
  double dur = 1;
  std::vector<std::vector<std::string>> lines;
};
static Key word(const std::string &s) {
  static const std::unordered_map<std::string, Key> M = {{"up", Key::Up}, {"down", Key::Down}, {"left", Key::Left}, {"right", Key::Right}, {"hand", Key::Hand}, {"lookl", Key::LookL}, {"lookr", Key::LookR}, {"lookb", Key::LookB}, {"horn", Key::Horn}, {"shift", Key::Shift}, {"q", Key::IndL}, {"e", Key::IndR}, {"lights", Key::Lights}, {"high", Key::High}, {"f", Key::Leave}, {"i", Key::Ignition}, {"enter", Key::Enter}, {"o", Key::BackCam}, {"j", Key::Job}, {"next", Key::Next}, {"prev", Key::Prev}, {"rev", Key::Reverse}};
  auto i = M.find(s);
  if (i == M.end()) fprintf(stderr, "unknown key %s\n", s.c_str()), exit(2);
  return i->second;
}
// ── The driver ──
struct Driver {
  sim::Polyline path;
  double target = 10;
  bool on = false;
  void plan(sim::Map &m, sim::Vec2 p, double yaw, bool snap, const std::string &turns) {
    int best = -1;
    double bd = 1e9, bs = 0;
    for (size_t i = 0; i < m.lanes.size(); i++) {
      auto &l = m.lanes[i];
      if (!l.lane) continue;
      auto [s, dd] = l.project(p);
      if (std::cos(l.at(s).yaw - yaw) < .8) continue;
      if (dd < bd) bd = dd, best = (int)i, bs = s;
    }
    if (best < 0) { fprintf(stderr, "no lane here\n"); exit(2); }
    path.pts.clear();
    double s = bs;
    size_t k = 0;
    int e = best;
    for (int n = 0; n < 40 && path.pts.size() < 4000; n++) {
      auto &l = m.lanes[(size_t)e];
      for (; s < l.length; s += 1) { auto q = l.at(s); path.pts.push_back({q.x, q.z}); }
      s = 0;
      if (l.next.empty()) break;
      if (l.lane) {
        char w = k < turns.size() ? turns[k++] : 's';
        int want = w == 'l' ? 1 : w == 'r' ? 2 : 0, pick = l.next[0];
        for (int x : l.next) if (m.lanes[(size_t)x].turn == want) { pick = x; break; }
        e = pick;
      } else e = l.next[0];
    }
    path.build();
    if (snap) {
      auto q = m.lanes[(size_t)best].at(bs);
      auto &c = game.drive()->car;
      c.pos = {q.x, q.z}, c.yaw = q.yaw, c.vx = c.vy = c.yawRate = 0;
      game.drive()->prev = {q.x, q.z, q.yaw};
    }
    on = true;
  }
  void drive() {
    auto &d = *game.drive();
    if (!on || d.walking) return;
    auto &c = d.car;
    double v = c.vx, s = path.project(c.pos).first;
    auto q = path.at(std::min(path.length, s + 3.5 + .55 * std::abs(v)));
    double dx = q.x - c.pos.x, dz = q.z - c.pos.z, a = sim::wrap(std::atan2(dx, dz) - c.yaw), L = d.par.cgToFront + d.par.cgToRear;
    double delta = std::atan2(2 * L * std::sin(a), std::hypot(dx, dz)), lim = sim::steerLimit(d.par, c.speed());
    double want = target;
    for (auto &o : d.traffic.agents) { // do not run into anybody
      auto [os, od] = path.project({o.pose.x, o.pose.z});
      double gap = os - s - o.length / 2 - d.par.length / 2;
      if (od < 1.6 && gap > -2 && gap < 40) want = std::min(want, o.v + (gap - 5) * .5);
    }
    d.analogOn = true;
    d.analog.gear = 0;
    d.analog.steer = std::max(-1., std::min(1., delta * (1 + .0025 * v * v) / lim));
    double e = std::max(0., want) - v;
    d.analog.throttle = e > 0 ? std::min(1., .12 + e * .5) : 0, d.analog.brake = e < -.6 ? std::min(1., -e * .25) : 0;
    if (want <= 0.01 && v < .3) d.analog.throttle = 0, d.analog.brake = .6;
    d.analog.handbrake = false;
  }
};
static Driver driver;

int main(int argc, char **argv) {
  std::string assets, file, out;
  bool draft = false;
  int W = 1920, H = 1080, SUB = 8;
  std::vector<std::string> only;
  for (int i = 1; i < argc; i++) {
    std::string a = argv[i];
    if (a == "--assets") assets = argv[++i];
    else if (a == "--shots") file = argv[++i];
    else if (a == "--out") out = argv[++i];
    else if (a == "--draft") draft = true;
    else if (a == "--sub") SUB = atoi(argv[++i]);
    else only.push_back(a);
  }
  if (draft) W = 960, H = 540;
  std::vector<Shot> shots;
  std::ifstream f(file);
  for (std::string l; std::getline(f, l);) {
    if (auto h = l.find('#'); h != std::string::npos) l.resize(h);
    std::stringstream q(l);
    std::vector<std::string> w;
    for (std::string x; q >> x;) w.push_back(x);
    if (w.empty()) continue;
    if (w[0] == "shot") shots.push_back({w[1], atof(w[2].c_str()), {}});
    else shots.back().lines.push_back(w);
  }
  ImGui::CreateContext();
  ImGui::GetIO().IniFilename = nullptr;
  G.init(nullptr, (uint32_t)W, (uint32_t)H, assets);
  G.uiInit();
  game.init(assets);
  sound.init(assets);
  float scale = (float)W / 1280;
  auto tick = [&](double dt, bool draw) { G.hold = !draw; if (draw) game.shot = "@"; else game.shot.clear(); game.frame((float)dt, 1280, 720, scale); game.shot.clear(); G.engine->flushAndWait(); };
  std::vector<uint32_t> acc((size_t)(W * H * 3));
  int summed = 0;
  static uint16_t sq[256];
  for (int i = 0; i < 256; i++) sq[i] = (uint16_t)(i * i);
  G.grab = [&](const uint8_t *p) { for (size_t i = 0, n = (size_t)(W * H); i < n; i++) acc[i * 3] += sq[p[i * 4]], acc[i * 3 + 1] += sq[p[i * 4 + 1]], acc[i * 3 + 2] += sq[p[i * 4 + 2]]; summed++; };
  while (game.loading()) tick(1 / 60., false);
  for (auto &sh : shots) {
    if (!only.empty() && std::find(only.begin(), only.end(), sh.name) == only.end()) continue;
    @autoreleasepool {
      double t0 = nowSeconds();
      auto F = [](const std::string &s) { return (float)atof(s.c_str()); };
      std::vector<Kf> cam, world, wcar, mouse, speed;
      std::vector<std::pair<double, std::vector<std::string>>> todo;
      float shake = 0;
      double warm = 1, still = 0;
      int lesson = -1, page = -1, green = 1, keepNotes = 0;
      bool drive = false, body = false, atEye = false;
      game.film = nullptr, game.bare = true, driver = {}, game.engineOff = false, game.backCam = false;
      static std::vector<sim::RawPad> rigs;
      rigs.clear(), game.hardware({}, 1 / 60.f), game.wheelUsed = false, game.wheelIn = {}, game.wheelNow = {};
      std::vector<Kf> rigK;
      bool hands = true;
      auto &S = game.set;
      S.vehicle = 0, S.colour = 0, S.place = 0, S.intensity = .5f, S.darkness = .5f, S.coach = 0, S.lhd = 0, S.music = 0, S.volume = .8f, S.ja = ui::ja = 0, S.chime = 0, S.back = 0, S.sprays = 63, S.jobs = 7, S.money = 48200, S.camera = 0, S.manual = 0, S.traffic = 2, S.people = 2, S.weather = 0, S.time = 1, S.quality = 2, S.wide = .5f, S.map = 1, S.keys = 0;
      G.setQuality(2);
      for (auto &k : game.keys) k = false;
      auto num = [&](std::vector<std::string> &w, size_t from) { Kf k; k.t = F(w[from]); for (size_t i = from + 1; i < w.size(); i++) k.v.push_back(F(w[i])); return k; };
      std::vector<std::string> place, foot;
      std::string turns, special;
      double kerb = 0;
      uint32_t seed = 1;
      float specialV = 0;
      for (auto &w : sh.lines) {
        auto &a = w[0];
        int x = w.size() > 2 ? atoi(w[2].c_str()) : 0;
        if (a == "set") {
          auto &b = w[1];
          if (b == "vehicle") S.vehicle = x; else if (b == "colour") S.colour = x; else if (b == "time") S.time = x; else if (b == "weather") S.weather = x; else if (b == "traffic") S.traffic = x; else if (b == "people") S.people = x;
          else if (b == "place") S.place = x; else if (b == "camera") S.camera = x; else if (b == "ja") S.ja = ui::ja = x; else if (b == "intensity") S.intensity = F(w[2]); else if (b == "darkness") S.darkness = F(w[2]); else if (b == "hud") game.bare = !x; else if (b == "coach") S.coach = x; else if (b == "seed") seed = (uint32_t)x;
          else if (b == "notes") keepNotes = x; else if (b == "green") green = x; else if (b == "lhd") S.lhd = x; else fprintf(stderr, "set %s?\n", b.c_str()), exit(2);
        } else if (a == "place") place = w, drive = true;
        else if (a == "turns") turns = w[1];
        else if (a == "kerb") kerb = F(w[1]); // stands this far to the left of the lane, as when parked
        else if (a == "foot") foot = w;
        else if (a == "meet" || a == "works" || a == "crossing" || a == "job") special = a, specialV = F(w[1]);
        else if (a == "v") speed.push_back({F(w[1]), {F(w[2])}});
        else if (a == "warm") warm = F(w[1]);
        else if (a == "still") still = F(w[1]);
        else if (a == "cam") cam.push_back(num(w, 1));
        else if (a == "body") cam.push_back(num(w, 1)), body = true;
        else if (a == "eye") cam.push_back(num(w, 1)), body = true, atEye = true;
        else if (a == "wcam") world.push_back(num(w, 1));
        else if (a == "wcar") wcar.push_back(num(w, 1));
        else if (a == "mouse") mouse.push_back(num(w, 1));
        else if (a == "rig") rigK.push_back(num(w, 1));
        else if (a == "keysonly") hands = false;
        else if (a == "shake") shake = F(w[1]);
        else if (a == "lesson") lesson = atoi(w[1].c_str()), drive = true;
        else if (a == "page") page = atoi(w[1].c_str());
        else if (a == "at") todo.push_back({F(w[1]), {w.begin() + 2, w.end()}});
        else fprintf(stderr, "%s?\n", a.c_str()), exit(2);
      }
      std::stable_sort(todo.begin(), todo.end(), [](auto &a, auto &b) { return a.first < b.first; });
      game.rng = sim::Rng{seed};
      game.camTime = 0;
      if (drive) {
        game.openPage(0);
        game.startDrive(lesson);
        while (!game.playing() || game.goingTo >= 0) tick(1 / 60., false);
      } else {
        game.makeDrive(-1, true);
        if (game.placeNow != S.place) game.travel(S.place, [] {}), [&] { for (int i = 0; i < 6; i++) tick(1 / 60., false); }();
        game.openPage(page < 0 ? 0 : page);
      }
      sim::Drive &d = *game.drive();
      if (!keepNotes) d.note = nullptr;
      if (!S.coach && lesson < 0) d.say = nullptr;
      if (!keepNotes) game.toasts.clear();
      if (!place.empty()) {
        d.car.yaw = F(place[3]);
        driver.plan(game.map, {F(place[1]), F(place[2])}, F(place[3]), true, turns);
        d.car.pos = d.car.pos + sim::leftOfYaw(d.car.yaw) * kerb, d.prev = {d.car.pos.x, d.car.pos.z, d.car.yaw};
      }
      if (special == "works") {
        auto &c = d.cones[0], &e = d.cones[1];
        double y = sim::yawOf(e.pos - c.pos);
        driver.plan(game.map, c.pos - sim::fwd(y) * specialV, y, true, "");
      }
      if (!foot.empty()) d.walking = true, d.walker.pos = d.car.pos + sim::fwd(d.car.yaw) * F(foot[1]) - sim::leftOfYaw(d.car.yaw) * F(foot[2]), d.walker.yaw = d.car.yaw + F(foot[3]); // ahead of the car, to its right, turned
      float3 swayP{0};
      double shotT = 0;
      if (!cam.empty() || !world.empty() || !wcar.empty())
        game.film = [&](const mat4f &B, float3 p, float yaw, float) {
          std::vector<float> k;
          float3 e, l;
          float roll = 0, fov = 40;
          if (d.walking) p = {(float)d.walker.pos.x, (float)game.map.groundHeight(d.walker.pos), (float)d.walker.pos.z}, yaw = (float)d.walker.yaw;
          mat4f m = body ? B : yawAt(p.x, p.y, p.z, yaw);
          if (!cam.empty()) {
            k = at(cam, shotT);
            if (atEye) for (int i = 0; i < 6; i++) k[(size_t)i] += game.mine.eye[i % 3];
            e = xform(m, {k[0], k[1], k[2]}), l = xform(m, {k[3], k[4], k[5]}), fov = k[6], roll = k.size() > 7 ? k[7] : 0;
          } else if (!world.empty()) k = at(world, shotT), e = {k[0], k[1], k[2]}, l = {k[3], k[4], k[5]}, fov = k[6];
          else k = at(wcar, shotT), e = {k[0], k[1], k[2]}, l = p + float3(0, k.size() > 4 ? k[4] : .7f, 0), fov = k[3];
          float s = shake, T = (float)filmT;
          float3 j(std::sin(T * 19.3f) + .6f * std::sin(T * 41.7f + 1), std::sin(T * 23.1f + 2) + .6f * std::sin(T * 47.9f), std::sin(T * 17.1f + 4));
          e += j * s * .012f, l += float3(j.z, j.x, j.y) * s * .02f;
          game.eye = e;
          G.cam->setProjection(fov, (double)W / H, .04, 3500, Camera::Fov::VERTICAL);
          float3 fw = normalize(l - e), rt = normalize(cross(fw, float3(0, 1, 0))), up = cross(rt, fw);
          G.cam->lookAt(double3(e), double3(l), double3(up * std::cos(roll) + rt * std::sin(roll)));
        };
      auto drv = [&] {
        if (!speed.empty()) driver.target = at(speed, shotT)[0];
        if (hands) driver.drive(); else d.analogOn = false;
        if (!rigK.empty()) {
          if (rigs.empty()) rigs.push_back({"046d:c24f", "Racing wheel"});
          auto k = at(rigK, shotT);
          rigs[0].axis[0] = k[0], rigs[0].has[0] = true;
          for (int i : {1, 2, 5}) rigs[0].has[i] = true, rigs[0].axis[i] = i == 1 ? 1 : i == 2 ? 1 - 2 * k[1] : 1;
          game.hardware(rigs, 1 / 60.f);
        }
      };
      if (!speed.empty()) driver.target = speed[0].v[0];
      // The town wakes up; the car waits for its cue, and for a green light
      auto idle = [&](double sec) { for (double t = 0; t < sec; t += sim::Drive::DT) { sim::Vehicle keep = d.car; sim::Walker wk = d.walker; bool wa = d.walking; d.step(); d.car = keep, d.walker = wk, d.walking = wa, d.prev = {keep.pos.x, keep.pos.z, keep.yaw}; } };
      if (drive) idle(still);
      if (special == "meet")
        for (auto &p : d.people.peds)
          if (p.mode == sim::PedMode::Walk && p.kind == sim::PedKind::Adult && !p.distracted) { d.walking = true, d.walker.pos = p.pose.p() + sim::fwd(p.pose.yaw) * specialV, d.walker.yaw = p.pose.yaw + sim::PI; break; }
      if (special == "crossing") // a red light, and people walking over in front of you
        for (int i = 0; i < 120 * 240; i++) {
          idle(sim::Drive::DT);
          std::unordered_map<int, int> n;
          int best = -1;
          for (auto &p : d.people.peds) if (p.mode == sim::PedMode::Cross && p.link >= 0 && !d.people.links[(size_t)p.link].signal.empty() && ++n[p.link] >= (int)specialV) best = p.link;
          if (best < 0) continue;
          auto &l = d.people.links[(size_t)best];
          if (l.cw.road.empty()) continue;
          bool mid = false;
          for (auto &p : d.people.peds) if (p.link == best && p.mode == sim::PedMode::Cross && dist({p.pose.x, p.pose.z}, l.cw.c) < 5) mid = true;
          if (!mid) continue;
          auto *rd = game.map.road(l.cw.road);
          sim::Vec2 dir = dist(rd->start, l.cw.c) < dist(rd->end, l.cw.c) ? rd->dir * -1 : rd->dir;
          double y = sim::yawOf(dir);
          driver.plan(game.map, l.cw.c - dir * 7.5 + sim::leftOfYaw(y) * 1.6, y, true, "");
          fprintf(stderr, "%s crossing at %.0f %.0f? after %.0f s\n", sh.name.c_str(), l.cw.c.x, l.cw.c.z, i / 120.);
          break;
        }
      if (special == "job") {
        for (int i = 0; i < 120 * 200 && d.job.stage != sim::Job::Offer; i++) idle(sim::Drive::DT);
        d.job.from = d.car.pos + sim::fwd(d.car.yaw) * specialV;
      }
      if (drive && green && !d.walking)
        for (int i = 0; i < 120 * 60; i++) {
          double dist = 0;
          sim::Aspect a = sim::Aspect::Green;
          auto *ap = d.upcoming(dist, a);
          if (!ap || !ap->signal || (a == sim::Aspect::Green && game.map.signals.at(ap->ix).timeToChange(ap->group, d.time) > std::min(12., warm + sh.dur + 2))) break;
          idle(sim::Drive::DT);
        }
      if (!speed.empty()) d.car.vx = driver.target;
      if (d.dark()) d.setLights(1);
      filmT = 0;
      auto act = [&](double t) {
        while (!todo.empty() && todo.front().first <= t + 1e-6) {
          auto &w = todo.front().second;
          if (w[0] == "down") game.key(word(w[1]), true);
          else if (w[0] == "up") game.key(word(w[1]), false);
          else if (w[0] == "tap") game.key(word(w[1]), true), game.key(word(w[1]), false);
          else if (w[0] == "press") ImGui::GetIO().AddMouseButtonEvent(0, true);
          else if (w[0] == "release") ImGui::GetIO().AddMouseButtonEvent(0, false);
          else if (w[0] == "page") game.openPage(atoi(w[1].c_str()));
          else if (w[0] == "camera") game.setCamera(atoi(w[1].c_str()));
          else if (w[0] == "lights") d.setLights(atoi(w[1].c_str()));
          else if (w[0] == "vehicle") game.set.vehicle = atoi(w[1].c_str()), game.set.colour = w.size() > 2 ? atoi(w[2].c_str()) : 0, game.showVehicle(false);
          else if (w[0] == "time") game.set.time = atoi(w[1].c_str()), game.applyEnv(game.set.time, game.set.weather);
          else if (w[0] == "engine") game.engineOff = w[1] == "off";
          else if (w[0] == "say") sound.say(w[1], false, true);
          else fprintf(stderr, "at … %s?\n", w[0].c_str()), exit(2);
          todo.erase(todo.begin());
        }
      };
      auto point = [&](double t) { if (!mouse.empty()) { auto k = at(mouse, t); ImGui::GetIO().AddMousePosEvent(k[0], k[1]); } };
      point(0);
      act(-1);
      for (double t = -warm; t < -1e-6; t += 1 / 60.) shotT = 0, act(t), drv(), tick(1 / 60., t > -.25); // settles
      if (getenv("FILM_LOG")) fprintf(stderr, "%s at %.1f %.1f yaw %.2f v %.1f\n", sh.name.c_str(), d.car.pos.x, d.car.pos.z, d.car.yaw, d.car.vx);
      { std::vector<float> a(4800), b(4800); for (int i = 0; i < 10; i++) filmRender(a.data(), b.data(), 4800); }
      // Film it
      int n = (int)std::lround(sh.dur * FPS);
      std::string base = out + "/" + sh.name;
      AVAssetWriter *wr = nil;
      AVAssetWriterInput *in = nil;
      AVAssetWriterInputPixelBufferAdaptor *ad = nil;
      if (!draft) {
        NSURL *u = [NSURL fileURLWithPath:@((base + ".mov").c_str())];
        [NSFileManager.defaultManager removeItemAtURL:u error:nil];
        wr = [AVAssetWriter assetWriterWithURL:u fileType:AVFileTypeQuickTimeMovie error:nil];
        in = [AVAssetWriterInput assetWriterInputWithMediaType:AVMediaTypeVideo outputSettings:@{AVVideoCodecKey : AVVideoCodecTypeAppleProRes422HQ, AVVideoWidthKey : @(W), AVVideoHeightKey : @(H), AVVideoColorPropertiesKey : @{AVVideoColorPrimariesKey : AVVideoColorPrimaries_ITU_R_709_2, AVVideoTransferFunctionKey : AVVideoTransferFunction_ITU_R_709_2, AVVideoYCbCrMatrixKey : AVVideoYCbCrMatrix_ITU_R_709_2}}];
        in.expectsMediaDataInRealTime = NO;
        ad = [AVAssetWriterInputPixelBufferAdaptor assetWriterInputPixelBufferAdaptorWithAssetWriterInput:in sourcePixelBufferAttributes:@{(id)kCVPixelBufferPixelFormatTypeKey : @(kCVPixelFormatType_32BGRA), (id)kCVPixelBufferWidthKey : @(W), (id)kCVPixelBufferHeightKey : @(H)}];
        [wr addInput:in];
        [wr startWriting];
        [wr startSessionAtSourceTime:kCMTimeZero];
      }
      filmSound(base + ".voice");
      std::vector<float> pcm;
      std::vector<int> stills = {0, n / 2, n - 1};
      for (int i = 0; i < n; i++) @autoreleasepool {
        bool wantDraw = !draft || std::find(stills.begin(), stills.end(), i) != stills.end();
        std::fill(acc.begin(), acc.end(), 0u), summed = 0;
        int sub = draft ? 1 : SUB;
        double T = 1. / FPS, open = T * .5;
        auto go = [&](double dt, bool draw) { shotT = filmT; act(filmT), point(filmT), drv(), tick(dt, draw), filmT += dt; };
        for (int k = 0; k < sub; k++) go(open / sub, wantDraw);
        for (int k = 0; k < 2; k++) go((T - open) / 2, false);
        filmT = (i + 1) * T;
        float a[1600], b[1600];
        filmRender(a, b, 1600);
        for (int k = 0; k < 1600; k++) pcm.push_back(a[k]), pcm.push_back(b[k]);
        if (!wantDraw) continue;
        if (draft) {
          std::vector<uint8_t> o((size_t)(W * H * 4), 255);
          for (size_t k = 0; k < (size_t)(W * H); k++) for (int c = 0; c < 3; c++) o[k * 4 + (size_t)c] = (uint8_t)std::sqrt((double)acc[k * 3 + (size_t)c] / summed);
          savePixels(base + "-" + std::to_string(i == 0 ? 1 : i == n - 1 ? 3 : 2) + ".jpg", o.data(), (uint32_t)W, (uint32_t)H);
          continue;
        }
        CVPixelBufferRef pb = nullptr;
        while (!in.readyForMoreMediaData) usleep(500);
        CVPixelBufferPoolCreatePixelBuffer(nil, ad.pixelBufferPool, &pb);
        CVPixelBufferLockBaseAddress(pb, 0);
        auto *o = (uint8_t *)CVPixelBufferGetBaseAddress(pb);
        size_t bpr = CVPixelBufferGetBytesPerRow(pb);
        float inv = 1.f / (float)summed;
        for (int y = 0; y < H; y++) {
          auto *r = o + (size_t)y * bpr;
          auto *s = acc.data() + (size_t)y * (size_t)W * 3;
          for (int x = 0; x < W; x++, r += 4, s += 3) r[2] = (uint8_t)(std::sqrt((float)s[0] * inv) + .5f), r[1] = (uint8_t)(std::sqrt((float)s[1] * inv) + .5f), r[0] = (uint8_t)(std::sqrt((float)s[2] * inv) + .5f), r[3] = 255;
        }
        CVPixelBufferUnlockBaseAddress(pb, 0);
        [ad appendPixelBuffer:pb withPresentationTime:CMTimeMake(i, FPS)];
        CVPixelBufferRelease(pb);
      }
      if (!draft) {
        [in markAsFinished];
        dispatch_semaphore_t s = dispatch_semaphore_create(0);
        [wr finishWritingWithCompletionHandler:^{ dispatch_semaphore_signal(s); }];
        dispatch_semaphore_wait(s, DISPATCH_TIME_FOREVER);
        if (wr.status != AVAssetWriterStatusCompleted) fprintf(stderr, "%s\n", wr.error.description.UTF8String);
      }
      std::ofstream(base + ".f32", std::ios::binary).write((const char *)pcm.data(), (std::streamsize)(pcm.size() * 4));
      printf("%-14s %4d frames in %.1f s  end %.1f %.1f yaw %.2f v %.1f hits %d\n", sh.name.c_str(), n, nowSeconds() - t0, d.car.pos.x, d.car.pos.z, d.car.yaw, d.car.vx, d.collisions), fflush(stdout);
      game.film = nullptr;
    }
  }
  fflush(stdout);
  std::_Exit(0);
}
