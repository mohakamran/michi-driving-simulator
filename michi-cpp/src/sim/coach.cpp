#include "coach.h"
#include "drive.h"
#include <cmath>
namespace sim {
struct Row { const char *key; Teaching t; };
static const Row ROWS[] = {
    {"red_light_violation", {{"信号無視です。", "You ran a red light."}, {"赤信号では、停止線の手前で必ず止まります。", "At a red light, always stop before the line."}}},
    {"stop_sign_violation", {{"一時停止をしていません。", "You did not stop at the stop sign."}, {"タイヤを完全に止めて、左右を確認してから進みましょう。", "Bring the car to a full stop, look both ways, and then go."}}},
    {"railroad_stop_violation", {{"踏切の前で止まっていません。", "You did not stop at the level crossing."}, {"踏切の前では必ず止まって、左右の安全を確かめます。", "Always stop before the crossing and check both ways."}}},
    {"tailgating_start", {{"前の車に近すぎます。", "You are too close to the car in front."}, {"アクセルを戻して、間をあけましょう。", "Ease off and let the gap grow."}}},
    {"following_close", {{"車間距離が短いです。", "The gap in front is getting short."}, {"少し間をあけましょう。", "Drop back a little."}}},
    {"off_road_start", {{"道路から出ています。", "You are off the road."}, {"ゆっくり道路に戻りましょう。", "Slow down and steer gently back onto the road."}}},
    {"wrong_side_start", {{"反対側を走っています。", "You are on the wrong side."}, {"日本は左側通行です。すぐに左側に戻りましょう。", "In Japan we drive on the left. Move back to the left now."}}},
    {"turn_without_signal", {{"合図がありませんでした。", "You did not signal."}, {"曲がる30メートル手前で合図を出しましょう。", "Signal 30 metres before you turn."}}},
    {"lane_change_without_signal", {{"合図がありませんでした。", "You did not signal."}, {"進路を変える3秒前に合図を出しましょう。", "Signal 3 seconds before you change lanes."}}},
    {"pedestrian_yield_violation", {{"歩行者に道をゆずっていません。", "You did not give way to a pedestrian."}, {"横断歩道では、歩行者がいつも先です。手前で止まって待ちましょう。", "People at a crossing always go first. Stop before it and wait."}}},
    {"pedestrian_near_miss", {{"歩行者に近すぎます。", "That was too close to a pedestrian."}, {"人のそばでは速度を落として、間をあけましょう。", "Slow down near people and leave them plenty of room."}}},
    {"hard_braking", {{"急ブレーキです。", "That was harsh braking."}, {"先をよく見て、早めにやさしくブレーキを踏みましょう。", "Look well ahead, and brake early and gently."}}},
    {"headlights_off_in_dark", {{"ライトがついていません。", "Your headlights are off."}, {"暗いときは、必ずライトをつけましょう。", "Always switch your headlights on in the dark."}}},
    {"high_beam_glare", {{"ハイビームのままです。", "Your high beam is still on."}, {"対向車がまぶしくないように、ロービームにしましょう。", "Dip your lights so you do not dazzle the other driver."}}},
    {"wheel_off_course", {{"脱輪しました。", "A wheel went off the course."}, {"後ろのタイヤは内側を通ります。もう少し大きく、ゆっくり回りましょう。", "The back wheels cut the corner. Turn a little wider and slower."}}},
    {"wheel_touch_edge", {{"縁石に当たりました。", "You touched the kerb."}, {"もう少しゆっくり進みましょう。", "Go a little slower."}}},
    {"collision", {{"ぶつかりました。", "You have hit something."}, {"いったん止まって、落ち着いてからやり直しましょう。", "Stop, stay calm, and then try again."}}},
    {"safety_check", {{"目で確認していません。", "You did not look over your shoulder."}, {"鏡に映らないところがあります。必ず目で確認しましょう。", "The mirrors do not show everything. Always look with your own eyes."}}},
    {"walk_on_red", {{"赤信号で渡っています。", "You are crossing on red."}, {"歩く人も信号を守ります。青になってから渡りましょう。", "Walkers must obey the signal too. Cross only when it is green."}}},
    {"walk_on_flash", {{"青の点滅で渡り始めました。", "You started on a flashing green."}, {"点滅したら、次の青まで待ちましょう。", "When it flashes, wait for the next green."}}},
    {"walk_off_crossing", {{"ここは横断歩道ではありません。", "This is not a crossing."}, {"近くの横断歩道を渡りましょう。", "Use the crosswalk nearby."}}},
    {"cycle_sidewalk_fast", {{"歩道では速すぎます。", "Too fast for the pavement."}, {"歩道では、歩く速さで走りましょう。", "On the pavement, ride at walking pace."}}},
};
static const Say EARLY[] = {
    {"赤信号です。ブレーキを踏んで、停止線で止まりましょう。", "The light is red. Brake now, and stop at the line."},
    {"一時停止です。停止線で完全に止まりましょう。", "Stop sign ahead. Come to a full stop at the line."},
    {"横断歩道に人がいます。止まって待ちましょう。", "Someone is at the crossing. Slow down and wait for them."},
    {"合図が出たままです。", "Your indicator is still on."},
    {"駐車ブレーキがかかっています。", "The parking brake is on."},
    {"赤信号です。青になるまで待ちましょう。", "The signal is red. Wait for the green man."},
};
Teaching teaching(const std::string &k, double limit) {
  if (k == "speeding_start") {
    std::string n = std::to_string((int)limit);
    return {{"速度超過です。", "You are over the speed limit."}, {"ここの制限速度は" + n + "キロです。アクセルを戻して、速度を落としましょう。", "The limit here is " + n + " km/h. Ease off the accelerator and slow down."}};
  }
  for (auto &r : ROWS)
    if (k == r.key) return r.t;
  return {};
}
std::vector<Say> coachLines() {
  std::vector<Say> o(std::begin(EARLY), std::end(EARLY));
  for (auto &r : ROWS) o.push_back(r.t.what), o.push_back(r.t.how);
  for (int l : {20, 30, 40, 50, 60}) { auto t = teaching("speeding_start", l); o.push_back(t.what), o.push_back(t.how); }
  return o;
}
bool Coach::may(const std::string &k, double now, double gap) {
  auto it = said.find(k);
  if (it != said.end() && now - it->second < gap) return false;
  said[k] = now;
  return true;
}
bool Coach::look(const Drive &d, Say &out) {
  if (d.walking && d.walkSignal == 0 && !d.onCrossing && d.kerbAway < 2.5 && d.walker.v > .4 && may("early5", d.time, 12)) return out = EARLY[5], true;
  if (d.walking || (d.hasRoutine && !d.routine.complete()) || d.time - lastAny < 5) return false;
  double v = d.car.speed(), now = d.time;
  auto give = [&](int i, double gap) {
    if (!may("early" + std::to_string(i), now, gap)) return false;
    lastAny = now, out = EARLY[i];
    return true;
  };
  // Would you still stop comfortably if you began to brake a second from now?
  auto late = [&](double dist) { double room = dist - v; return room < 1 || v * v / (2 * room) > 2.2; };
  if (v > 3 && d.car.vx > 0) {
    double dist;
    Aspect as = Aspect::Green;
    if (auto *a = d.upcoming(dist, as); a && dist > 1) {
      if (a->signal) {
        bool arrow = d.indicator == 2 && d.map->signals.at(a->ix).arrow(a->group, now);
        if (as == Aspect::Red && !arrow && late(dist) && give(0, 14)) return true;
      } else if (late(dist) && give(1, 14)) return true;
    }
    Vec2 f = fwd(d.car.yaw), p = d.front();
    for (size_t i = 0; i < d.people.links.size(); i++) {
      auto &l = d.people.links[i];
      Vec2 r = l.cw.c - p;
      double al = dot(r, f) - l.cw.width / 2, side = std::abs(dot(r, leftOf(f)));
      if (al < 2 || al > 45 || side > 6 || !late(al)) continue;
      int sig = d.people.signalFor(l, now);
      for (auto *q : d.people.at(i))
        if ((q->mode == PedMode::Cross || (q->mode == PedMode::Wait && sig < 0)) && give(2, 16)) return true;
    }
    if (d.last.handbrake && d.last.throttle > .2 && give(4, 20)) return true;
  }
  // An indicator left on after the turn
  if (!d.indicator || v < 3) signalOdo = d.car.odometer;
  else if (d.car.odometer - signalOdo > 180 && std::abs(d.car.yawRate) < .05 && give(3, 25)) return signalOdo = d.car.odometer, true;
  return false;
}
} // namespace sim
