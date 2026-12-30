#include "police.h"
namespace sim {
constexpr size_t LONGEST = 1500;
constexpr double START = 110;

void Police::init(Map &m, bool allow, const Pose &start, double height) {
  *this = Police{};
  map = &m, allowed = allow;
  if (allow) behind(start, height);
}
void Police::behind(const Pose &p, double height) {
  trail.assign(1, {p.p(), height}), at = 0;
  const PathEl *el = nullptr;
  double s = 0, best = 12;
  for (auto &l : map->lanes) {
    if (dist(l.pts[0], p.p()) > l.length + best) continue;
    auto [q, d] = l.project(p.p());
    if (d < best && std::cos(l.at(q).yaw - p.yaw) > 0.5) best = d, el = &l, s = q;
  }
  for (int i = 0; el && i < 200; i++) {
    if ((s -= 1) < 0) {
      const PathEl *from = nullptr;
      for (auto &l : map->lanes)
        if (std::find(l.next.begin(), l.next.end(), el->id) != l.next.end() && (!from || !l.turn)) from = &l;
      if (!(el = from)) break;
      s = el->length;
    }
    trail.push_front({el->at(s).p(), map->laneHeight(*el, el->at(s).p())});
  }
}
bool Police::call(const Say &why) {
  if (!allowed || state != Idle) return false;
  state = Called, reason = why, wait = 1.5, chased = slow = tail = stuck = 0;
  return true;
}
void Police::place() {
  size_t i = trail.size() - 1;
  for (double d = 0; i > 0 && d < START; i--) d += dist(trail[i].p, trail[i - 1].p);
  Vec2 b = trail[std::min(i + 1, trail.size() - 1)].p;
  line = trail[i].p, yaw = yawOf(b - line), side = 0, at = i + 1, v = 12, stuck = 0, y = prevY = trail[i].y, slope = 0;
  pose = prev = {line.x, line.z, yaw};
  out = true;
}
bool Police::arrest(const Say &x) {
  if (!active()) return false;
  state = Arrested, how = x, v = 0;
  return true;
}
bool Police::update(double dt, const Pose &you, double speed, double height, bool foot, const std::vector<Agent> &cars, const std::vector<Ped> &people) {
  if (!allowed) return false;
  if (!foot) {
    double d = dist(trail.back().p, you.p());
    if (d > 15) { // put back on the road somewhere else
      behind(you, height);
      if (out) place();
    } else if (d >= 1) {
      trail.push_back({you.p(), height});
      if (trail.size() > LONGEST) trail.pop_front(), at -= at > 0;
    }
  }
  prev = pose, prevY = y;
  if (state == Called && (wait -= dt) <= 0) place(), state = Chase;
  if (state != Chase) return false;
  chased += dt;
  gap = 0;
  Vec2 last = line;
  for (size_t i = at; i < trail.size(); i++) gap += dist(trail[i].p, last), last = trail[i].p;
  if (!foot) gap += dist(you.p(), last);
  gap = std::max(0.0, gap - LENGTH / 2 - 2.2);
  const double straight = dist(pose.p(), you.p());

  // What is in the way: pass on the right, else on the left, else wait behind it
  const Vec2 f = fwd(yaw), l = leftOf(f);
  const double sees = std::min(gap, 12 + v * 1.6);
  auto room = [&](double off) {
    double free = INF;
    auto see = [&](Vec2 p, double half, double wide) {
      Vec2 r = p - line;
      double a = dot(r, f);
      if (a > 0 && a < sees && std::abs(dot(r, l) - off) < WIDTH / 2 + wide + 0.2) free = std::min(free, a - half - LENGTH / 2);
    };
    for (auto &a : cars) if (std::abs(a.y - y) < 2.5) see(a.pose.p(), a.length / 2, a.width / 2);
    for (auto &p : people) if (p.mode != PedMode::Walk && p.mode != PedMode::Wait && p.mode != PedMode::Ride) see(p.pose.p(), 0.5, 0.35);
    return free;
  };
  double to = 0, free = room(0);
  for (double q : {-1.9, 1.9, -3.2}) {
    if (free > sees) break;
    if (double r = room(q); r > free + 3) to = q, free = r;
  }
  side = approach(side, to, 1.6 * dt * std::min(1.0, 0.25 + v / 6));
  double want = std::min(33.0, std::sqrt(std::max(0.0, 10 * (gap - 4))) + (foot ? 0 : speed));
  if (free < INF) want = std::min(want, std::max(0.0, free - 2.5) * 1.1);
  // round the corners at a speed that a car can hold
  if (at + 8 < trail.size()) {
    double bend = std::abs(wrap(yawOf(trail[at + 8].p - trail[at + 4].p) - yaw));
    if (bend > 0.25) want = std::min(want, std::max(7.0, 15 - bend * 8));
  }
  v = want > v ? std::min(want, v + 4.5 * dt) : std::max(want, v - 8 * dt);
  for (double step = v * dt; step > 0 && at < trail.size();) {
    Vec2 d = trail[at].p - line;
    double L = len(d);
    if (L <= step) line = trail[at++].p, step -= L;
    else line = line + d * (step / L), step = 0;
    if (L > 0.05) yaw = wrap(yaw + wrap(yawOf(d) - yaw) * std::min(1.0, dt * 6));
  }
  Vec2 p = line + leftOfYaw(yaw) * side;
  pose = {p.x, p.z, yaw};
  wheel += v * dt;
  if (at < trail.size()) { // as high as the road was under you
    double rise = trail[at].y - y, d = dist(trail[at].p, line) + 0.5, s = clampd(rise / d, -0.15, 0.15);
    slope += (std::atan(s) - slope) * std::min(1.0, dt * 8), y += clampd(rise, -0.2, 0.2) * std::min(1.0, v * dt / d);
  }
  stuck = v < 0.6 ? stuck + dt : 0;

  if (foot) {
    slow = straight < 13 || (straight < 40 && stuck > 1) ? slow + dt : 0;
    if (slow >= 1.5) return arrest({"車を降りたところを警察官に確保されました", "Officers caught you on foot"});
    if (stuck > 6) return arrest({"警察官に追いつかれました", "Officers ran after you and caught you"});
    return false;
  }
  const bool crawling = speed < 2.8;
  slow = crawling && (gap < 8 || (straight < 30 && stuck > 2)) ? slow + dt : 0;
  tail = gap < 14 ? tail + dt : std::max(0.0, tail - dt * 0.5);
  if (slow >= 1.5) return arrest({"停車したところを確保されました", "You stopped, and the police detained you"});
  if (tail >= 20) return arrest({"追跡の末に確保されました", "The patrol car stayed with you and boxed you in"});
  if (stuck > (chased > 30 ? 4 : 8) && crawling && straight < 90) return arrest({"警察官が走って来て確保しました", "Officers left their car, ran up and detained you"});
  if (stuck > 5 && straight > 60) place(); // held up out of sight: another car takes over
  return false;
}
} // namespace sim
