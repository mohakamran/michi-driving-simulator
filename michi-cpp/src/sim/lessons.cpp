#include "lessons.h"
#include "coach.h"
#include <map>
namespace sim {
static Vec2 v2(const Json &j) { return {j["x"].num(), j["z"].num()}; }
static Say sayOf(const Json &j) { return {j["ja"].str(), j["en"].str()}; }
static std::string fmt(const char *f, double v) {
  char b[256];
  snprintf(b, sizeof b, f, v);
  return b;
}
static std::string I(double v) { return fmt("%.0f", v); }

std::vector<Lesson> loadLessons(const Map &m) {
  std::vector<Lesson> out;
  auto level = [](const std::string &s) { return s == "low" ? 1 : s == "medium" ? 2 : s == "high" ? 3 : 0; };
  for (auto &l : m.j["lessons"]["LESSONS"].a) {
    Lesson q;
    if (l.has("mapId") && l["mapId"].str() != "jp-school-01") q.map = l["mapId"].str();
    q.id = l["id"].str(), q.stage = l["stage"].str();
    q.title = {l["titleJa"].str(), l["title"].str()}, q.summary = {l["summaryJa"].str(), l["summary"].str()};
    if (l.has("intro")) q.intro = sayOf(l["intro"]);
    q.start = v2(l["start"]["position"]), q.yaw = l["start"]["yaw"].num();
    q.traffic = level(l["traffic"].str()), q.people = l.has("pedestrians") ? level(l["pedestrians"].str()) : q.traffic ? 1 : 0;
    q.pass = l["passScore"].i(70), q.quiz = l["quiz"].i(0), q.predrive = l["predrive"].b();
    if (l.has("challenge")) q.par = l["challenge"]["parS"].num();
    if (l.has("environment")) {
      q.hasEnv = true;
      const std::string &t = l["environment"]["timeOfDay"].str(), &w = l["environment"]["weather"].str();
      q.time = t == "dusk" ? 3 : t == "night" ? 4 : 1;
      q.weather = w == "rain" ? 1 : w == "fog" ? 2 : w == "snow" ? 3 : w == "cloudy" ? 4 : w == "storm" ? 5 : 0;
    }
    for (auto &s : l["steps"].a) {
      Step p;
      p.kind = s["kind"].str(), p.say = sayOf(s["say"]);
      for (const char *k : {"courseId", "bayId", "crossingId"})
        if (s.has(k)) p.id = s[k].str();
      p.facing = s["facing"].str();
      if (s.has("target")) p.target = v2(s["target"]);
      if (s.has("before")) p.target = v2(s["before"]);
      p.radius = s.has("radius") ? s["radius"].num() : s.has("tolerance") ? s["tolerance"].num() : p.kind == "indicate" ? 6 : 5;
      p.min = s["minKmh"].num(), p.max = s.has("maxKmh") ? s["maxKmh"].num() : s["withinM"].num(), p.hold = s["holdS"].num();
      p.side = s["side"].str() == "left" ? 1 : s["side"].str() == "right" ? 2 : 0;
      q.steps.push_back(p);
    }
    out.push_back(q);
  }
  for (auto &l : m.j["lessons"]["TOURS"].a) {
    Lesson q;
    q.tour = true, q.map = l["mapId"].str() == "jp-school-01" ? "" : l["mapId"].str(), q.id = l["id"].str(), q.stage = l["stage"].str();
    q.exam = q.stage == "免許試験", q.predrive = q.exam;
    q.title = {l["titleJa"].str(), l["title"].str()}, q.summary = {l["summaryJa"].str(), l["summary"].str()};
    for (auto &v : l["via"].a) q.via.push_back(v.kind == Json::Str ? Lesson::Via{v.str(), {}} : Lesson::Via{v["at"].str(), {v["ja"].str(), v["en"].str()}});
    q.traffic = q.exam ? 2 : l.has("traffic") ? level(l["traffic"].str()) : 1, q.people = 2;
    const std::string &t = l["timeOfDay"].str(), &w = l["weather"].str();
    q.hasEnv = true, q.time = t == "dusk" ? 3 : t == "night" ? 4 : 1;
    q.weather = w == "rain" ? 1 : w == "fog" ? 2 : w == "snow" ? 3 : w == "cloudy" ? 4 : 0;
    if (!q.exam) q.par = 180;
    out.push_back(q);
  }
  return out;
}
std::vector<Question> questions(const Map &m, const std::vector<Lesson> &all, const Lesson &l, Rng &rng) {
  std::vector<Question> out;
  if (!l.quiz) return out;
  auto add = [&](const std::string &id) {
    for (auto &q : m.j["quiz"][id.c_str()].a) out.push_back({sayOf(q["q"]), sayOf(q["why"]), q["answer"].b()});
  };
  if (l.test()) {
    for (auto &o : all) {
      if (&o == &l) break;
      add(o.id);
    }
    for (size_t i = out.size(); i > 1; i--) std::swap(out[i - 1], out[(size_t)rng.below((int)i)]);
  } else {
    add(l.id);
    for (size_t i = out.size(); i > 1; i--) std::swap(out[i - 1], out[(size_t)rng.below((int)i)]);
  }
  if (out.size() > (size_t)l.quiz) out.resize((size_t)l.quiz);
  return out;
}

// ── Judging ────────────────────────────────────────────────────────────────
void Course::begin(const Lesson &l, const Map &m) { def = &l, map = &m; }
static const Say MISTAKES{"ミスが多すぎました", "Too many mistakes"};
void Course::speak(const Say &s, SayKind k) {
  lastKind = k;
  if (say) say(s, k);
}
void Course::start() {
  started = true;
  const Say &f = def->steps[0].say;
  speak(def->intro.en.empty() ? f : Say{def->intro.ja + f.ja, def->intro.en + " " + f.en}, SayKind::Instruction);
}
void Course::fail(double t, Say why) {
  if (status) return;
  status = 2;
  failReason = why;
  deductions.push_back({t, score, {why.ja + "（検定中止）", why.en + " (test stopped)"}, ""});
  score = 0;
  Say how = teach && !def->test() ? teaching(failKey, limitNow).how : Say{};
  if (def->exam) return speak({why.ja + "。試験はここで中止です。", why.en + ". The exam stops here."}, SayKind::Result);
  speak({why.ja + "。" + how.ja + "ここで終了です。", why.en + "." + (how.en.empty() ? "" : " " + how.en) + " The lesson ends here."}, SayKind::Result);
}
void Course::penalise(double t, int pts, Say why, const std::string &key, bool aloud) {
  if (status) return;
  deductions.push_back({t, pts, why, key});
  score = std::max(0, score - pts);
  auto times = std::count_if(deductions.begin(), deductions.end(), [&](auto &d) { return d.key == key; });
  Say again;
  if (!def->challenge() && times == 2) again = {"これで2回目です。次は気をつけましょう。", " That is the second time, so please watch it."};
  if (!def->challenge() && times > 2) again = {"何度も続いているので、この教習はもう一度練習しましょう。", " This keeps happening, so we will practise this lesson once more."};
  Say how = teach && !def->test() && !def->challenge() && times <= 2 ? teaching(key, limitNow).how : Say{};
  if (aloud) speak({why.ja + "。" + how.ja + again.ja, why.en + "." + (how.en.empty() ? "" : " " + how.en) + again.en}, SayKind::Warning);
  if (def->pass >= 100) fail(t, {why.ja + "（ノーミス失敗）", why.en + " (no-mistake run over)"});
}
void Course::event(const Event &e, double t) {
  if (e.type.size() > 4 && e.type.ends_with("_end")) {
    std::string s = e.type.substr(0, e.type.size() - 4) + "_start";
    std::erase_if(ongoing, [&](auto &o) { return o.key == s; });
  }
  if (status || !started) return;
  size_t n = deductions.size();
  if (e.type == "speeding_start") limitNow = e.g("limit");
  failKey = e.type;
  if (def->exam) examine(e, t);
  else judge(e, t);
  if (deductions.size() > n && e.type.ends_with("_start")) ongoing.push_back({e.type, t, deductions[n].why, deductions[n].points});
}
void Course::judge(const Event &e, double t) {
  const std::string &k = e.type;
  const Step *s = cur();
  auto D = [&](int p, std::string ja, std::string en) { penalise(t, p, {ja, en}, k); };
  if (k == "lane_change") {
    if (s && s->kind == "lane_change" && e.g("side") == s->side) laneChanged = true;
  } else if (k == "wheel_off_course") D(20, "脱輪（" + e.t("ja") + "）", "Wheel off the course (" + e.t("ja") + ")");
  else if (k == "wheel_touch_edge") D(5, "縁石に接触", "Touched the kerb");
  else if (k == "collision") {
    if (e.t("what") == "pole") D(10, "ポールに接触", "Touched a pole");
    else if (e.g("impact") > 0.5) fail(t, {"接触事故", "Collision"});
  } else if (k == "red_light_violation") fail(t, {"信号無視", "Ran a red light"});
  else if (k == "railroad_closed_entry") fail(t, {"遮断踏切立入り", "Entered a closing level crossing"});
  else if (k == "railroad_stop_violation") fail(t, {"踏切不停止", "Did not stop at the level crossing"});
  else if (k == "railroad_stop_compliance") railDone = true;
  else if (k == "stop_sign_violation") D(20, "一時不停止", "Did not stop at 止まれ");
  else if (k == "turn_without_signal" || k == "lane_change_without_signal") D(5, "合図不履行", "No indicator");
  else if (k == "speeding_start") D(10, "速度超過", "Over the speed limit");
  else if (k == "tailgating_start") D(10, "車間距離不保持（" + I(e.g("guide")) + "m以上あけましょう）", "Too close to the car in front (keep at least " + I(e.g("guide")) + " m)");
  else if (k == "following_close") D(3, "車間距離が短い（" + I(e.g("guide")) + "m以上あけましょう）", "Gap to the car in front too short (keep at least " + I(e.g("guide")) + " m)");
  else if (k == "off_road_start") D(10, "路外への逸脱", "Left the road");
  else if (k == "wrong_side_start") D(20, "通行区分違反", "Wrong side of the road");
  else if (k == "hard_braking") {
    if (!(s && s->kind == "emergency_stop") && sinceEmergency >= 5) D(5, "急ブレーキ", "Harsh braking");
  } else if (k == "pedestrian_yield_violation") D(20, "歩行者妨害", "Did not give way to a pedestrian");
  else if (k == "safety_check") {
    if (e.g("done")) speak({"安全確認よし。", "Good — you checked over your shoulder."}, SayKind::Feedback);
    else if (e.g("turn")) D(5, "巻き込み確認なし（左折前に Z で左後方を確認）", "No left shoulder check before turning left (hold Z)");
    else D(5, "進路変更の目視なし", std::string("No shoulder check before changing lanes (hold ") + (e.g("side") == 1 ? "Z)" : "X)"));
  } else if (k == "headlights_off_in_dark") D(10, "無灯火（ライトをつけましょう：L キー）", "Driving in the dark without headlights (press L)");
  else if (k == "high_beam_glare") D(5, "減光しない（対向車にはロービーム：K キー）", "High beam dazzled an oncoming car (press K)");
}
/** 運転免許技能試験: the marks of the police for the road test. They are told at the end, not on the way. */
void Course::examine(const Event &e, double t) {
  const std::string &k = e.type;
  auto D = [&](int p, std::string ja, std::string en) { penalise(t, p, {std::move(ja), std::move(en)}, k, false); };
  // 特別減点: the first time is only noted, the second time both count
  auto Sp = [&](int p, std::string ja, std::string en) {
    const auto n = std::count_if(deductions.begin(), deductions.end(), [&](auto &d) { return d.key == k; });
    if (!n) deductions.push_back({t, 0, {ja + "（1回目：注意のみ）", en + " (first time: only noted)"}, k});
    else D(n == 1 ? 2 * p : p, std::move(ja), std::move(en));
  };
  auto stop = [&](const char *ja, const char *en) { fail(t, {ja, en}); };
  if (k == "red_light_violation") stop("信号無視", "Ran a red light");
  else if (k == "stop_sign_violation") stop("指定場所一時不停止", "Did not stop at a 止まれ sign");
  else if (k == "railroad_closed_entry") stop("遮断踏切立入り", "Entered a closing level crossing");
  else if (k == "railroad_stop_violation") stop("踏切不停止", "Did not stop at the level crossing");
  else if (k == "railroad_blocked") stop("踏切内で停止", "Stopped on a level crossing");
  else if (k == "pedestrian_yield_violation") stop("横断者保護違反", "Did not stop for somebody at a crossing");
  else if (k == "wrong_side_start") stop("右側通行", "Drove on the wrong side");
  else if (k == "off_road_start") stop("脱輪・路外への逸脱", "Left the road");
  else if (k == "priority_violation" || k == "right_turn_cut") stop("進行妨害", "Got in the way of somebody with priority");
  else if (k == "overtaking_prohibited") stop("追越し違反", "Overtook where it is forbidden");
  else if (k == "collision") {
    if (e.t("what") != "pole" && e.g("impact") > .3) stop("接触事故", "Collision");
    else D(20, "接触", "Touched something");
  } else if (k == "speeding_start") D(20, "速度超過（制限 " + I(e.g("limit")) + " km/h）", "Over the speed limit (" + I(e.g("limit")) + " km/h)");
  else if (k == "tailgating_start") D(20, "車間距離不保持", "Much too close to the vehicle in front");
  else if (k == "following_close") Sp(10, "車間距離が短い", "Not enough distance to the vehicle in front");
  else if (k == "turn_without_signal" || k == "lane_change_without_signal") D(5, "合図不履行", "No indicator, or too late");
  else if (k == "safety_check") { if (!e.g("done")) D(10, e.g("turn") ? "巻き込み確認なし" : "進路変更時の安全確認なし", e.g("turn") ? "No look over the left shoulder before turning left" : "No look over the shoulder before changing lanes"); }
  else if (k == "turn_wrong_lane") D(10, "通行帯違反（右左折の車線）", "Turned from the wrong lane");
  else if (k == "turn_too_fast") D(20, "徐行違反（右左折が速い：" + I(e.g("kmh")) + " km/h）", "Too fast round the corner (" + I(e.g("kmh")) + " km/h)");
  else if (k == "junction_blocked") D(20, "交差点等進入禁止違反", "Stood inside a junction");
  else if (k == "cyclist_too_close" || k == "pedestrian_near_miss") D(20, "側方間隔不保持", "Passed a person or a bicycle too closely");
  else if (k == "hard_braking") D(10, "急ブレーキ", "Harsh braking");
  else if (k == "horn_misuse") D(10, "警音器使用制限違反", "Used the horn without need");
  else if (k == "headlights_off_in_dark") D(10, "無灯火", "Drove in the dark without headlights");
  else if (k == "high_beam_glare") D(10, "減光義務違反", "Dazzled somebody with high beam");
  else if (k == "entered_on_yellow") Sp(10, "黄信号で進入", "Entered on yellow");
  else if (k == "slow_start") Sp(10, "発進手間どり", "Slow to move off on green");
  else if (k == "slow_drive") Sp(10, "速度維持（流れに乗らない）", "Much slower than the road allows");
  else if (k == "kerb") { if (t - kerbAt > 6) kerbAt = t, D(10, "接輪（縁石に接触）", "Touched the kerb"); }
}
static const Json *bayOf(const Map &m, const std::string &id) {
  for (auto &b : m.j["map"]["parkingBays"].a)
    if (b["id"].str() == id) return &b;
  return nullptr;
}
bool Course::target(Vec2 &out) const {
  const Step *s = cur();
  if (!s || status) return false;
  if (s->kind == "goto" || s->kind == "stop_at" || s->kind == "indicate" || s->kind == "pull_over" || s->kind == "finish") { out = s->target; return true; }
  if (s->kind == "park") {
    if (auto *b = bayOf(*map, s->id)) { out = v2((*b)["center"]); return true; }
  }
  if (s->kind == "course" || s->kind == "hill_start")
    for (auto &c : map->course)
      if (c.id == s->id) { out = c.line.pts.back(); return true; }
  return false;
}
void Course::update(double dt, double t, const Car &c) {
  for (size_t i = 0; i < later.size(); i++)
    if (t >= later[i].at) { Say s = later[i].s; later.erase(later.begin() + (long)i); speak(s, SayKind::Instruction); break; }
  if (status) return;
  for (size_t i = 0; i < ongoing.size() && !status; i++)
    if (t - ongoing[i].t >= 8) {
      ongoing[i].t = t;
      On o = ongoing[i];
      penalise(t, o.pts, {o.why.ja + "（続いています）", o.why.en + " (still going on)"}, o.key, !def->exam);
    }
  const Step *s = cur();
  if (status || !s) return;
  stepTime += dt, sinceEmergency += dt, elapsed += dt;
  bool done = false;
  const std::string &k = s->kind;
  CourseHit h;
  bool on = map->courseAt(c.pos, h);
  const CoursePiece *piece = nullptr;
  for (auto &p : map->course)
    if (p.id == s->id) piece = &p;
  if (def->exam && elapsed > EXAM_SECONDS) return fail(t, {"時間切れ（12分）", "Out of time (12 minutes)"});
  if (k == "goto") done = dist(s->target, c.pos) < s->radius;
  else if (k == "pull_over" || k == "finish") {
    const Vec2 f = fwd(s->yaw), r = c.pos - s->target;
    const double ahead = dot(r, f), aside = std::abs(dot(r, leftOf(f)));
    const bool along = std::cos(c.yaw - s->yaw) > .7 && aside < 8;
    if (along && ahead > -70 && ahead < 12) indicated |= c.indicator == 1, entered = true;
    if (along && c.speed < .1 && std::abs(ahead) < s->radius) waited += dt;
    else waited = 0;
    if (entered && !bySide && along && ahead > 35) {
      if (def->exam) penalise(t, 10, {"指示された場所を通り過ぎた", "Drove past the place where you should stop"}, "control", false), done = true;
      else entered = false, penalise(t, 5, {"通り過ぎました", "Drove past the place"}, "control");
    }
    if (waited > .8 && !bySide) {
      bySide = true;
      double reach = -INF;
      for (Vec2 q : c.corners) reach = std::max(reach, dot(q - s->target, leftOf(f)));
      const double gap = s->edge - reach;
      if (gap > .7) penalise(t, 5, {"停車が路端から離れすぎ（" + fmt("%.1f", gap) + " m）", "Stopped too far from the kerb (" + fmt("%.1f", gap) + " m)"}, "control", !def->exam);
      if (!indicated) penalise(t, 5, {"停車の合図なし", "No signal before pulling in"}, "turn_without_signal", !def->exam);
    }
    if (bySide && k == "pull_over") done = true;
    if (bySide && k == "finish") {
      stopAt += dt;
      if (c.hand) done = true;
      else if (stopAt > 12) penalise(t, 5, {"駐車措置（サイドブレーキ）", "Parking brake not put on"}, "control", false), done = true;
    }
    if (done) stood = c.pos;
  } else if (k == "move_off") {
    indicated |= c.indicator == 2;
    if (dist(c.pos, stood) < 1.5) laneChanged |= c.lookRight < 6;
    if (dist(c.pos, stood) > 5) {
      if (!indicated) penalise(t, 5, {"発進の合図なし", "No signal before moving off"}, "turn_without_signal", false);
      if (!laneChanged) penalise(t, 10, {"発進時の安全確認なし", "No look over the right shoulder before moving off"}, "safety_check", false);
      done = true;
    }
  }
  else if (k == "speed") {
    double v = c.speed * 3.6;
    hold = v >= s->min && v <= s->max ? hold + dt : 0;
    done = hold >= s->hold;
  } else if (k == "stop_at") {
    double d = dist(s->target, c.pos);
    if (c.speed < 0.2 && stepTime > 1 && d < s->radius + 6) {
      done = true;
      if (d > s->radius) penalise(t, 5, {"停止位置不良", "Stopped off the mark (" + fmt("%.1f", d) + " m)"}, "control");
      else speak({"停止位置ぴったりです（誤差" + fmt("%.1f", d) + "m）。", "Good stop, right at the mark (" + fmt("%.1f", d) + " m)."}, SayKind::Feedback);
    }
  } else if (k == "indicate") {
    if (c.indicator == s->side) indicated = true;
    if (dist(s->target, c.pos) < s->radius) {
      if (!indicated) penalise(t, 5, {"合図が遅い", "Indicator too late"}, "turn_without_signal");
      done = true;
    }
  } else if (k == "course") {
    bool here = on && h.piece == piece;
    if (here) entered = true, maxS = std::max(maxS, h.s);
    done = entered && piece && maxS > piece->line.length - 2 && !here;
  } else if (k == "hill_start") {
    if (on && h.piece == piece && piece->hill) {
      if (!hStopped && h.s > piece->up0 + 3 && h.s < piece->up1 - 2 && c.speed < 0.15) {
        hStopped = true, hStop = hMin = h.s;
        speak({"停止しました。後退しないように発進してください。", "Stopped. Now pull away without rolling back."}, SayKind::Feedback);
      }
      if (hStopped) {
        hMin = std::min(hMin, h.s);
        double r = hStop - hMin;
        if (r > 0.5 && !hRolled) hRolled = r, penalise(t, r > 1 ? 20 : 10, {"坂道で後退", "Rolled back (" + fmt("%.1f", r) + " m)"}, "control");
        if (r > 2) fail(t, {"坂道で大きく後退", "Rolled back more than 2 m"});
      } else if (h.s > piece->up1) {
        penalise(t, 10, {"坂道で停止しなかった", "Did not stop on the slope"}, "control");
        hStopped = true, hStop = hMin = h.s;
      }
      done = hStopped && h.s > piece->down0;
    }
  } else if (k == "lane_change") done = laneChanged;
  else if (k == "rail") done = railDone;
  else if (k == "emergency_stop") {
    if (!braking) {
      fast = c.speed * 3.6 >= s->min ? fast + dt : 0;
      if (fast > 0.8) braking = true, brakeAt = c.pos, speak({"ブレーキ！", "Brake!"}, SayKind::Feedback);
    } else if (c.speed < 0.2) {
      double d = dist(brakeAt, c.pos);
      if (d > s->max) penalise(t, d > s->max * 1.5 ? 40 : 20, {"停止距離が長すぎます（" + I(d) + "m、目標" + I(s->max) + "m以内）", "Took too far to stop (" + I(d) + " m, aim: within " + I(s->max) + " m)"}, "control");
      else speak({"しっかり止まりました（" + I(d) + "m）。とても良い反応です。", "You stopped well (" + I(d) + " m). Very good reaction."}, SayKind::Feedback);
      sinceEmergency = 0;
      done = true;
    }
  } else if (k == "park") {
    const Json *b = bayOf(*map, s->id);
    if (!b) done = true;
    else {
      if (c.gear != 'N' && c.gear != lastGear) reversals++, lastGear = c.gear;
      Shape bay{false, v2((*b)["center"]), (*b)["length"].num() / 2, (*b)["width"].num() / 2, (*b)["yaw"].num()};
      bool in = true;
      for (Vec2 q : c.corners) in &= inBox(q, bay, 0.05);
      double y = std::abs(wrap(c.yaw - bay.yaw));
      bool ok = in && std::min(y, PI - y) < 0.17 && (s->facing == "any" || std::abs(wrap(c.yaw - bay.yaw - PI)) < 0.3) && c.speed < 0.1;
      still = ok ? still + dt : 0;
      if (still > 1) {
        done = true;
        int extra = std::max(0, (reversals - 2) / 2);
        if (extra) penalise(t, 5 * extra, {"切り返しが多すぎます（" + I(extra) + "回）", "Too many extra manoeuvres (" + I(extra) + ")"}, "control");
        else speak({"きれいに入りました。", "Neatly parked."}, SayKind::Feedback);
      }
    }
  }
  if (done && !status) next(t);
}
static int areaOf(const std::string &k) {
  if (k == "speeding_start") return 1;
  if (k == "tailgating_start" || k == "following_close" || k == "pedestrian_yield_violation") return 2;
  if (k == "safety_check" || k == "turn_without_signal" || k == "lane_change_without_signal" || k == "headlights_off_in_dark") return 3;
  if (k == "control" || k == "wheel_off_course" || k == "wheel_touch_edge" || k == "collision" || k == "hard_braking" || k == "off_road_start" || k == "predrive") return 4;
  return 0;
}
Review Course::review() const {
  Review r;
  std::map<std::string, int> times;
  for (auto &d : deductions)
    if (!d.key.empty()) times[d.key]++;
  int lost[5] = {}, practise = 0;
  bool habit[5] = {};
  for (auto &d : deductions)
    if (!d.key.empty()) {
      int a = areaOf(d.key);
      r.areas[a].faults++, lost[a] += d.points, habit[a] |= times[d.key] >= 3;
    }
  for (int i = 0; i < 5; i++) {
    auto &a = r.areas[i];
    a.rating = !a.faults ? 0 : habit[i] || lost[i] >= 30 ? 3 : lost[i] <= 5 ? 1 : 2;
    r.retake |= a.rating == 3, practise += a.rating == 2;
  }
  r.retake |= practise >= 3;
  return r;
}
void Course::next(double t) {
  step++;
  stepTime = hold = maxS = hStop = hMin = hRolled = still = fast = 0;
  indicated = railDone = laneChanged = braking = entered = hStopped = bySide = false, waited = stopAt = 0;
  reversals = 0, lastGear = 'D';
  if (const Step *s = cur()) {
    static const Say PRAISE[3] = {{"いいですね。", "Nice."}, {"その調子です。", "That’s the way."}, {"上手ですよ。", "Well driven."}};
    bool clean = deductions.size() == praised;
    praised = deductions.size();
    if (clean && step % 2 == 0 && lastKind != SayKind::Feedback && !def->test()) {
      const Say &p = PRAISE[(step / 2) % 3];
      speak({p.ja + s->say.ja, p.en + " " + s->say.en}, SayKind::Instruction);
    } else if (lastKind == SayKind::Feedback) later.push_back({t + 1.8, s->say});
    else speak(s->say, SayKind::Instruction);
    return;
  }
  bool points = def->challenge() || def->test(), retake = !def->challenge() && !def->exam && review().retake; // the exam counts marks and nothing else
  status = !retake && (!points || score >= def->pass) ? 1 : 2;
  if (retake) {
    failReason = {"同じ違反や誤りが繰り返されたため、もう一度この教習を受けましょう", "The same rules were broken again and again, so this lesson has to be taken once more"};
    speak({"お疲れさまでした。繰り返しの多かったところを、もう一度一緒に練習しましょう。", "Thank you. Some things kept going wrong, so let’s take this lesson together once more."}, SayKind::Result);
    return;
  }
  std::string n = I(score);
  if (status == 2) failReason = def->exam ? Say{"得点 " + n + " 点（合格は " + I(def->pass) + " 点以上）", "Score " + n + " below " + I(def->pass)} : MISTAKES;
  if (status == 1 && def->challenge()) {
    rank = score >= 100 && elapsed <= def->par ? 'S' : score >= 90 && elapsed <= def->par * 1.3 ? 'A' : score >= 80 ? 'B' : 'C';
    speak({std::string("ゴール！ ランク") + rank + "です（" + fmt("%.1f", elapsed) + "秒）。", std::string("Finish! Rank ") + rank + " (" + fmt("%.1f", elapsed) + " s)."}, SayKind::Result);
  } else if (def->exam) speak({"お疲れさまでした。技能試験は終わりです。次は学科試験です。", "Thank you, that was the driving part. Now for the theory questions."}, SayKind::Result);
  else if (status == 1 && !points) speak({"お疲れさまでした。安全な運転でした。合格です。", "Well done. You drove safely, and you have passed."}, SayKind::Result);
  else if (status == 1) speak({"お疲れさまでした。合格です。", "Well done, you have passed."}, SayKind::Result);
  else speak({"お疲れさまでした。ミスが多く、今回は不合格です。", "Not a pass this time: there were too many mistakes."}, SayKind::Result);
}
void Course::applyQuiz(int wrong, int total) {
  if (status != 1 || !wrong) return;
  deductions.push_back({0, std::min(score, wrong * 5), {"学科の誤答 " + I(wrong) + "問", I(wrong) + (wrong > 1 ? " wrong answers in the questions" : " wrong answer in the questions")}, ""});
  score = std::max(0, score - wrong * 5);
  bool test = def->test(), poor = test ? wrong > total * 0.1 : wrong > total / 2.0;
  if (!poor && (!test || score >= def->pass)) return;
  status = 2;
  failReason = poor ? Say{"学科：" + I(total) + "問中" + I(total - wrong) + "問正解（" + (test ? "90%以上" : "半分以上の正解") + "で合格）", "Only " + I(total - wrong) + " of " + I(total) + " questions right (" + (test ? "90%" : "more than half") + " needed)"}
                    : MISTAKES;
}

// ── Getting ready to drive ─────────────────────────────────────────────────
const std::vector<Routine::Item> &Routine::items(Kit kit, bool quick, bool manual, bool clutch) {
  if (quick) {
    static const Item HELMET{"seatbelt", {"ヘルメットをかぶり、あごひもを締める", "Put your helmet on and fasten the strap"}, {"F キー", "F key"}};
    static const Item KEY{"key", {"キーを差し込んで ON に回す", "Put the key in and turn it to ON"}, {"I キー", "I key"}};
    static const std::vector<Item> C[3] = {
        {{"seatbelt", {"シートベルトを締める", "Fasten your seatbelt"}, {"F キー", "F key"}}, KEY,
         {"ignition", {"ブレーキを踏んでエンジンをかける", "Hold the brake and start the engine"}, {"S を押したまま I キー", "Hold S, press I"}},
         {"shift", {"ギアを P から D に入れる", "Shift from P to D"}, {"S を押したまま Shift キー", "Hold S, press Shift"}},
         {"release", {"駐車ブレーキを戻す", "Release the parking brake"}, {"スペースキー", "Space bar"}}},
        {{"seatbelt", {"シートベルトを締める", "Fasten your seatbelt"}, {"F キー", "F key"}}, KEY,
         {"ignition", {"クラッチとブレーキを踏んでエンジンをかける", "Hold clutch and brake, start the engine"}, {"S を押したまま I キー", "Hold S, press I"}},
         {"shift", {"ギアを1速に入れる", "Select first gear"}, {"S を押したまま Shift キー", "Hold S, press Shift"}},
         {"release", {"駐車ブレーキを戻す", "Release the parking brake"}, {"スペースキー", "Space bar"}}},
        // With a clutch of your own the car waits in neutral, and first gear is yours to select
        {{"seatbelt", {"シートベルトを締める", "Fasten your seatbelt"}, {"F キー", "F key"}}, KEY,
         {"ignition", {"クラッチとブレーキを踏んでエンジンをかける", "Hold clutch and brake, start the engine"}, {"S を押したまま I キー", "Hold S, press I"}},
         {"release", {"駐車ブレーキを戻す", "Release the parking brake"}, {"スペースキー", "Space bar"}}}};
    static const std::vector<Item> M = {HELMET, KEY,
        {"ignition", {"ブレーキをかけてエンジンをかける", "Hold the brake and start the engine"}, {"S を押したまま I キー", "Hold S, press I"}},
        {"shift", {"サイドスタンドを払う", "Fold up the side stand"}, {"S を押したまま Shift キー", "Hold S, press Shift"}},
        {"release", {"ギアを1速に入れる", "Shift into first gear"}, {"スペースキー", "Space bar"}}};
    static const std::vector<Item> S(M.begin(), M.end() - 1);
    static const std::vector<Item> B = {HELMET, {"shift", {"スタンドを払う", "Fold up the stand"}, {"Shift キー", "Shift key"}}};
    return kit == Car ? C[clutch ? 2 : manual] : kit == Motorbike && !clutch ? M : kit != Bicycle ? S : B;
  }
  const bool two = kit != Car;
  static const std::vector<Item> B = {
      {"look", {"バイクの周りの安全確認（左・右・後ろ）", "Look all round: left, right and behind"}, {"Z・X・G を押して見る", "Hold Z, X and G to look"}},
      {"seatbelt", {"ヘルメットをかぶり、あごひもを締める", "Put your helmet on and fasten the strap"}, {"F キー", "F key"}},
      {"brake", {"前ブレーキをかけたまま、またがる", "Hold the brake and get on"}, {"S / ↓ を押し続ける", "Hold S / ↓"}},
      {"ignition", {"エンジンをかける", "Start the engine"}, {"ブレーキをかけたまま I キー", "I key, brake held"}},
      {"shift", {"サイドスタンドを払う", "Fold up the side stand"}, {"ブレーキをかけたまま Shift キー", "Shift key, brake held"}},
      {"release", {"ギアを1速に入れる", "Shift into first gear"}, {"スペースキー", "Space bar"}},
      {"signal", {"右の合図を出し、右後方を目で確認", "Signal right, then look over your right shoulder"}, {"E キー → X または G", "E key, then X or G"}},
      {"go", {"ゆっくり発進", "Pull away gently"}, {"W / ↑", "W / ↑"}},
  };
  if (two) return B;
  static const std::vector<Item> L = {
      {"look", {"車の周りの安全確認（左・右・後ろ）", "Look all round: left, right and behind"}, {"Z・X・G を押して見る", "Hold Z, X and G to look"}},
      {"seatbelt", {"シートベルトを締める", "Fasten your seatbelt"}, {"F キー", "F key"}},
      {"brake", {"ブレーキペダルを踏む", "Press and hold the brake"}, {"S / ↓ を押し続ける", "Hold S / ↓"}},
      {"ignition", {"エンジンをかける", "Start the engine"}, {"ブレーキを踏んだまま I キー", "I key, brake held"}},
      {"shift", {"ギアを P から D に入れる", "Shift from P to D"}, {"ブレーキを踏んだまま Shift キー", "Shift key, brake held"}},
      {"release", {"サイドブレーキを戻す", "Release the parking brake"}, {"スペースキー", "Space bar"}},
      {"signal", {"右の合図を出し、右後方を目で確認", "Signal right, then look over your right shoulder"}, {"E キー → X または G", "E key, then X or G"}},
      {"go", {"ブレーキを離して、ゆっくり発進", "Release the brake and pull away gently"}, {"W / ↑", "W / ↑"}},
  };
  return L;
}
void Routine::start() { say({"では、乗車してからの発進の手順を確認します。順番にやってみましょう。まず、車の周りの安全を確認してください。", "Let’s go through the start-up routine, step by step. First, look all round the car."}, SayKind::Instruction); }
void Routine::advance() {
  index++;
  if (!complete()) say(list()[(size_t)index].label, SayKind::Instruction);
  else say({"上手に発進できました。", "Nicely done — you are on your way."}, SayKind::Feedback);
}
void Routine::wrong(const Say &s) {
  mistakes++;
  say(s, SayKind::Feedback);
  if (mistake) mistake(s);
}
bool Routine::done(const std::string &id) const { return id == "seatbelt" ? belt : id == "key" ? key : id == "ignition" ? engine : id == "shift" ? inD : id == "release" ? !parking : false; }
void Routine::next(double brake) {
  if (complete() || !quick) return;
  const std::string id = now()->id;
  action(id == "seatbelt" ? 'b' : id == "key" || id == "ignition" ? 'i' : id == "shift" ? 's' : 'r', brake);
}
void Routine::action(char a, double brake) {
  if (complete()) return;
  const bool two = kit != Car;
  if (quick) {
    const bool foot = brake > 0.3;
    if (a == 'b') belt = true;
    else if (a == 'i' && kit != Bicycle && !engine) {
      if (!belt) return wrong(two ? Say{"先にヘルメットをかぶりましょう（F キー）", "Put your helmet on first (F key)"} : Say{"先にシートベルトを締めましょう（F キー）", "Fasten your seatbelt first (F key)"});
      if (!key) key = true;
      else if (!foot) return wrong({"ブレーキをかけたままエンジンをかけます（S を押したまま I）", "Hold the brake while you start the engine (hold S, press I)"});
      else if (engine = true; clutch && kit == Car) inD = true;
    } else if (a == 's' && !inD) {
      if (kit == Bicycle) {
        if (!belt) return wrong({"先にヘルメットをかぶりましょう（F キー）", "Put your helmet on first (F key)"});
      } else {
        if (!engine) return wrong({"まずエンジンをかけましょう（I キー）", "Start the engine first (I key)"});
        if (!foot) return wrong({"ブレーキをかけたまま操作しましょう（S を押したまま Shift）", "Keep the brake on (hold S, press Shift)"});
      }
      inD = true;
      if (kit == Scooter || kit == Bicycle || (clutch && kit == Motorbike)) parking = false;
    } else if (a == 'r' && parking && kit != Bicycle && kit != Scooter) {
      if (!inD) return wrong({"その前に、順番どおり準備しましょう", "Not yet: do the steps before it first"});
      parking = false;
    }
    while (!complete() && done(list()[(size_t)index].id)) index++;
    if (complete() && say) say({"準備完了。周りを確かめて、ゆっくり発進しましょう。", "Ready. Look all round, then pull away gently."}, SayKind::Result);
    if (complete() && say && clutch) say({"クラッチ（Shift）を切って「.」で1速 → W を踏みながらクラッチをゆっくりつなぎます。", "Clutch in (Shift), press . for first gear, then give it some gas (W) and let the clutch out."}, SayKind::Instruction);
    return;
  }
  std::string cur = list()[(size_t)index].id;
  bool braked = brake > 0.3;
  if (a == 'b' && !belt) {
    if (cur == "look") return wrong({"先に周りの安全を確認しましょう", "Look all round first"});
    belt = true;
    if (cur == "seatbelt") advance();
  } else if (a == 'i' && !engine) {
    if (!belt) return wrong(two ? Say{"ヘルメットをかぶってからエンジンをかけます", "Put your helmet on before starting the engine"} : Say{"シートベルトを締めてからエンジンをかけます", "Fasten your seatbelt before starting the engine"});
    if (!braked) return wrong({"ブレーキを踏んだままエンジンをかけてください", "Hold the brake while you start the engine"});
    engine = true;
    if (cur == "brake") index++;
    if (std::string(list()[(size_t)index].id) == "ignition") advance();
  } else if (a == 's' && !inD) {
    if (!engine) return wrong({"まずエンジンをかけてください", "Start the engine first"});
    if (!braked) return wrong({"ブレーキを踏んだままギアを入れてください", "Keep the brake pressed while you shift"});
    inD = true;
    if (cur == "shift") advance();
  } else if (a == 'r' && parking) {
    if (!inD) return wrong(two ? Say{"スタンドを払ってからギアを入れます", "Fold up the stand before shifting into gear"} : Say{"ギアを D に入れてからサイドブレーキを戻します", "Shift to D before releasing the parking brake"});
    parking = false;
    if (cur == "release") advance();
  }
}
void Routine::update(double dt, double brake, double speed, int ind, double head) {
  if (complete() || quick) return;
  std::string cur = list()[(size_t)index].id;
  if (cur == "look") {
    left |= head > 0.8, right |= head < -0.8, back |= std::abs(head) > 2;
    if (left && right && back) advance();
  } else if (cur == "brake") {
    brakeHeld = brake > 0.5 ? brakeHeld + dt : 0;
    if (brakeHeld > 0.4) advance();
  } else if (cur == "signal") {
    since = ind == 2 ? std::max(since, 0.0) : -1;
    if (since >= 0 && head < -0.8) advance();
  } else if (cur == "go" && speed > 1.5) advance();
}
void Routine::nudge(double t) {
  if (!holds() || t - lastNudge < 4) return;
  lastNudge = t;
  const Item &c = list()[(size_t)index];
  if (quick) return say({"その前に：" + c.label.ja + "（" + c.keys.ja + "）", "First: " + c.label.en + " (" + c.keys.en + ")"}, SayKind::Feedback);
  say({"まだ発進できません。次は「" + c.label.ja + "」（" + c.keys.ja + "）。Enter キーで自動的に発進準備もできます。", "The car won't move yet — finish the checklist first. Next: " + c.label.en + " (" + c.keys.en + "). Or press Enter to start the car for you."}, SayKind::Feedback);
}
void Routine::autoComplete() {
  if (complete()) return;
  left = right = back = belt = key = engine = inD = true;
  parking = false;
  if (quick) {
    index = (int)list().size();
    if (clutch && say) say({"クラッチ（Shift）を切って「.」で1速 → W を踏みながらクラッチをゆっくりつなぎます。", "Clutch in (Shift), press . for first gear, then give it some gas (W) and let the clutch out."}, SayKind::Instruction);
    return;
  }
  index = (int)list().size() - 1;
  say({"発進準備ができました。周りを確認して、ゆっくり発進しましょう。", "The car is ready. Check around you and pull away gently (W / ↑)."}, SayKind::Instruction);
}
} // namespace sim
