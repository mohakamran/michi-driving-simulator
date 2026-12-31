// Before you drive off: belt or helmet, key, engine and gear, one step at a time, with a moving picture of what to do.
#include "game.h"
#include "ui.h"
using namespace ui;

namespace {
float saw(double t, float period, float move) { // 0 → 1 in the first part of the period, then it rests
  float k = (float)std::fmod(t, period) / move;
  k = std::min(1.f, k);
  return k * k * (3 - 2 * k);
}
struct Pen { // draws in a box of 200 × 170
  float x, y;
  ImDrawList *l = dl();
  ImVec2 p(float a, float b) const { return {(x + a) * S, (y + b) * S}; }
  void line(float a, float b, float c, float d, ImU32 k, float w) const { l->AddLine(p(a, b), p(c, d), k, w * S), l->AddCircleFilled(p(a, b), w / 2 * S, k), l->AddCircleFilled(p(c, d), w / 2 * S, k); }
  void disc(float a, float b, float r, ImU32 k) const { l->AddCircleFilled(p(a, b), r * S, k, 48); }
  void ring(float a, float b, float r, ImU32 k, float w) const { l->AddCircle(p(a, b), r * S, k, 48, w * S); }
  void rect(float a, float b, float w, float h, ImU32 k, float r = 0) const { l->AddRectFilled(p(a, b), p(a + w, b + h), k, r * S); }
};
const ImU32 SKIN = rgb(0xe8b890), COAT = rgb(0x3b5bb5), DARK = rgb(0x10162f), METAL = rgb(0xc9d3ea), GREY = rgb(0x6d7aa6);

void helmet(const Pen &q, float k) {
  q.rect(50, 128, 100, 60, COAT, 26), q.rect(88, 106, 24, 34, SKIN, 8);
  q.disc(100, 88, 32, SKIN), q.disc(89, 90, 3, DARK), q.disc(111, 90, 3, DARK);
  const float y = 84 - 66 * (1 - k); // it comes down over the head
  q.l->PathArcTo(q.p(100, y), 43 * S, 2.75f, 6.67f, 40), q.l->PathFillConvex(rgb(RED));
  q.rect(66, y - 6, 68, 26, rgb(0x1a2450, k > .97f ? .72f : .95f), 11), q.rect(72, y - 2, 30, 5, rgb(WHITE, .35f), 3);
  if (k > .97f) q.line(74, 112, 100, 126, METAL, 5), q.line(126, 112, 100, 126, METAL, 5);
}
void belt(const Pen &q, float k) {
  q.rect(44, 40, 112, 140, GREY, 24), q.disc(100, 42, 25, SKIN), q.rect(58, 70, 84, 104, COAT, 24);
  const float ex = 66 + 62 * k, ey = 78 + 74 * k; // from the shoulder down to the buckle
  q.line(62, 68, ex, ey, DARK, 13), q.line(62, 68, ex, ey, rgb(0x505c8a), 9);
  if (k > .97f) q.line(66, 152, 128, 152, rgb(0x505c8a), 9);
  q.rect(122, 142, 22, 26, rgb(RED), 5), q.rect(ex - 9, ey - 9, 18, 16, METAL, 4);
}
void lock(const Pen &q, float in, float turn) { // in: how far the key is in; turn: 0 LOCK, 1 ON, 1.6 START
  const float cx = 92, cy = 92;
  q.disc(cx, cy, 58, rgb(0x232d57)), q.ring(cx, cy, 58, METAL, 4), q.disc(cx, cy, 34, rgb(0x3a4678));
  static const std::pair<const char *, float> AT[4] = {{"LOCK", 0}, {"ACC", .5f}, {"ON", 1}, {"START", 1.6f}};
  for (auto &[n, v] : AT) {
    const float a = -2.5f + v * 1.05f;
    const bool here = std::abs(turn - v) < .12f && in > .95f;
    q.line(cx + std::cos(a) * 40, cy + std::sin(a) * 40, cx + std::cos(a) * 48, cy + std::sin(a) * 48, here ? rgb(GOLD) : METAL, 3);
    text(bold, 13.5f, q.x + cx + std::cos(a) * 76, q.y + cy + std::sin(a) * 72 - 8, here ? rgb(GOLD) : IM_COL32_WHITE, n, .5f);
  }
  const float a = -2.5f + turn * 1.05f, ox = 78 * (1 - in), oy = 52 * (1 - in); // the key comes from the right and goes in
  const ImVec2 u{std::cos(a), std::sin(a)}, n{-u.y, u.x};
  auto at = [&](float f, float s) { return q.p(cx + ox + u.x * f + n.x * s, cy + oy + u.y * f + n.y * s); };
  q.disc(cx, cy, 12, DARK);
  const ImVec2 bow[4] = {at(-21, -9), at(29, -9), at(29, 9), at(-21, 9)};
  q.l->AddConvexPolyFilled(bow, 4, rgb(GOLD)), q.l->AddCircleFilled(at(-15, 0), 13 * S, rgb(GOLD), 32), q.l->AddCircleFilled(at(-17, 0), 5 * S, DARK, 24);
}
void lever(const Pen &q, float k, bool manual) {
  q.rect(46, 14, 108, 146, rgb(0x232d57), 16);
  if (manual) {
    for (float x : {70.f, 100.f, 130.f}) q.line(x, 44, x, 126, DARK, 9);
    q.line(70, 85, 130, 85, DARK, 9);
    for (int i = 0; i < 6; i++) text(bold, 15, q.x + 70 + 30 * (i / 2), q.y + (i % 2 ? 134 : 18), i ? IM_COL32_WHITE : rgb(GOLD), std::to_string(i + 1), .5f);
    const float x = 100 - 30 * std::min(1.f, k * 2), y = 85 - 41 * std::max(0.f, k * 2 - 1);
    return q.disc(x, y, 15, rgb(GOLD)), q.disc(x - 4, y - 4, 4, rgb(WHITE, .6f));
  }
  q.line(84, 38, 84, 138, DARK, 11);
  static const char *G[4] = {"P", "R", "N", "D"};
  for (int i = 0; i < 4; i++) text(bold, 23, q.x + 124, q.y + 24 + 31 * i, std::abs(k * 3 - (float)i) < .3f ? rgb(GOLD) : rgb(WHITE, .6f), G[i], .5f);
  const float y = 40 + 94 * k;
  q.disc(84, y, 16, rgb(GOLD)), q.disc(79, y - 5, 4, rgb(WHITE, .6f));
}
void handbrake(const Pen &q, float k) {
  q.rect(30, 128, 140, 22, rgb(0x232d57), 10);
  const float a = -.85f * (1 - k) - .04f, ex = 58 + 98 * std::cos(a), ey = 124 + 98 * std::sin(a);
  q.line(58, 124, ex, ey, METAL, 13), q.line(58 + 50 * std::cos(a), 124 + 50 * std::sin(a), ex, ey, DARK, 21), q.disc(ex, ey, 7, rgb(RED));
  q.ring(48, 44, 24, k > .97f ? rgb(GREEN) : rgb(RED), 5), text(heavy, 27, q.x + 48, q.y + 27, k > .97f ? rgb(GREEN) : rgb(RED), "P", .5f);
}
void stand(const Pen &q, float k) {
  q.line(14, 150, 186, 150, GREY, 4);
  for (float x : {52.f, 148.f}) q.ring(x, 116, 30, DARK, 11), q.ring(x, 116, 23, METAL, 2);
  q.line(52, 116, 84, 78, METAL, 7), q.line(84, 78, 128, 74, METAL, 7), q.line(128, 74, 148, 116, METAL, 7), q.line(84, 78, 98, 116, METAL, 7), q.line(98, 116, 52, 116, METAL, 6), q.line(98, 116, 128, 74, METAL, 6);
  q.line(128, 74, 122, 54, METAL, 6), q.line(122, 54, 108, 52, DARK, 6), q.line(70, 64, 92, 66, DARK, 9);
  const float a = 1.25f + 1.75f * k; // down to the ground, then folded back
  q.line(96, 116, 96 + 36 * std::cos(a), 116 + 36 * std::sin(a), rgb(GOLD), 8);
}
} // namespace

/** Sounds and a nudge in the controller for each thing you do. */
void Game::prepareSounds() {
  const sim::Routine &r = d->routine;
  const int now = !d->hasRoutine ? 0 : r.belt | r.key << 1 | r.engine << 2 | r.inD << 3 | (int)!r.parking << 4, fresh = now & ~preparedWas;
  if (screen == Screen::Drive && d->hasRoutine && r.quick && d->steps > 0) {
    if (fresh & 1) sound.click(8), buzz = std::max(buzz, .3f), wornAt = mine.bike ? uiClock : -99;
    if (fresh & 2) sound.click(9);
    if (fresh & 4) buzz = std::max(buzz, .55f);
    if (fresh & 8 || fresh & 16) sound.click(10), buzz = std::max(buzz, .3f);
  }
  preparedWas = now;
}
void Game::drawPrepare() {
  sim::Drive &q = *d;
  const float w = W / S, h = H / S;
  auto *l = dl();
  // The helmet goes over your eyes for a moment
  if (float e = (float)(uiClock - wornAt); e < 1.1f && inside()) {
    const float k = std::min(1.f, e / .45f), out = std::max(0.f, (e - .7f) / .4f), y = -h * .75f + h * .75f * k * (1 - out) - h * .2f * out;
    l->AddRectFilled({0, 0}, {W, (y + h * .34f) * S}, rgb(0x05070f, .96f * (1 - out)), 0);
    l->AddRect({-60 * S, (y + h * .12f - 60) * S}, {W + 60 * S, H + 200 * S}, rgb(0x05070f, .9f * k * (1 - out)), 220 * S, 0, 150 * S);
  }
  const sim::Routine &r = q.routine;
  if (!q.hasRoutine || !r.quick || r.complete()) return;
  const auto &it = r.list();
  const std::string id = r.now()->id;
  const float pw = 720, ph = 252, x = w / 2 - pw / 2, y = h - ph - 116;
  panel(x, y, pw, ph, 22, .92f);
  // What to do, as a picture
  l->AddRectFilled({(x + 18) * S, (y + 18) * S}, {(x + 234) * S, (y + ph - 18) * S}, rgb(0x2a3a78, .75f), 16 * S);
  l->PushClipRect({(x + 18) * S, (y + 18) * S}, {(x + 234) * S, (y + ph - 18) * S}, true);
  const Pen pen{x + 26, y + 36};
  const double t = uiClock;
  if (id == "seatbelt") r.kit == sim::Routine::Car ? belt(pen, saw(t, 2.2f, 1.1f)) : helmet(pen, saw(t, 2.2f, 1.1f));
  else if (id == "key") { const float k = (float)std::fmod(t, 2.6); lock(pen, std::min(1.f, k / .8f), std::max(0.f, std::min(1.f, (k - 1) / .5f))); }
  else if (id == "ignition") { const float k = (float)std::fmod(t, 2.2); lock(pen, 1, 1 + .6f * (k < .5f ? k / .5f : k < 1.3f ? 1 : std::max(0.f, 1 - (k - 1.3f) / .3f))); }
  else if (id == "shift") r.kit == sim::Routine::Car ? lever(pen, saw(t, 2.2f, 1.1f), r.manual) : stand(pen, saw(t, 2.2f, 1.1f));
  else r.kit == sim::Routine::Car ? handbrake(pen, saw(t, 2.2f, 1.1f)) : lever(pen, saw(t, 2.2f, 1.1f), true);
  l->PopClipRect();
  // Words
  const float tx = x + 262, tw = pw - 262 - 26;
  text(bold, 16, tx, y + 20, rgb(GOLD), (r.kit == sim::Routine::Car ? ui::t("BEFORE YOU DRIVE", "運転を始める前に") : ui::t("BEFORE YOU RIDE", "乗る前に")) + std::string("   ") + std::to_string(r.index + 1) + " / " + std::to_string(it.size()));
  for (size_t i = 0; i < it.size(); i++) {
    const float a = tx + (float)i * (tw / (float)it.size()), b = tw / (float)it.size() - 7;
    l->AddRectFilled({a * S, (y + 46) * S}, {(a + b) * S, (y + 52) * S}, (int)i < r.index ? rgb(GREEN) : (int)i == r.index ? rgb(GOLD) : rgb(WHITE, .2f), 3 * S);
  }
  const std::string &what = ui::t(r.now()->label);
  float px = 28;
  for (; px > 19 && size(heavy, px, what).x / S > tw; px--) {}
  text(heavy, px, tx, y + 68, IM_COL32_WHITE, what, 0, tw);
  // Which key does it
  struct Cap { std::string s; bool hold, down; };
  std::vector<Cap> caps;
  const bool foot = q.last.brake > .3;
  const bool pad = padUsed || (padOn && !wheelUsed);
  if (r.needsBrake()) caps.push_back({wheelUsed ? ui::t("Brake pedal", "ブレーキペダル") : pad ? "LT" : "S", true, foot});
  if (wheelUsed) caps.push_back({ui::t("Parking-brake button", "駐車ブレーキのボタン"), false, false});
  else if (pad) caps.push_back({"A", false, false});
  else caps.push_back({id == "seatbelt" ? "F" : id == "key" || id == "ignition" ? "I" : id == "shift" ? "Shift" : ui::t("Space", "スペース"), false, false});
  float kx = tx;
  const float ky = y + 122;
  for (size_t i = 0; i < caps.size(); i++) {
    const auto &c = caps[i];
    if (i) text(heavy, 28, kx + 4, ky + 6, IM_COL32_WHITE, "+"), kx += 34;
    const char *verb = c.hold ? ui::t("Hold", "押したまま") : ui::t("Press", "押す");
    text(bold, 18, kx, ky + (ja ? 13 : 11), rgb(MUTED), verb), kx += size(bold, 18, verb).x / S + 10;
    const float cw = std::max(52.f, size(heavy, 27, c.s).x / S + 30), beat = c.down || (!c.hold && caps.size() > 1 && !foot) ? 0 : .5f + .5f * std::sin((float)t * 5);
    l->AddRectFilled({(kx - 4 * beat) * S, (ky - 4 * beat) * S}, {(kx + cw + 4 * beat) * S, (ky + 48 + 4 * beat) * S}, rgb(GOLD, .5f * beat), 14 * S);
    l->AddRectFilled({kx * S, ky * S}, {(kx + cw) * S, (ky + 48) * S}, c.down ? rgb(GREEN) : rgb(0xf4f7ff), 11 * S);
    l->AddRectFilled({kx * S, (ky + 42) * S}, {(kx + cw) * S, (ky + 48) * S}, IM_COL32(0, 0, 0, 40), 5 * S);
    text(heavy, 27, kx + cw / 2, ky + (ja ? 9 : 6), rgb(0x18224d), c.s, .5f), kx += cw + 10;
  }
  const char *why = id == "seatbelt" ? (r.kit == sim::Routine::Car ? ui::t("Everybody in the car must wear one, back seats too.", "後部座席も含め、全員に着用義務があります。")
                                        : r.kit == sim::Routine::Bicycle ? ui::t("Since April 2023 every cyclist in Japan should wear a helmet.", "2023年4月から、自転車も着用が努力義務です。")
                                                                         : ui::t("The law: no helmet, no riding. Fasten the strap too.", "着用は法律上の義務。あごひもも締めましょう。"))
                    : id == "key" ? ui::t("The lamps on the dashboard come on.", "メーターのランプが点灯します。")
                    : id == "ignition" ? ui::t("The brake keeps the vehicle still while the engine starts.", "始動時に動き出さないよう、ブレーキをかけます。")
                    : id == "shift" && r.kit == sim::Routine::Bicycle ? ui::t("Squeeze both brakes and look at the tyres, too.", "ブレーキとタイヤも確かめましょう。")
                    : id == "shift" && r.kit != sim::Routine::Car ? ui::t("A stand left down can throw you off in a left bend.", "出したままだと左カーブで転倒の原因になります。")
                    : id == "shift" ? ui::t("Keep your foot on the brake while you move the lever.", "ブレーキを踏んだまま操作しましょう。")
                    : r.kit == sim::Routine::Car ? ui::t("The red lamp goes out. Then look round and drive.", "赤いランプが消えます。周りを見て発進しましょう。") : ui::t("Then look round and pull away gently.", "周りを見て、ゆっくり発進しましょう。");
  text(body, 15.5f, tx, y + 184, rgb(0xd5def8), why, 0, tw);
  text(body, 14, tx, y + 215, rgb(MUTED), pad || wheelUsed ? ui::t("Options › Driving: switch these steps off", "設定 › 運転：この手順を省略できます") : ui::t("Enter: skip   ·   Options › Driving: switch off", "Enter：省略　·　設定 › 運転：オフにできます"));
}
