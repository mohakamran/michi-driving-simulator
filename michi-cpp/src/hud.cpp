// What you see while you drive.
#include "game.h"
#include <cmath>
using namespace ui;
using sim::Say;
static std::string I(double v) { return std::to_string((long)std::lround(v)); }
static std::string yen(int v) { std::string s = std::to_string(v); for (int i = (int)s.size() - 3; i > 0; i -= 3) s.insert((size_t)i, ","); return (ui::ja ? s + "円" : "¥" + s); }

static Ic weatherLamp(int w) { return w == 1 ? Ic::Rain : w == 2 ? Ic::Fog : Ic::Snow; }
/** Key caps with what they do, on a dark strip. */
static void keyStrip(const std::vector<std::pair<const char *, const char *>> &k, float x, float y, float align) {
  float tw = 24;
  for (auto &p : k) tw += std::max(22.f, size(bold, 15, p.first).x / S + 12) + size(bold, 17, p.second).x / S + 24;
  x -= tw * align;
  panel(x, y, tw, 38, 19, .62f);
  x += 14;
  for (auto &p : k) {
    x += keycap(x, y + 6, p.first, 15) + 7;
    text(bold, 17, x, y + (ja ? 9 : 7), rgb(WHITE, .95f), p.second), x += size(bold, 17, p.second).x / S + 17;
  }
}
void Game::drawMap(float cx, float cy, float r) {
  sim::Drive &q = *d;
  auto *l = dl();
  sim::Vec2 me = q.walking ? q.walker.pos : q.car.pos;
  double yaw = q.walking ? q.walker.yaw : (double)smoothYaw, k = 1.05, cs = std::cos(yaw), sn = std::sin(yaw);
  l->AddCircleFilled({cx * S, cy * S}, (r + 5) * S, rgb(INK, .9f), 72);
  l->AddCircleFilled({cx * S, cy * S}, r * S, rgb(0x3f6b45, .95f), 72);
  auto P = [&](sim::Vec2 v) {
    double dx = v.x - me.x, dz = v.z - me.z;
    return ImVec2((float)(cx - (dx * cs - dz * sn) * k) * S, (float)(cy + r * .2 - (dx * sn + dz * cs) * k) * S);
  };
  float R = r * S;
  ImVec2 C(cx * S, cy * S);
  // A line clipped to the round map
  auto seg = [&](ImVec2 a, ImVec2 b, float w, ImU32 c) {
    float dx = b.x - a.x, dy = b.y - a.y, L = std::hypot(dx, dy);
    if (L < .01f) return;
    dx /= L, dy /= L;
    float t = (C.x - a.x) * dx + (C.y - a.y) * dy, off = std::hypot(a.x + dx * t - C.x, a.y + dy * t - C.y), rr = R - w * .35f;
    if (off >= rr) return;
    float h = std::sqrt(rr * rr - off * off), t0 = std::max(0.f, t - h), t1 = std::min(L, t + h);
    if (t1 <= t0) return;
    l->AddLine({a.x + dx * t0, a.y + dy * t0}, {a.x + dx * t1, a.y + dy * t1}, c, w);
  };
  auto dotIn = [&](ImVec2 p, float rad, ImU32 c) { if (std::hypot(p.x - C.x, p.y - C.y) < R - rad) l->AddCircleFilled(p, rad, c); };
  for (auto &a : map.water) {
    bool alongZ = a[3] - a[2] > a[1] - a[0];
    double w = alongZ ? a[1] - a[0] : a[3] - a[2], mx = (a[0] + a[1]) / 2, mz = (a[2] + a[3]) / 2;
    seg(P(alongZ ? sim::Vec2{mx, a[2]} : sim::Vec2{a[0], mz}), P(alongZ ? sim::Vec2{mx, a[3]} : sim::Vec2{a[1], mz}), (float)(w * k) * S, rgb(0x4f93d6));
  }
  for (auto &g : map.course) {
    size_t n = g.line.pts.size();
    for (size_t i = 0; i + 1 < n; i++) seg(P(g.line.pts[i]), P(g.line.pts[i + 1]), (float)(4 * k) * S, rgb(0xcfd6e6));
  }
  for (int pass = 0; pass < 2; pass++)
    for (auto &o : map.roads) seg(P(o.fullStart), P(o.fullStart + o.dir * o.fullLength), (float)((o.halfWidth * 2 + (pass ? 0 : 2)) * k) * S, pass ? rgb(0xf2f4fa) : rgb(0x1c2745));
  if (auto &T = q.railway; T.has) { // the railway: black and white, as on Japanese maps
    for (int pass = 0; pass < 2; pass++)
      for (auto &g : T.shape)
        if (dist(g[0], me) < 140) seg(P(g[0]), P(pass ? (g[0] + g[1]) * .5 : g[1]), (pass ? 2.2f : 4) * S, pass ? IM_COL32_WHITE : rgb(0x1c2030));
    for (auto &t : T.trains)
      for (int i = 0; i < t.cars; i++) {
        sim::Pose c = T.carriage(t, i);
        if (dist(c.p(), me) < 140) seg(P(c.p() + sim::fwd(c.yaw) * 9.5), P(c.p() - sim::fwd(c.yaw) * 9.5), 6 * S, rgb(T.liveries()[(size_t)t.look].colour));
      }
    for (auto &c : T.crossings) if (c.real && c.closed && dist(c.c, me) < 140) dotIn(P(c.c), 5 * S, rgb(std::fmod(uiClock, .8) < .4 ? 0xff2a1e : 0x7a1410));
  }
  if (q.police.out && q.police.active()) dotIn(P(q.police.pose.p()), 6 * S, rgb(std::fmod(uiClock, .5) < .25 ? 0xff2a3c : 0x2a6bff));
  for (auto &a : q.traffic.agents) dotIn(P({a.pose.x, a.pose.z}), (a.two ? 2.2f : 3.2f) * S, rgb(BLUE));
  for (auto &p : q.people.peds) dotIn(P({p.pose.x, p.pose.z}), 1.7f * S, rgb(0xff8a3c));
  for (auto &a : map.approaches) {
    auto it = map.signals.find(a.ix);
    if (it == map.signals.end() || dist(a.line, me) > 110) continue;
    auto as = it->second.aspect(a.group, q.time);
    int turn = q.indicator == 2 ? 4 : q.indicator == 1 ? 2 : 1;
    dotIn(P(a.line), 3.4f * S, as == sim::Aspect::Green || it->second.arrow(a.group, q.time, turn) ? rgb(0x10b45a) : as == sim::Aspect::Yellow ? rgb(0xf0a800) : rgb(0xe0281e));
  }
  if (q.walking) dotIn(P(q.car.pos), 5 * S, rgb(GOLD));
  for (auto &b : q.barriers) if (!b.kind && dist(b.pos, me) < 110) dotIn(P(b.pos), 3.2f * S, rgb(0xff8a1f));
  sim::Vec2 t;
  bool work = !q.set.lesson && q.job.stage >= sim::Job::Fetch;
  if (work) t = q.job.target();
  if (work || (q.set.lesson && q.course.status == 0 && q.course.target(t))) {
    ImVec2 p = P(t);
    float dx = p.x - C.x, dy = p.y - C.y, L = std::hypot(dx, dy), lim = R - 9 * S;
    if (L > lim) p = {C.x + dx / L * lim, C.y + dy / L * lim};
    float b = 6 + 1.5f * std::sin((float)uiClock * 5);
    l->AddCircleFilled(p, (b + 2) * S, IM_COL32_WHITE), l->AddCircleFilled(p, b * S, rgb(work ? TEAL : RED));
  }
  ImVec2 o = P(me);
  l->AddTriangleFilled({o.x, o.y - 11 * S}, {o.x + 8 * S, o.y + 8 * S}, {o.x - 8 * S, o.y + 8 * S}, IM_COL32_WHITE);
  l->AddTriangleFilled({o.x, o.y - 7 * S}, {o.x + 5 * S, o.y + 5.5f * S}, {o.x - 5 * S, o.y + 5.5f * S}, rgb(RED));
  l->AddCircle(C, (r + 2) * S, IM_COL32(255, 255, 255, 220), 72, 3 * S);
  float px = cx - (float)sn * (r - 2), py = cy + (float)cs * (r - 2); // north = −Z
  l->AddCircleFilled({px * S, py * S}, 9 * S, rgb(RED));
  text(bold, 14, px, py - 9.5f, IM_COL32_WHITE, "N", .5f);
}

void Game::drawBack() { // what is behind the car, with lines that show where the car will go
  sim::Drive &q = *d;
  bool show = !mine.bike && !q.walking && !(q.hasRoutine && !q.routine.complete()) && (backCam || (set.back && q.gear() == "R"));
  float k = ease(-920, show ? 1.f : 0.f, 12);
  if (!show || k < .5f) return;
  float w = 356, h = 200, x = set.map ? 262 : 34, y = H / S - 34 - h, tilt = .50f, fov = 84, zb = (float)(q.par.bodyCentre - q.par.length / 2) - .04f, up = .92f;
  mat4f B = mine.bodyMatrix();
  float3 at = xform(B, float3(0, up, zb)), dir = normalize((B * float4(0, -std::sin(tilt), -std::cos(tilt), 0)).xyz);
  float px = G.width / (W / S);
  G.backCamera(x * px, y * px, w * px, h * px, at, dir, fov), G.backOn = true;
  auto *l = dl();
  auto on = [&](float side, float back) {
    float dn = up - .02f, dep = back * std::cos(tilt) + dn * std::sin(tilt), v = back * std::sin(tilt) - dn * std::cos(tilt), f = std::tan(fov / 2 / 57.2958f);
    return ImVec2((x + w / 2 - side / dep / (f * w / h) * w / 2) * S, (y + h / 2 - v / dep / f * h / 2) * S);
  };
  l->PushClipRect({x * S, y * S}, {(x + w) * S, (y + h) * S}, true);
  float half = (float)q.par.width / 2 + .12f, bend = (float)(std::tan(q.car.steerAngle) / (q.par.cgToFront + q.par.cgToRear));
  auto path = [&](float s, float b) { return on(s + bend * b * b / 2, b); };
  for (float s : {-half, half})
    for (int i = 0; i < 20; i++) {
      float b0 = .25f + i * .2f, b1 = b0 + .2f;
      l->AddLine(path(s, b0), path(s, b1), rgb(b0 < .8f ? RED : b0 < 2.2f ? GOLD : GREEN, .95f), 3 * S);
    }
  for (auto [b, c] : {std::pair<float, uint32_t>{.6f, RED}, {1.8f, GOLD}, {3.6f, GREEN}}) l->AddLine(path(-half, b), path(half, b), rgb(c, .95f), 3 * S);
  l->PopClipRect();
  l->AddRect({(x - 2) * S, (y - 2) * S}, {(x + w + 2) * S, (y + h + 2) * S}, rgb(INK, .95f), 6 * S, 0, 5 * S);
  panel(x + 4, y + 4, 60 + size(bold, 16, t("Back camera", "バックカメラ")).x / S, 30, 8, .78f);
  float kx = x + 10 + keycap(x + 8, y + 8, "O", 14);
  text(bold, 16, kx + 6, y + 9, IM_COL32_WHITE, t("Back camera", "バックカメラ"), 0, 0, true);
}
void Game::drawHud() {
  sim::Drive &q = *d;
  auto *l = dl();
  float w = W / S, h = H / S;
  double kmh = q.car.speed() * 3.6;
  bool blink = (int)std::floor(q.time * 2.5) % 2 == 0, bicycle = q.par.kind == sim::Kind::Bicycle;

  // Speed, bottom right
  if (!q.walking) {
    float cx = w - 138, cy = h - 132, r = 98;
    l->AddCircleFilled({cx * S, cy * S}, (r + 12) * S, rgb(INK, .72f), 80);
    double top = bicycle ? 40 : 160, a0 = 2.36, a1 = 7.07, k = std::min(1.0, kmh / top);
    l->PathArcTo({cx * S, cy * S}, r * S, (float)a0, (float)a1, 64), l->PathStroke(IM_COL32(255, 255, 255, 38), 0, 10 * S);
    bool over = q.loc.limit > 0 && kmh > q.loc.limit + 0.5;
    int seg = 48;
    for (int i = 0; i < seg * k; i++) {
      float u = (float)i / seg, e = std::min((float)k, (i + 1.15f) / seg);
      uint32_t A = over ? 0xff3b2f : TEAL, B = over ? 0xff8a2a : BLUE;
      auto m = [&](int s) { return (uint32_t)((A >> s & 255) * (1 - u) + (B >> s & 255) * u) << s; };
      l->PathArcTo({cx * S, cy * S}, r * S, (float)(a0 + (a1 - a0) * u), (float)(a0 + (a1 - a0) * e), 4), l->PathStroke(rgb(m(16) | m(8) | m(0)), 0, 10 * S);
    }
    if (q.loc.limit > 0 && q.loc.limit < top) {
      float a = (float)(a0 + (a1 - a0) * q.loc.limit / top);
      l->AddLine({(cx + std::cos(a) * (r - 9)) * S, (cy + std::sin(a) * (r - 9)) * S}, {(cx + std::cos(a) * (r + 9)) * S, (cy + std::sin(a) * (r + 9)) * S}, rgb(RED), 4 * S);
    }
    text(heavy, 74, cx - 3, cy - 58, over ? rgb(0xff7a6e) : IM_COL32_WHITE, I(kmh), .5f);
    text(bold, 18, cx, cy + 18, rgb(MUTED), "km/h", .5f);
    std::string g = q.gear();
    if (!bicycle) text(heavy, 34, cx, cy + 42, g == "R" ? rgb(GOLD) : g == "P" || g == "N" ? IM_COL32_WHITE : rgb(GREEN), g, .5f);
    auto arrow = [&](float x, int dd, bool on) {
      ImU32 c = on ? rgb(GREEN) : IM_COL32(255, 255, 255, 40);
      float y = cy - 88;
      l->AddTriangleFilled({(x + dd * 17) * S, y * S}, {x * S, (y - 13) * S}, {x * S, (y + 13) * S}, c);
      l->AddRectFilled({(x - (dd > 0 ? 12 : 0)) * S, (y - 5) * S}, {(x + (dd > 0 ? 0 : 12)) * S, (y + 5) * S}, c);
    };
    arrow(cx - 88, -1, q.indicator == 1 && blink), arrow(cx + 88, 1, q.indicator == 2 && blink);
    if (q.loc.limit > 0) { // 最高速度 sign
      float x = cx - 142, y = cy + 48, beat = over ? .5f + .5f * std::sin((float)uiClock * 9) : 0, R = 37 + 5 * beat;
      if (over) l->AddCircleFilled({x * S, y * S}, (R + 12 * beat) * S, rgb(RED, .35f), 48);
      l->AddCircleFilled({x * S, y * S}, (R + 2) * S, rgb(INK, .5f), 48), l->AddCircleFilled({x * S, y * S}, R * S, IM_COL32_WHITE, 48), l->AddCircle({x * S, y * S}, (R - 5) * S, rgb(0xd0201e), 48, 8 * S);
      text(heavy, 36, x - 2, y - 24, rgb(0x1d3f95), I(q.loc.limit), .5f);
    }
    // Tell-tales in an arc over the dial, as on a real dashboard
    float tx = w - 34, ty = cy - 134;
    auto lamp = [&](Ic i, uint32_t c, bool on) {
      if (!on) return;
      l->AddCircleFilled({tx * S, ty * S}, 19 * S, rgb(INK, .80f), 32), icon(i, tx, ty, 25, rgb(c)), tx -= 45;
    };
    lamp(Ic::Light, GREEN, q.lights == 1), lamp(Ic::High, 0x4aa8ff, q.lights == 2);
    lamp(Ic::Park, 0xff5a4c, q.last.handbrake || (q.hasRoutine && q.routine.parking));
    lamp(Ic::Belt, 0xff5a4c, q.hasRoutine && !q.routine.belt);
    lamp(weatherLamp(set.weather), 0xb9d6ff, set.weather > 0 && !q.set.lesson);
    lamp(Ic::Warn, GOLD, over);
  }
  if (set.map) drawMap(136, h - 136, 104);
  drawBack();

  // The next signal
  double sd;
  sim::Aspect as;
  if (!q.walking && q.upcoming(sd, as) && sd < 90) {
    float x = w - 82, y = 100; // clear of the door mirrors
    panel(x - 62, y - 24, 124, 72, 14, .72f);
    ImU32 c[3] = {as == sim::Aspect::Green ? rgb(0x23e08a) : IM_COL32(40, 60, 60, 255), as == sim::Aspect::Yellow ? rgb(0xffc21a) : IM_COL32(64, 56, 34, 255), as == sim::Aspect::Red ? rgb(0xff3a2e) : IM_COL32(66, 36, 36, 255)};
    for (int i = 0; i < 3; i++) l->AddCircleFilled({(x - 34 + i * 34) * S, y * S}, 13 * S, c[i], 32);
    text(bold, 17, x, y + 20, IM_COL32_WHITE, I(sd) + " m", .5f);
  }

  // A closing level crossing ahead
  const sim::RailCrossing *shut = nullptr;
  for (auto &c : q.railway.crossings) {
    sim::Vec2 at = q.walking ? q.walker.pos : q.front(), r = c.c - at;
    double al = dot(r, sim::fwd(q.walking ? q.walker.yaw : q.car.yaw));
    if (c.closed && al > 0 && al < 60 && len(r) < 62) shut = &c;
  }
  if (shut && !q.police.active()) {
    float bw = 372, x = w / 2 - bw / 2, y = 118;
    bool flip = std::fmod(q.time, .9) < .45;
    panel(x, y, bw, 78, 16, .86f, 0x3a0d14);
    for (int i = 0; i < 2; i++) l->AddCircleFilled({(x + 36 + i * 36) * S, (y + 39) * S}, 14 * S, flip == (i == 0) ? rgb(0xff3a2e) : rgb(0x4a1512), 32);
    text(heavy, 25, x + 102, y + 10, rgb(0xffb3aa), t("TRAIN COMING: WAIT", "電車が来ます：止まる"));
    text(body, 16, x + 103, y + 45, rgb(0xffe3df), t("Stay behind the barrier until it opens", "遮断機が上がるまで待ちましょう"));
  }
  // The police are after you
  if (q.police.active()) {
    float bw = 470, x = w / 2 - bw / 2, y = 118;
    bool flip = std::fmod(uiClock, .5) < .25;
    for (int i = 0; i < 2; i++) l->AddRectFilled({(i ? w - 10 : 0) * S, 0}, {(i ? w : 10) * S, h * S}, rgb(flip == (i == 0) ? 0xff1f2e : 0x2a58ff, .8f));
    panel(x, y, bw, 86, 16, .9f, 0x141c46);
    l->AddRect({x * S, y * S}, {(x + bw) * S, (y + 86) * S}, rgb(flip ? 0xff3344 : 0x4a7bff), 16 * S, 0, 4 * S);
    icon(Ic::Warn, x + 44, y + 42, 40, rgb(flip ? 0xff5a5a : 0x7fa2ff));
    text(heavy, 27, x + 84, y + 10, IM_COL32_WHITE, t("POLICE: PULL OVER AND STOP", "警察です。左に寄せて停車"));
    text(body, 17, x + 85, y + 48, rgb(0xcfdcff), q.police.out ? t("Patrol car ", "パトカーまで ") + I(dist(q.police.pose.p(), q.walking ? q.walker.pos : q.car.pos)) + t(" m behind you", " m") : t("They have been called", "通報されました"));
  }
  // The signal for people on foot
  if (q.walking && q.walkSignal >= 0 && q.kerbAway < 4) {
    bool go = q.walkSignal == 2 || (q.walkSignal == 1 && std::fmod(uiClock, .6) < .36), red = q.walkSignal == 0;
    float x = w / 2 - 170, y = 118, bw = 340;
    uint32_t c = red ? 0xff3a2e : 0x23e08a;
    if (red && q.onCrossing) l->AddRect({(x - 4) * S, (y - 4) * S}, {(x + bw + 4) * S, (y + 90) * S}, rgb(RED, .5f + .5f * std::sin((float)uiClock * 9)), 20 * S, 0, 5 * S);
    panel(x, y, bw, 86, 16, .84f);
    l->AddRectFilled({(x + 12) * S, (y + 8) * S}, {(x + 50) * S, (y + 78) * S}, rgb(0x05070f), 7 * S);
    icon(Ic::Person, x + 31, y + 25, 29, red ? rgb(c) : rgb(0x3a2020)), icon(Ic::Walker, x + 31, y + 61, 29, go ? rgb(c) : rgb(0x16352a));
    text(heavy, 26, x + 66, y + 11, rgb(c), red ? (q.onCrossing ? t("RED: GET CLEAR", "赤：早く渡りきる") : t("RED: WAIT", "赤：待つ")) : q.walkSignal == 1 ? t("FLASHING: DON’T START", "点滅：渡り始めない") : t("GREEN: CROSS", "青：渡れます"));
    text(body, 16, x + 67, y + 48, rgb(0xd9e2ff), red ? t("Crossing now is against the rules", "今渡ると信号無視です") : q.walkSignal == 1 ? t("Wait for the next green", "次の青を待ちましょう") : t("Look both ways first", "左右を確認してから"));
  }

  // Points and fines, or the lesson's score
  {
    const sim::Lesson *L = q.set.lesson;
    panel(20, 20, L ? 262 : 292, 72, 14, .74f);
    if (L) {
      gradient(20, 20, 8, 72, RED, PINK, 4);
      text(body, 14, 42, 28, rgb(GOLD), t(L->test() ? "TEST" : L->challenge() ? "CHALLENGE" : "LESSON", L->test() ? "検定" : L->challenge() ? "チャレンジ" : "教習"));
      std::string n = ui::t(L->title);
      float px = 21, tw = size(bold, px, n).x / S;
      text(bold, tw > 160 ? px * 160 / tw : px, 42, 50, IM_COL32_WHITE, n);
      int sc = q.course.score;
      text(heavy, 38, 268, 28, sc >= 80 ? rgb(GREEN) : sc >= 60 ? rgb(GOLD) : rgb(0xff7a6e), I(sc), 1);
      if (!L->steps.empty()) {
        float pr = (float)q.course.step / L->steps.size();
        gradient(28, 88, std::max(2.f, 246 * pr), 4, GOLD, RED, 0);
      }
      if (L->challenge() && q.course.status == 0) text(bold, 20, 296, 30, IM_COL32_WHITE, I(q.course.elapsed) + " / " + I(L->par) + " s", 0, 0, true);
    } else {
      gradient(20, 20, 8, 72, TEAL, BLUE, 4);
      icon(Ic::Licence, 52, 56, 30, q.points ? rgb(0xff7a6e) : rgb(TEAL)), icon(Ic::Yen, 158, 56, 28, q.fines ? rgb(0xff7a6e) : rgb(GOLD));
      text(body, 14, 76, 28, rgb(MUTED), t("Points", "違反点数"));
      text(heavy, 32, 76, 45, q.points ? rgb(0xff7a6e) : IM_COL32_WHITE, I(q.points));
      text(body, 14, 180, 28, rgb(MUTED), t("Fines", "反則金"));
      text(heavy, 32, 180, 45, q.fines ? rgb(0xff7a6e) : IM_COL32_WHITE, yen(q.fines));
    }
  }

  // Money and work
  if (!q.set.lesson) {
    static const Say RANK[6] = {{"見習い", "Beginner"}, {"新人ドライバー", "New driver"}, {"街のドライバー", "Town driver"}, {"信頼のドライバー", "Trusted driver"}, {"ベテラン", "Veteran"}, {"ゴールド免許", "Gold licence"}};
    panel(20, 98, 292, 36, 12, .74f);
    icon(Ic::Yen, 40, 116, 20, rgb(GOLD));
    text(heavy, 21, 58, 103, IM_COL32_WHITE, yen(set.money));
    text(bold, 15, 298, 107, rgb(0x9fe8dc), ui::t(RANK[rankOf(set.jobs)]), 1);
    double age = uiClock - paid.at;
    if (age < 4.5) {
      float k = (float)std::min({1.0, age * 5, (4.5 - age) * 2}), y = 238 - 30 * (float)std::min(1.0, age);
      text(heavy, 44, w / 2, y, rgb(GOLD, k), "+" + yen(paid.yen), .5f, 0, true), text(bold, 21, w / 2, y + 50, rgb(WHITE, k), ui::t(paid.why), .5f, 0, true);
    }
    auto &j = q.job;
    if (j.stage != sim::Job::None && !q.walking) {
      static const Ic WI[5] = {Ic::Park, Ic::Person, Ic::Heart, Ic::Drop, Ic::Heart};
      bool offer = j.stage == sim::Job::Offer;
      float y = 144, bh = offer ? 104 : 92;
      panel(20, y, 292, bh, 14, .84f, offer ? 0x2a2360 : 0x0c3a42);
      gradient(20, y, 6, bh, TEAL, BLUE, 3);
      icon(WI[j.kind], 48, y + 24, 24, rgb(offer ? GOLD : TEAL));
      std::string n = ui::t(sim::jobText(j));
      float tw = size(bold, 18, n).x / S;
      text(bold, tw > 228 ? 18 * 228 / tw : 18, 70, y + 12, IM_COL32_WHITE, n);
      if (offer) {
        text(heavy, 24, 40, y + 38, rgb(GOLD), yen(j.pay)), text(body, 16, 298, y + 44, rgb(MUTED), I(j.metres) + " m", 1);
        float kx = 36 + keycap(34, y + 71, "J", 15);
        text(bold, 16, kx + 8, y + 71, rgb(0x9fe8dc), t("Take the job", "引き受ける"));
        l->AddRectFilled({28 * S, (y + bh - 4) * S}, {(28 + 276 * (float)std::max(0.0, 1 - (q.time - j.offered) / 40)) * S, (y + bh - 1) * S}, rgb(GOLD, .8f));
      } else {
        double dd = dist(j.target(), q.car.pos);
        text(heavy, 22, 40, y + 38, rgb(TEAL), dd < 6 ? t("Stop here", "ここで停車") : I(dd) + " m");
        text(body, 15, 298, y + 43, rgb(MUTED), t("Gentle driving ", "やさしい運転 ") + I(j.tip * 100) + "%", 1);
        l->AddRectFilled({40 * S, (y + 72) * S}, {298 * S, (y + 78) * S}, rgb(WHITE, .15f), 3 * S);
        if (j.tip > .01) l->AddRectFilled({40 * S, (y + 72) * S}, {(40 + 258 * (float)j.tip) * S, (y + 78) * S}, rgb(j.tip > .7 ? GREEN : j.tip > .35 ? GOLD : RED), 3 * S);
      }
    }
  }
  // What people say to you
  for (auto &p : q.people.peds) {
    if (p.talk <= 0 || !q.walking || dist(p.pose.p(), q.walker.pos) > 9) continue;
    static const Say WORDS[4][3] = {{{"こんにちは！", "Konnichiwa! Hello!"}, {"いい天気ですね", "Lovely day, isn’t it?"}, {"お気をつけて！", "Take care on the road!"}}, {{"あ、すみません", "Oh, excuse me"}, {"どうぞ、お先に", "After you"}, {"失礼しました", "Sorry about that"}}, {{"いたっ！走らないで！", "Ouch! Please don’t run!"}, {"危ないですよ！", "Watch where you’re going!"}, {"気をつけてください！", "Please be careful!"}}, {{"ありがとう！", "Thank you!"}, {"ありがとう！", "Thank you!"}, {"ありがとう！", "Thank you!"}}};
    std::string s = ui::t(WORDS[p.line][p.id % 3]);
    double4 c = G.cam->getProjectionMatrix() * G.cam->getViewMatrix() * double4(p.pose.x, p.y + p.height + .28, p.pose.z, 1);
    if (c.w < .3) continue;
    float x = (float)(c.x / c.w * .5 + .5) * w, y = (float)(.5 - c.y / c.w * .5) * h, bw = size(bold, 19, s).x / S + 32;
    y = std::max(210.f, y);
    uint32_t k = p.line == 2 ? 0xffe1dc : 0xffffff;
    l->AddRectFilled({(x - bw / 2) * S, (y - 42) * S}, {(x + bw / 2) * S, (y - 6) * S}, rgb(k, .96f), 16 * S);
    l->AddTriangleFilled({(x - 8) * S, (y - 7) * S}, {(x + 8) * S, (y - 7) * S}, {x * S, (y + 4) * S}, rgb(k, .96f));
    text(bold, 19, x, y - (ja ? 34 : 36), rgb(p.line == 2 ? 0xb3231a : 0x18224d), s, .5f);
  }

  // Start-up routine
  if (q.hasRoutine && !q.routine.complete()) {
    auto &it = sim::Routine::items();
    float y = 112;
    panel(20, y, 372, 46 + it.size() * 44.f, 14, .82f);
    text(bold, 22, 38, y + 9, rgb(GOLD), t("Before you drive off", "発進前の手順"));
    y += 42;
    for (size_t i = 0; i < it.size(); i++, y += 44) {
      bool done = (int)i < q.routine.index, now = (int)i == q.routine.index;
      if (now) l->AddRectFilled({26 * S, y * S}, {386 * S, (y + 42) * S}, rgb(0x3450a8, .9f), 8 * S);
      l->AddCircleFilled({48 * S, (y + 21) * S}, 10 * S, done ? rgb(GREEN) : now ? rgb(GOLD) : IM_COL32(255, 255, 255, 50));
      if (done) l->AddLine({43 * S, (y + 21) * S}, {47 * S, (y + 25) * S}, rgb(INK), 3 * S), l->AddLine({47 * S, (y + 25) * S}, {54 * S, (y + 16) * S}, rgb(INK), 3 * S);
      else text(bold, 15, 48, y + 11, now ? rgb(INK) : IM_COL32_WHITE, I(i + 1), .5f);
      std::string s = ui::t(it[i].label);
      float tw = size(bold, 17.5f, s).x / S, px = tw > 306 ? 17.5f * 306 / tw : 17.5f;
      text(bold, px, 70, y + (now ? 3 : 10), done ? rgb(MUTED, .8f) : IM_COL32_WHITE, s);
      if (now) text(body, 14, 70, y + 22, rgb(GOLD), ui::t(it[i].keys));
    }
    text(body, 13.5f, 30, y + 8, rgb(WHITE, .85f), t("Enter: let the instructor do it", "Enter：教官に任せる"), 0, 0, true);
  }

  // The instructor's words
  double age = q.runOver ? 99 : uiClock - spoken.at;
  bool lessonOn = q.set.lesson && q.course.status == 0;
  auto now = spoken;
  if (lessonOn && spoken.kind != 0 && age > 7.5 && !task.en.empty()) now = {task, 0, uiClock}; // back to what you were asked to do
  if (age < 9 || (lessonOn && now.kind == 0 && !now.text.en.empty())) {
    std::string s = ui::t(now.text);
    bool warn = now.kind == 3;
    float bw = std::min(760.f, w - 760), al = 1;
    if (bw < 380) bw = 380;
    ImVec2 z = size(body, 21, s, bw - 100);
    float bh = std::max(74.f, z.y / S + 40), x = w / 2 - bw / 2, y = 24;
    if (ja) bh = std::max(74.f, std::ceil(size(body, 21, s).x / S / (bw - 100)) * 30 + 40);
    if (warn) {
      float g = (float)std::max(0.0, 1 - age / 1.2) * 10;
      if (g > 0) l->AddRectFilled({(x - g) * S, (y - g) * S}, {(x + bw + g) * S, (y + bh + g) * S}, rgb(RED, .35f), (18 + g) * S);
    }
    panel(x, y, bw, bh, 18, (warn ? .92f : .82f) * al, warn ? 0x4a1018 : INK);
    if (warn) l->AddRect({x * S, y * S}, {(x + bw) * S, (y + bh) * S}, rgb(RED), 18 * S, 0, 2 * S);
    uint32_t c = warn ? RED : now.kind == 1 ? GOLD : now.kind == 2 ? GREEN : TEAL;
    l->AddCircleFilled({(x + 42) * S, (y + bh / 2) * S}, 25 * S, rgb(c), 40);
    icon(warn ? Ic::Warn : now.kind == 2 ? Ic::Trophy : Ic::Teacher, x + 42, y + bh / 2 - (warn ? 2 : 0), 30, IM_COL32_WHITE);
    text(bold, 14.5f, x + 82, y + 9, warn ? rgb(0xffb3aa) : rgb(c), warn ? t("Instructor: take care", "教官から注意") : t("Instructor", "教官"));
    text(body, 21, x + 82, y + 28, IM_COL32_WHITE, s, 0, bw - 100);
  }

  // Way to the next place, on the road
  sim::Vec2 tg;
  bool work = !q.set.lesson && !q.walking && q.job.stage >= sim::Job::Fetch;
  if (work) tg = q.job.target();
  if (work || (q.set.lesson && q.course.status == 0 && !(q.hasRoutine && !q.routine.complete()) && q.course.target(tg))) {
    double dd = dist(tg, q.car.pos);
    mat4 m = G.cam->getProjectionMatrix() * G.cam->getViewMatrix();
    double4 p = m * double4(tg.x, map.groundHeight(tg) + 2.6, tg.z, 1);
    if (p.w > .5 && dd > 7) {
      float x = (float)(p.x / p.w * .5 + .5) * w, y = (float)(.5 - p.y / p.w * .5) * h;
      if (x > 20 && x < w - 20 && y > 120 && y < h - 40) {
        l->AddTriangleFilled({x * S, y * S}, {(x - 9) * S, (y - 13) * S}, {(x + 9) * S, (y - 13) * S}, rgb(work ? TEAL : RED));
        text(bold, 18, x, y - 38, IM_COL32_WHITE, I(dd) + " m", .5f, 0, true);
      }
    }
  }

  // Violations and messages
  float y = !q.walking && q.upcoming(sd, as) && sd < 90 ? 160 : 72;
  for (size_t i = slips.size(); i-- > 0;) {
    auto &s = slips[i];
    double a = uiClock - s.at;
    if (a > 9 || slips.size() - i > 2) break;
    float in = (float)std::min(1.0, a * 5), out = (float)std::min(1.0, 9 - a), x = w - 20 - 400 * in;
    std::string why = ui::t(s.p.detail);
    float bh = 78 + std::max(20.f, (ja ? std::ceil(size(body, 16, why).x / S / 360) * 22 : size(body, 16, why, 360).y / S));
    panel(x, y, 400, bh, 12, .9f * out, 0x3a0d14);
    l->AddRectFilled({x * S, y * S}, {(x + 7) * S, (y + bh) * S}, rgb(RED, out), 3 * S);
    icon(Ic::Warn, x + 374, y + 24, 25, rgb(GOLD, out));
    text(heavy, 24, x + 22, y + 8, rgb(WHITE, out), ui::t(s.p.name));
    text(body, 16, x + 22, y + 40, rgb(0xffd7d2, out), why, 0, 360);
    std::string f = s.p.fine < 0 ? t("criminal offence", "刑事処分") : s.p.fine ? yen(s.p.fine) : "";
    text(bold, 18, x + 22, y + bh - 30, rgb(GOLD, out), s.p.code == "walk_on_red" ? t("Walkers obey the signals too", "歩行者も信号を守ろう") : I(s.p.points) + t(s.p.points == 1 ? " point" : " points", "点") + (f.empty() ? "" : "  ·  " + f));
    y += bh + 10;
  }
  float by = h - 60;
  for (size_t i = toasts.size(); i-- > 0;) {
    double a = uiClock - toasts[i].at;
    if (a > 5) continue;
    float o = (float)std::min({1.0, a * 6, (5 - a) * 2});
    std::string s = ui::t(toasts[i].text);
    float tw = size(bold, 20, s).x / S;
    float lim = w - 700, px = tw > lim ? 20 * lim / tw : 20;
    tw = std::min(tw, lim);
    uint32_t c = toasts[i].tone == 1 ? GREEN : toasts[i].tone == 2 ? GOLD : toasts[i].tone == 3 ? RED : BLUE;
    dl()->AddRectFilled({(w / 2 - tw / 2 - 24) * S, by * S}, {(w / 2 + tw / 2 + 24) * S, (by + 38) * S}, rgb(INK, .85f * o), 19 * S);
    dl()->AddCircleFilled({(w / 2 - tw / 2 - 8) * S, (by + 19) * S}, 5 * S, rgb(c, o));
    text(bold, px, w / 2 + 6, by + (ja ? 8 : 5), rgb(WHITE, o), s, .5f);
    by -= 46;
  }
  // On foot, or allowed to get out
  std::vector<std::pair<const char *, const char *>> hint;
  if (q.walking) { if (q.toVehicle() < q.par.length / 2 + 1.6) hint = {{"F", t("Get back in", "乗る")}}; else hint = {{t("Arrows", "矢印"), t("Walk", "歩く")}, {t("Space", "スペース"), t("Run", "走る")}, {"C", t("View", "視点")}}; if (q.onFootNear()) hint.push_back({"U", t("Say hello", "あいさつ")}); }
  else if (!q.set.lesson && q.car.speed() < .01 && q.time > 3) { Say why; if (q.canLeave(why)) hint = {{"F", mine.bike ? t("Get off", "降りる") : t("Get out", "車を降りる")}}; }
  if (!hint.empty()) {
    keyStrip(hint, w / 2, std::min(h - 110, by), .5f); // above the messages
  }
  if (endAt >= 0) {
    bool ok = q.course.status == 1 && !q.ended();
    float k = (float)std::min(1.0, (uiClock - endAt) * 3);
    slant(w / 2 - 330 * k, h / 2 - 60, 660 * k, 110, 26, ok ? TEAL : RED, ok ? BLUE : PINK, .94f);
    std::string s = q.police.state == sim::Police::Arrested ? t("ARRESTED", "逮捕") : q.runOver ? t("HIT BY A TRAIN", "列車と衝突") : q.wrecked ? t("CRASHED", "事故") : ok ? t("LESSON COMPLETE!", "教習終了！") : t("NOT THIS TIME", "不合格");
    text(heavy, 60, w / 2 + 10, h / 2 - (ja ? 40 : 46), rgb(WHITE, k), s, .5f);
    if (q.runOver) {
      int n = std::max(1, (int)std::ceil(AGAIN - (uiClock - endAt)));
      std::string again = t("The game starts again in ", "あと ") + I(n) + t("", " 秒で最初から始まります");
      float tw = size(bold, 26, again).x / S;
      panel(w / 2 - tw / 2 - 26, h / 2 + 62, tw + 52, 48, 16, .88f * k);
      text(bold, 26, w / 2, h / 2 + (ja ? 72 : 69), rgb(WHITE, k), again, .5f);
    }
  }
  if (help) menuControls();
  if (set.keys && !help) {
    std::vector<std::pair<const char *, const char *>> k = {{"H", t("All keys", "操作一覧")}, {"C", t("Camera", "カメラ")}};
    if (!mine.bike && !q.walking) k.push_back({"O", t("Back camera", "バックカメラ")});
    k.push_back({"Esc", t("Menu", "メニュー")});
    if (lessonOn || w < 1300) k.erase(k.begin() + 1, k.end() - 1); // room for the instructor
    keyStrip(k, w - 20, 22, 1);
  }
}
