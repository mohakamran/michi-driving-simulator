#include "drive.h"
namespace sim {
static const int CARS[4] = {0, 8, 16, 26}, PEOPLE[4] = {0, 14, 28, 48};
static std::string I(double v) { char b[32]; snprintf(b, sizeof b, "%.0f", v); return b; }
static std::string F1(double v) { char b[32]; snprintf(b, sizeof b, "%.1f", v); return b; }

void Drive::init(Map &m, const Setup &s) {
  map = &m;
  set = s;
  for (auto &v : m.j["vehicles"].a)
    if (v["id"].str() == s.vehicle) info = &v;
  if (!info) info = &m.j["vehicles"].a[0];
  par.load((*info)["params"]);
  const Lesson *l = s.lesson;
  if (l) {
    set.traffic = std::min(set.traffic, 3), set.traffic = l->traffic, set.people = l->people;
    if (l->hasEnv) set.time = l->time, set.weather = l->weather;
  }
  for (auto &kv : m.signals) kv.second.reset();
  car = {};
  car.pos = l ? l->start : m.spawn;
  car.yaw = l ? l->yaw : m.spawnYaw;
  if (!l) // start well before a crossing, not on it
    for (int i = 0; i < 30; i++) {
      Vec2 f = fwd(car.yaw);
      bool close = std::any_of(m.crosswalks.begin(), m.crosswalks.end(), [&](auto &c) { double a = dot(c.c - car.pos, f); return a > -4 && a < 14 && std::abs(dot(c.c - car.pos, leftOf(f))) < 12; });
      if (!close || m.locate(car.pos - f).kind != Place::Road) break;
      car.pos = car.pos - f;
    }
  car.manual = s.manual && (par.kind == Kind::Car || par.kind == Kind::Motorcycle);
  car.mt = l && l->predrive ? 0 : 1;
  tank = par.kind == Kind::Car ? par.mass < 1000 ? 27 : 40 : par.kind == Kind::Motorcycle ? 15 : 5;
  fuel = std::clamp(fuel, 0.0, 1.0) * tank; // init() is given the part of the tank that is full
  car.height = m.groundHeight(car.pos);
  prev = {car.pos.x, car.pos.z, car.yaw};
  prevHeight = car.height;
  busStops.clear();
  for (auto &p : m.j["props"].a) if (p["kind"].str() == "bus_stop") busStops.push_back({p["pos"]["x"].num(), p["pos"]["z"].num()});
  railway.init(m, s.seed * 15485863 + 3);
  traffic.railway = people.railway = &railway;
  traffic.weather = set.weather, traffic.intensity = set.intensity;
  traffic.stranded = !l;
  traffic.init(m, (int)std::lround(CARS[set.traffic] * m.j["map"]["trafficScale"].num(1)), s.seed * 7919 + 13, car.pos);
  people.init(m, (int)std::lround(PEOPLE[set.people] * m.j["map"]["pedestrianScale"].num(1)), s.seed * 104729 + 7);
  // Nobody begins the drive on a level crossing with a train coming: trains that are there go on, those before it wait.
  auto taken = [&](const RailCrossing &c) {
    auto in = [&](Vec2 p, double r) { return std::abs(dot(p - c.c, c.dir)) < c.band + 2 + r && std::abs(dot(p - c.c, leftOf(c.dir))) < c.walk + 2; };
    return in(car.pos, 8) || std::any_of(traffic.agents.begin(), traffic.agents.end(), [&](auto &a) { return in(a.pose.p(), 16); }) || std::any_of(people.peds.begin(), people.peds.end(), [&](auto &p) { return in(p.pose.p(), 1); });
  };
  std::vector<const RailCrossing *> occupied;
  for (auto &c : railway.crossings) if (c.real && taken(c)) occupied.push_back(&c);
  auto meets = [&](const Train &t, double before) { return std::any_of(occupied.begin(), occupied.end(), [&](auto *c) { return railway.at(t, *c, before); }); };
  for (int i = 0; i < 8000 && std::any_of(railway.trains.begin(), railway.trains.end(), [&](auto &t) { return meets(t, 3); }); i++) railway.update(0.05, [](auto &) { return false; });
  for (auto &t : railway.trains) if (meets(t, t.v * t.v / 3.4 + 60)) t.v = 0;
  aps.assign(m.approaches.size(), {});
  cws.assign(people.links.size(), {});
  for (auto &r : m.j["map"]["railCrossings"].a) {
    const Road *rd = m.road(r["roadId"].str());
    double lane = rd->lanes * rd->laneWidth;
    Vec2 c = rd->fullStart + rd->dir * r["s"].num();
    for (Vec2 d : {rd->dir, rd->dir * -1}) rails.push_back({c - d * (r["width"].num() / 2 + 3) + leftOf(d) * (lane / 2), d, lane / 2 + 0.5});
  }
  // The whole routine of a driving school where the lesson teaches it; the short one before any other drive
  const bool strict = l && l->predrive && par.kind != Kind::Bicycle;
  hasRoutine = strict || s.prepare;
  routine = {};
  routine.kit = par.kind == Kind::Car ? Routine::Car : par.kind == Kind::Motorcycle ? Routine::Motorbike : par.kind == Kind::Scooter ? Routine::Scooter : Routine::Bicycle;
  routine.quick = !strict, routine.manual = car.manual, routine.clutch = !strict && car.manual && s.clutch;
  if (hasRoutine) car.mt = 0;
  if (hasRoutine && routine.quick) routine.say = [this](const Say &x, SayKind k) { if (note) note({x, k == SayKind::Feedback ? 2 : k == SayKind::Result ? 1 : 0}); };
  if (l) {
    course.say = [this](const Say &x, SayKind k) { if (say) say(x, k); };
    course.teach = set.coach > 0;
    course.begin(*l, m);
    if (l->tour) way.init(m);
    if (hasRoutine && !routine.quick) {
      if (l->exam) { // the examiner does not help
        course.say({"これから技能試験を始めます。発進の準備をして、安全を確かめてから出発してください。", "The exam begins. Get ready, and move off when it is safe."}, SayKind::Instruction);
        routine.say = [](const Say &, SayKind) {};
      }
      else routine.say = course.say;
      routine.mistake = [this](const Say &x) { course.penalise(time, 5, {"手順不良（" + x.ja + "）", "Routine out of order (" + x.en + ")"}, "predrive", false); };
      routine.start();
    } else if (!hasRoutine) course.start();
  }
  loc = m.locateAny(car.pos);
  jobRng = Rng(s.seed * 31 + 5), skyRng = Rng(s.seed * 17 + 3);
  skyAt = 80 + 60 * skyRng.next(), hourAt = 240, gripT = 99;
  police.init(m, !l && m.j["map"]["kind"].str() != "school", prev, car.height);
  works();
}
static double gripOf(int w, double k) { return w == 1 ? 0.8 - 0.16 * k : w == 5 ? 0.62 - 0.06 * k : w == 3 ? 0.48 - 0.2 * k : 1; }
double Drive::friction() const {
  const double now = gripOf(set.weather, set.intensity);
  return gripT > 40 ? now : gripWas + (now - gripWas) * gripT / 40; // a road gets wet, or dries, little by little
}
bool Drive::dark() const { return set.time == 4 || (set.time == 3 && set.darkness >= 0.4) || set.weather == 2 || set.weather == 5 || (!fair(set.weather) && set.intensity >= 0.6); }
void Drive::skyStep(double dt) {
  gripT += dt;
  if (set.weather == 5 && !walking && car.speed() > 3) // gusts push from the side
    car.vy += (0.55 * std::sin(time * 0.9) + 0.5 * std::sin(time * 2.3 + 1)) * (par.kind == Kind::Car ? 0.5 : 0.7) * dt;
  if (set.lesson || !set.change || ended()) return;
  const int w = set.weather, h = set.time;
  if (set.change & 1 && (skyAt -= dt) <= 0) {
    const double r = skyRng.next();
    skyAt = 90 + 130 * skyRng.next();
    set.weather = w == 0 ? 4 : w == 4 ? r < .42 ? 0 : r < .80 ? 1 : r < .90 ? 2 : 3 : w == 1 ? r < .45 ? 5 : 4 : w == 5 ? 1 : 4;
  }
  if (set.change & 2 && (hourAt -= dt) <= 0) set.time = (h + 1) % 5, hourAt = 300;
  if (w == set.weather && h == set.time) return;
  if (w != set.weather) gripWas = gripT > 40 ? gripOf(w, set.intensity) : gripWas + (gripOf(w, set.intensity) - gripWas) * gripT / 40, gripT = 0;
  traffic.weather = set.weather;
  darkT = -14; // time to reach for the switch
  if (onEvent) onEvent("sky");
  if (watch) watch(Event("sky_change").num("time", set.time).num("weather", set.weather));
  if (!note) return;
  static const Say SKY[6] = {{"晴れてきました", "The sun comes out"}, {"雨が降ってきました。路面がすべります。速度を落としましょう", "It starts to rain. The road gets slippery: slow down"}, {"霧が出てきました。ライトをつけ、車間をあけましょう", "Fog is coming up. Lights on, and keep your distance"}, {"雪が降ってきました。ゆっくり走りましょう", "It starts to snow. Drive slowly and brake early"}, {"雲が出てきました", "Clouds are coming up"}, {"嵐です。強い風と雷に注意し、ライトをつけましょう", "A storm: strong wind and lightning. Lights on, and slow down"}};
  static const Say HOUR[5] = {{"朝になりました", "It is morning"}, {"お昼です", "It is midday"}, {"午後になりました", "It is afternoon"}, {"日が暮れてきました。ライトをつけましょう", "The sun goes down. Switch your lights on"}, {"夜になりました。ライトをつけましょう", "It is night. Switch your lights on"}};
  if (w != set.weather) note({SKY[set.weather], fair(set.weather) ? 0 : 2, !fair(set.weather)});
  if (h != set.time) note({HOUR[set.time], 0});
}
Shape Drive::box() const { return {false, car.pos + fwd(car.yaw) * par.bodyCentre, par.length / 2, par.width / 2, car.yaw}; }
void Drive::setIndicator(int side) {
  if (side == indicator) return;
  if (indicator) indOn[indicator] = time;
  indicator = side;
  indYaw = car.yaw;
}
void Drive::setLights(int l) { lights = l; }
std::string Drive::gear() const {
  if (hasRoutine && !routine.inD) return car.manual ? "N" : "P";
  if (car.manual) return car.mt < 0 ? "R" : car.mt == 0 ? "N" : std::to_string(car.mt);
  return std::string(1, car.gear);
}
void Drive::toggleReverse() {
  if (hasRoutine && !routine.complete()) return;
  bool r = car.manual ? car.mt < 0 : car.gear == 'R';
  if (ownClutch() && clutch < 0.5) {
    if (note) note({{"先にクラッチを切りましょう（Shift を押したまま）", "Clutch first: hold Shift"}, 2});
    return;
  }
  if ((!r && std::abs(car.vx) >= 0.8) || (r && car.vx < -0.5)) {
    if (note) note({{"完全に止まってからギアを入れましょう", "Stop completely before you change direction"}, 2});
    return;
  }
  car.mt = r ? 1 : -1;
  car.gear = r ? 'D' : 'R';
  car.reverseHold = 0;
}
void Drive::shift(int dir) {
  if (hasRoutine && !routine.complete()) return routine.quick && dir > 0 ? routine.action(routine.kit == Routine::Motorbike ? 'r' : 's', last.brake) : void();
  bool slow = std::abs(car.vx) < 0.8;
  auto no = [&](const char *ja, const char *en) { if (note) note({{ja, en}, 2}); };
  if (car.manual) {
    int to = std::max(-1, std::min(6, car.mt + dir));
    if (ownClutch() && clutch < 0.5) return no("先にクラッチを切りましょう（Shift を押したまま）", "Clutch first: hold Shift");
    if (to == -1 && !slow) return no("止まってからRに入れましょう", "Stop before you select reverse");
    if (to > 0 && car.vx < -0.5) return no("止まってから前進に入れましょう", "Stop before you select a forward gear");
    if (to > 0 && wheelRpm(to, std::abs(car.vx) * 3.6) > 6600) return no("速度が高すぎます", "Too fast for that gear");
    car.mt = to;
    car.gear = to < 0 ? 'R' : to == 0 ? 'N' : 'D';
  } else {
    int i = car.gear == 'R' ? 0 : car.gear == 'N' ? 1 : 2, to = std::max(0, std::min(2, i + dir));
    if (to == 0 && !slow) return no("止まってからRに入れましょう", "Stop before you select reverse");
    if (to == 2 && car.vx < -0.5) return no("止まってからDに入れましょう", "Stop before you select D");
    car.gear = "RND"[to];
    car.reverseHold = 0;
  }
}
bool Drive::canLeave(Say &why) const {
  // Every challenge so far is about reaching places: nobody has to get out, so nobody can. Shops are for free driving.
  if (set.lesson) why = set.lesson->exam ? Say{"試験中は降りられません。試験を続けてください。", "This is an exam: you cannot get out."}
                      : set.lesson->challenge() ? Say{"チャレンジ中は降りられません。目的地まで運転しましょう。", "This is a challenge: stay in the vehicle and drive to your goal."}
                      : Say{"教習中は降りられません。教官と一緒に続けましょう。", "You are in a lesson: stay with your instructor."};
  else if (car.speed() > 0.01 || car.drive > 0.05) why = par.kind == Kind::Car ? Say{"まだ動いています。完全に停止（0 km/h）してから F で降りましょう。", "The car is still moving. Stop completely (0 km/h), then press F to get out."} : Say{"まだ動いています。完全に停止（0 km/h）してから F で降りましょう。", "You are still moving. Stop completely (0 km/h), then press F to get off."};
  else if (loc.kind == Place::Intersection || loc.kind == Place::Course) why = {"ここでは降りられません。路肩か駐車場に止めましょう。", "Not here: park at the kerb or in a car park first."};
  else if (wrecked) why = {"車が大破しています。", "The car is wrecked."};
  else {
    const Vec2 f = fwd(car.yaw), l = leftOf(f) * (par.eyeRight < 0 ? 1 : -1);
    for (auto &a : traffic.agents) { // look before you open the door
      const Vec2 r = a.pose.p() - car.pos;
      const double side = dot(r, l), along = dot(r, f), v = dot(fwd(a.pose.yaw), f) * a.v;
      if (std::abs(v) > 2 && side > 0 && side < par.width / 2 + 2.6 && std::abs(a.y - car.height) < 2.5 && -along / v > -0.5 && -along / v < 3) return why = {"車が来ています。通り過ぎるのを待ってから降りましょう。", "A vehicle is coming. Let it pass before you get out."}, false;
    }
    return true;
  }
  return false;
}
bool Drive::getOut(Say &why) {
  if (walking || !canLeave(why)) return false;
  bool leftDoor = par.eyeRight < 0;
  walker = {};
  walker.pos = car.pos + leftOfYaw(car.yaw) * ((leftDoor ? 1 : -1) * (par.width / 2 + 0.55)) + fwd(car.yaw) * 0.2;
  walker.yaw = car.yaw, walker.y = map->groundHeight(walker.pos, car.height);
  walking = true, left = false;
  if (Say no; note && noStopping(car.pos, no)) note({{no.ja + "。離れると放置駐車違反になります", no.en + ". Walk away and you will be fined"}, 2, true});
  car.gear = 'D', car.mt = 1, car.reverseHold = 0, car.vx = car.vy = car.yawRate = 0;
  setIndicator(0);
  // The driving is over for now: nothing measured in the car may still count while you walk
  if (speeding) speeding = false;
  over = under = 0, off = wrongSide = brakeOn = tail = false, closeT = warnT = darkT = glareT = cycleT = 0, turnIx.clear(), hasLane = false;
  return true;
}
bool Drive::getIn() {
  if (!walking || toVehicle() > par.length / 2 + 1.6) return false;
  if (toFill > 0) { if (note) note({{"給油中です。終わるまで待ちましょう", "Still filling up. Wait until it is finished"}, 2}); return true; }
  walking = false;
  heldOver = true;
  shaper.out = {};
  if (ownClutch()) car.mt = 0;
  return true;
}
void Drive::walk(double dt) {
  Walker &w = walker;
  double to = dead() ? 0 : keys.up ? (keys.hand ? 3.4 : 1.5) : keys.down ? -0.9 : 0;
  w.v = approach(w.v, to, 6 * dt);
  if (!dead()) w.yaw += ((keys.left ? 1 : 0) - (keys.right ? 1 : 0)) * 2.2 * dt;
  const Vec2 was = w.pos;
  w.pos = w.pos + fwd(w.yaw) * (w.v * dt);
  w.phase += w.v * dt;
  auto push = [&](const Shape &s) {
    constexpr double R = 0.3;
    if (s.circle) {
      Vec2 d = w.pos - s.c;
      double L = len(d);
      if (L < s.r + R && L > 1e-6) w.pos = s.c + d * ((s.r + R) / L);
      return;
    }
    Vec2 q = closestOnBox(w.pos, s), d = w.pos - q;
    double L = len(d);
    if (L > R) return;
    if (L > 1e-6) { w.pos = q + d * (R / L); return; }
    Vec2 u = fwd(s.yaw), v = leftOfYaw(s.yaw), r = w.pos - s.c;
    double pu = dot(r, u), pv = dot(r, v);
    if (s.u - std::abs(pu) < s.v - std::abs(pv)) w.pos = w.pos + u * ((pu < 0 ? -1 : 1) * (s.u + R) - pu);
    else w.pos = w.pos + v * ((pv < 0 ? -1 : 1) * (s.v + R) - pv);
  };
  // 歩道橋: you may climb it like everybody else
  if (w.bridge < 0)
    for (size_t i = 0; i < map->bridges.size(); i++) if (map->bridges[i].foot(w.pos)) w.bridge = (int)i;
  if (w.bridge < 0) {
    map->obstacles.query(w.pos, 1, [&](const Obstacle &o) { if (o.at(w.y)) push(o.shape); });
    push(box());
  }
  auto vehicle = [&](const Shape &b, double v) {
    Vec2 q = closestOnBox(w.pos, b), n = w.pos - q;
    if (len(n) < 1e-6) n = w.pos - b.c;
    if (!dead() && dist(q, w.pos) < 0.3 && v * dot(fwd(b.yaw), n * (1 / std::max(len(n), 1e-9))) > DEADLY_ON_FOOT) death = Death::Struck, hitSpeed = v, w.v = 0, emit(Event("struck"));
    push(b);
  };
  for (auto &a : traffic.agents)
    if (dist(a.pose.p(), w.pos) < a.length / 2 + 2 && std::abs(a.y - w.y) < 2.5) vehicle({false, a.pose.p(), a.length / 2, a.width / 2, a.pose.yaw}, a.v);
  if (police.out && dist(police.pose.p(), w.pos) < 5 && std::abs(police.y - w.y) < 2.5) vehicle(police.box(), police.v);
  // People are solid: walk into them and you both stop; they step back, look at you and say so.
  for (auto &p : people.peds) {
    if (std::abs(p.pose.x - w.pos.x) > 2.5 || std::abs(p.pose.z - w.pos.z) > 2.5 || p.mode == PedMode::Down || std::abs(p.y - w.y) > 2.5) continue;
    Vec2 d = w.pos - p.pose.p();
    double L = std::max(1e-6, len(d));
    Vec2 n = d * (1 / L);
    double closing = -dot(fwd(w.yaw) * w.v, n);
    if (L < 0.62) {
      w.pos = p.pose.p() + n * 0.62;
      if (closing > 0.3) {
        w.v = std::min(w.v, 0.25);
        if (closing > 2.2 && time - bumpAt > 1) {
          bumpAt = time;
          people.impact(p, n * -1.9);
          p.talk = 0;
          people.speak(p, 2, w.pos);
          emit(Event("walk_bump"));
        } else if (p.quiet <= 0) people.speak(p, 1, w.pos);
      }
    } else if (L < 1.5 && closing > 0.5 && p.mode == PedMode::Walk && p.talk <= 0) { // sees you coming and makes room
      double side = dot(n, leftOfYaw(p.pose.yaw) * p.dir) > 0 ? -1 : 1;
      p.offset = clampd(p.offset + side * 0.9 * dt, -1.0, 1.0);
    }
  }
  for (auto &c : cones) if (!c.hit) push({true, c.pos, 0.18});
  for (auto &b : barriers) push({false, b.pos, 0.08, b.kind ? 0.5 : 0.65, b.yaw});
  const double past = railway.has ? railway.reach + 4 : -2; // along the track you may walk out of the map
  w.pos.x = clampd(w.pos.x, map->min.x - past, map->max.x + past), w.pos.z = clampd(w.pos.z, map->min.z + 2, map->max.z - 2);
  if (w.bridge >= 0 && !map->bridges[(size_t)w.bridge].step(was, w.pos)) w.bridge = -1;
  if (w.bridge >= 0) {
    const Footbridge &b = map->bridges[(size_t)w.bridge];
    w.y = map->land(w.pos) + b.height(b.local(w.pos).z);
    kerbAway = 99;
  } else w.y = map->groundHeight(w.pos, w.y), walkRules(dt);
  if (Say why; !left && toVehicle() > 12) {
    left = true;
    if (noStopping(car.pos, why)) emit(Event("parking_left").str("ja", why.ja).str("en", why.en));
  }
}
/** On foot the signals count as well. */
Signal *Drive::button() const {
  if (!walking || dead() || onCrossing || !kerbLink || kerbAway > 2.5 || kerbLink->signal.empty()) return nullptr;
  auto it = map->signals.find(kerbLink->signal);
  return it == map->signals.end() ? nullptr : &it->second;
}
bool Drive::pressButton() {
  Signal *s = button();
  if (!s) return false;
  if (walkSignal == 2) { if (note) note({{"もう青です。左右を確認して渡りましょう", "It is green already. Look both ways and cross"}, 1}); return true; }
  if (s->press(kerbLink->group, time)) emit(Event("button_pressed"));
  if (note) note({{"ボタンを押しました。青になるまで待ちましょう", "Button pressed. Wait for the green man"}, 1});
  return true;
}
void Drive::walkRules(double) {
  const Vec2 p = walker.pos;
  const Link *best = nullptr;
  kerbAway = 99;
  bool in = false;
  double nearest = 99;
  for (auto &l : people.links) {
    Vec2 r = p - l.cw.c;
    nearest = std::min(nearest, len(r));
    if (std::abs(r.x) > 20 || std::abs(r.z) > 20) continue;
    double across = std::abs(dot(r, leftOf(l.cw.dir))), along = std::abs(dot(r, l.cw.dir)) - l.cw.width / 2;
    bool on = across < l.cw.halfSpan && along < .4;
    double d = on ? 0 : std::hypot(std::max(0.0, across - l.cw.halfSpan), std::max(0.0, along));
    if (d < kerbAway) kerbAway = d, best = &l;
    in |= on;
  }
  walkSignal = best && kerbAway < 7 ? people.signalFor(*best, time) : -1;
  if (in && !onCrossing && walkSignal == 0) emit(Event("walk_on_red"));
  if (in && !onCrossing && walkSignal == 1) emit(Event("walk_on_flash"));
  kerbLink = in ? nullptr : best;
  bool road = !in && map->locateAny(p, walker.y).kind == Place::Road;
  if (road && !onRoad && watch) watch(Event("walk_off_crossing"));
  if (road && !onRoad && nearest < 45) advise(Event("walk_off_crossing"), 25);
  onCrossing = in, onRoad = road;
}

bool Drive::ignition() {
  if (par.kind == Kind::Bicycle || walking || ended() || (hasRoutine && !routine.complete())) return false;
  auto tell = [&](const char *ja, const char *en, int tone) { if (note) note({{ja, en}, tone}); };
  if (needsFuel() && fuel <= 0) return false;
  if (!cut) {
    if (car.speed() > 0.3) return tell("走行中はエンジンを切れません", "Stop before you turn the engine off", 2), false;
    cut = true;
    return tell("エンジンを切りました。もう一度 I でかかります", "Engine off. Press I to start it again", 0), false;
  }
  if (ownClutch() && car.mt != 0 && clutch < 0.5) return tell("クラッチを切ってから（Shift）I でかけましょう", "Clutch in (hold Shift), then press I", 2), false;
  if (!ownClutch() && last.brake < 0.3 && !last.handbrake) return tell("ブレーキをかけたまま（S）I でかけましょう", "Hold the brake (S), then press I", 2), false;
  cut = false, lugT = 0;
  return true;
}
/** The clutch pedal, an engine that stalls, and an engine that is off. */
void Drive::clutchStep(Input &in, double dt) {
  const bool own = ownClutch() && routine.complete();
  clutch = own ? in.clutch : 0;
  car.engaged = own ? clampd((0.8 - clutch) / 0.6, 0, 1) : 1;
  if (own) in.gear = 'D'; // the brake never selects reverse by itself
  if (own && !cut && car.mt != 0 && car.engaged > 0.6 && !walking) { // too slow for this gear, and not enough gas
    const int g = std::abs(car.mt);
    const bool lug = wheelRpm(car.mt, car.speed() * 3.6) < 480 && in.throttle < (g == 1 ? 0.10 : g == 2 ? 0.35 : 9);
    lugT = lug ? lugT + dt : 0;
    if (lugT > 0.3) {
      cut = true, lugT = 0;
      if (onEvent) onEvent("stall");
      if (note) note({{"エンストしました。クラッチを切って（Shift）I でかけ直しましょう", "The engine stalled. Clutch in (hold Shift), then press I"}, 2});
    }
  } else lugT = 0;
  if (!cut) return;
  if (in.throttle > 0.3 && !walking && time - cutTold2 > 5) {
    cutTold2 = time;
    if (note) note({{"エンジンが止まっています。ブレーキをかけて I でかけましょう", "The engine is off. Hold the brake and press I"}, 2});
  }
  in.throttle = 0;
  if (!in.gear) in.gear = car.gear == 'R' ? 'R' : 'D';
}

void Drive::step() {
  const double dt = DT;
  prev = {car.pos.x, car.pos.z, car.yaw};
  prevHeight = car.height;
  bool useKeys = !analogOn || (keys.any() && analog.throttle < 0.03 && analog.brake < 0.03);
  Input in = useKeys ? shaper.step(walking ? Keys{} : keys, dt) : analog;
  if (ended()) in = {0, 1, 0, true, 'D'};
  if (needsFuel() && fuel <= 0) in.throttle = 0; // it only rolls on
  if (hasRoutine && !routine.complete()) {
    bool hb = keys.hand || in.handbrake;
    if (hb && !prevHand && !routine.quick) routine.action('r', in.brake);
    prevHand = hb;
    routine.update(dt, in.brake, car.speed(), indicator, headYaw);
    if (routine.holds()) {
      if (in.throttle > 0.3) routine.nudge(time);
      last = in;
      in = {0, 1, in.steer, routine.parking, 'D'};
    }
    footStill = true;
    if (routine.complete() && set.lesson) course.start();
  }
  if (car.manual && hasRoutine && !routine.clutch && routine.inD && !geared) geared = true, car.mt = std::max(1, car.mt);
  clutchStep(in, dt);
  if (footStill && (!hasRoutine || routine.complete())) { // the brake is still held from starting the engine: that does not mean reverse
    if (keys.down) in.gear = 'D';
    else footStill = false;
  }
  if (walking) walk(dt), in = {0, 1, 0, true, 'D'};
  else if (heldOver) {
    if (keys.up || keys.down) in = {0, 1, 0, true, 'D'};
    else heldOver = false;
  }
  if (!(hasRoutine && routine.holds())) last = in;
  car.slope = map->gradeAt(car.pos, car.yaw, car.height);
  const Pose was{car.pos.x, car.pos.z, car.yaw};
  const double vxWas = car.vx;
  stepVehicle(car, in, par, dt, map->groundHeight(car.pos, car.height), friction(), car.slope);
  kerbs(dt, was, vxWas);
  steps++;
  time = steps * dt;
  if (headYaw > 0.6) look[1] = time;
  if (headYaw < -0.6) look[2] = time;

  // Everyone else
  Location at = map->locate(car.pos, car.height);
  std::vector<Traffic::Hazard> hz;
  if (walking && walker.bridge < 0 && map->locate(walker.pos, walker.y).kind != Place::Sidewalk) hz.push_back({walker.pos, walker.y});
  for (auto &p : people.peds)
    if (p.mode == PedMode::Down || p.mode == PedMode::Rising || p.mode == PedMode::Stagger || p.mode == PedMode::Return) hz.push_back({p.pose.p(), p.y});
  if (police.out && police.v < 3) hz.push_back({police.pose.p(), police.y});
  traffic.siren = police.active() && police.out, traffic.sirenAt = police.pose, traffic.sirenV = police.v;
  traffic.update(dt, time, {car.pos, car.yaw, car.vx, par.length, at.kind == Place::Intersection ? at.ix : "", par.kind == Kind::Bicycle, car.height}, [this](const std::string &id) { return people.crosswalkBusy(id); }, hz);
  boxes.clear(), movers.clear();
  auto low = [&](Vec2 p, double y) { return y - map->land(p) < 2.5; }; // what passes overhead does not concern people below
  if (low(car.pos, car.height)) {
    boxes.push_back(box());
    movers.push_back({car.pos, fwd(car.yaw) * car.vx + leftOfYaw(car.yaw) * car.vy});
  }
  for (auto &a : traffic.agents) if (low(a.pose.p(), a.y)) boxes.push_back({false, a.pose.p(), a.length / 2, a.width / 2, a.pose.yaw}), movers.push_back({a.pose.p(), fwd(a.pose.yaw) * a.v});
  if (police.out && low(police.pose.p(), police.y)) boxes.push_back(police.box()), movers.push_back({police.pose.p(), fwd(police.pose.yaw) * police.v});
  if (walking && low(walker.pos, walker.y)) boxes.push_back({false, walker.pos, 0.12, 0.12, walker.yaw});
  for (auto &kv : map->signals) if (kv.second.wanted) kv.second.serve(time);
  std::vector<BusAt> buses;
  for (auto &a : traffic.agents) {
    if ((a.style != "bus" && a.style != "minibus") || a.parked) continue;
    Vec2 q = a.pose.p() + fwd(a.pose.yaw) * (a.length / 2 - 0.9) + leftOfYaw(a.pose.yaw) * (a.width / 2 + 0.35);
    buses.push_back({a.id, {q.x, q.z, a.pose.yaw + PI / 2}, a.doors > 1.2 && a.doors < 14});
    a.boarding = people.boarding(a.id);
  }
  people.serve(buses, dt);
  people.update(dt, time, movers, boxes);
  collisionsStep();
  railStep(dt);
  barStep(dt);
  fuelStep(dt);
  skyStep(dt);
  conesStep(dt);
  lawStep(dt);
  moneyStep(dt);
  if (!set.lesson && !walking && police.state == Police::Idle) jobStep(dt);

  loc = map->locateAny(car.pos, car.height);
  if (loc.kind == Place::Road) lastLimit = loc.limit;
  else if (loc.kind == Place::Intersection && lastLimit > 0) loc.limit = lastLimit;
  if (par.kind == Kind::Scooter && (loc.kind == Place::Road || loc.kind == Place::Intersection || loc.kind == Place::Course)) loc.limit = std::min(loc.limit > 0 ? loc.limit : 30, 30.0);
  if (indicator && std::abs(wrap(car.yaw - indYaw)) > 1.05 && std::abs(car.steerAngle) < 0.04) setIndicator(0);
  if (!walking) monitors(dt); // on foot only the rules for people on foot count
  if (set.lesson && course.started) course.update(dt, time, {car.pos, car.yaw, car.vx, car.speed(), indicator, car.gear, corners(box()), last.handbrake, time - look[2]});
  if (guided() && course.started && !walking) tourStep(dt);
}

/** The way to the next place, and what only an examiner would notice. */
void Drive::tourStep(double dt) {
  Vec2 to;
  const bool road = loc.kind == Place::Road;
  if (steps % 24 == 0 && course.target(to)) {
    way.update(car.pos, car.yaw, car.height, road, to);
    const auto &n = way.next;
    const std::string key = n.ix + "/" + std::to_string(course.step);
    if (n.way && road && n.away < 170 && key != toldTurn && time > 1) {
      if (toldStep != course.step) toldStep = course.step, saidT = 0; // the new target is said first
      else if ((saidT += 24 * dt) > (n.away < 70 ? 1. : 3.)) toldTurn = key, saidT = 0, course.say(way.words(n), SayKind::Instruction);
    }
  }
  if (loc.kind == Place::Intersection) cornerV = std::max(cornerV, car.speed());
  if (!set.lesson->exam) return;
  double d;
  Aspect a;
  const ApproachDef *ap = upcoming(d, a);
  const Step *s = course.cur();
  const bool stopping = s && s->kind != "goto";
  // Green, the road ahead is free, and nothing happens
  static constexpr double SLOW_START = 7;
  const bool waits = ap && ap->signal && d < 9 && a == Aspect::Green && !indicator && car.speed() < .3 && (leadGap < 0 || leadGap > 12) && !mustBrake();
  startT = waits ? startT + dt : 0;
  if (startT > SLOW_START && startT - dt <= SLOW_START) emit(Event("slow_start"));
  // A free, straight road, and still far below the limit
  const bool free = road && !loc.bend && loc.limit >= 40 && !stopping && !indicator && fair(set.weather) && (leadGap < 0 || leadGap > 45) && !(ap && d < 90) && !mustBrake() && way.next.away > 90;
  slowT = free && car.speed() * 3.6 < loc.limit * .55 ? slowT + dt : free ? 0 : std::max(0., slowT - dt);
  if (slowT > 14) slowT = -30, emit(Event("slow_drive"));
}

void Drive::hit(const std::string &key, double v, const std::string &what) {
  auto it = contacts.find(key);
  if (walking || dead()) { contacts[key] = time; return; } // somebody touched your parked car: not your fault
  if (v > 0.3 && (it == contacts.end() || time - it->second > 0.75)) {
    damage = std::min(100.0, damage + std::max(0.0, v - 1) * 4);
    collisions++;
    lastHit = time, hitSpeed = v;
    if (v >= deadly()) death = Death::Crash, damage = 100;
    if (damage >= 100 && !wrecked) {
      wrecked = true;
      if (note) note({{"車が大破しました。R でやり直せます。", "The vehicle is wrecked. Press R to start again."}, 3});
    }
    contacts[key] = time;
    emit(Event("collision").str("what", what).num("impact", v));
  }
  contacts[key] = time;
}
void Drive::collisionsStep() {
  for (int i = 0; i < 3; i++) {
    bool any = false;
    Shape b = box();
    std::vector<const Obstacle *> near;
    map->obstacles.query(b.c, b.bound() + 0.5, [&](const Obstacle &o) { if (o.at(car.height)) near.push_back(&o); });
    Contact c;
    for (auto *o : near)
      if (collide(box(), o->shape, c)) any = true, hit("o" + std::to_string(o->id), resolveContact(car, c, par), o->tag);
    for (auto &a : traffic.agents) {
      if (std::abs(a.pose.x - b.c.x) > 7 || std::abs(a.pose.z - b.c.z) > 7 || std::abs(a.y - car.height) > 2.5) continue;
      if (!collide(box(), {false, a.pose.p(), a.length / 2, a.width / 2, a.pose.yaw}, c)) continue;
      any = true;
      double v = resolveContact(car, c, par);
      v = std::max(0.0, v + dot(fwd(a.pose.yaw) * a.v, c.normal));
      a.stunned = 4, a.v = 0;
      hit("a" + std::to_string(a.id), v, "vehicle");
    }
    if (!any) break;
  }
  Shape b = box();
  for (auto &x : barriers) {
    Contact c;
    if (std::abs(x.pos.x - b.c.x) < 7 && std::abs(x.pos.z - b.c.z) < 7 && collide(box(), {false, x.pos, 0.08, x.kind ? 0.5 : 0.65, x.yaw}, c)) hit("b" + std::to_string(&x - barriers.data()), resolveContact(car, c, par), "barrier");
  }
  b = box();
  for (auto &p : people.peds) {
    Vec2 q = p.pose.p();
    if (std::abs(q.x - b.c.x) > 4 || std::abs(q.z - b.c.z) > 4 || std::abs(p.y - car.height) > 2.5) continue;
    Vec2 cp = closestOnBox(q, b), n = q - cp;
    double d = len(n);
    if (d > 0.28) continue;
    if (d < 1e-6) n = q - b.c;
    n = n * (1 / std::max(len(n), 1e-9));
    Vec2 f = fwd(car.yaw), l = leftOfYaw(car.yaw), r = cp - car.pos, wv = f * car.vx + l * car.vy;
    Vec2 vc{wv.x + car.yawRate * r.z, wv.z - car.yawRate * r.x};
    double vn = dot(vc - p.vel, n);
    if (vn <= 0.05) continue;
    double rn = crossY(r, n), j = 1.15 * vn / (1 / par.mass + 1 / p.mass() + rn * rn / par.inertiaZ);
    wv = wv - n * (j / par.mass);
    car.vx = dot(wv, f), car.vy = dot(wv, l), car.yawRate -= rn * j / par.inertiaZ;
    bool down = people.impact(p, n * (j / p.mass()));
    if (walking) continue;
    if (vn > 5.5) { // 20 km/h and more: they will not get up again
      p.grave = true;
      if (police.call({"歩行者をはねた重大な人身事故", "You struck a pedestrian: a serious injury accident"})) called();
    } else if (down && time - struck.t > 60) struck = {car.pos, time, 0};
    if (vn > 0.4) hit("p" + std::to_string(p.id), vn, "pedestrian");
  }
}
const Service *Drive::service() const {
  if (set.lesson) return nullptr; // nothing is bought in lessons, challenges and exams
  if (!walking) return nullptr;
  for (auto [kind, reach] : {std::pair{Service::Fuel, 2.7}, {Service::Konbini, 2.0}, {Service::Vending, 1.7}, {Service::Phone, 1.9}})
    if (auto *v = map->service(walker.pos, kind, reach)) return v;
  return nullptr;
}
bool Drive::canFill(const Service &pump, Say &why) const {
  if (par.kind == Kind::Bicycle) why = {"自転車に燃料はいりません", "A bicycle needs no petrol"};
  else if (set.lesson || !useFuel) why = {"いまは給油の必要がありません", "You need no petrol now"};
  else if (dist(closestOnBox(pump.p, box()), pump.p) > 4.5) why = {"車を給油機のすぐ横に止めてください", "Park your vehicle right beside the pump"};
  else if (tank - fuel < 0.5) why = {"もう満タンです", "The tank is full already"};
  else return true;
  return false;
}
void Drive::fuelStep(double dt) {
  fresh = std::max(0.0, fresh - dt);
  if (toFill > 0) { // about as fast as a real pump, times four
    const double l = std::min(toFill, tank * dt / 14);
    fuel = std::min(tank, fuel + l), toFill -= l, filled += l;
    if (toFill <= 1e-6) {
      toFill = 0;
      const bool full = fuel > tank - 0.3;
      if (note) note({full ? Say{"満タンになりました。車に戻って F で乗りましょう", "The tank is full. Go back to your vehicle and press F"} : Say{"給油が終わりました。車に戻って F で乗りましょう", "Filled up. Go back to your vehicle and press F"}, 1});
      if (onEvent) onEvent("fuel_done");
    }
  }
  const double went = std::max(0.0, car.odometer - fuelOdo);
  fuelOdo = car.odometer;
  if (!needsFuel() || walking) return;
  fuel = std::max(0.0, fuel - went * tank / 40 / METRES_PER_LITRE);
  const int now = fuel <= 0 ? 3 : fuel < tank * VERY_LOW ? 2 : lowFuel() ? 1 : 0;
  if (now > fuelTold) {
    static const Say TELL[3] = {{"燃料が少なくなっています。地図の給油所へ行きましょう", "Fuel is running low. Go to a petrol station: it is marked on the map"}, {"燃料がもうほとんどありません。すぐに給油しましょう", "Almost out of fuel! Fill up right now"}, {"燃料がなくなりました", "You have run out of fuel"}};
    if (note) note({TELL[now - 1], now == 1 ? 2 : 3});
    if (onEvent) onEvent(now == 3 ? "fuel_empty" : "fuel_low");
    if (watch) watch(Event(now == 3 ? "fuel_empty" : "fuel_low"));
  }
  fuelTold = now;
  // Rolled up to a pump with the last drop? Then it is not over yet.
  const bool pump = map->service(car.pos, Service::Fuel, 8);
  dryT = fuel <= 0 && car.speed() < 0.4 && !pump ? dryT + dt : 0;
  if (dryT > 1.5) dry = true;
}
/** The bars at a level crossing. From outside one stops you, or breaks when you are fast; from inside it gives way (閉じ込められたら押して出る). */
void Drive::barStep(double dt) {
  const double high = par.kind == Kind::Car ? 1.45 : 1.6;
  if (steps % 120 == 0) walking ? railway.change(walker.pos, walker.yaw) : railway.change(car.pos, car.yaw);
  for (auto &c : railway.crossings) {
    if (!c.real) continue;
    const double far = dist(c.c, walking ? walker.pos : car.pos);
    if (far > c.reach + c.half + 14) {
      if (far > 90 && !c.shut()) for (auto &b : c.bar) b = {};
      if (std::none_of(c.bar, c.bar + 4, [](auto &b) { return b.broken; })) continue;
    }
    for (int i = 0; i < 4; i++) {
      auto &b = c.bar[i];
      if (b.broken) { // swings on its post and comes to rest
        b.swing += b.rate * dt, b.rate -= (b.swing > 1.35 ? (b.swing - 1.35) * 160 + b.rate * 16 : b.rate * 3) * dt;
        continue;
      }
      const Vec2 g = c.go(i);
      const double L = c.barReach(i, high);
      if (walking) { // on foot you can slip out, but not in
        const double reach = c.barReach(i, 1.7);
        const Shape q = c.barBox(i, reach);
        const double d = dot(walker.pos - q.c, g), side = std::abs(dot(walker.pos - q.c, leftOf(g)));
        if (reach > 0.4 && side < reach / 2 && d < 0 && d > -0.3 && dot(fwd(walker.yaw), g) > 0) walker.pos = walker.pos - g * (0.3 + d);
        continue;
      }
      Contact k;
      const bool under = collide(box(), c.barBox(i, c.barLength()), k);
      if (L < 0.4 || b.over) { b.over = under && L < c.barLength(); continue; } // still up, or it came down on the roof
      if (!collide(box(), c.barBox(i, L), k)) continue;
      const double v = dot(fwd(car.yaw) * car.vx + leftOfYaw(car.yaw) * car.vy, g), into = std::abs(v);
      const std::string key = "bar" + c.road + std::to_string(i);
      if (std::abs(dot(car.pos - c.c, c.dir)) < c.reach) { // locked in: push it open
        if (into < 0.05) continue;
        b.broken = true, b.way = v < 0 ? -1 : 1, b.rate = std::max(1.2, into * 0.7);
        car.vx *= 0.8, damage = std::min(100.0, damage + 3), hitSpeed = 2.5, lastHit = time;
        emit(Event("barrier_pushed"));
      } else if (into > 5.5) { // faster than 20 km/h: the bar snaps
        b.broken = true, b.way = v < 0 ? -1 : 1, b.rate = into * 0.7;
        car.vx *= par.kind == Kind::Car ? 0.72 : 0.45;
        hit(key, std::min(into * (par.kind == Kind::Car ? 0.45 : 0.7), 7.0), "crossing barrier");
        emit(Event("barrier_broken"));
        if (note) note({{"遮断機を壊しました。電車が来ます。止まらずに出てください", "You broke the barrier. A train is coming: get off the track"}, 3});
      } else hit(key, resolveContact(car, k, par), "crossing barrier");
    }
  }
}
/** Trains: who is in the way, and what happens to those who are. */
void Drive::railStep(double dt) {
  if (!railway.has) return;
  auto on = [&](const RailCrossing &c, Vec2 p, double r) { return std::abs(dot(p - c.c, c.dir)) < c.band + r && std::abs(dot(p - c.c, leftOf(c.dir))) < c.walk + r; };
  railway.update(dt, [&](const RailCrossing &c) {
    if (on(c, box().c, par.length / 2 - 0.2) || (walking && on(c, walker.pos, 0.2)) || (police.out && on(c, police.pose.p(), 2))) return true;
    for (auto &a : traffic.agents) if (on(c, a.pose.p(), a.length / 2 - 0.2)) return true;
    for (auto &p : people.peds) if (on(c, p.pose.p(), 0.1)) return true;
    return false;
  });
  const Train *t = nullptr;
  int i = 0;
  if (!dead() && railway.nearest(car.pos, t, i) < par.length && car.height < railway.line(*t).y + 2.5) {
    for (int k = std::max(0, i - 1); k <= std::min(t->cars - 1, i + 1) && !dead(); k++) {
      Contact c;
      if (!collide(box(), railway.box(*t, k), c)) continue;
      const double yaw = railway.carriage(*t, k).yaw, hitV = resolveContact(car, c, par);
      if (t->v > 1) { // thrown along by the train
        Vec2 out = car.pos - railway.carriage(*t, k).p(), side = leftOfYaw(yaw);
        double lr = dot(out, side) < 0 ? -1 : 1;
        Vec2 push = fwd(yaw) * (t->v * 0.8) + side * (lr * 3.5);
        car.vx = dot(push, fwd(car.yaw)), car.vy = dot(push, leftOfYaw(car.yaw)), car.yawRate = 2.2 * lr;
        damage = 100, hitSpeed = t->v, lastHit = time;
        if (!walking) death = Death::Train, emit(Event("train_accident"));
      } else hit("train", hitV, "train");
    }
  }
  if (walking && !dead() && railway.nearest(walker.pos, t, i) < 0.3) {
    if (t->v > 1) death = Death::Train, hitSpeed = t->v, walker.v = 0, emit(Event("train_accident"));
    else {
      Pose q = railway.carriage(*t, i);
      Vec2 side = leftOfYaw(q.yaw);
      double d = dot(walker.pos - q.p(), side);
      walker.pos = walker.pos + side * ((d < 0 ? -1 : 1) * (Railway::WIDTH / 2 + 0.31) - d);
    }
  }
  // Stopped on the track: never go in before there is room for you on the far side
  const RailCrossing *at = walking ? nullptr : railway.at(car.pos, 0);
  stuckT = at && on(*at, box().c, par.length / 2 - 0.4) && car.speed() < 0.4 ? stuckT + dt : 0;
  if (stuckT > 3 && stuckT - dt <= 3) emit(Event("railroad_blocked"));
}
void Drive::called() {
  job = {}, struck.t = -99;
  if (note) note({{"警察が出動しました", "The police are on their way"}, 3});
  if (onEvent) onEvent("police_called");
}
void Drive::lawStep(double dt) {
  // Hit somebody and drive on: stop for three seconds where it happened, or they come for that too
  if (time - struck.t < 60) {
    if (walking || car.speed() < 0.3) struck.stood += dt;
    if (struck.stood > 3) struck.t = -99;
    else if (dist(car.pos, struck.at) > 40 && police.call({"ひき逃げ（救護義務違反）", "Hit and run: you did not stop to help"})) called();
  }
  if (police.active() && police.out && !walking) {
    Contact c;
    if (std::abs(police.y - car.height) < 2.5 && collide(box(), police.box(), c)) resolveContact(car, c, par), police.arrest({"パトカーに接触しました", "You ran into the patrol car"});
  }
  if (wrecked) police.arrest({"車が動かなくなったところを確保されました", "Your vehicle was wrecked and the police detained you"});
  police.update(dt, walking ? Pose{walker.pos.x, walker.pos.z, walker.yaw} : Pose{car.pos.x, car.pos.z, car.yaw}, car.speed(), walking ? walker.y : car.height, walking, traffic.agents, people.peds);
  if (police.state == Police::Arrested && !arrestTold) {
    arrestTold = true;
    if (onEvent) onEvent("police_arrest");
  }
}
void Drive::reset() {
  if (walking || dead() || police.state == Police::Arrested) return;
  const Road *best = nullptr;
  Vec2 pos;
  double yaw = 0, bd = INF;
  for (auto &r : map->roads) {
    double s = clampd(dot(car.pos - r.start, r.dir), 6, r.length - 6);
    int side = dot(fwd(car.yaw), r.dir) >= 0 ? 1 : -1;
    Vec2 p = r.start + r.dir * s + r.left * (side * (r.lanes - 0.5) * r.laneWidth);
    if (dist(p, car.pos) < bd) bd = dist(p, car.pos), best = &r, pos = p, yaw = yawOf(r.dir * side);
  }
  if (!best) return;
  Vehicle n;
  n.pos = pos, n.yaw = yaw, n.height = map->groundHeight(pos, car.height), n.manual = car.manual, n.odometer = car.odometer;
  car = n;
  prev = {pos.x, pos.z, yaw}, prevHeight = n.height;
  shaper.out = {};
  if (ownClutch()) car.mt = 0;
  wheelZok = false;
  if (wrecked) wrecked = false, damage = 0;
}

const ApproachDef *Drive::upcoming(double &out, Aspect &as) const {
  Vec2 f = fwd(car.yaw), p = front();
  const ApproachDef *best = nullptr;
  for (auto &a : map->approaches) {
    if ((!a.signal && !a.stop) || dot(f, a.dir) < 0.7) continue;
    Vec2 r = p - a.line;
    double d = -dot(r, a.dir);
    if (d < -2 || d > 90 || std::abs(dot(r, leftOf(a.dir))) > a.half + 1.5 || (best && out <= d)) continue;
    best = &a, out = d;
    if (a.signal) as = map->signals.at(a.ix).aspect(a.group, time);
  }
  return best;
}

bool Drive::mustBrake() const {
  if (police.active()) return true;
  if (leadGap >= 0 && leadGap < std::max(guide, 12.0)) return true;
  double d;
  Aspect as = Aspect::Red;
  if (const ApproachDef *a = upcoming(d, as); a && d < 45 && (a->stop || as != Aspect::Green)) return true;
  const Vec2 f = fwd(car.yaw), p = front();
  auto near = [&](Vec2 q, double wide) { double al = dot(q - p, f); return al > -2 && al < 35 && std::abs(dot(q - p, leftOf(f))) < wide; };
  for (auto &q : people.peds) if (std::abs(q.y - car.height) < 2.5 && near(q.pose.p(), q.mode == PedMode::Walk ? 2.2 : 5)) return true;
  for (auto &a : traffic.agents) if (std::abs(a.y - car.height) < 2.5 && near(a.pose.p(), 3)) return true;
  for (auto &r : rails) if (near(r.line, 4)) return true;
  if (auto *c = railway.at(car.pos, 2); c && c->shut()) return true;
  for (auto &b : barriers) if (near(b.pos, 2)) return true;
  return false;
}

/** Is a vehicle following closely enough to run into you? */
bool Drive::behind() const {
  const Vec2 f = fwd(car.yaw);
  for (auto &a : traffic.agents) {
    double al = dot(a.pose.p() - car.pos, f);
    if (al < 0 && al > -25 && std::abs(dot(a.pose.p() - car.pos, leftOf(f))) < 2 && std::cos(a.pose.yaw - car.yaw) > 0.7 && std::abs(a.y - car.height) < 2.5) return true;
  }
  return false;
}
/** 駐停車禁止場所: may nobody stop here? */
bool Drive::noStopping(Vec2 p, Say &why) const {
  Location l = map->locateAny(p, car.height);
  if (l.kind == Place::Intersection) return why = {"交差点の中です", "This is inside a junction"}, true;
  if (l.kind != Place::Road) return false;
  const Road *r = map->road(l.road);
  double s = dot(p - r->start, r->dir), ends = par.length / 2 + 5;
  if (map->inTunnel(p) > 0.3) return why = {"トンネルの中は駐停車禁止です", "No stopping in a tunnel"}, true;
  for (auto &c : map->crosswalks) if (dist(c.c, p) < 25 && std::abs(dot(p - c.c, c.dir)) < c.width / 2 + ends && std::abs(dot(p - c.c, leftOf(c.dir))) < c.halfSpan + 2) return why = {"横断歩道から5m以内は駐停車禁止です", "No stopping within 5 m of a crosswalk"}, true;
  if (s < ends || s > r->length - ends) return why = {"交差点から5m以内は駐停車禁止です", "No stopping within 5 m of a junction"}, true;
  for (auto &c : railway.crossings) if (c.road == l.road && dist(c.c, p) < par.length / 2 + 12) return why = {"踏切から10m以内は駐停車禁止です", "No stopping within 10 m of a level crossing"}, true;
  for (auto &b : busStops) if (dist(b, p) < par.length / 2 + 10) return why = {"バス停から10m以内は駐停車禁止です", "No stopping within 10 m of a bus stop"}, true;
  return false;
}

void Drive::monitors(double dt) {
  const double v = car.speed(), kmh = v * 3.6;
  const Vec2 f = fwd(car.yaw), p = front();
  auto since = [&](int s) { return indicator == s || time - indOn[s] <= 3; };
  // Stop lines and signals
  for (size_t i = 0; i < aps.size(); i++) {
    const ApproachDef &a = map->approaches[i];
    if (!a.signal && !a.stop) continue;
    Ap &s = aps[i];
    Vec2 r = p - a.line;
    if (std::abs(r.x) > 40 || std::abs(r.z) > 40) { s = {}; continue; }
    double d = dot(r, a.dir);
    bool rel = dot(f, a.dir) > 0.5 && std::abs(dot(r, leftOf(a.dir))) <= a.half + 0.75;
    const Signal *c = a.signal ? &map->signals.at(a.ix) : nullptr;
    Aspect as = c ? c->aspect(a.group, time) : Aspect::Green;
    if (s.arrow) {
      double dy = wrap(car.yaw - s.yaw);
      // Judged by the way you go, not by the clock: you may have to wait in the junction for people
      const double gone = dist(car.pos, s.from);
      bool done = dy < -0.6 || dy > 0.6 || gone > 32 || (gone > 14 && loc.kind == Place::Road);
      int went = dy < -0.6 ? 4 : dy > 0.6 ? 2 : 1;
      if (done && (s.arrow & went)) s.arrow = 0;
      else if (done) s.arrow = 0, emit(Event("red_light_violation").num("kmh", s.v * 3.6));
    }
    if (rel && d >= -10 && d <= 0.5) s.minV = std::min(s.minV, v);
    else if (!rel || d < -10) s.minV = INF;
    if (c && rel && d >= -25 && d <= 0.5 && v < 0.4 && as == Aspect::Red) s.waited = true;
    else if (!rel || d < -30) s.waited = false;
    if (rel && s.has && s.d < 0 && d >= 0 && car.vx > 0) {
      if (c) {
        if (as == Aspect::Green && s.waited) goodAct("line" + std::to_string(i), {"赤信号でしっかり停止", "Waited at the red light"});
        s.waited = false, lineAt = time;
        if (as == Aspect::Red && c->arrow(a.group, time, 7)) s.arrow = c->phaseAt(time).ways, s.from = car.pos, s.yaw = car.yaw, s.v = v;
        else if (as == Aspect::Red) emit(Event("red_light_violation").num("kmh", kmh));
        else if (as == Aspect::Yellow) emit(Event("entered_on_yellow"));
      } else {
        for (auto &o : traffic.agents) { // out in front of somebody on the main road
          Vec2 g = fwd(o.pose.yaw), r = p + a.dir * 4 - o.pose.p();
          double al = dot(r, g);
          if (o.v > 4 && std::abs(dot(g, a.dir)) < 0.5 && al > 2 && al / o.v < 2 && std::abs(dot(r, leftOf(g))) < 3 && std::abs(o.y - car.height) < 2.5) { emit(Event("priority_violation")); break; }
        }
        double m = s.minV == INF ? v : s.minV;
        emit(Event(m <= 0.5 ? "stop_sign_compliance" : "stop_sign_violation").num("min", m * 3.6));
      }
      s.minV = INF;
    }
    s.has = rel, s.d = d;
  }
  for (auto &r : rails) {
    Vec2 q = p - r.line;
    double d = dot(q, r.dir);
    bool rel = dot(f, r.dir) > 0.5 && std::abs(dot(q, leftOf(r.dir))) <= r.half + 0.5;
    if (rel && d >= -10 && d <= 0.5) r.minV = std::min(r.minV, v);
    if (rel && r.has && r.d < 0 && d >= 0 && car.vx > 0) {
      double m = r.minV == INF ? v : r.minV;
      if (railway.crossings[(size_t)(&r - rails.data()) / 2].shut()) emit(Event("railroad_closed_entry"));
      else
      emit(Event(m <= 0.5 ? "railroad_stop_compliance" : "railroad_stop_violation").num("min", m * 3.6));
      r.minV = INF;
    }
    if (!rel || d < -10) r.minV = INF;
    r.has = rel, r.d = d;
  }
  // A word of warning before anything goes wrong (never in a test)
  if (say && steps % 12 == 0 && set.coach > (set.lesson ? 0 : 1) && !(set.lesson && (set.lesson->test() || set.lesson->challenge() || course.status))) {
    Say x;
    if (coach.look(*this, x)) say(x, SayKind::Warning);
  }
  // Harsh braking
  double along = car.vx >= 0 ? car.axLong : -car.axLong;
  if (along <= -6.5 && v > 1) { // harder than a passenger can bear, from a real speed, for no reason
    if (brakeT == 0) brakeFrom = v;
    brakeT += dt;
    if (!brakeOn && brakeT >= 0.5) brakeOn = true, brakeFrom * 3.6 > 30 && !mustBrake() ? emit(Event("hard_braking").num("behind", behind())) : void();
  } else if (along > -5) brakeT = 0, brakeOn = false;
  // Speed limit
  if (loc.limit > 0 && kmh > loc.limit) {
    over += dt, under = 0, maxV = std::max(maxV, kmh);
    if (speeding && !set.lesson && over >= 12) over = 1, advise(Event("speeding_start").num("limit", loc.limit), 11);
    if (!speeding && over >= 1) speeding = true, maxV = kmh, limitStart = loc.limit, emit(Event("speeding_start").num("limit", loc.limit));
  } else {
    over = 0;
    if (speeding && (under += dt) >= 1) speeding = false, emit(Event("speeding_end").num("limit", limitStart).num("max", maxV));
  }
  // Off the road, wrong side, lane changes
  bool isOff = (loc.kind == Place::Sidewalk && std::isnan(map->entrance(car.pos))) || loc.kind == Place::Offroad; // to a station or a store the way leads over the pavement
  if (isOff && !off && v > 0.5) off = true, emit(Event("off_road_start").num("walk", loc.kind == Place::Sidewalk));
  else if (!isOff && off) off = false, emit(Event("off_road_end"));
  bool wrong = false;
  if (loc.kind == Place::Road && loc.side && v > 1 && car.vx > 0) {
    double tr = dot(f, map->road(loc.road)->dir);
    wrong = std::abs(tr) > 0.5 && (tr > 0 ? 1 : -1) != loc.side;
    if (wrong) // going round a vehicle that has broken down is allowed
      for (auto &a : traffic.agents) {
        double al = a.parked ? dot(a.pose.p() - car.pos, f) : 99;
        if (al > -12 && al < 20 && std::abs(dot(a.pose.p() - car.pos, leftOf(f))) < 6) wrong = false;
      }
  }
  if (wrong) {
    wrongT += dt;
    if (!wrongSide && wrongT >= 0.5) {
      bool past = false; // beside or behind somebody going your way: this is overtaking
      for (auto &a : traffic.agents) {
        double al = dot(a.pose.p() - car.pos, f);
        past |= al > -6 && al < 18 && std::abs(dot(a.pose.p() - car.pos, leftOf(f))) < 5 && std::cos(a.pose.yaw - car.yaw) > 0.7 && a.v > 1;
      }
      wrongSide = true;
      emit(past && map->road(loc.road)->yellow ? Event("overtaking_prohibited") : Event("wrong_side_start"));
    }
  } else {
    wrongT = 0;
    if (wrongSide) wrongSide = false, emit(Event("wrong_side_end"));
  }
  if (loc.kind == Place::Road && loc.side && loc.lane) {
    if (hasLane && lastLane.road == loc.road && lastLane.side == loc.side && lastLane.lane != loc.lane) {
      int side = loc.lane > lastLane.lane ? 2 : 1;
      emit(Event("lane_change").num("side", side));
      if (!since(side)) emit(Event("lane_change_without_signal"));
    }
    hasLane = true, lastLane = loc;
  } else if (loc.kind != Place::Road) hasLane = false;
  // Turning at junctions
  std::string ix = loc.kind == Place::Intersection && !loc.bend ? loc.ix : "";
  if (steps % 12 == 0) {
    yawHist.push_back({time, car.yaw});
    while (yawHist.size() > 1 && time - yawHist[0].first > 2.5) yawHist.erase(yawHist.begin());
  }
  if (!ix.empty() && turnIx.empty()) turnIx = ix, turnYaw = yawHist.empty() ? car.yaw : yawHist[0].second, turnSig = since(1) ? 1 : since(2) ? 2 : 0, reminded = false;
  else if (!turnIx.empty()) {
    double d = wrap(car.yaw - turnYaw);
    int turn = d > 0 ? 1 : 2;
    if (!ix.empty()) {
      if (!reminded && std::abs(d) > 0.25 && v > 0.5 && turnSig != turn && indicator != turn) {
        reminded = true;
        if (note) note({{"合図を出しましょう（Q 左・E 右）", "Indicate your turn (Q left, E right)"}, 2, true});
      }
    } else {
      if (std::abs(d) > 0.6 && v > 0.5) {
        emit(Event("turn").num("side", turn));
        if (set.lesson && set.lesson->exam && cornerV * 3.6 > (turn == 1 ? 25 : 32)) emit(Event("turn_too_fast").num("kmh", cornerV * 3.6));
        if (turnSig != turn) emit(Event("turn_without_signal").num("side", turn));
        else if (const Road *r = map->road(lastLane.road); r && r->lanes > 1 && lastLane.lane && lastLane.lane != (turn == 1 ? 1 : r->lanes)) emit(Event("turn_wrong_lane").num("side", turn));
      }
      turnIx.clear(), cornerV = 0;
    }
  }
  // Turning right across somebody who is coming straight on
  if (ix.empty()) cutTold = false;
  else if (!cutTold && v > 1.5 && wrap(car.yaw - turnYaw) < -0.45) {
    cutTold = true;
    for (auto &a : traffic.agents) {
      const PathEl &e = map->lanes[(size_t)a.el];
      int turn = !e.lane ? e.turn : a.planned >= 0 ? map->lanes[(size_t)a.planned].turn : 0;
      Vec2 g = fwd(a.pose.yaw), r = car.pos - a.pose.p();
      double al = dot(r, g) - a.length / 2;
      if (turn != 2 && a.v > 4 && dot(g, fwd(turnYaw)) < -0.8 && al > 0 && al / a.v < 2.2 && std::abs(dot(r, leftOf(g))) < 3.5) { emit(Event("right_turn_cut")); break; }
    }
  }
  // Standing where nobody may wait: in the junction, behind a queue
  bool queue = false;
  if (!ix.empty() && v < 0.4 && indicator != 2)
    for (auto &a : traffic.agents) {
      Vec2 r = a.pose.p() - car.pos;
      double al = dot(r, f);
      queue |= al > 0 && al < par.length / 2 + a.length / 2 + 6 && std::abs(dot(r, leftOf(f))) < 1.6 && std::cos(a.pose.yaw - car.yaw) > 0.7 && a.v < 0.5;
    }
  blockT = queue ? blockT + dt : 0;
  if (blockT > 4 && blockT - dt <= 4) emit(Event("junction_blocked"));
  // Bicycles are owed a metre and more
  if (v > 25 / 3.6)
    for (auto &a : traffic.agents) {
      if (a.style != "bicycle" || std::abs(a.y - car.height) > 2.5) continue;
      Vec2 r = a.pose.p() - box().c;
      if (std::abs(dot(r, f)) > par.length / 2 || std::cos(a.pose.yaw - car.yaw) < 0.7 || v < a.v + 1) continue;
      double room = std::abs(dot(r, leftOf(f))) - par.width / 2 - 0.3;
      auto it = beside.find(a.id);
      if (room < 1 && (it == beside.end() || time - it->second > 10)) beside[a.id] = time, emit(Event("cyclist_too_close").num("d", std::max(0.0, room)));
    }
  // 警笛: only in danger
  if (horn && par.kind != Kind::Bicycle) {
    if (hornT == 0) hornNeed = false;
    hornNeed |= mustBrake() || time - lastHit < 5;
    hornT += dt;
  } else {
    if (hornT > 0.15 && !hornNeed) {
      if (++horns % 3 == 0) emit(Event("horn_misuse"));
      else if (note) note({{"クラクションは危険をさけるときだけ使います", "The horn is only for avoiding danger"}, 2, true});
    }
    hornT = 0;
  }
  // The vehicle in front
  leadGap = -1;
  double leadV = 0;
  for (auto &a : traffic.agents) {
    Vec2 r = a.pose.p() - car.pos;
    double al = dot(r, f);
    if (al <= 0 || al > 80 || std::abs(dot(r, leftOf(f))) > 1.6 || std::cos(a.pose.yaw - car.yaw) < 0.7 || std::abs(a.y - car.height) > 2.5 + al * 0.1) continue;
    double g = al - par.bodyCentre - par.length / 2 - a.length / 2;
    if (leadGap < 0 || g < leadGap) leadGap = std::max(0.0, g), leadV = a.v;
  }
  (void)leadV;
  double wet = fair(set.weather) ? 1 : 2;
  guide = guideGap(kmh, wet);
  bool moving = leadGap >= 0 && v >= 20 / 3.6;
  if (moving && leadGap < guide) {
    warnT += dt;
    if (!warned && warnT >= 1.5 && time - lastWarn > 20) warned = true, lastWarn = time, emit(Event("following_close").num("gap", leadGap).num("guide", guide));
  } else if (!moving || leadGap > guide * 1.1) warnT = 0, warned = false;
  if (moving && leadGap < guide * 0.5 && leadGap / std::max(car.vx, 0.1) < 1.5 * wet) {
    closeT += dt;
    if (!tail && closeT >= 3) tail = true, emit(Event("tailgating_start").num("gap", leadGap).num("guide", guide).num("kmh", kmh));
  } else if (!moving || leadGap > guide * 0.7) {
    if (tail) emit(Event("tailgating_end"));
    tail = false, closeT = 0;
  }
  if (par.kind == Kind::Bicycle) {
    bool on = loc.kind == Place::Sidewalk && v > 0.5;
    if (on && kmh > 10) {
      if ((cycleT += dt) >= 3 && !cycleOn) cycleOn = true, emit(Event("cycle_sidewalk_fast").num("kmh", kmh));
    } else if (!on || kmh < 8) cycleT = 0, cycleOn = false;
  }
  // People at crossings
  for (size_t i = 0; i < people.links.size(); i++) {
    const Link &l = people.links[i];
    Vec2 r = p - l.cw.c;
    if (std::abs(r.x) > 15 || std::abs(r.z) > 15) { cws[i].in = false; continue; }
    bool in = std::abs(dot(r, leftOf(l.cw.dir))) <= l.cw.halfSpan + 0.5 && std::abs(dot(r, l.cw.dir)) <= l.cw.width / 2;
    int n = 0;
    const int sig = people.signalFor(l, time);
    const double before = dot(r, l.cw.dir) * (dot(f, l.cw.dir) > 0 ? -1 : 1) - l.cw.width / 2; // metres still to go
    if (!in && v < 0.4 && before > 0 && before < 12 && std::abs(dot(f, l.cw.dir)) > 0.7 && std::abs(dot(r, leftOf(l.cw.dir))) <= l.cw.halfSpan + 0.5)
      for (auto *q : people.at(i)) if (q->mode == PedMode::Cross) cws[i].gaveAt = time;
    if (in && !cws[i].in && v > 1) {
      for (auto *q : people.at(i)) n += q->mode == PedMode::Cross || q->mode == PedMode::Down || q->mode == PedMode::Stagger || q->mode == PedMode::Rising || (q->mode == PedMode::Wait && (sig < 0 || sig == 2));
      if (n) emit(Event("pedestrian_yield_violation").num("n", n));
      else if (cws[i].gaveAt >= 0 && (sig < 0 || cws[i].gaveAt > lineAt)) goodAct("walk" + std::to_string(i), {"歩行者にゆずりました", "Gave way to people crossing"});
    }
    if (in || time - cws[i].gaveAt > 40) cws[i].gaveAt = -1;
    cws[i].in = in;
  }
  if (v > 2) {
    Shape b = box();
    for (auto &q : people.peds) {
      if (std::abs(q.pose.x - b.c.x) > 6 || std::abs(q.pose.z - b.c.z) > 6 || std::abs(q.y - car.height) > 2.5) continue;
      double d = dist(closestOnBox(q.pose.p(), b), q.pose.p()) - 0.3;
      auto it = nearMiss.find(q.id);
      if (d < 1 && d > 0.02 && (it == nearMiss.end() || time - it->second > 5)) nearMiss[q.id] = time, emit(Event("pedestrian_near_miss").num("d", d));
    }
  }
  // Wheels on the narrow course
  CourseHit c;
  if (v >= 0.2 && map->courseAt(car.pos, c)) {
    int i = 0;
    for (double ax : {par.cgToFront, -par.cgToRear})
      for (int s : {1, -1}) {
        i++;
        CourseHit h;
        Vec2 w = car.pos + f * ax + leftOf(f) * (s * (par.trackWidth / 2 + (par.kind == Kind::Car ? 0.1 : 0)));
        if (!map->courseAt(w, h) || h.paved || h.piece != c.piece) continue;
        std::string k = h.piece->id + std::to_string(i);
        auto it = wheels.find(k);
        if (it != wheels.end() && time - it->second < 2.5) continue;
        wheels[k] = time;
        emit(Event(h.over > 0.25 ? "wheel_off_course" : "wheel_touch_edge").str("ja", h.piece->nameJa));
      }
  }
  // Lights
  if (dark() && !lights && v > 1.5 && par.kind != Kind::Bicycle) {
    if ((darkT += dt) > 4 && !darkWarned) darkWarned = true, emit(Event("headlights_off_in_dark"));
  } else if (lights) darkT = 0, darkWarned = false;
  bool facing = false;
  if (lights == 2)
    for (auto &a : traffic.agents) {
      Vec2 r = a.pose.p() - car.pos;
      double al = dot(r, f);
      facing |= al > 5 && al < 120 && std::abs(r.x * f.z - r.z * f.x) < 12 && dot(fwd(a.pose.yaw), f) < -0.7;
    }
  glareT = facing ? glareT + dt : 0;
  if (glareT > 1.5 && time - lastGlare > 10) lastGlare = time, emit(Event("high_beam_glare"));
}

void Drive::advise(const Event &e, double gap) {
  if (!say || set.lesson || set.coach < 2) return;
  auto t = teaching(e.type, e.g("limit"));
  if (!t.what.en.empty() && coach.may(e.type, time, gap)) say({t.what.ja + t.how.ja, t.what.en + " " + t.how.en}, SayKind::Warning);
}
// ── Kerbs, grass, cones ──

/** Each wheel feels the ground it stands on. A kerb takes speed, throws the car up, and stops a slow one. */
void Drive::kerbs(double dt, const Pose &was, double vxWas) {
  const bool two = par.kind != Kind::Car;
  double z[4];
  int soft = 0;
  auto feel = [&] {
    soft = 0;
    for (int i = 0; i < 4; i++) {
      bool s;
      Vec2 f = fwd(car.yaw), p = car.pos + f * (i < 2 ? par.cgToFront : -par.cgToRear) + leftOf(f) * (two ? 0 : (i % 2 ? -1 : 1) * par.trackWidth / 2);
      z[i] = map->wheelHeight(p, s, car.height), soft += s;
    }
  };
  feel();
  if (!wheelZok) std::copy(z, z + 4, wheelZ), wheelZok = true;
  double climb = 0, most = 0, front = 0, side = 0;
  for (int i = 0; i < 4; i++) {
    double d = z[i] - wheelZ[i];
    if (std::abs(d) < 0.04) continue;
    climb += std::max(0.0, d), most = std::max(most, std::abs(d));
    front += (i < 2 ? 1 : -1) * d, side += (i % 2 ? -1 : 1) * d;
  }
  if (most > 0) {
    double v = car.speed();
    // Slow and without much accelerator, the wheel does not get over the edge.
    if (climb > 0.04 && v < 1.7 && car.drive < 0.55) {
      car.pos = was.p(), car.yaw = was.yaw, car.vx = -0.2 * vxWas, car.vy = 0, car.yawRate = 0;
      if (v > 0.25 && time - kerbSaid > 6) {
        kerbSaid = time;
        if (note && !walking) note({{"縁石です。ハンドルを切り直すか、アクセルを踏み込むと乗り越えます", "That is a kerb. Steer away from it, or press the accelerator harder to climb it"}, 2, true});
      }
      if (v > 0.4) kerbHit = v, emit(Event("kerb").num("v", v));
      return;
    }
    if (climb > 0) {
      double e = std::max(0.0, v * v - 2 * 9.81 * climb / (two ? 2 : 4) * 3), k = v > 1e-3 ? std::sqrt(e) / v : 1;
      k = std::max(k, 0.72);
      car.vx *= k, car.vy *= k;
    }
    double kick = std::min(1.0, 0.25 + v / 9);
    car.pitchVel += clampd(front, -.3, .3) * 2.6 * kick, car.rollVel += clampd(side, -.3, .3) * 2.2 * kick, car.heightVel += climb * 1.3 * kick;
    if (v > 0.5) {
      kerbHit = v, emit(Event("kerb").num("v", v));
      if (climb > 0.08 && v > 7.5) damage = std::min(99.0, damage + (v - 7.5) * 0.8);
    }
  }
  std::copy(z, z + 4, wheelZ);
  car.tilt = clampd(((z[0] + z[1]) - (z[2] + z[3])) / 2 / (par.cgToFront + par.cgToRear), -.12, .12);
  car.cant = two ? 0 : clampd(((z[0] + z[2]) - (z[1] + z[3])) / 2 / par.trackWidth, -.12, .12);
  // Grass is soft: it slows you down and shakes the car
  double v = car.speed();
  if (soft && v > 0.3) {
    double k = std::max(0.0, v - soft / 4.0 * (0.8 + v * 0.10) * dt) / v;
    car.vx *= k, car.vy *= k;
    car.heightVel += std::sin(car.odometer * 5.1) * std::sin(car.odometer * 1.7) * std::min(v, 8.0) * soft * 0.07 * dt * 10;
    car.rollVel += std::sin(car.odometer * 3.3) * std::min(v, 8.0) * soft * 0.004 * dt * 60;
  }
}
/** Bend markers round the practice curves and small roadworks at the kerb, somewhere else on every drive. */
void Drive::works() {
  cones.clear(), barriers.clear();
  auto free = [&](Vec2 p, double r) {
    bool ok = true;
    map->obstacles.query(p, r + 1, [&](const Obstacle &o) {
      Contact c;
      if (collide({false, p, r, r, 0}, o.shape, c)) ok = false;
    });
    return ok;
  };
  for (auto &c : map->course) {
    if (c.kind == "hill") continue;
    double last = -99;
    for (double s = 5; s < c.line.length - 5; s += 0.5) {
      double bend = c.kind == "crank" ? 0 : wrap(c.line.at(s + 2).yaw - c.line.at(s - 2).yaw);
      if (std::abs(bend) < 0.3 || s - last < 4.2) continue;
      Pose q = c.line.at(s);
      Vec2 out = leftOfYaw(q.yaw) * (bend > 0 ? -1 : 1), p = q.p() + out * (c.width / 2 + 1.5);
      CourseHit h;
      if (!free(p, 0.6) || (map->courseAt(p, h) && h.over < 0.8) || map->locate(p).kind == Place::Road) continue;
      barriers.push_back({p, yawOf(out), 1});
      last = s;
    }
  }
  if (set.lesson) {
    for (auto &b : barriers) b.y = map->land(b.pos);
    return; // lessons have the road to themselves
  }
  for (auto &b : barriers) b.y = map->land(b.pos);
  int want = 6;
  for (int tries = 0; tries < 200 && want; tries++) {
    const Road &r = map->roads[(size_t)jobRng.below((int)map->roads.size())];
    if (r.length < 60 || r.over) continue;
    double s = jobRng.range(24, r.length - 36);
    int side = jobRng.next() < .5 ? 1 : -1;
    Vec2 edge = r.start + r.dir * s + r.left * (side * r.lanes * r.laneWidth), along = r.dir * side, out = r.left * side;
    bool ok = dist(edge, car.pos) > 35;
    for (double a = -6; a <= 16 && ok; a += 2) ok = std::isnan(map->entrance(edge + along * a + out * 1));
    for (double a = -2; a <= 12 && ok; a += 2) ok = free(edge + along * a + out * 0.8, 0.7) && map->locate(edge + along * a - out * 1).kind == Place::Road && map->locate(edge + along * a + out * 1).kind == Place::Sidewalk;
    for (auto &c : map->crosswalks) ok &= dist(c.c, edge + along * 5) > 18;
    for (auto &c : railway.crossings) ok &= dist(c.c, edge + along * 5) > 25;
    for (auto &b : barriers) ok &= b.kind || dist(b.pos, edge) > 60;
    if (!ok) continue;
    double kerb = -1; // where the pavement really begins
    while (kerb < 1 && map->locate(edge + along * 5 + out * kerb).kind == Place::Road) kerb += 0.05;
    edge = edge + out * kerb;
    want--;
    for (int i = 0; i < 5; i++) cones.push_back({edge + along * (i * 2.4) - out * 0.35, {}, jobRng.range(0, 6)});
    for (int i = 0; i < 2; i++) barriers.push_back({edge + along * (2.2 + i * 5) + out * 0.5, yawOf(out), 0});
  }
  for (auto &b : barriers) b.y = map->land(b.pos);
  for (auto &c : cones) c.y = map->land(c.pos);
}
void Drive::conesStep(double dt) {
  Shape b = box();
  for (auto &c : cones) {
    if (!c.hit) {
      if (std::abs(c.pos.x - b.c.x) > 5 || std::abs(c.pos.z - b.c.z) > 5 || std::abs(c.y - car.height) > 2.5) continue;
      Vec2 q = closestOnBox(c.pos, b);
      if (dist(q, c.pos) > 0.17 || car.speed() < 0.15) continue;
      Vec2 v = fwd(car.yaw) * car.vx + leftOfYaw(car.yaw) * car.vy, n = c.pos - b.c;
      n = n * (1 / std::max(0.1, len(n)));
      c.hit = true, c.vel = v * 0.9 + n * (1 + len(v) * 0.2), c.upV = 1 + std::min(3.5, len(v) * 0.3), c.spin = 4 + len(v) * 0.6;
      if (time - knocked > 3) {
        knocked = time, kerbHit = 2, emit(Event("cone"));
        if (note && !walking) note({{"コーンに当たりました。工事のそばは徐行し、間隔をとりましょう", "You knocked over a cone. Slow down and leave space beside roadworks"}, 2, true});
      }
    } else if (len(c.vel) > 0.02 || c.up > 0) {
      c.pos = c.pos + c.vel * dt;
      c.up += c.upV * dt, c.upV -= 9.81 * dt;
      if (c.up < 0) c.up = 0, c.upV = c.upV < -1 ? -c.upV * 0.35 : 0;
      if (c.up == 0) c.vel = c.vel * std::max(0.0, 1 - 3 * dt);
      c.yaw += c.spin * dt, c.spin *= std::max(0.0, 1 - 1.5 * dt);
      c.fall = std::min(1.0, c.fall + 5 * dt);
    }
  }
}

// ── Work ──

static const int CARWORK[4] = {0, 1, 3, 4}, TWOWORK[4] = {0, 2, 2, 4};
static const Say WORK[5][3] = {
    {{"小包の配達", "Parcel delivery"}, {"荷物を受け取りに行きましょう", "Pick up the parcel"}, {"荷物を届けましょう", "Deliver the parcel"}},
    {{"お客さまの送迎", "Passenger ride"}, {"お客さまを迎えに行きましょう", "Pick up your passenger"}, {"目的地までお送りしましょう", "Take your passenger there"}},
    {{"お弁当の配達", "Lunch delivery"}, {"お弁当を受け取りましょう", "Pick up the lunch"}, {"お弁当を届けましょう", "Deliver the lunch"}},
    {{"ガラス製品の配達", "Glassware: drive gently"}, {"ガラス製品を受け取りましょう", "Pick up the glassware"}, {"割らないように、やさしく運びましょう", "Deliver it without a single jolt"}},
    {{"お薬の配達", "Medicine delivery"}, {"薬局でお薬を受け取りましょう", "Pick up the medicine"}, {"お薬を届けましょう", "Deliver the medicine"}}};
const Say &jobText(const Job &j) { return WORK[j.kind][j.stage == Job::Deliver ? 2 : j.stage == Job::Fetch ? 1 : 0]; }
bool Drive::jobSpot(Vec2 near, double lo, double hi, Vec2 &out) {
  for (int i = 0; i < 120; i++) {
    const Road &r = map->roads[(size_t)jobRng.below((int)map->roads.size())];
    if (r.length < 40 || r.over) continue;
    double s = jobRng.range(16, r.length - 16);
    int side = jobRng.next() < .5 ? 1 : -1;
    Vec2 p = r.start + r.dir * s + r.left * (side * (r.lanes - 0.5) * r.laneWidth);
    double d = dist(p, near);
    if (d < lo || d > hi || map->locate(p).kind != Place::Road || map->inTunnel(p) > 0) continue;
    bool ok = true;
    for (auto &c : map->crosswalks) ok &= dist(c.c, p) > 12;
    for (auto &c : cones) ok &= dist(c.pos, p) > 14;
    for (auto &c : railway.crossings) ok &= dist(c.c, p) > 18;
    if (ok) return out = p, true;
  }
  return false;
}
bool Drive::jobKey() {
  if (job.stage == Job::Offer) {
    job.stage = Job::Fetch, job.tip = 1, job.slips = 0, job.wait = 0;
    return true;
  }
  if (job.stage != Job::None) {
    job = {}, job.offered = time + 25;
    if (note) note({{"仕事をキャンセルしました", "Job cancelled"}, 0});
  }
  return false;
}
void Drive::reward(int yen, const Say &why) {
  if (!paying) return;
  earned += yen;
  if (onPay) onPay(yen, why, false);
}
/** Good driving pays, but the same place not twice within a minute. */
void Drive::goodAct(const std::string &place, const Say &why) {
  auto it = thanked.find(place);
  if (it != thanked.end() && time - it->second < 60) return;
  thanked[place] = time;
  reward(GOOD_ACT, why);
}
void Drive::moneyStep(double dt) {
  const double gone = std::max(0.0, car.odometer - lastOdo);
  lastOdo = car.odometer;
  if (paying && damage > charged + 0.3) { // the workshop's bill
    const double part = par.kind == Kind::Car ? 1 : par.kind == Kind::Bicycle ? 0.1 : 0.5;
    const int bill = std::max(1000, (int)std::lround((damage - charged) * REPAIR * part / 1000) * 1000);
    repairs += bill;
    if (onPay) onPay(-bill, {"修理代", "Repairs"}, false);
  }
  if (damage > charged) charged = damage, goodT = goodM = 0;
  if (walking || ended() || police.state != Police::Idle || car.speed() < 5 / 3.6) return; // standing still earns nothing
  if (speeding) goodT = goodM = 0;
  goodT += dt, goodM += gone;
  if (goodT < 60) return;
  if (goodM > 150) reward(fresh > 0 ? FRESH_MINUTE : GOOD_MINUTE, fresh > 0 ? Say{"元気に1分間の安全運転", "Wide awake: a minute of good driving"} : Say{"1分間の安全運転", "A minute of good driving"});
  goodT = goodM = 0;
}
void Drive::jobStep(double dt) {
  if (!jobs) return;
  if (job.stage == Job::None) {
    if (time < std::max(10.0, job.offered)) return;
    Job j;
    j.kind = par.kind == Kind::Car ? CARWORK[jobRng.below(4)] : TWOWORK[jobRng.below(4)];
    if (!jobSpot(car.pos, 50, 190, j.from) || !jobSpot(j.from, 140, 480, j.to)) { job.offered = time + 10; return; }
    j.metres = dist(j.from, j.to), j.pay = (int)std::lround((6000 + j.metres * 30 + (j.kind == 3 ? 5000 : 0)) / 500) * 500;
    j.stage = Job::Offer, j.offered = time;
    job = j;
    if (onOffer) onOffer();
    return;
  }
  if (job.stage == Job::Offer) {
    if (time - job.offered > 40) job = {}, job.offered = time + 20;
    return;
  }
  bool there = dist(car.pos, job.target()) < 5.5 && car.speed() < 0.3;
  job.wait = there ? job.wait + dt : 0;
  if (job.wait < 1) return;
  job.wait = 0;
  if (job.stage == Job::Fetch) {
    job.stage = Job::Deliver;
    if (onEvent) onEvent("job_fetched");
    if (note) note({jobText(job), 1});
    return;
  }
  int pay = (int)std::lround(job.pay * (0.5 + 0.8 * job.tip) / 100) * 100;
  earned += pay, jobsDone++;
  if (onPay) onPay(pay, job.slips ? Say{"配達完了", "Job done"} : Say{"完璧な運転！ チップつき", "Perfect driving: with a tip"}, true);
  job = {}, job.offered = time + 14;
}
bool Drive::onFootNear() const {
  for (auto &p : people.peds)
    if (dist(p.pose.p(), walker.pos) < 2.4 && p.mode != PedMode::Down && p.mode != PedMode::Rising) return true;
  return false;
}
bool Drive::greet() {
  if (!walking) return false;
  Ped *best = nullptr;
  for (auto &p : people.peds)
    if (dist(p.pose.p(), walker.pos) < 2.6 && (!best || dist(p.pose.p(), walker.pos) < dist(best->pose.p(), walker.pos))) best = &p;
  if (best) best->talk = 0, people.speak(*best, 0, walker.pos);
  return best;
}

void Drive::emit(Event e) {
  // Rough or forbidden driving costs the tip, and the minute starts again
  static const std::unordered_map<std::string, double> COST = {{"hard_braking", .15}, {"collision", .5}, {"red_light_violation", .4}, {"stop_sign_violation", .3}, {"pedestrian_yield_violation", .3}, {"speeding_start", .2}, {"kerb", .08}, {"cone", .1}, {"off_road_start", .15}, {"wrong_side_start", .2}, {"pedestrian_near_miss", .15}, {"tailgating_start", .1}, {"turn_without_signal", .08}, {"railroad_stop_violation", .3}, {"railroad_closed_entry", .5}, {"overtaking_prohibited", .3}, {"priority_violation", .3}, {"right_turn_cut", .3}, {"cyclist_too_close", .2}};
  if (auto it = COST.find(e.type); it != COST.end()) {
    goodT = goodM = 0;
    if (job.stage == Job::Deliver) job.tip = std::max(0.0, job.tip - it->second * (job.kind == 3 && (e.type == "hard_braking" || e.type == "kerb") ? 2 : 1)), job.slips++;
  }
  if (e.type != "collision" || e.g("impact") > .5) advise(e, e.type == "speeding_start" ? 11 : e.type == "following_close" ? 30 : 10);
  if (onEvent) onEvent(e.type);
  if (watch) watch(e);
  if (set.lesson) course.event(e, time);
  if ((e.type == "turn" && e.g("side") == 1) || e.type == "lane_change") {
    bool turn = e.type == "turn";
    int side = turn ? 1 : (int)e.g("side");
    bool done = time - look[side] <= (turn ? 8 : 5);
    Event c("safety_check");
    c.num("turn", turn).num("side", side).num("done", done);
    if (watch) watch(c);
    if (set.lesson) course.event(c, time);
    else if (!done && note) advise(c, 60), note({side == 1 ? Say{"左後方を目で確認しましょう（Z）", "Look over your left shoulder first (Z)"} : Say{"右後方を目で確認しましょう（X）", "Look over your right shoulder first (X)"}, 2, true});
  }
  if (e.type == "stop_sign_compliance") goodAct("stop" + std::to_string((int)car.pos.x / 20) + "," + std::to_string((int)car.pos.z / 20), {"一時停止よし", "Good full stop"});
  if (e.type == "railroad_stop_compliance") goodAct("rail" + std::to_string((int)car.pos.x / 20) + "," + std::to_string((int)car.pos.z / 20), {"踏切の一時停止よし", "Good stop at the crossing"});
  if (e.type == "stop_sign_compliance" && note && !paying && !set.lesson) note({{"一時停止よし", "Good full stop"}, 1, true});
  if (e.type == "railroad_stop_compliance" && note && !paying && !set.lesson) note({{"踏切の一時停止よし", "Good stop at the crossing"}, 1, true});
  if (e.type == "train_accident" && note) note({{"列車と衝突しました", "You were hit by a train"}, 3});
  if (e.type == "following_close" && note && !set.lesson) note({{"車間距離が短いです（" + I(e.g("guide")) + "m以上）", "Leave more room to the car ahead (" + I(e.g("guide")) + " m)"}, 2, true});
  if (e.type == "pedestrian_near_miss" && note) note({{"歩行者に近すぎます", "Too close to a pedestrian"}, 2, true});
  assess(e);
}
void Drive::assess(const Event &e) {
  std::string code;
  Say d;
  const std::string &k = e.type;
  if (k == "red_light_violation") code = "signal_disregard", d = {"停止線を " + F1(e.g("kmh")) + " km/h で通過", F1(e.g("kmh")) + " km/h at the stop line"};
  else if (k == "stop_sign_violation") code = "stop_sign", d = {"最低速度 " + F1(e.g("min")) + " km/h — 完全に停止してください", "slowest " + F1(e.g("min")) + " km/h — a full stop is required"};
  else if (k == "pedestrian_yield_violation") code = "pedestrian_obstruction", d = {"横断歩道に歩行者 " + I(e.g("n")) + " 人", I(e.g("n")) + " pedestrian(s) at the crossing"};
  else if (k == "railroad_stop_violation") code = "railroad_stop", d = {"踏切の手前では必ず停止", "stop before every crossing"};
  else if (k == "railroad_closed_entry") code = "railroad_closed", d = {"警報機が鳴ったら入らない", "never go in once the bell rings"};
  else if (k == "railroad_blocked") code = "junction_blocking", d = {"踏切の中で停止", "stopped on the track"};
  else if (k == "junction_blocked") code = "junction_blocking", d = {"交差点の中で停止", "stopped inside the junction"};
  else if (k == "hard_braking" && e.g("behind")) code = "sudden_braking", d = {"後ろに車がいます", "somebody is right behind you"};
  else if (k == "cyclist_too_close") code = "side_clearance", d = {"自転車との間隔 " + F1(e.g("d")) + " m", F1(e.g("d")) + " m beside the bicycle"};
  else if (k == "pedestrian_near_miss" && car.speed() > 20 / 3.6) code = "side_clearance", d = {"歩行者との間隔 " + F1(e.g("d")) + " m", F1(e.g("d")) + " m beside a person"};
  else if (k == "overtaking_prohibited") code = "overtaking", d = {"黄色の中央線をはみ出して追越し", "overtook across the yellow centre line"};
  else if (k == "turn_wrong_lane") code = "turn_method", d = e.g("side") == 2 ? Say{"右折は中央寄りの車線から", "turn right from the lane beside the centre line"} : Say{"左折は左端の車線から", "turn left from the left-hand lane"};
  else if (k == "priority_violation") code = "priority_road";
  else if (k == "right_turn_cut") code = "right_turn_priority";
  else if (k == "horn_misuse") code = "horn_misuse";
  else if (k == "parking_left") code = "parking_left", d = {e.t("ja"), e.t("en")};
  else if (k == "headlights_off_in_dark") code = "no_lights", d = {"前照灯をつけてください（L）", "switch the headlights on (L)"};
  else if (k == "wrong_side_start") code = "lane_division";
  else if (k == "off_road_start" && e.g("walk")) code = "sidewalk_driving";
  else if (k == "tailgating_start") code = "following_distance", d = {I(e.g("kmh")) + " km/h で前の車まで " + F1(e.g("gap")) + " m — " + I(e.g("guide")) + " m 以上", F1(e.g("gap")) + " m behind at " + I(e.g("kmh")) + " km/h — keep " + I(e.g("guide")) + " m"};
  else if (k == "turn_without_signal") code = "signal_failure", d = e.g("side") == 2 ? Say{"右折", "right turn"} : Say{"左折", "left turn"};
  else if (k == "lane_change_without_signal") code = "signal_failure", d = {"車線変更", "lane change"};
  else if (k == "high_beam_glare") code = "dimming", d = {"対向車がいるときはロービームに（K）", "dip to low beam (K) for oncoming cars"};
  else if (k == "cycle_sidewalk_fast") code = "cycle_sidewalk", d = {"歩道は徐行", "walking pace on the pavement"};
  else if (k == "collision") {
    if (e.t("what") == "pedestrian") code = "injury_accident";
    else if (e.g("impact") >= 1.5) code = "safe_driving", d = {"衝突", "collision"};
  } else if (k == "speeding_end") {
    double x = e.g("max") - e.g("limit");
    if (x > 5) code = x >= 50 ? "speeding_50_plus" : x >= 30 ? "speeding_30_plus" : x >= 25 ? "speeding_25_29" : x >= 20 ? "speeding_20_24" : x >= 15 ? "speeding_15_19" : "speeding_lt15", d = {"制限 " + I(e.g("limit")) + " km/h で最高 " + I(e.g("max")) + " km/h", "max " + I(e.g("max")) + " km/h in a " + I(e.g("limit")) + " zone"};
  }
  if (k == "walk_on_red") {
    Penalty p;
    p.code = "walk_on_red", p.t = time, p.cost = 5000;
    p.name = {"信号無視（歩行者）", "Crossed on red (on foot)"};
    p.detail = {"歩行者も2万円以下の罰金または科料の対象です", "Walkers can be fined too: up to ¥20,000"};
    p.advice = {"青信号になってから、左右を確認して渡りましょう", "Wait for green, look both ways, then cross"};
    fines += p.cost;
    penalties.push_back(p);
    if (onPenalty) onPenalty(p);
  }
  if (code.empty()) return;
  const Json &r = map->j["rules"][code.c_str()], &adv = map->j["advice"][code.c_str()];
  Penalty p;
  p.code = code, p.detail = d, p.t = time;
  p.name = {r["nameJa"].str(), r["nameEn"].str()};
  p.advice = {adv["ja"].str(), adv["en"].str()};
  const Json *fine = &r["fineJpy"];
  if (par.kind != Kind::Car) {
    const Json &tab = map->j["fines"][par.kind == Kind::Bicycle ? "bicycle" : par.kind == Kind::Scooter ? "scooter" : "motorcycle"];
    if (!tab.has(code.c_str())) return;
    fine = &tab[code.c_str()];
  } else if (code == "cycle_sidewalk") return;
  p.fine = fine->kind == Json::Num ? fine->i() : -1;
  // Criminal cases go to court: what a court may ask for (a crash with a person: up to a million yen by law)
  p.cost = p.fine >= 0 ? p.fine : code == "injury_accident" ? 500000 : code == "speeding_50_plus" ? 100000 : 80000;
  fines += p.cost, goodT = goodM = 0;
  penalties.push_back(p);
  if (onPenalty) onPenalty(p);
}
} // namespace sim
