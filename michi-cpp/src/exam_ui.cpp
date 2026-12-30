// The licence exam on the screen: its start page, the way shown while you drive, the theory paper and the result.
#include "game.h"
#include "platform.h"
#include <cmath>
#include <ctime>
#include <random>
using namespace ui;
using sim::Say;
static std::string I(double v) { return std::to_string((long)std::lround(v)); }
static const uint32_t A5[5] = {TEAL, GOLD, GREEN, VIOLET, RED}, B5[5] = {BLUE, 0xff7a2a, TEAL, PINK, GOLD};

int Game::examOf(int place) const {
  for (size_t i = 0; i < lessons.size(); i++) if (lessons[i].exam && lessons[i].map == MAPS[place].id) return (int)i;
  return -1;
}
/** 免許の種類 this vehicle needs. */
Say Game::licenceOf(int v) const {
  const std::string &k = veh(v)["kind"].str();
  if (k == "motorcycle") return {"大型二輪免許", "Large motorcycle"};
  if (k == "scooter") return {"普通二輪免許（小型）", "Small motorcycle"};
  return set.manual ? Say{"普通免許（第一種）", "Ordinary car"} : Say{"普通免許（AT限定）", "Ordinary car (automatic)"};
}
void Game::menuExam() {
  page(13, true);
  const float w = W / S, h = H / S;
  backdrop(w, t("DRIVING EXAM", "運転免許試験"), t("The real rules, a different way and different questions each time", "本物の採点基準。コースも問題も毎回変わります"));
  // The five places
  const float gap = 14, x0 = 50, full = w - 100, bw = (full - gap * 4) / 5;
  float y = 130;
  for (int i = 0; i < 5; i++) {
    const float x = x0 + i * (bw + gap), bh = 128;
    bool f;
    if (pressed(x, y, bw, bh, &f)) examPlace = i;
    const bool on = i == examPlace;
    Texture *tx = G.texture(std::string("maps/") + MAPS[i].icon + ".jpg", false);
    auto *l = dl();
    const float ar = bw / bh / (16 / 9.f), uh = std::min(1.f, 1 / ar), uw = std::min(1.f, ar);
    l->AddImageRounded((ImTextureID)(intptr_t)tx, {x * S, y * S}, {(x + bw) * S, (y + bh) * S}, {.5f - uw / 2, .5f - uh / 2}, {.5f + uw / 2, .5f + uh / 2}, rgb(WHITE, on || f ? 1 : .55f), 14 * S);
    l->AddRectFilled({x * S, (y + bh - 44) * S}, {(x + bw) * S, (y + bh) * S}, rgb(INK, .82f), 14 * S, ImDrawFlags_RoundCornersBottom);
    const std::string n = ui::t(MAPS[i].name);
    const float tw = size(bold, 19, n).x / S, room = bw - 24;
    text(bold, tw > room ? 19 * room / tw : 19, x + bw / 2, y + bh - 37, IM_COL32_WHITE, n, .5f);
    l->AddRect({x * S, y * S}, {(x + bw) * S, (y + bh) * S}, on ? rgb(A5[i]) : rgb(WHITE, f ? .9f : .2f), 14 * S, 0, (on || f ? 3.5f : 1) * S);
    const int e = examOf(i), b = e < 0 ? -1 : best(lessons[(size_t)e].id);
    if (b >= 0) l->AddRectFilled({(x + 8) * S, (y + 8) * S}, {(x + 104) * S, (y + 36) * S}, rgb(GREEN), 14 * S), text(bold, 16, x + 56, y + (ja ? 13 : 11), rgb(INK), t("PASSED ", "合格 ") + I(b), .5f);
  }
  y += 152;
  // What you sit it with
  const float lw = std::min(560.f, full * .46f);
  std::vector<std::string> names;
  std::vector<int> ids;
  int at = 0;
  for (int i = 0; i < 20; i++) if (veh(i)["kind"].str() != "bicycle") { if (i == set.vehicle) at = (int)ids.size(); ids.push_back(i), names.push_back(vname(i)); }
  float ry = y;
  if (choice(x0, ry, lw, t("Vehicle", "車両"), names, at, kindIcon(ids[(size_t)at]))) set.vehicle = ids[(size_t)at], set.colour = 0;
  if (veh(set.vehicle)["kind"].str() == "bicycle") set.vehicle = ids[0], set.colour = 0;
  choice(x0, ry += 54, lw, t("Gearbox", "変速機"), {t("Automatic", "オートマ"), t("Manual", "マニュアル")}, set.manual, Ic::Shift);
  choice(x0, ry += 54, lw, t("Weather", "天気と時間"), {t("Fine day", "晴れの昼"), t("Rain", "雨"), t("Night", "夜"), t("Surprise", "おまかせ")}, examSky, Ic::Sun);
  ry += 70;
  const Say lic = licenceOf(set.vehicle);
  icon(Ic::Licence, x0 + 26, ry + 16, 28, rgb(GOLD)), text(bold, 20, x0 + 54, ry + (ja ? 6 : 4), rgb(GOLD), ui::t(lic));
  // How it goes
  const float px = x0 + lw + 30, pw = full - lw - 30, ph = h - y - 122;
  panel(px, y, pw, ph, 18, .78f);
  static const Say HOW[7] = {
      {"発進前の準備から採点されます。シートベルト、ミラー、エンジン。二輪車はヘルメットも。", "You are marked from the very start: belt, mirrors, engine. On a motorbike the helmet too."},
      {"試験官の指示する場所へ、約5分走ります。路肩への停車と発進も見ます。", "Drive where the examiner sends you, for about five minutes. You also pull in at the kerb and move off again."},
      {"100点から減点され、70点以上で合格。信号無視や一時不停止などは、その場で試験中止です。", "You start with 100 points and need 70. A red light, a missed stop sign or a crash ends the exam at once."},
      {"ヒントも警告も出ません。途中で車を降りることはできません。", "There are no hints and no warnings, and you cannot leave the car."},
      {"続いて学科試験。4択20問で、18問（90％）以上の正解が必要です。問題は毎回変わります。", "Then the theory: 20 questions with four answers each. You need 18 right (90 %). The questions change every time."},
      {"両方に合格すると、名前入りの合格証（PDF）を保存できます。", "Pass both and you can save a certificate with your name as a PDF."},
      {"これはゲームの試験です。本物の運転免許にはなりません。", "This is an exam in a game. It does not give you a real licence."}};
  float q = y + 18;
  const float fs = ph < 330 ? 14.5f : ph < 430 ? 17.f : 19.f;
  for (int i = 0; i < 7; i++) {
    const std::string s = ui::t(HOW[i]);
    dl()->AddCircleFilled({(px + 34) * S, (q + 12) * S}, 12 * S, rgb(i == 6 ? MUTED : A5[i % 5]));
    if (i < 6) text(bold, 14.5f, px + 34, q + 3, rgb(INK), I(i + 1), .5f);
    q += text(body, fs, px + 58, q, i == 6 ? rgb(MUTED) : IM_COL32_WHITE, s, 0, pw - 84) + (ph < 330 ? 6 : ph < 430 ? 11 : 16);
  }
  const float by = h - 92;
  if (button(px + pw - 330, by, 330, 60, t("Start the exam", "試験を始める"), RED, Ic::Play)) {
    set.save();
    if (const int e = examOf(examPlace); e >= 0) return startDrive(e);
  }
  if (button(x0, by + 4, 170, 50, t("Back", "戻る"), 0x5a6791) || pad.back) goBack();
}

/** While you drive to a place: how far the next turn is, and which way. In an exam also what is left of it. */
void Game::drawWay() {
  sim::Drive &q = *d;
  const auto *L = q.set.lesson;
  const float w = W / S;
  auto *l = dl();
  if (L->exam) {
    const double left = std::max(0., sim::EXAM_SECONDS - q.course.elapsed);
    char b[16];
    snprintf(b, sizeof b, "%d:%02d", (int)left / 60, (int)left % 60);
    panel(20, 98, 262, 36, 12, .74f);
    icon(Ic::Clock, 42, 116, 20, rgb(left < 90 ? RED : TEAL));
    text(body, 15, 60, 106, rgb(MUTED), t("Time left", "残り時間"));
    text(bold, 20, 268, 102, left < 90 ? rgb(0xff7a6e) : IM_COL32_WHITE, b, 1);
  }
  sim::Vec2 to;
  if (!q.guided() || !q.course.started || !q.course.target(to) || (q.hasRoutine && !q.routine.complete())) return;
  const auto &n = q.way.next;
  const bool turn = n.way || n.shift, near = turn && n.away < 260;
  const float x = w / 2 - 105, y = 128;
  panel(x, y, 210, 66, 16, .84f, 0x0a4fa3);
  l->AddRect({x * S, y * S}, {(x + 210) * S, (y + 66) * S}, rgb(WHITE, .85f), 16 * S, 0, 2 * S);
  // The arrow, drawn as on a direction board
  const float cx = x + 44, cy = y + 33;
  const int dir = !near ? 0 : n.shift ? (n.side == 1 ? -1 : 1) : n.way == 1 ? -1 : 1;
  auto line = [&](float x0, float y0, float x1, float y1) { l->AddLine({x0 * S, y0 * S}, {x1 * S, y1 * S}, IM_COL32_WHITE, 7 * S); };
  auto head = [&](float hx, float hy, float ax, float ay) { l->AddTriangleFilled({(hx + ax * 13) * S, (hy + ay * 13) * S}, {(hx - ay * 11) * S, (hy + ax * 11) * S}, {(hx + ay * 11) * S, (hy - ax * 11) * S}, IM_COL32_WHITE); };
  if (!dir) line(cx, cy + 20, cx, cy - 6), head(cx, cy - 7, 0, -1);
  else if (n.shift) line(cx - dir * 9.f, cy + 20, cx - dir * 9.f, cy + 5), line(cx - dir * 9.f, cy + 6, cx + dir * 8.f, cy - 6), head(cx + dir * 9.f, cy - 8, 0, -1);
  else line(cx - dir * 7.f, cy + 20, cx - dir * 7.f, cy - 3), line(cx - dir * 10.f, cy - 3, cx + dir * 8.f, cy - 3), head(cx + dir * 9.f, cy - 3, (float)dir, 0);
  const double m = near ? n.away : q.way.left;
  const std::string far = m >= 1000 ? [&] { char b[24]; snprintf(b, sizeof b, "%.1f km", m / 1000); return std::string(b); }() : I(std::round(m / 10) * 10) + " m";
  text(heavy, 27, x + 82, y + 7, IM_COL32_WHITE, far);
  text(body, 14.5f, x + 83, y + 40, rgb(0xd6e6ff), !near ? t("Straight on", "道なりに") : n.shift ? t(dir < 0 ? "Lane to the left" : "Lane to the right", dir < 0 ? "左の車線へ" : "右の車線へ") : t(dir < 0 ? "Turn left" : "Turn right", dir < 0 ? "左折" : "右折"));
}

// ── Theory ─────────────────────────────────────────────────────────────────
void Game::beginTheory() {
  sim::Rng r{(uint32_t)std::random_device{}() | 1u};
  paper = sim::Paper::draw(r, set.asked);
  for (int i : paper.which) set.asked.push_back(i);
  if (set.asked.size() > 60) set.asked.erase(set.asked.begin(), set.asked.end() - 60);
  set.save();
  paperAt = 0, examNumber.clear(), examFile.clear(), saveFailed = false;
  go(Screen::Theory);
}
/** 「この標識の意味は？」 needs the sign itself. */
static void sign(const Json &names, const std::string &name, float x, float y, float s) {
  for (size_t i = 0; i < names.size(); i++) {
    if (names[i].str() != name) continue;
    Texture *tx = G.texture("data/signs.png", false);
    const float rows = std::ceil(names.size() / 8.f), u = (i % 8) / 8.f, v = (float)(i / 8) / rows;
    dl()->AddImage((ImTextureID)(intptr_t)tx, {x * ui::S, y * ui::S}, {(x + s) * ui::S, (y + s) * ui::S}, {u, v}, {u + 1 / 8.f, v + 1 / rows});
  }
}
void Game::menuTheory() {
  page(14);
  const float w = W / S, h = H / S, bw = std::min(980.f, w - 60), bh = std::min(680.f, h - 40), x = w / 2 - bw / 2, y = h / 2 - bh / 2;
  dl()->AddRectFilled({0, 0}, {W, H}, rgb(0x070c26, .72f));
  gradient(x, y, bw, bh, 0x111b4d, 0x2a1a5c, 22, .98f);
  const int n = (int)paper.which.size();
  if (paperAt >= n) return go(Screen::Verdict);
  const auto &q = sim::theory()[(size_t)paper.which[(size_t)paperAt]];
  text(bold, 19, x + 40, y + 24, rgb(GOLD), t("THEORY  ·  Question ", "学科試験　第") + I(paperAt + 1) + t(" of ", "問 / ") + I(n) + t("", "問"));
  const bool failed = d->course.status != 1;
  for (int i = 0; i < n; i++) gradient(x + 40 + i * (bw - 80) / n, y + 56, (bw - 80) / n - 4, 6, i < paperAt ? TEAL : i == paperAt ? GOLD : WHITE, i < paperAt ? TEAL : i == paperAt ? GOLD : WHITE, 3, i <= paperAt ? 1 : .18f);
  const bool pic = *q.sign;
  text(bold, 25, x + 40, y + 80, IM_COL32_WHITE, ui::t(q.q), 0, bw - 80 - (pic ? 190 : 0));
  if (pic) sign(map.j["signNames"], q.sign, x + bw - 196, y + 78, 150);
  const auto &o = paper.order[(size_t)paperAt];
  const float ay = y + 238, ah = std::min(76.f, (bh - 238 - 74) / 4);
  for (int k = 0; k < 4; k++) {
    bool f;
    const float ry = ay + k * ah;
    if (pressed(x + 40, ry, bw - 80, ah - 10, &f)) {
      paper.pick[(size_t)paperAt] = k, paperAt++;
      setFocus(0);
      if (paperAt >= n) sound.click(2);
      return;
    }
    gradient(x + 40, ry, bw - 80, ah - 10, f ? BLUE : 0x1d2a5e, f ? VIOLET : 0x1d2a5e, 14, f ? 1 : .9f);
    dl()->AddCircleFilled({(x + 72) * S, (ry + ah / 2 - 5) * S}, 17 * S, f ? IM_COL32_WHITE : rgb(WHITE, .16f));
    text(bold, 19, x + 72, ry + ah / 2 - 18, f ? rgb(INK) : IM_COL32_WHITE, I(k + 1), .5f);
    const std::string s = ui::t(q.a[o[(size_t)k]]);
    const float room = bw - 190, tw = size(body, 21, s).x / S, px = tw > room * 1.9f ? 16.f : tw > room ? 18.f : 21.f, th = size(body, px, s, room).y / S;
    text(body, px, x + 106, ry + (ah - 10) / 2 - th / 2, IM_COL32_WHITE, s, 0, room);
  }
  text(body, 15, x + 40, y + bh - 42, rgb(MUTED), t("You see which answers were right at the end. 18 of 20 are needed.", "正解は最後に表示されます。合格には20問中18問の正解が必要です。"));
  if (failed && button(x + bw - 300, y + bh - 58, 260, 44, t("Skip to the result", "結果を見る"), 0x5a6791)) paper = {}, go(Screen::Verdict);
}

// ── Result ─────────────────────────────────────────────────────────────────
void Game::menuVerdict() {
  page(15);
  sim::Drive &q = *d;
  const float w = W / S, h = H / S, x = 50;
  dl()->AddRectFilled({0, 0}, {W, H}, rgb(0x070c26, .5f));
  gradient(0, 0, w, h, 0x0f1846, 0x2b1656, 0, .9f);
  const bool drove = q.course.status == 1, knew = paper.passed(), ok = drove && knew, stopped = !drove && q.course.score == 0;
  if (examNumber.empty()) {
    const std::time_t now = std::time(nullptr);
    const std::tm *c = std::localtime(&now);
    char b[40], e[40];
    std::strftime(b, sizeof b, "%Y%m%d-%H%M%S", c), std::strftime(e, sizeof e, "%Y-%m-%d", c);
    examNumber = b, examDate = e, whoNew = true;
    sound.click(ok ? 2 : 3);
    if (ok)
      if (const std::string &id = q.set.lesson->id; q.course.score > best(id)) std::erase_if(set.done, [&](const std::string &s) { return s.rfind(id + ":", 0) == 0; }), set.done.push_back(id + ":" + I(q.course.score)), set.save();
  }
  slant(x - 10, 34, 430, 92, 20, ok ? TEAL : RED, ok ? BLUE : PINK);
  text(heavy, 60, x + 26, ja ? 48 : 38, IM_COL32_WHITE, ok ? t("PASSED", "合格") : t("NOT PASSED", "不合格"));
  text(bold, 22, x + 450, 44, rgb(GOLD), t("DRIVING EXAM  ·  ", "運転免許試験　") + ui::t(MAPS[placeNow].name));
  text(body, 17, x + 450, 76, rgb(0xd9e2ff), ui::t(licenceOf(set.vehicle)) + "  ·  " + vname(set.vehicle) + "  ·  " + I(std::floor(q.course.elapsed / 60)) + t(" min ", "分") + I(std::fmod(q.course.elapsed, 60)) + t(" s", "秒"));
  if (!q.course.failReason.en.empty()) text(bold, 17, x + 450, 102, rgb(0xff9d92), ui::t(q.course.failReason), 0, w - x - 490);
  // Two parts side by side
  const float gap = 24, pw = (w - 100 - gap) / 2, y = 150, ph = h - y - 208;
  auto part = [&](float px, Ic i, const char *n, const std::string &v, const std::string &need, bool good) {
    panel(px, y, pw, ph, 18, .72f);
    badge(i, px + 40, y + 40, 24, good ? TEAL : RED, good ? BLUE : PINK);
    text(heavy, 25, px + 76, y + 14, IM_COL32_WHITE, n);
    text(body, 15, px + 77, y + 47, rgb(MUTED), need);
    text(heavy, 44, px + pw - 24, y + 14, rgb(good ? GREEN : 0xff7a6e), v, 1);
  };
  const float lim = y + ph - 14;
  part(x, Ic::Wheel, t("Practical", "技能試験"), stopped ? t("stopped", "中止") : I(q.course.score) + t("", "点"), t("70 of 100 points needed", "100点中70点以上で合格"), drove);
  float ly = y + 84;
  std::vector<std::pair<std::string, std::pair<int, int>>> sum;
  for (auto &v : q.course.deductions) {
    const std::string s = ui::t(v.why);
    auto it = std::find_if(sum.begin(), sum.end(), [&](auto &o) { return o.first == s; });
    if (it == sum.end()) sum.push_back({s, {1, v.points}});
    else it->second.first++, it->second.second += v.points;
  }
  std::stable_sort(sum.begin(), sum.end(), [](auto &a, auto &b) { return a.second.second > b.second.second; });
  size_t shown = 0;
  for (auto &s : sum) {
    const std::string a = s.first + (s.second.first > 1 ? "  × " + I(s.second.first) : "");
    const float th = size(body, 16, a, pw - 130).y / S;
    if (ly + th + (shown + 1 < sum.size() ? 26 : 4) > lim) break;
    text(body, 16, x + 24, ly, IM_COL32_WHITE, a, 0, pw - 130);
    text(bold, 17, x + pw - 24, ly, rgb(s.second.second ? GOLD : MUTED), s.second.second ? "−" + I(s.second.second) : t("noted", "注意"), 1);
    ly += th + 9, shown++;
  }
  if (sum.empty()) text(bold, 19, x + 24, ly, rgb(GREEN), t("No marks taken off. Very well driven!", "減点なし。すばらしい運転です！"), 0, pw - 48);
  else if (shown < sum.size()) text(body, 15, x + 24, lim - 18, rgb(MUTED), "+ " + I(sum.size() - shown) + t(" more in the PDF", "件（PDF に記載）"));
  const float rx = x + pw + gap;
  const bool sat = !paper.which.empty();
  part(rx, Ic::Book, t("Theory", "学科試験"), sat ? I(paper.score()) + " / " + I(paper.which.size()) : "–", sat ? t("18 of 20 needed (90 %)", "20問中18問以上（90％）で合格") : t("Not taken", "受けていません"), knew);
  ly = y + 84, shown = 0;
  size_t wrong = 0;
  for (size_t i = 0; i < paper.which.size(); i++) wrong += !paper.right(i);
  for (size_t i = 0; i < paper.which.size(); i++) {
    if (paper.right(i)) continue;
    const auto &m = sim::theory()[(size_t)paper.which[i]];
    const std::string a = ui::t(m.q), b = ui::t(m.a[0]);
    const float ta = size(bold, 15.5f, a, pw - 48).y / S, tb = size(body, 15.5f, "→ " + b, pw - 48).y / S;
    if (ly + ta + tb + (shown + 1 < wrong ? 28 : 6) > lim) break;
    text(bold, 15.5f, rx + 24, ly, IM_COL32_WHITE, a, 0, pw - 48);
    text(body, 15.5f, rx + 24, ly + ta + 1, rgb(GREEN), "→ " + b, 0, pw - 48);
    ly += ta + tb + 11, shown++;
  }
  if (sat && !wrong) text(bold, 19, rx + 24, ly, rgb(GREEN), t("All answers right!", "全問正解です！"));
  else if (shown < wrong) text(body, 15, rx + 24, lim - 18, rgb(MUTED), "+ " + I(wrong - shown) + t(" more in the PDF", "問（PDF に記載）"));
  // The paper with your name
  const float ny = h - 190, nw = std::min(440.f, w - 700);
  text(bold, 16, x, ny, rgb(MUTED), t("Your name on the paper", "証書に書く名前"));
  panel(x, ny + 24, nw, 50, 12, .92f, 0x070c26);
  dl()->AddRect({x * S, (ny + 24) * S}, {(x + nw) * S, (ny + 74) * S}, rgb(TEAL), 12 * S, 0, 2.2f * S);
  const std::string name = who + composing;
  if (name.empty()) text(body, 21, x + 20, ny + 35, rgb(0x6f7da8), t("Type here", "ここに入力"));
  if (whoNew && !who.empty()) dl()->AddRectFilled({(x + 14) * S, (ny + 32) * S}, {(x + 22) * S + size(bold, 23, who).x, (ny + 66) * S}, rgb(BLUE, .55f), 5 * S);
  text(bold, 23, x + 18, ny + 33, IM_COL32_WHITE, name);
  if (std::fmod(uiClock, 1.) < .55) { const float cx = (x + 20) * S + size(bold, 23, name).x; dl()->AddRectFilled({cx, (ny + 35) * S}, {cx + 2.5f * S, (ny + 63) * S}, rgb(GOLD)); }
  if (button(x + nw + 20, ny + 22, 330, 54, ok ? t("Save the certificate (PDF)", "合格証を保存（PDF）") : t("Save the result (PDF)", "結果を保存（PDF）"), ok ? GOLD : BLUE, Ic::Licence)) {
    sim::ExamSheet e;
    e.name = who, e.date = examDate, e.number = examNumber, e.map = MAPS[placeNow].name, e.licence = licenceOf(set.vehicle);
    e.vehicle = {veh(set.vehicle)["nameJa"].str(), veh(set.vehicle)["name"].str()}, e.course = &q.course, e.paper = &paper;
    whoNew = false, examFile = sim::examPdf(e, dataDir(), ja).filename().string(), saveFailed = examFile.empty();
    if (!saveFailed) sound.click(2);
  }
  const float tx = x + nw + 366;
  if (saveFailed) text(bold, 15.5f, tx, ny + 28, rgb(0xff8a7e), t("The file could not be written. Is it open, or is the disk full?", "保存できませんでした。ファイルが開かれているか、ディスクがいっぱいの可能性があります。"), 0, w - tx - 50);
  else if (!examFile.empty()) {
    text(bold, 15.5f, tx, ny + 28, rgb(GREEN), t("Saved in “MICHI Data”", "「MICHI Data」に保存しました"));
    if (button(tx, ny + 50, 190, 34, t("Open the folder", "フォルダーを開く"), TEAL)) openFolder(dataDir());
  } else text(body, 14, tx, ny + 28, rgb(MUTED), t("A paper from a game, not a real licence. It stays on this computer.", "ゲームの証書で、本物の免許ではありません。このパソコンだけに保存されます。"), 0, w - tx - 50);
  const float by = h - 82;
  if (button(x, by, 280, 54, t("Take it again", "もう一度受ける"), TEAL, Ic::Restart)) return startDrive(lesson);
  if (button(x + 300, by, 240, 54, t("Menu", "メニュー"), 0x5a6791, Ic::Home) || pad.back) {
    sound.hush();
    makeDrive(-1, true);
    go(Screen::Exam);
  }
}
