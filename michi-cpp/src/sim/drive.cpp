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
  for (auto &kv : m.signals) kv.second.cycleStart = -1, kv.second.carGreenSince = -INF, kv.second.requests = 0;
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
  car.height = m.groundHeight(car.pos);
  prev = {car.pos.x, car.pos.z, car.yaw};
  prevHeight = car.height;
  traffic.weather = set.weather, traffic.intensity = set.intensity;
  traffic.init(m, (int)std::lround(CARS[set.traffic] * m.j["map"]["trafficScale"].num(1)), s.seed * 7919 + 13, car.pos);
  people.init(m, (int)std::lround(PEOPLE[set.people] * m.j["map"]["pedestrianScale"].num(1)), s.seed * 104729 + 7);
  aps.assign(m.approaches.size(), {});
  cws.assign(people.links.size(), {});
  for (auto &r : m.j["map"]["railCrossings"].a) {
    const Road *rd = m.road(r["roadId"].str());
    double lane = rd->lanes * rd->laneWidth;
    Vec2 c = rd->fullStart + rd->dir * r["s"].num();
    for (Vec2 d : {rd->dir, rd->dir * -1}) rails.push_back({c - d * (r["width"].num() / 2 + 3) + leftOf(d) * (lane / 2), d, lane / 2 + 0.5});
  }
  if (l) {
    course.say = [this](const Say &x, SayKind k) { if (say) say(x, k); };
    course.teach = set.coach > 0;
    course.begin(*l, m);
    hasRoutine = l->predrive && par.kind == Kind::Car;
    if (hasRoutine) {
      routine.say = course.say;
      routine.mistake = [this](const Say &x) { course.penalise(time, 5, {"手順不良（" + x.ja + "）", "Routine out of order (" + x.en + ")"}, "predrive", false); };
      routine.start();
    } else course.start();
  }
  loc = m.locateAny(car.pos);
  jobRng = Rng(s.seed * 31 + 5);
  works();
}
double Drive::friction() const {
  double k = set.intensity;
  return set.weather == 1 ? 0.8 - 0.16 * k : set.weather == 3 ? 0.48 - 0.2 * k : 1;
}
bool Drive::dark() const { return set.time == 4 || (set.time == 3 && set.darkness >= 0.4) || set.weather == 2 || (set.weather && set.intensity >= 0.6); }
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
  if ((!r && std::abs(car.vx) >= 0.8) || (r && car.vx < -0.5)) {
    if (note) note({{"完全に止まってからギアを入れましょう", "Stop completely before you change direction"}, 2});
    return;
  }
  car.mt = r ? 1 : -1;
  car.gear = r ? 'D' : 'R';
  car.reverseHold = 0;
}
void Drive::shift(int dir) {
  if (hasRoutine && !routine.complete()) return;
  bool slow = std::abs(car.vx) < 0.8;
  auto no = [&](const char *ja, const char *en) { if (note) note({{ja, en}, 2}); };
  if (car.manual) {
    int to = std::max(-1, std::min(6, car.mt + dir));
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
  if (set.lesson) why = {"教習中は車から降りられません。教官と一緒に続けましょう。", "You are in a lesson: stay in the car with your instructor."};
  else if (car.speed() > 0.01 || car.drive > 0.05) why = par.kind == Kind::Car ? Say{"まだ動いています。完全に停止（0 km/h）してから F で降りましょう。", "The car is still moving. Stop completely (0 km/h), then press F to get out."} : Say{"まだ動いています。完全に停止（0 km/h）してから F で降りましょう。", "You are still moving. Stop completely (0 km/h), then press F to get off."};
  else if (loc.kind == Place::Intersection || loc.kind == Place::Course) why = {"ここでは降りられません。路肩か駐車場に止めましょう。", "Not here: park at the kerb or in a car park first."};
  else if (wrecked) why = {"車が大破しています。", "The car is wrecked."};
  else return true;
  return false;
}
bool Drive::getOut(Say &why) {
  if (walking || !canLeave(why)) return false;
  bool leftDoor = par.eyeRight < 0;
  walker = {};
  walker.pos = car.pos + leftOfYaw(car.yaw) * ((leftDoor ? 1 : -1) * (par.width / 2 + 0.55)) + fwd(car.yaw) * 0.2;
  walker.yaw = car.yaw;
  walking = true;
  car.gear = 'D', car.mt = 1, car.reverseHold = 0, car.vx = car.vy = car.yawRate = 0;
  setIndicator(0);
  // The driving is over for now: nothing measured in the car may still count while you walk
  if (speeding) speeding = false;
  over = under = 0, off = wrongSide = brakeOn = tail = false, closeT = warnT = darkT = glareT = cycleT = 0, turnIx.clear(), hasLane = false;
  return true;
}
bool Drive::getIn() {
  if (!walking || toVehicle() > par.length / 2 + 1.6) return false;
  walking = false;
  heldOver = true;
  shaper.out = {};
  return true;
}
void Drive::walk(double dt) {
  Walker &w = walker;
  double to = keys.up ? (keys.hand ? 3.4 : 1.5) : keys.down ? -0.9 : 0;
  w.v = approach(w.v, to, 6 * dt);
  w.yaw += ((keys.left ? 1 : 0) - (keys.right ? 1 : 0)) * 2.2 * dt;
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
  map->obstacles.query(w.pos, 1, [&](const Obstacle &o) { push(o.shape); });
  push(box());
  for (auto &a : traffic.agents)
    if (dist(a.pose.p(), w.pos) < 5) push({false, a.pose.p(), a.length / 2, a.width / 2, a.pose.yaw});
  // People are solid: walk into them and you both stop; they step back, look at you and say so.
  for (auto &p : people.peds) {
    if (std::abs(p.pose.x - w.pos.x) > 2.5 || std::abs(p.pose.z - w.pos.z) > 2.5 || p.mode == PedMode::Down) continue;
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
  w.pos.x = clampd(w.pos.x, map->min.x + 2, map->max.x - 2), w.pos.z = clampd(w.pos.z, map->min.z + 2, map->max.z - 2);
  walkRules(dt);
}
/** On foot the signals count as well. */
void Drive::walkRules(double dt) {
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
  // Stand at the kerb for a moment and you press the button
  waited = best && !in && kerbAway < 2.5 && walkSignal == 0 && std::abs(walker.v) < .1 ? waited + dt : 0;
  if (waited > 1.2) {
    waited = -30;
    auto it = map->signals.find(best->signal);
    if (it != map->signals.end() && it->second.push && !it->second.pending(time)) {
      it->second.request(time);
      if (note) note({{"押しボタンを押しました。青になるまで待ちましょう", "You pressed the button. Wait for the green man"}, 1});
    }
  }
  bool road = !in && map->locateAny(p).kind == Place::Road;
  if (road && !onRoad && nearest < 45) advise(Event("walk_off_crossing"), 25);
  onCrossing = in, onRoad = road;
}

void Drive::step() {
  const double dt = DT;
  prev = {car.pos.x, car.pos.z, car.yaw};
  prevHeight = car.height;
  bool useKeys = !analogOn || (keys.any() && analog.throttle < 0.03 && analog.brake < 0.03);
  Input in = useKeys ? shaper.step(walking ? Keys{} : keys, dt) : analog;
  if (wrecked) in = {0, 1, 0, true, 'D'};
  if (hasRoutine && !routine.complete()) {
    bool hb = keys.hand || in.handbrake;
    if (hb && !prevHand) routine.action('r', in.brake);
    prevHand = hb;
    routine.update(dt, in.brake, car.speed(), indicator, headYaw);
    if (routine.holds()) {
      if (in.throttle > 0.3) routine.nudge(time);
      last = in;
      in = {0, 1, in.steer, routine.parking, 'D'};
    }
    if (routine.complete()) course.start();
  }
  if (car.manual && hasRoutine && routine.inD && car.mt == 0) car.mt = 1;
  if (walking) walk(dt), in = {0, 1, 0, true, 'D'};
  else if (heldOver) {
    if (keys.up || keys.down) in = {0, 1, 0, true, 'D'};
    else heldOver = false;
  }
  if (!(hasRoutine && routine.holds())) last = in;
  car.slope = map->gradeAt(car.pos, car.yaw);
  const Pose was{car.pos.x, car.pos.z, car.yaw};
  const double vxWas = car.vx;
  stepVehicle(car, in, par, dt, map->groundHeight(car.pos), friction(), car.slope);
  kerbs(dt, was, vxWas);
  steps++;
  time = steps * dt;
  if (headYaw > 0.6) look[1] = time;
  if (headYaw < -0.6) look[2] = time;

  // Everyone else
  Location at = map->locate(car.pos);
  std::vector<Vec2> hz;
  if (walking && map->locate(walker.pos).kind != Place::Sidewalk) hz.push_back(walker.pos);
  for (auto &p : people.peds)
    if (p.mode == PedMode::Down || p.mode == PedMode::Rising || p.mode == PedMode::Stagger || p.mode == PedMode::Return) hz.push_back(p.pose.p());
  traffic.update(dt, time, {car.pos, car.yaw, car.vx, par.length, at.kind == Place::Intersection ? at.ix : "", par.kind == Kind::Bicycle}, [this](const std::string &id) { return people.crosswalkBusy(id); }, hz);
  boxes.clear(), movers.clear();
  boxes.push_back(box());
  movers.push_back({car.pos, fwd(car.yaw) * car.vx + leftOfYaw(car.yaw) * car.vy});
  for (auto &a : traffic.agents) boxes.push_back({false, a.pose.p(), a.length / 2, a.width / 2, a.pose.yaw}), movers.push_back({a.pose.p(), fwd(a.pose.yaw) * a.v});
  if (walking) boxes.push_back({false, walker.pos, 0.12, 0.12, walker.yaw});
  people.update(dt, time, movers, boxes);
  collisionsStep();
  conesStep(dt);
  if (!set.lesson && !walking) jobStep(dt);

  loc = map->locateAny(car.pos);
  if (loc.kind == Place::Road) lastLimit = loc.limit;
  else if (loc.kind == Place::Intersection && lastLimit > 0) loc.limit = lastLimit;
  if (par.kind == Kind::Scooter && (loc.kind == Place::Road || loc.kind == Place::Intersection || loc.kind == Place::Course)) loc.limit = std::min(loc.limit > 0 ? loc.limit : 30, 30.0);
  if (indicator && std::abs(wrap(car.yaw - indYaw)) > 1.05 && std::abs(car.steerAngle) < 0.04) setIndicator(0);
  if (!walking) monitors(dt); // on foot only the rules for people on foot count
  if (set.lesson && course.started) course.update(dt, time, {car.pos, car.yaw, car.vx, car.speed(), indicator, car.gear, corners(box())});
}

void Drive::hit(const std::string &key, double v, const std::string &what) {
  auto it = contacts.find(key);
  if (walking) { contacts[key] = time; return; } // somebody touched your parked car: not your fault
  if (v > 0.3 && (it == contacts.end() || time - it->second > 0.75)) {
    damage = std::min(100.0, damage + std::max(0.0, v - 1) * 4);
    collisions++;
    lastHit = time, hitSpeed = v;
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
    map->obstacles.query(b.c, b.bound() + 0.5, [&](const Obstacle &o) { near.push_back(&o); });
    Contact c;
    for (auto *o : near)
      if (collide(box(), o->shape, c)) any = true, hit("o" + std::to_string(o->id), resolveContact(car, c, par), o->tag);
    for (auto &a : traffic.agents) {
      if (std::abs(a.pose.x - b.c.x) > 7 || std::abs(a.pose.z - b.c.z) > 7) continue;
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
    if (std::abs(q.x - b.c.x) > 4 || std::abs(q.z - b.c.z) > 4) continue;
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
    people.impact(p, n * (j / p.mass()));
    if (vn > 0.4) hit("p" + std::to_string(p.id), vn, "pedestrian");
  }
}
void Drive::reset() {
  if (walking) return;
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
  n.pos = pos, n.yaw = yaw, n.manual = car.manual, n.odometer = car.odometer;
  car = n;
  prev = {pos.x, pos.z, yaw};
  shaper.out = {};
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
      if (dy < -0.6) s.arrow = false;
      else if (time - s.at > 6 || dy > 0.6) s.arrow = false, emit(Event("red_light_violation").num("kmh", s.v * 3.6));
    }
    if (rel && d >= -10 && d <= 0.5) s.minV = std::min(s.minV, v);
    else if (!rel || d < -10) s.minV = INF;
    if (rel && s.has && s.d < 0 && d >= 0 && car.vx > 0) {
      if (c) {
        if (as == Aspect::Red && c->arrow(a.group, time)) s.arrow = true, s.at = time, s.yaw = car.yaw, s.v = v;
        else if (as == Aspect::Red) emit(Event("red_light_violation").num("kmh", kmh));
        else if (as == Aspect::Yellow) emit(Event("entered_on_yellow"));
      } else {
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
  if (along <= -4.0 && v > 1) {
    brakeT += dt;
    if (!brakeOn && brakeT >= 0.3) brakeOn = true, emit(Event("hard_braking"));
  } else brakeT = 0, brakeOn = false;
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
  bool isOff = loc.kind == Place::Sidewalk || loc.kind == Place::Offroad;
  if (isOff && !off && v > 0.5) off = true, emit(Event("off_road_start").num("walk", loc.kind == Place::Sidewalk));
  else if (!isOff && off) off = false, emit(Event("off_road_end"));
  bool wrong = false;
  if (loc.kind == Place::Road && loc.side && v > 1 && car.vx > 0) {
    double tr = dot(f, map->road(loc.road)->dir);
    wrong = std::abs(tr) > 0.5 && (tr > 0 ? 1 : -1) != loc.side;
  }
  if (wrong) {
    wrongT += dt;
    if (!wrongSide && wrongT >= 0.5) wrongSide = true, emit(Event("wrong_side_start"));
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
        if (note) note({{"合図を出しましょう（Q 左・E 右）", "Indicate your turn (Q left, E right)"}, 2});
      }
    } else {
      if (std::abs(d) > 0.6 && v > 0.5) {
        emit(Event("turn").num("side", turn));
        if (turnSig != turn) emit(Event("turn_without_signal").num("side", turn));
      }
      turnIx.clear();
    }
  }
  // The vehicle in front
  leadGap = -1;
  double leadV = 0;
  for (auto &a : traffic.agents) {
    Vec2 r = a.pose.p() - car.pos;
    double al = dot(r, f);
    if (al <= 0 || al > 80 || std::abs(dot(r, leftOf(f))) > 1.6 || std::cos(a.pose.yaw - car.yaw) < 0.7) continue;
    double g = al - par.bodyCentre - par.length / 2 - a.length / 2;
    if (leadGap < 0 || g < leadGap) leadGap = std::max(0.0, g), leadV = a.v;
  }
  (void)leadV;
  double wet = set.weather ? 2 : 1;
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
    if (in && !cws[i].in && v > 1) {
      int n = 0;
      int sig = people.signalFor(l, time);
      for (auto *q : people.at(i)) n += q->mode == PedMode::Cross || q->mode == PedMode::Down || q->mode == PedMode::Stagger || q->mode == PedMode::Rising || (q->mode == PedMode::Wait && (sig < 0 || sig == 2));
      if (n) emit(Event("pedestrian_yield_violation").num("n", n));
    }
    cws[i].in = in;
  }
  if (v > 2) {
    Shape b = box();
    for (auto &q : people.peds) {
      if (std::abs(q.pose.x - b.c.x) > 6 || std::abs(q.pose.z - b.c.z) > 6) continue;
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
      z[i] = map->wheelHeight(p, s), soft += s;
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
        if (note && !walking) note({{"縁石です。ハンドルを切り直すか、アクセルを踏み込むと乗り越えます", "That is a kerb. Steer away from it, or press the accelerator harder to climb it"}, 2});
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
    car.pitchVel -= clampd(front, -.3, .3) * 2.6 * kick, car.rollVel += clampd(side, -.3, .3) * 2.2 * kick, car.heightVel += climb * 1.3 * kick;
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
  if (set.lesson) return; // lessons have the road to themselves
  int want = 6;
  for (int tries = 0; tries < 200 && want; tries++) {
    const Road &r = map->roads[(size_t)jobRng.below((int)map->roads.size())];
    if (r.length < 60) continue;
    double s = jobRng.range(24, r.length - 36);
    int side = jobRng.next() < .5 ? 1 : -1;
    Vec2 edge = r.start + r.dir * s + r.left * (side * r.lanes * r.laneWidth), along = r.dir * side, out = r.left * side;
    bool ok = dist(edge, car.pos) > 35;
    for (double a = -2; a <= 12 && ok; a += 2) ok = free(edge + along * a + out * 0.8, 0.7) && map->locate(edge + along * a - out * 1).kind == Place::Road && map->locate(edge + along * a + out * 1).kind == Place::Sidewalk;
    for (auto &c : map->crosswalks) ok &= dist(c.c, edge + along * 5) > 18;
    for (auto &b : barriers) ok &= b.kind || dist(b.pos, edge) > 60;
    if (!ok) continue;
    double kerb = -1; // where the pavement really begins
    while (kerb < 1 && map->locate(edge + along * 5 + out * kerb).kind == Place::Road) kerb += 0.05;
    edge = edge + out * kerb;
    want--;
    for (int i = 0; i < 5; i++) cones.push_back({edge + along * (i * 2.4) - out * 0.35, {}, jobRng.range(0, 6)});
    for (int i = 0; i < 2; i++) barriers.push_back({edge + along * (2.2 + i * 5) + out * 0.5, yawOf(out), 0});
  }
}
void Drive::conesStep(double dt) {
  Shape b = box();
  for (auto &c : cones) {
    if (!c.hit) {
      if (std::abs(c.pos.x - b.c.x) > 5 || std::abs(c.pos.z - b.c.z) > 5) continue;
      Vec2 q = closestOnBox(c.pos, b);
      if (dist(q, c.pos) > 0.17 || car.speed() < 0.15) continue;
      Vec2 v = fwd(car.yaw) * car.vx + leftOfYaw(car.yaw) * car.vy, n = c.pos - b.c;
      n = n * (1 / std::max(0.1, len(n)));
      c.hit = true, c.vel = v * 0.9 + n * (1 + len(v) * 0.2), c.upV = 1 + std::min(3.5, len(v) * 0.3), c.spin = 4 + len(v) * 0.6;
      if (time - knocked > 3) {
        knocked = time, kerbHit = 2, emit(Event("cone"));
        if (note && !walking) note({{"コーンに当たりました。工事のそばは徐行し、間隔をとりましょう", "You knocked over a cone. Slow down and leave space beside roadworks"}, 2});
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
    if (r.length < 40) continue;
    double s = jobRng.range(16, r.length - 16);
    int side = jobRng.next() < .5 ? 1 : -1;
    Vec2 p = r.start + r.dir * s + r.left * (side * (r.lanes - 0.5) * r.laneWidth);
    double d = dist(p, near);
    if (d < lo || d > hi || map->locate(p).kind != Place::Road || map->inTunnel(p) > 0) continue;
    bool ok = true;
    for (auto &c : map->crosswalks) ok &= dist(c.c, p) > 12;
    for (auto &c : cones) ok &= dist(c.pos, p) > 14;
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
void Drive::jobStep(double dt) {
  if (!jobs) return;
  // A kilometre without a single mistake earns a little too
  cleanM += car.odometer - lastOdo, lastOdo = car.odometer;
  if (cleanM > 1000) {
    cleanM = 0, earned += 300;
    if (onPay) onPay(300, {"無違反で1km走行", "One kilometre without a mistake"});
  }
  if (job.stage == Job::None) {
    if (time < std::max(10.0, job.offered)) return;
    Job j;
    j.kind = par.kind == Kind::Car ? CARWORK[jobRng.below(4)] : TWOWORK[jobRng.below(4)];
    if (!jobSpot(car.pos, 50, 190, j.from) || !jobSpot(j.from, 140, 480, j.to)) { job.offered = time + 10; return; }
    j.metres = dist(j.from, j.to), j.pay = (int)std::lround((600 + j.metres * 3 + (j.kind == 3 ? 500 : 0)) / 50) * 50;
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
  int pay = (int)std::lround(job.pay * (0.5 + 0.8 * job.tip) / 10) * 10;
  earned += pay, jobsDone++;
  if (onPay) onPay(pay, job.slips ? Say{"配達完了", "Job done"} : Say{"完璧な運転！ チップつき", "Perfect driving: with a tip"});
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
  // Rough or forbidden driving costs the tip, and the kilometre starts again
  static const std::unordered_map<std::string, double> COST = {{"hard_braking", .15}, {"collision", .5}, {"red_light_violation", .4}, {"stop_sign_violation", .3}, {"pedestrian_yield_violation", .3}, {"speeding_start", .2}, {"kerb", .08}, {"cone", .1}, {"off_road_start", .15}, {"wrong_side_start", .2}, {"pedestrian_near_miss", .15}, {"tailgating_start", .1}, {"turn_without_signal", .08}, {"railroad_stop_violation", .3}};
  if (auto it = COST.find(e.type); it != COST.end()) {
    cleanM = 0;
    if (job.stage == Job::Deliver) job.tip = std::max(0.0, job.tip - it->second * (job.kind == 3 && (e.type == "hard_braking" || e.type == "kerb") ? 2 : 1)), job.slips++;
  }
  if (e.type != "collision" || e.g("impact") > .5) advise(e, e.type == "speeding_start" ? 11 : e.type == "following_close" ? 30 : 10);
  if (onEvent) onEvent(e.type);
  if (set.lesson) course.event(e, time);
  if ((e.type == "turn" && e.g("side") == 1) || e.type == "lane_change") {
    bool turn = e.type == "turn";
    int side = turn ? 1 : (int)e.g("side");
    bool done = time - look[side] <= (turn ? 8 : 5);
    Event c("safety_check");
    c.num("turn", turn).num("side", side).num("done", done);
    if (set.lesson) course.event(c, time);
    else if (!done && note) advise(c, 60), note({side == 1 ? Say{"左後方を目で確認しましょう（Z）", "Look over your left shoulder first (Z)"} : Say{"右後方を目で確認しましょう（X）", "Look over your right shoulder first (X)"}, 2});
  }
  if (e.type == "stop_sign_compliance" && note && !set.lesson) note({{"一時停止よし", "Good full stop"}, 1});
  if (e.type == "railroad_stop_compliance" && note && !set.lesson) note({{"踏切の一時停止よし", "Good stop at the crossing"}, 1});
  if (e.type == "following_close" && note && !set.lesson) note({{"車間距離が短いです（" + I(e.g("guide")) + "m以上）", "Leave more room to the car ahead (" + I(e.g("guide")) + " m)"}, 2});
  if (e.type == "pedestrian_near_miss" && note) note({{"歩行者に近すぎます", "Too close to a pedestrian"}, 2});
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
    if (x > 5) code = x >= 30 ? "speeding_30_plus" : x >= 25 ? "speeding_25_29" : x >= 20 ? "speeding_20_24" : x >= 15 ? "speeding_15_19" : "speeding_lt15", d = {"制限 " + I(e.g("limit")) + " km/h で最高 " + I(e.g("max")) + " km/h", "max " + I(e.g("max")) + " km/h in a " + I(e.g("limit")) + " zone"};
  }
  if (k == "walk_on_red") {
    Penalty p;
    p.code = "walk_on_red", p.t = time;
    p.name = {"信号無視（歩行者）", "Crossed on red (on foot)"};
    p.detail = {"歩行者も2万円以下の罰金または科料の対象です", "Walkers can be fined too: up to ¥20,000"};
    p.advice = {"青信号になってから、左右を確認して渡りましょう", "Wait for green, look both ways, then cross"};
    penalties.push_back(p);
    if (onPenalty) onPenalty(p);
  }
  if (code.empty()) return;
  const Json &r = map->j["rules"][code.c_str()], &adv = map->j["advice"][code.c_str()];
  Penalty p;
  p.code = code, p.detail = d, p.t = time;
  p.name = {r["nameJa"].str(), r["nameEn"].str()};
  p.advice = {adv["ja"].str(), adv["en"].str()};
  p.points = r["points"].i(0);
  const Json *fine = &r["fineJpy"];
  if (par.kind != Kind::Car) {
    const Json &tab = map->j["fines"][par.kind == Kind::Bicycle ? "bicycle" : par.kind == Kind::Scooter ? "scooter" : "motorcycle"];
    if (!tab.has(code.c_str())) return;
    fine = &tab[code.c_str()];
    if (par.kind == Kind::Bicycle) p.points = 0;
  } else if (code == "cycle_sidewalk") return;
  p.fine = fine->kind == Json::Num ? fine->i() : -1;
  points += p.points;
  fines += std::max(0, p.fine);
  penalties.push_back(p);
  if (onPenalty) onPenalty(p);
}
} // namespace sim
