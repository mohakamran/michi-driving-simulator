// The menus: main, lessons, garage, drive set-up, options, keys, credits, pause, questions and results.
#include "game.h"
#include "update.h"
#include "platform.h"
#include <cmath>
using namespace ui;
using sim::Say;
static std::string I(double v) { return std::to_string((long)std::lround(v)); }
static std::string yen(int v) { std::string s = std::to_string(v); for (int i = (int)s.size() - 3; i > 0; i -= 3) s.insert((size_t)i, ","); return (ui::ja ? s + "円" : "¥" + s); }
static std::string signedYen(int v) { return (v < 0 ? "−" : "+") + yen(std::abs(v)); }
static std::vector<std::string> L(std::initializer_list<const char *> en, std::initializer_list<const char *> jp) { std::vector<std::string> o; for (auto *x : (ui::ja ? jp : en)) o.push_back(x); return o; }

static void logo(float x, float y, float s) { // the chrome badge and name, rendered by tools/logo
  auto pic = [&](const char *f, float px, float py, float pw, float ph) {
    if (Texture *tx = G.texture(f, false)) dl()->AddImage((ImTextureID)(intptr_t)tx, {px * S, py * S}, {(px + pw) * S, (py + ph) * S});
  };
  pic("logo/badge.png", x - 8 * s, y - 14 * s, 116 * s, 116 * s);
  pic("logo/word.png", x + 130 * s, y - 2 * s, 250 * s, 250 * s * 269 / 900); // a clear space between badge and name
}
static std::string wheelButton(int b) {
  static const char *H4[] = {"Hat ↑", "Hat →", "Hat ↓", "Hat ←"};
  return b < 0 ? "–" : b >= sim::HAT ? H4[(b - sim::HAT) & 3] : t("Button ", "ボタン ") + I(b + 1);
}
static void petals() { // cherry blossom drifting across the menu
  float w = W / S, h = H / S;
  for (int i = 0; i < 26; i++) {
    float a = std::fmod(i * 0.618f, 1.f), b = std::fmod(i * 0.377f, 1.f), sp = 18 + 26 * b;
    float x = std::fmod(a * w * 1.4f + ui::time * sp + 40 * std::sin(ui::time * .6f + i), w + 60) - 30, y = std::fmod(b * h + ui::time * (22 + 20 * a), h + 40) - 20;
    float r = 4 + 4 * a, t = ui::time * (1 + b) + i, c = std::cos(t) * r, s = std::sin(t) * r, k = .45f + .4f * std::abs(std::sin(t * .7f));
    dl()->AddQuadFilled({(x + c) * S, (y + s) * S}, {(x - s * k) * S, (y + c * k) * S}, {(x - c) * S, (y - s) * S}, {(x + s * k) * S, (y - c * k) * S}, rgb(i % 3 ? 0xffc1d8 : 0xff9fc2, .75f));
  }
}
void Game::backdrop(float w, const std::string &title, const std::string &sub) {
  float h = H / S;
  gradient(0, 0, w, h, 0x0c1440, 0x182463, 0, .93f);
  gradient(w, 0, 90, h, 0x182463, 0x182463, 0, .0f);
  dl()->AddRectFilledMultiColor({w * S, 0}, {(w + 120) * S, H}, rgb(0x182463, .93f), rgb(0x182463, 0), rgb(0x182463, 0), rgb(0x182463, .93f));
  petals();
  if (!title.empty()) {
    if (arrowButton(68, 72, -1, true)) pad.back = true;
    if (arrowButton(122, 72, 1, canForward())) forwardClick = true;
    slant(164, 44, 10, 54, 9, RED, PINK);
    text(heavy, 50, 194, 36, IM_COL32_WHITE, title);
    text(body, 17, 196, 92, rgb(MUTED), sub);
  } else if (canForward() && arrowButton(w - 34, 78, 1, true)) forwardClick = true;
  float hx = 56, hy = h - 40;
  auto hint = [&](const char *k, const char *s) { hx += keycap(hx, hy, k, 13, .9f) + 8, text(body, 14.5f, hx, hy + 1, rgb(MUTED), s), hx += size(body, 14.5f, s).x / S + 24; };
  hint("↑ ↓ ← →", t("Choose", "選ぶ")), hint("Enter", t("OK", "決定")), hint("Esc", t("Back", "戻る"));
  if (canForward()) hint("F", t("Forward", "進む"));
}
void Game::drawLoading() {
  float w = W / S, h = H / S;
  gradient(0, 0, w, h, 0x101a55, 0x3b1552);
  petals();
  logo(w / 2 - 232, h / 2 - 110, 1.25f);
  const char *en[] = {"Opening the school gate…", "Building the course…", "Calling the other drivers…", "Washing your car…", "Switching on the signals…"}, *jp[] = {"教習所の門を開けています…", "コースを作っています…", "ほかの車を呼んでいます…", "あなたの車を洗っています…", "信号をつけています…"};
  bool going = goingTo >= 0;
  int k = going ? std::min(goingTick, 4) : std::min(stage, 4);
  dl()->AddRectFilled({(w / 2 - 220) * S, (h / 2 + 60) * S}, {(w / 2 + 220) * S, (h / 2 + 70) * S}, IM_COL32(255, 255, 255, 50), 5 * S);
  gradient(w / 2 - 220, h / 2 + 60, 440 * (k + 1) / 5.f, 10, GOLD, RED, 5);
  text(bold, 20, w / 2, h / 2 + 84, IM_COL32_WHITE, going ? (ja ? ui::t(MAPS[goingTo].name) + "へ向かっています…" : "On the way to " + ui::t(MAPS[goingTo].name) + "…") : std::string(ja ? jp[k] : en[k]), .5f);
}
static Ic weatherIcon(int w) { return w == 4 ? Ic::Cloud : w == 5 ? Ic::Storm : w == 1 ? Ic::Rain : w == 2 ? Ic::Fog : w == 3 ? Ic::Snow : Ic::Sun; }
static const char *weatherName(int w) { const char *en[] = {"Sunny", "Rain", "Fog", "Snow", "Cloudy", "Storm"}, *jp[] = {"晴れ", "雨", "霧", "雪", "くもり", "嵐"}; return ja ? jp[w % 6] : en[w % 6]; }
static const char *timeName(int w) { const char *en[] = {"Morning", "Midday", "Afternoon", "Dusk", "Night"}, *jp[] = {"朝", "昼", "午後", "夕暮れ", "夜"}; return ja ? jp[w % 5] : en[w % 5]; }
Ic Game::kindIcon(int v) const {
  const std::string &k = veh(v)["kind"].str();
  return k == "bicycle" ? Ic::Bike : k == "scooter" || k == "motorcycle" ? Ic::Moto : Ic::Car;
}
void Game::menuMain() {
  ui::page(1, true);
  backdrop(540, "", "");
  logo(56, 44, .94f);
  text(bold, 20, 179, 121, rgb(0xffd4de), t("DRIVE IN JAPAN", "日本を走るドライビングゲーム"));
  float x = 56, y = 168, w0 = 474;
  if (card(x, y, w0, 146, Ic::Wheel, t("PLAY", "あそぶ"), t("Five maps: school, town, countryside, city, old town", "教習所・街・田舎・大都市・旧市街の5つのマップ"), RED, PINK, true)) go(Screen::Maps);
  y += 162;
  int done = 0, all = 0, exams = 0;
  for (auto &l : lessons) l.exam ? exams += best(l.id) >= 0 : (all++, done += best(l.id) >= 0);
  const float half = (w0 - 14) / 2;
  if (card(x + half + 14, y, half, 104, Ic::Licence, t("EXAM", "免許試験"), exams ? I(exams) + t(" of 5 passed", " / 5 合格") : t("Get your certificate", "合格証をめざす"), RED, GOLD)) examPlace = set.place, go(Screen::Exam);
  if (card(x, y, half, 104, Ic::Book, t("LESSONS", "教習"), I(done) + " / " + I(all) + t(" passed", " 合格"), GOLD, 0xff7a2a)) go(Screen::Lessons);
  gradient(x + 98, y + 88, 112, 4, 0xffffff, 0xffffff, 2, .16f);
  if (done) gradient(x + 98, y + 88, std::max(6.f, 112.f * done / std::max(1, all)), 4, WHITE, WHITE, 2, .95f);
  y += 120;
  float hw = (w0 - 14) / 2;
  if (card(x, y, hw, 88, Ic::Car, t("GARAGE", "ガレージ"), t("20 vehicles", "20台の乗り物"), TEAL, BLUE)) go(Screen::Garage);
  if (card(x + hw + 14, y, hw, 88, Ic::Gear, t("OPTIONS", "設定"), t("Picture and sound", "画質・音・教官"), VIOLET, 0xd355ff)) go(Screen::Options);
  y += 102;
  if (card(x, y, hw, 88, Ic::Keys, t("CONTROLS", "操作方法"), t("All the keys", "キーの一覧"), BLUE, 0x59c2ff)) go(Screen::Controls);
  if (card(x + hw + 14, y, hw, 88, Ic::Exit, t("EXIT", "終了"), t("Back to the desktop", "ゲームを終わる"), 0x7a4a5e, 0xb0627a)) quit = true;
  y += 102;
  { // Updates: how far it is, even when you have left that page
    const auto st = updater.state.load();
    const int part = updater.size ? (int)(100 * updater.got / updater.size) : 0;
    const std::string s = st == Updater::Loading ? t("DOWNLOADING THE UPDATE  ", "更新をダウンロード中  ") + I(part) + " %" : st == Updater::Ready || st == Updater::ByHand ? t("UPDATE READY", "更新の準備ができました") : t("CHECK FOR UPDATES", "更新を確認");
    if (button(x, y, w0, 42, s, st == Updater::Ready ? GREEN : 0x5a6791, Ic::Restart)) openUpdate();
  }
  // The vehicle you will drive, and the day
  float w = W / S, h = H / S, pw = 430, px = w - pw - 40, py = h - 158;
  panel(px, py, pw, 118, 18, .74f);
  badge(kindIcon(set.vehicle), px + 50, py + 46, 29, TEAL, BLUE);
  std::string n = vname(set.vehicle), c = veh(set.vehicle)[ja ? "categoryJa" : "category"].str();
  float tw = size(heavy, 29, n).x / S;
  text(heavy, tw > pw - 116 ? 29 * (pw - 116) / tw : 29, px + 94, py + 12, IM_COL32_WHITE, n);
  text(body, 15.5f, px + 95, py + 50, rgb(GOLD), c + "  ·  " + ui::t(MAPS[set.place].name));
  icon(Ic::Clock, px + 34, py + 96, 18, rgb(MUTED)), text(bold, 16, px + 50, py + (ja ? 86 : 85), IM_COL32_WHITE, timeName(set.time));
  icon(weatherIcon(set.weather), px + 166, py + 96, 19, rgb(MUTED)), text(bold, 16, px + 183, py + (ja ? 86 : 85), IM_COL32_WHITE, weatherName(set.weather));
  icon(Ic::Shift, px + 290, py + 96, 17, rgb(MUTED)), text(bold, 16, px + 306, py + (ja ? 86 : 85), IM_COL32_WHITE, set.manual ? t("Manual", "マニュアル") : t("Automatic", "オートマ"));
}
void Game::menuMaps() {
  ui::page(11, true);
  float w = W / S, h = H / S;
  backdrop(w, t("WHERE TO?", "どこを走る？"), t("Choose a map", "マップを選んでください"));
  static const uint32_t A[5] = {TEAL, GOLD, GREEN, VIOLET, RED}, B[5] = {BLUE, 0xff7a2a, TEAL, PINK, GOLD};
  static const Ic I5[5] = {Ic::Book, Ic::Home, Ic::Route, Ic::Traffic, Ic::Clock};
  // Three above, two below in the middle.
  float gap = 22, bw = std::min(520.f, (w - 100 - gap * 2) / 3), bh = std::min(bw * .66f, (h - 136 - 130 - gap) / 2), x0 = (w - bw * 3 - gap * 2) / 2, y0 = 132;
  int hit = -1;
  for (int i = 0; i < 5; i++) {
    float x = x0 + (i % 3) * (bw + gap) + (i > 2 ? (bw + gap) / 2 : 0), y = y0 + (i / 3) * (bh + gap);
    bool f;
    if (pressed(x, y, bw, bh, &f)) hit = i;
    float k = ease(1100 + i, f ? 1.f : 0.f, 14), g = 4 * k, r = 18;
    auto *l = dl();
    for (int j = 3; j > 0 && k > .02f; j--) l->AddRectFilled({(x - g - j * 5) * S, (y - g - j * 5 + 4) * S}, {(x + bw + g + j * 5) * S, (y + bh + g + j * 5 + 4) * S}, rgb(A[i], .12f * k), (r + j * 5) * S);
    ImVec2 a{(x - g) * S, (y - g) * S}, b{(x + bw + g) * S, (y + bh + g) * S};
    Texture *tx = G.texture(std::string("maps/") + MAPS[i].icon + ".jpg", false);
    float ar = (bw / bh) / (16 / 9.f), zoom = 1 - .05f * k, uh = std::min(1.f, 1 / ar) * zoom, uw = std::min(1.f, ar) * zoom;
    l->AddImageRounded((ImTextureID)(intptr_t)tx, a, b, {.5f - uw / 2, .5f - uh / 2}, {.5f + uw / 2, .5f + uh / 2}, rgb(WHITE, .82f + .18f * k), r * S);
    float mid = y + bh - 96;
    l->AddRectFilledMultiColor({a.x, (mid - 40) * S}, {b.x, mid * S}, rgb(INK, 0), rgb(INK, 0), rgb(INK, .80f), rgb(INK, .80f));
    l->AddRectFilled({a.x, mid * S}, b, rgb(INK, .80f), r * S, ImDrawFlags_RoundCornersBottom);
    if (k > .01f) gradient(x - g, y + bh + g - 6, bw + 2 * g, 6, A[i], B[i], 3, k);
    l->AddRect(a, b, rgb(WHITE, .16f + .76f * k), r * S, 0, (1 + 1.6f * k) * S);
    badge(I5[i], x + 42, mid + 24, 23, A[i], B[i]);
    text(heavy, 28, x + 78, mid - 4, IM_COL32_WHITE, ui::t(MAPS[i].name));
    text(body, 15.5f, x + 79, mid + 34, rgb(0xe2e9ff), ui::t(MAPS[i].about), 0, bw - 100);
    std::string s = ui::t(MAPS[i].sub);
    float sw = size(bold, 14, s).x / S;
    l->AddRectFilled({(x + 16) * S, (y + 14) * S}, {(x + 40 + sw) * S, (y + 40) * S}, rgb(INK, .78f), 13 * S);
    text(bold, 14, x + 28, y + 18, rgb(A[i]), s);
    if (i == placeNow) l->AddCircleFilled({(x + bw - 32) * S, (y + 30) * S}, 14 * S, rgb(GREEN)), icon(Ic::Check, x + bw - 32, y + 30, 18, IM_COL32_WHITE);
  }
  if (hit >= 0) {
    set.place = hit, set.save();
    return travel(hit, [this] { go(Screen::Setup); });
  }
  if (button(x0, h - 104, 170, 50, t("Back", "戻る"), 0x5a6791) || pad.back) goBack();
}
/** Off, sound, notices or both: how the instructor and the warnings reach you. */
void Game::tellRow(float x, float y, float w, const char *name, bool lessons) {
  if (!choice(x, y, w, name, L({"Off", "Sound only", "Notices only", "Sound and notices"}, {"なし", "音声だけ", "お知らせだけ", "音声とお知らせ"}), lessons ? set.tellLesson : set.tellFree, Ic::Teacher)) return;
  if (!(tells() & 1)) sound.hush();
  if (!(tells() & 2)) slips.clear();
  if (d) d->set.coach = tells() ? 2 : 0, d->course.teach = tells() > 0;
}
/** The hour and the weather. In the middle of a free drive a change counts at once; a lesson keeps its own. */
void Game::skyRows(float x, float &y, float w, float s) {
  bool ch = false;
  ch |= choice(x, y += s, w, t("Time of day", "時刻"), L({"Morning", "Midday", "Afternoon", "Dusk", "Night"}, {"朝", "昼", "午後", "夕暮れ", "夜"}), set.time, Ic::Clock);
  ch |= choice(x, y += s, w, t("Weather", "天気"), L({"Sunny", "Rain", "Fog", "Snow", "Cloudy", "Storm"}, {"晴れ", "雨", "霧", "雪", "くもり", "嵐"}), set.weather, weatherIcon(set.weather));
  ch |= choice(x, y += s, w, t("While you play", "プレイ中の変化"), L({"Stays as I choose", "Weather changes", "Day turns to night", "Weather and time change"}, {"選んだまま", "天気が変わる", "時間が進む", "天気も時間も変わる"}), set.change, Ic::Cloud);
  ch |= slider(x, y += s, w, t("Strength of the weather", "天気の強さ"), set.intensity, 0, 1, I(set.intensity * 100) + "%", Ic::Drop);
  if (!ch) return;
  const bool driving = d && screen == Screen::Options && !trail.empty() && trail[0] == Screen::Paused;
  if (driving && lesson >= 0) return;
  if (driving) d->set.time = set.time, d->set.weather = d->traffic.weather = set.weather, d->set.change = set.change, d->set.intensity = set.intensity;
  applyEnv(set.time, set.weather);
}
void Game::menuSetup() {
  ui::page(2);
  float cw = 640;
  backdrop(cw + 60, ui::t(MAPS[placeNow].name), t("Choose your vehicle and the day", "車と天気を選んで出発"));
  float x = 50, y = 136, w = cw - 10, s = 48;
  auto veh0 = [&](int i) { return vname(i); };
  std::vector<std::string> names;
  for (size_t i = 0; i < map.j["vehicles"].size(); i++) names.push_back(veh0((int)i));
  if (choice(x, y, w, t("Vehicle", "車"), names, set.vehicle, kindIcon(set.vehicle))) set.colour = 0, makeDrive(-1, true);
  if (colours(x, y += s, w, t("Colour", "色"), paints(set.vehicle), set.colour, Ic::Paint)) showVehicle(false);
  if (choice(x, y += s, w, t("Steering wheel", "ハンドル"), L({"Right-hand drive", "Left-hand drive"}, {"右ハンドル", "左ハンドル"}), set.lhd, Ic::Wheel)) makeDrive(-1, true);
  choice(x, y += s, w, t("Gearbox", "変速"), L({"Automatic", "Manual"}, {"オートマ（AT）", "マニュアル（MT）"}), set.manual, Ic::Shift);
  skyRows(x, y, w, s);
  if (choice(x, y += s, w, t("Traffic", "交通量"), L({"None", "Light", "Normal", "Busy"}, {"なし", "少ない", "ふつう", "多い"}), set.traffic, Ic::Traffic)) makeDrive(-1, true);
  if (choice(x, y += s, w, t("Pedestrians", "歩行者"), L({"None", "Few", "Normal", "Many"}, {"なし", "少ない", "ふつう", "多い"}), set.people, Ic::Walker)) makeDrive(-1, true);
  tellRow(x, y += s, w, t("Voice and warnings", "教官の声と警告"), false);
  y += s + 14;
  if (button(x + 8, y, 400, 62, t("START DRIVING", "出発する"), RED, Ic::Wheel)) return startDrive(-1);
  if (button(x + 440, y, 170, 62, t("Back", "戻る"), 0x5a6791) || pad.back) goBack();
}
void Game::menuGarage() {
  ui::page(3);
  backdrop(560, t("GARAGE", "ガレージ"), t("12 cars, 8 two-wheelers", "車12台・二輪8台"));
  float x = 50, y = 130, h = H / S;
  size_t n = map.j["vehicles"].size();
  float vis = h - 130 - 60, rowH = 44, f = (float)std::min((int)n, focused());
  float want = std::max(0.f, std::min(f * rowH - vis / 2, n * rowH - vis));
  scroll += (want - scroll) * std::min(1.f, dt * 10);
  dl()->PushClipRect({0, y * S}, {W, (y + vis) * S}, true);
  for (size_t i = 0; i < n; i++) {
    float yy = y + i * rowH - scroll;
    bool fo, sel = (int)i == set.vehicle, vis1 = yy > y - rowH && yy < y + vis;
    bool go1 = vis1 ? pressed(x, yy, 470, rowH - 4, &fo) : pressed(-9999, 0, 1, 1, &fo);
    const std::string &k = veh((int)i)["kind"].str();
    bool two = veh((int)i)["params"]["kind"].str().size() > 0 && veh((int)i)["params"]["kind"].str() != "car";
    gradient(x, yy, 470, rowH - 5, fo ? (two ? VIOLET : TEAL) : 0x1a2550, fo ? (two ? PINK : BLUE) : 0x1a2550, 10, fo ? 1 : .75f);
    icon(kindIcon((int)i), x + 34, yy + 19.5f, 25, fo ? IM_COL32_WHITE : rgb(two ? 0xc9a4ff : 0x7fd9ea));
    text(bold, 22, x + 58, yy + (ja ? 7 : 5), IM_COL32_WHITE, vname((int)i));
    std::string c = veh((int)i)[ja ? "categoryJa" : "category"].str();
    if (auto p = c.find(" ("); p != std::string::npos) c = c.substr(0, p);
    text(body, 14, x + 450, yy + 11, fo ? IM_COL32_WHITE : rgb(MUTED), c, 1);
    if (sel) dl()->AddCircleFilled({(x + 12) * S, (yy + 19) * S}, 4 * S, rgb(GOLD));
    (void)k;
    if (fo && !go1 && set.vehicle != (int)i && (moved || pad.down || pad.up)) pick = (int)i, dashAt = uiClock; // show it after a short pause
    if (go1) {
      pick = set.vehicle = (int)i, set.colour = 0;
      makeDrive(-1, true);
    }
  }
  dl()->PopClipRect();
  float w = W / S;
  const Json &v = veh(set.vehicle);
  float px = 640, pw = std::min(620.f, w - px - 40), py = h - 266;
  panel(px, py, pw, 232, 16, .8f);
  text(heavy, 32, px + 24, py + 10, IM_COL32_WHITE, vname(set.vehicle));
  text(body, 16, px + 24, py + 52, rgb(0xd9e2ff), v[ja ? "descriptionJa" : "description"].str(), 0, pw - 48);
  std::string sp;
  for (const char *k : {"engine", "power", "mass", "size"}) if (v["specs"].has(k)) sp += (sp.empty() ? "" : "  ·  ") + v["specs"][k].str();
  float tw = size(bold, 16, sp).x / S;
  text(bold, tw > pw - 48 ? 16 * (pw - 48) / tw : 16, px + 24, py + 106, rgb(GOLD), sp);
  if (colours(px + 16, py + 128, pw - 32, t("Colour", "色"), paints(set.vehicle), set.colour, Ic::Paint)) showVehicle(false);
  { // Paint shop
    auto &c = SPRAY[spray];
    bool f, mine1 = set.sprays >> spray & 1, can = set.money >= c.price, buy = pressed(px + 16, py + 180, pw - 32, 46, &f);
    row(px + 16, py + 180, pw - 32, t("Paint shop", "塗装ショップ"), f, Ic::Yen);
    if (f && pad.left) spray = (spray + SPRAYS - 1) % SPRAYS, moved = true;
    if (f && pad.right) spray = (spray + 1) % SPRAYS, moved = true;
    float rx = px + pw - 34;
    dl()->AddCircleFilled({(px + 214) * S, (py + 203) * S}, 13 * S, rgb(c.hex)), dl()->AddCircle({(px + 214) * S, (py + 203) * S}, 14 * S, rgb(WHITE, .7f), 0, 1.5f * S);
    text(bold, 18, px + 236, py + (ja ? 194 : 191), IM_COL32_WHITE, ui::t(c.name));
    text(bold, 17, rx, py + (ja ? 194 : 192), rgb(mine1 ? GREEN : can ? GOLD : MUTED), mine1 ? std::string(t("Yours", "購入済み")) : yen(c.price) + t(can ? "  ·  buy" : "  ·  you have ", can ? "・買う" : "・所持金 ") + (can ? "" : yen(set.money)), 1);
    if (buy && !mine1 && can) set.money -= c.price, set.sprays |= 1 << spray, set.colour = 99, sound.click(6), showVehicle(false), set.save();
    else if (buy) spray = (spray + 1) % SPRAYS;
  }
  if (pad.back) goBack();
}
void Game::menuLessons() {
  ui::page(4);
  float w = W / S, h = H / S;
  backdrop(640, t("LESSONS", "教習"), t("With your instructor beside you", "教官がとなりで教えます"));
  float x = 50, y = 130, vis = h - 130 - 60, rowH = 46;
  float want = 0, total = 0, at = 0;
  std::string st;
  const size_t many = (size_t)std::count_if(lessons.begin(), lessons.end(), [](auto &q) { return !q.exam; }); // the exams come last and have their own page
  for (size_t i = 0; i < many; i++) {
    if (lessons[i].stage != st) st = lessons[i].stage, total += 40;
    if ((int)i == focused()) at = total;
    total += rowH;
  }
  want = std::max(0.f, std::min(at - vis / 2, total - vis));
  scroll += (want - scroll) * std::min(1.f, dt * 10);
  dl()->PushClipRect({0, y * S}, {W, (y + vis) * S}, true);
  st.clear();
  float yy = y - scroll;
  int start = -1;
  for (size_t i = 0; i < many; i++) {
    auto &l = lessons[i];
    uint32_t a = l.test() ? RED : l.challenge() ? VIOLET : l.stage == "第1段階" ? TEAL : BLUE, b = l.test() ? PINK : l.challenge() ? 0xd355ff : l.stage == "第1段階" ? BLUE : 0x59c2ff;
    if (l.stage != st) {
      st = l.stage;
      std::string n = st == "第1段階" ? t("STAGE 1", "第1段階") : st == "第2段階" ? t("STAGE 2", "第2段階") : l.test() ? t("TEST", "検定") : t("CHALLENGES", "チャレンジ");
      text(heavy, 22, x, yy + 6, rgb(a), n);
      yy += 40;
    }
    bool fo, vis1 = yy > y - rowH && yy < y + vis;
    if (vis1 ? pressed(x, yy, 550, rowH - 5, &fo) : pressed(-9999, 0, 1, 1, &fo)) start = (int)i;
    gradient(x, yy, 550, rowH - 6, fo ? a : 0x1a2550, fo ? b : 0x1a2550, 10, fo ? 1 : .75f);
    icon(l.test() ? Ic::Trophy : l.challenge() ? Ic::Flag : l.id == "rail" || l.id == "emergency" ? Ic::Warn : l.id == "road-night" ? Ic::Light : l.id == "road-rain" ? Ic::Rain : l.id == "intersections" ? Ic::Traffic : l.id == "speed" ? Ic::Gauge : l.id == "parallel" || l.id == "garage" ? Ic::Mirror : l.id.rfind("road", 0) == 0 || l.id == "loop" ? Ic::Route : Ic::Wheel, x + 32, yy + 20, 23, fo ? IM_COL32_WHITE : rgb(a));
    text(bold, 21, x + 56, yy + (ja ? 9 : 6), IM_COL32_WHITE, ui::t(l.title));
    int sc = best(l.id);
    if (sc >= 0) text(bold, 19, x + 530, yy + (ja ? 10 : 8), rgb(GREEN), "✓", 1);
    yy += rowH;
  }
  dl()->PopClipRect();
  int fi = std::min((int)many - 1, focused());
  auto &l = lessons[(size_t)fi];
  float px = 720, pw = std::min(520.f, w - px - 40);
  if (pw > 200) {
    std::string s = ui::t(l.summary), in = ui::t(l.intro);
    float hh = 330;
    panel(px, h - hh - 40, pw, hh, 18, .84f);
    float q = h - hh - 26;
    q += text(heavy, 30, px + 26, q, IM_COL32_WHITE, ui::t(l.title), 0, pw - 52) + 8;
    q += text(body, 17, px + 26, q, rgb(0xd9e2ff), s, 0, pw - 52) + 12;
    text(bold, 17, px + 26, q, rgb(GOLD), l.tour ? std::string(t("Another way each time, with a target time", "道順は毎回変わります。目標タイムつき")) : l.challenge() ? t("Target time: ", "目標タイム：") + I(l.par) + " s" : l.test() ? std::string(t("A test: no serious mistakes, and few small ones", "検定：大きなミスをせず、小さなミスも少なく")) : t("Pass by driving without repeated mistakes", "同じ違反を繰り返さなければ合格"));
    text(body, 15, px + 26, q + 26, rgb(MUTED), t("Steps: ", "課題数：") + I(l.tour ? l.via.size() : l.steps.size()) + (l.quiz ? std::string(t("   Questions afterwards: ", "   終了後の学科問題：")) + I(l.quiz) : ""));
    { float kw = keycap(px + 26, h - 82, "Enter", 15); text(bold, 20, px + 36 + kw, h - 84, rgb(TEAL), t("Start the lesson", "教習を始める")); }
  }
  if (start >= 0) return startDrive(start);
  if (pad.back) goBack();
}
void Game::menuOptions() {
  ui::page(50 + optionsTab);
  backdrop(900, t("OPTIONS", "設定"), t("Everything is kept for next time", "設定は次回も使われます"));
  float x = 50, y = 200, w = 820, s = 54;
  static const int ORDER[7] = {0, 1, 6, 2, 3, 5, 4}; // as they stand in the row
  int shown = (int)(std::find(ORDER, ORDER + 7, optionsTab) - ORDER);
  shown = tabs(x, 138, {{Ic::Screen, t("Picture", "画面")}, {Ic::Volume, t("Sound", "音")}, {Ic::Belt, t("Driving", "運転")}, {Ic::Teacher, t("Instructor", "教官・ミラー")}, {Ic::Wheel, t("Steering wheel", "ハンドル")}, {Ic::Cloud, t("Weather", "天気")}, {Ic::Gauge, t("Research data", "研究データ")}}, shown, 830);
  const int tab = optionsTab = ORDER[shown];
  auto on = L({"Off", "On"}, {"オフ", "オン"});
  if (tab == 0) {
    if (choice(x, y, w, t("Language", "言語"), {"English", "日本語"}, set.ja, Ic::Globe)) ui::ja = set.ja;
    if (choice(x, y += s, w, t("Picture quality", "画質"), L({"Fast", "Good", "Best"}, {"軽い", "標準", "最高"}), set.quality, Ic::Screen)) G.setQuality(set.quality);
    if (choice(x, y += s, w, t("Full screen", "全画面"), L({"Window", "Full screen"}, {"ウインドウ", "全画面"}), set.fullscreen, Ic::Expand) && onFullscreen) onFullscreen(set.fullscreen);
    choice(x, y += s, w, t("Starting camera", "最初のカメラ"), L({"Chase", "Driver’s eye", "Passenger", "Back seat", "Bonnet", "Bumper", "Kerb side", "Far chase", "Drone", "Cinematic", "Overhead"}, {"追跡", "運転席", "助手席", "後部座席", "ボンネット", "バンパー", "歩道側", "遠い追跡", "ドローン", "シネマ", "真上"}), set.camera, Ic::Camera);
    choice(x, y += s, w, t("Small map while driving", "運転中の小さな地図"), on, set.map, Ic::Map);
    slider(x, y += s, w, t("Width of the driver’s view", "運転席の視野の広さ"), set.wide, 0, 1, I(set.wide * 100) + "%", Ic::Mirror);
    choice(x, y += s, w, t("Show pictures per second", "FPS を表示"), on, set.fps, Ic::Gauge);
  } else if (tab == 1) {
    slider(x, y, w, t("Volume", "音量"), set.volume, 0, 1, I(set.volume * 100) + "%", Ic::Volume);
    slider(x, y += s, w, t("Instructor’s voice", "教官の声"), set.voice, 0, 1, I(set.voice * 100) + "%", Ic::Teacher);
    slider(x, y += s, w, t("Menu music", "メニューの音楽"), set.music, 0, 1, I(set.music * 100) + "%", Ic::Volume);
    choice(x, y += s, w, t("Engine sounds", "エンジン音"), on, set.engine, Ic::Engine);
    choice(x, y += s, w, t("Signals, rain and people", "信号・雨・人の音"), on, set.effects, Ic::Rain);
  } else if (tab == 3) {
    std::vector<std::string> names = {ja ? "自動で認識" : "Recognise it"};
    for (size_t i = 1; i < sim::wheelModels().size(); i++) names.push_back(sim::wheelModels()[i].name);
    names.push_back(t("Another wheel", "その他のハンドル"));
    const sim::RawPad *w1 = rig();
    panel(x, y, w, 62, 12, .8f, w1 ? 0x0d4a3c : 0x2a3057);
    icon(w1 ? Ic::Check : Ic::Wheel, x + 34, y + 31, 28, w1 ? rgb(GREEN) : rgb(MUTED));
    text(bold, 20, x + 62, y + 7, IM_COL32_WHITE, w1 ? w1->name : std::string(t("No steering wheel found", "ハンドルが見つかりません")));
    text(body, 15.5f, x + 62, y + 34, rgb(MUTED), !w1 ? t("Plug it in by USB and switch it on. Fanatec: choose PC mode on the base.", "USB で接続して電源を入れてください。Fanatec はベースを PC モードに。") : wheel.ready ? t("Connected and ready to drive", "接続済み・運転できます") : t("Connected. Set up the pedals below before you drive.", "接続済み。運転の前に下でペダルを登録してください。"));
    y += 18;
    int use = wheel.on;
    if (choice(x, y += s, w, t("Use the steering wheel", "ハンドルを使う"), on, use, Ic::Wheel)) wheel.on = use, saveWheel();
    int n = (int)sim::wheelModels().size(), at = wheel.model < 0 ? 0 : wheel.model == 0 ? n : wheel.model;
    if (choice(x, y += s, w, t("Model", "機種"), names, at, Ic::Gear)) {
      wheel.model = at == 0 ? -1 : at == n ? 0 : at;
      int m = wheel.model >= 0 ? wheel.model : w1 ? sim::modelOf(*w1) : -1;
      if (m >= 0) wheel.use(m);
      saveWheel();
    }
    if (float v = 1.1f - wheel.range; slider(x, y += s, w, t("How quickly it steers", "ハンドルの効き"), v, .1f, .9f, I(100 / std::max(.05f, 1.1f - v)) + "%", Ic::Route) || v != 1.1f - wheel.range) wheel.range = 1.1f - v;
    slider(x, y += s, w, t("Pull to the middle (Logitech)", "中央に戻る力（Logitech）"), wheel.force, 0, 1, I(wheel.force * 100) + "%", Ic::Shift);
    y += s + 6;
    if (button(x + 8, y, w - 16, 58, t("SET UP PEDALS AND BUTTONS", "ペダルとボタンを登録"), TEAL, Ic::Wheel)) return go(Screen::Wheel);
    y += 14;
  } else if (tab == 5) {
    y -= s, skyRows(x, y, w, s);
    y += text(body, 16.5f, x + 6, y + s + 10, rgb(0xd5def8), t("The weather and the hour stay as you choose them here. Would you like surprises? Then let them change by themselves with “While you play”. You can also press T for the hour and Y for the weather while you drive. Lessons always have their own weather.", "天気と時刻は、ここで選んだまま変わりません。変化を楽しみたいときは「プレイ中の変化」で自動にできます。運転中に T（時刻）と Y（天気）でも変えられます。教習では、課題ごとの天気になります。"), 0, w - 12) + 16;
  } else if (tab == 4) {
    if (choice(x, y, w, t("Collect data", "データを記録"), on, set.research, Ic::Gauge) && !set.research) rec.reset();
    if (set.research) {
      choice(x, y += s, w, t("Lines per second in the CSV", "CSV の1秒あたりの行数"), {"1", "5", "10", "20", "60"}, set.rate, Ic::Clock);
      choice(x, y += s, w, t("Traffic and events", "交通と出来事"), {t("Different each time", "毎回ちがう"), t("Same for everybody", "全員同じ")}, set.same, Ic::Route);
      y += s + 8;
      if (button(x + 8, y, w - 16, 54, t("Open the data folder", "データのフォルダーを開く"), TEAL, Ic::Map)) {
        std::error_code ec;
        std::filesystem::create_directories(dataDir(), ec), openFolder(dataDir());
      }
    }
    y += s + 14;
    y += text(body, 17, x + 6, y, rgb(0xd5def8), !set.research ? t("For research and teaching. When this is on, every drive and walk is recorded: speed, lane position, distance to others, signals, accidents and about 100 more columns. At the end the game asks for a name and saves a CSV for analysis, a PDF report, or both. While it is off, nothing is recorded or asked.", "研究や教育のための機能です。オンにすると、運転と歩行のすべてを記録します（速度、車線内の位置、ほかの車との距離、信号、事故など約110項目）。終わったときに名前を聞き、分析用の CSV、PDF レポート、または両方を保存します。オフの間は、記録も質問もしません。")
        : t("Recording starts with your next drive. When it ends, type a name and choose CSV, PDF or both. The files stay on this computer; nothing is sent anywhere. Tell the people who drive that they are being recorded.\n\nThe folder also holds columns.txt: it explains every column, and a # in front of a name leaves that column out.", "次の運転から記録します。終わったら名前を入力し、CSV・PDF・両方から選びます。ファイルはこのパソコンの中だけに保存され、どこにも送信されません。運転する人には、記録することを伝えてください。\n\nフォルダーの columns.txt に全項目の説明があります。項目名の前に # を付けると、その項目を記録しません。"), 0, w - 12);
    y += 10 - s;
  } else if (tab == 6) {
    choice(x, y, w, t("Belt or helmet, key and engine before you drive", "発進前の手順（ベルト・キーなど）"), on, set.prepare, Ic::Belt);
    slider(x, y += s, w, t("Height of your eyes", "目の高さ"), set.seat, -.1f, .15f, (set.seat > .004f ? "+" : "") + I(set.seat * 100) + " cm", Ic::Person);
    choice(x, y += s, w, t("Clutch, with a manual gearbox", "クラッチ操作（マニュアル車）"), L({"Automatic", "I do it (it can stall)"}, {"自動", "自分で（エンストあり）"}), set.clutch, Ic::Shift);
    choice(x, y += s, w, t("Vibration of the controller", "コントローラーの振動"), on, set.vibrate, Ic::Keys);
    choice(x, y += s, w, t("Head tracking (OpenTrack)", "ヘッドトラッキング（OpenTrack）"), L({"Off", "On", "On, the other way round"}, {"オフ", "オン", "オン（左右逆）"}), set.headTrack, Ic::Camera);
    choice(x, y += s, w, t("Send data to dashboards and motion seats", "外部メーター・モーション機器へ出力"), on, set.telemetry, Ic::Gauge);
    std::string more = set.headTrack ? links.tracking(uiClock) ? t("Head tracker: connected.", "ヘッドトラッカー：接続中。") : t("Head tracker: nothing received yet. In OpenTrack choose the output “UDP over network”, address 127.0.0.1, port 4242.", "ヘッドトラッカー：まだ受信していません。OpenTrack の出力を「UDP over network」、アドレス 127.0.0.1、ポート 4242 にしてください。") : "";
    if (set.telemetry) more += std::string(more.empty() ? "" : "\n") + t("Data goes to programs on this computer only: OutGauge on port 4444, OutSim on port 4123.", "データはこのコンピューター内だけに送られます：OutGauge はポート 4444、OutSim はポート 4123。");
    if (set.clutch) more += std::string(more.empty() ? "" : "\n") + t("Clutch: the pedal of your wheel, or hold Shift. Gears: . up and , down.", "クラッチ：ハンドルのペダル、または Shift を押したまま。ギア：「.」で上げ「,」で下げ。");
    if (!more.empty()) y += text(body, 16.5f, x + 6, y + s + 8, rgb(0xd5def8), more, 0, w - 12) + 6;
  } else {
    tellRow(x, y, w, t("Warnings in free driving", "警告（自由走行）"), false);
    tellRow(x, y += s, w, t("Warnings in lessons", "警告（教習）"), true);
    slider(x, y += s, w, t("Side mirrors: in / out", "ミラーの向き（内・外）"), set.mirrorYaw, -.2f, .2f, I(set.mirrorYaw * 57.3) + "°", Ic::Mirror);
    slider(x, y += s, w, t("Side mirrors: down / up", "ミラーの向き（下・上）"), set.mirrorPitch, -.15f, .15f, I(set.mirrorPitch * 57.3) + "°", Ic::Mirror);
    choice(x, y += s, w, t("Back camera", "バックカメラ"), L({"Only with the P key", "Always in reverse"}, {"P キーのときだけ", "後退時はいつも"}), set.backAuto, Ic::Camera);
    choice(x, y += s, w, t("Show the main keys while driving", "運転中に主なキーを表示"), on, set.keys, Ic::Keys);
    text(body, 16, x + 6, y + s + 6, rgb(MUTED), t("Sound: the instructor’s voice, and the beeps when you break a rule or drive too fast. Notices: the same on the screen, with the money you win or lose. Cars, trains, horns and people are under Sound. What to do next in a lesson is always written, and rules count either way.", "音声：教官の声と、違反や速度超過の警告音。お知らせ：画面の表示（増減したお金）。車・列車・クラクション・人の声は「音」で設定します。教習の課題はいつも表示され、どの設定でも違反は記録されます。"), 0, w - 12);
    y += s * 1.8f;
  }
  y += s + 22;
  if (button(x + 8, y, 250, 54, t("Done", "完了"), VIOLET, Ic::Check) || pad.back) goBack();
  if (button(x + 276, y, 250, 54, t("Credits", "クレジット"), 0x5a6791, Ic::Heart)) go(Screen::Credits);
  if (button(x + 544, y, 268, 54, t("Check for updates", "更新を確認"), 0x5a6791, Ic::Restart)) openUpdate();
}
void Game::menuControls() {
  bool over = screen == Screen::Drive;
  float w = W / S, h = H / S;
  if (over) panel(20, 20, w - 40, h - 40, 20, .94f), text(heavy, 34, 56, 36, IM_COL32_WHITE, t("CONTROLS", "操作方法"));
  else ui::page(60 + keysTab), backdrop(w, t("CONTROLS", "操作方法"), t("Keyboard, controller or steering wheel", "キーボード・コントローラー・ハンドル"));
  int tab = over ? (wheelUsed ? 2 : padUsed ? 1 : 0) : (keysTab = tabs(56, 132, {{Ic::Keys, t("Keyboard", "キーボード")}, {Ic::Shift, t("Controller", "コントローラー")}, {Ic::Wheel, t("Steering wheel", "ハンドル")}}, keysTab));
  struct Row { std::vector<const char *> k; Say s; };
  struct Block { Ic i; uint32_t a, b; Say s; std::vector<Row> r; };
  static const std::vector<Block> KEYS = {
      {Ic::Wheel, RED, PINK, {"運転", "DRIVE"}, {{{"W", "↑"}, {"加速", "Accelerate"}}, {{"S", "↓"}, {"ブレーキ", "Brake"}}, {{"S", "↓"}, {"止まってから押し続けると後退", "Hold after stopping: reverse"}}, {{"A", "D", "←", "→"}, {"ハンドル", "Steer"}}, {{"Space"}, {"駐車ブレーキ", "Parking brake"}}, {{",", "."}, {"ギアを下げる・上げる", "Gear down · up"}}, {{"Backspace"}, {"後退の切り替え", "Reverse on / off"}}}},
      {Ic::Light, GOLD, 0xff7a2a, {"合図・ライト", "SIGNALS AND LIGHTS"}, {{{"Q"}, {"左の合図", "Signal left"}}, {{"E"}, {"右の合図", "Signal right"}}, {{"L"}, {"ライト", "Headlights"}}, {{"K"}, {"ハイビーム", "High beam"}}, {{"U"}, {"ホーン・ベル", "Horn or bell"}}}},
      {Ic::Camera, TEAL, BLUE, {"見る・カメラ", "LOOK AND CAMERAS"}, {{{"C"}, {"カメラを変える（11種類）", "Change the camera (11 views)"}}, {{"P"}, {"駐車用バックカメラ オン・オフ", "Parking camera on / off"}}, {{"Z"}, {"左を見る", "Look left"}}, {{"X"}, {"右を見る", "Look right"}}, {{"G"}, {"後ろを見る", "Look behind"}}, {{"Mouse"}, {"ドラッグで見回す", "Drag to look around"}}}},
      {Ic::Person, VIOLET, 0xd355ff, {"車・ゲーム", "CAR AND GAME"}, {{{"F"}, {"降りる・乗る（0 km/h）・シートベルト", "Get out / in (at 0 km/h) · seatbelt"}}, {{"I"}, {"キー：エンジンをかける・切る", "Key: engine on / off"}}, {{"Shift"}, {"ギアを D に・クラッチ（押したまま）", "Select D · hold: clutch"}}, {{"R"}, {"車を道路に戻す", "Back on the road"}}, {{"T", "Y"}, {"時刻・天気を変える", "Change the time · weather"}}, {{"M", "N"}, {"大きな地図・消音", "Big map · mute"}}, {{"J"}, {"仕事を受ける・やめる", "Take or cancel a job"}}, {{"U"}, {"歩行中：あいさつ", "On foot: say hello"}}, {{"E"}, {"歩行中：給油・買い物・押ボタン", "On foot: pump, shop, phone, button"}}, {{"F12"}, {"写真をとる", "Take a picture"}}, {{"Esc"}, {"メニュー", "Menu"}}}}};
  static const std::vector<Block> PAD = {
      {Ic::Wheel, RED, PINK, {"運転", "DRIVE"}, {{{"RT"}, {"加速", "Accelerate"}}, {{"LT"}, {"ブレーキ", "Brake"}}, {{"L stick"}, {"ハンドル", "Steer"}}, {{"A"}, {"駐車ブレーキ", "Parking brake"}}, {{"B"}, {"後退の切り替え", "Reverse on / off"}}}},
      {Ic::Light, GOLD, 0xff7a2a, {"合図・ライト", "SIGNALS AND LIGHTS"}, {{{"LB"}, {"左の合図", "Signal left"}}, {{"RB"}, {"右の合図", "Signal right"}}, {{"↑", "↓"}, {"ライト", "Headlights"}}}},
      {Ic::Camera, TEAL, BLUE, {"見る・カメラ", "LOOK AND CAMERAS"}, {{{"X"}, {"カメラを変える", "Change the camera"}}, {{"R stick"}, {"押すとバックカメラ", "Press: back camera"}}, {{"←"}, {"左を見る", "Look left"}}, {{"→"}, {"右を見る", "Look right"}}}},
      {Ic::Person, VIOLET, 0xd355ff, {"車・ゲーム", "CAR AND GAME"}, {{{"Y"}, {"降りる・乗る", "Get out / in"}}, {{"Menu"}, {"メニュー", "Menu"}}}}};
  float bw = std::min(620.f, (w - 134) / 2), gap = 22, x0 = 56, y0 = over ? 92 : 190, rh = 33;
  auto block = [&](const Block &b, float x, float y, float hh) {
    panel(x, y, bw, hh, 14, .72f, 0x141d45);
    badge(b.i, x + 32, y + 27, 17, b.a, b.b);
    text(heavy, 21, x + 58, y + (ja ? 14 : 12), IM_COL32_WHITE, ui::t(b.s));
    float yy = y + 52;
    for (auto &r : b.r) {
      float kx = x + 18;
      for (auto *k : r.k) kx += keycap(kx, yy, k, 15.5f) + 6;
      text(body, 17.5f, x + 172, yy + (ja ? 3 : 1), rgb(0xe2e9ff), ui::t(r.s));
      yy += rh;
    }
  };
  if (tab < 2) {
    auto &K = tab ? PAD : KEYS;
    float h0 = 62 + rh * std::max(K[0].r.size(), K[1].r.size()), h1 = 62 + rh * std::max(K[2].r.size(), K[3].r.size());
    float z = std::min(1.f, (h - y0 - (over ? 34 : 128)) / (h0 + h1 + gap));
    rh *= z;
    h0 = 62 + rh * std::max(K[0].r.size(), K[1].r.size()), h1 = 62 + rh * std::max(K[2].r.size(), K[3].r.size());
    block(K[0], x0, y0, h0), block(K[1], x0 + bw + gap, y0, h0), block(K[2], x0, y0 + h0 + gap, h1), block(K[3], x0 + bw + gap, y0 + h0 + gap, h1);
  } else {
    const sim::RawPad *p = rig();
    panel(x0, y0, bw * 2 + gap, 13 * rh + 66, 14, .72f, 0x141d45);
    text(bold, 20, x0 + 22, y0 + 14, rgb(p ? GREEN : MUTED), p ? p->name : std::string(t("No steering wheel connected: these are the buttons it would use", "ハンドル未接続：接続したときのボタン")));
    for (int i = 0; i < sim::ACTS; i++) {
      float x = x0 + 22 + (i / 13) * (bw + gap), y = y0 + 52 + (i % 13) * rh;
      keycap(x, y, wheelButton(wheel.bind[i]), 15.5f, wheel.bind[i] >= 0 ? 1 : .35f);
      text(body, 17.5f, x + 150, y + (ja ? 3 : 1), rgb(0xe2e9ff), sim::actName((sim::Act)i, ja));
    }
  }
  if (over) return;
  if (button(68, h - 106, 220, 50, t("Back", "戻る"), BLUE) || pad.back) goBack();
  if (tab == 2 && button(310, h - 106, 330, 50, t("Set up the wheel", "ハンドルを登録"), TEAL, Ic::Wheel)) optionsTab = 3, go(Screen::Wheel);
}
void Game::menuWheel() {
  ui::page(13);
  float w = W / S, h = H / S, x = 56, y = 140, lw = 430;
  backdrop(w, t("STEERING WHEEL", "ハンドルの登録"), t("Pedals on the left, buttons on the right", "左でペダル、右でボタンを登録します"));
  const sim::RawPad *p = rig();
  panel(x, y, lw, 58, 12, .8f, p ? 0x0d4a3c : 0x2a3057);
  text(bold, 19, x + 20, y + 6, IM_COL32_WHITE, p ? p->name : std::string(t("No steering wheel found", "ハンドルが見つかりません")));
  text(body, 15, x + 20, y + 32, rgb(MUTED), p ? (wheel.ready ? t("Turn it and press the pedals to try it", "回したり踏んだりして試せます") : t("Set up the pedals first", "まずペダルを登録してください")) : t("Plug it in by USB and switch it on", "USB で接続して電源を入れてください"));
  y += 78;
  // Live: wheel and pedals
  float cx = x + 92, cy = y + 88, a = -wheelNow.steer * 7.85f;
  auto *l = dl();
  l->AddCircle({cx * S, cy * S}, 74 * S, rgb(0x33427e), 64, 15 * S), l->AddCircle({cx * S, cy * S}, 74 * S, rgb(0x0b1230), 64, 9 * S);
  for (float k : {0.f, 1.5708f, 3.1416f}) l->AddLine({(cx + std::cos(a + k) * 16) * S, (cy + std::sin(a + k) * 16) * S}, {(cx + std::cos(a + k) * 70) * S, (cy + std::sin(a + k) * 70) * S}, rgb(0x33427e), 13 * S);
  l->AddCircleFilled({(cx + std::sin(a) * 74) * S, (cy - std::cos(a) * 74) * S}, 7 * S, rgb(RED));
  l->AddCircleFilled({cx * S, cy * S}, 22 * S, rgb(0x33427e), 40), text(heavy, 20, cx, cy - 13, IM_COL32_WHITE, "道", .5f);
  auto bar = [&](float bx, const char *n, float v, uint32_t c) {
    l->AddRectFilled({bx * S, y * S}, {(bx + 54) * S, (y + 146) * S}, rgb(WHITE, .10f), 10 * S);
    if (v > .01f) l->AddRectFilled({bx * S, (y + 146 - 146 * v) * S}, {(bx + 54) * S, (y + 146) * S}, rgb(c), 10 * S);
    text(bold, 17, bx + 27, y + 62, IM_COL32_WHITE, I(v * 100) + "%", .5f), text(body, 15.5f, bx + 27, y + 152, rgb(MUTED), n, .5f);
  };
  bar(x + 200, t("Clutch", "クラッチ"), wheelNow.clutch, BLUE), bar(x + 284, t("Brake", "ブレーキ"), wheelNow.brake, RED), bar(x + 368, t("Gas", "アクセル"), wheelNow.gas, GREEN);
  y += 196;
  if (learning) {
    static const Say T[4] = {{"ハンドルを左いっぱいに回して、そのまま止めてください", "Turn the wheel all the way to the left and hold it there"}, {"ハンドルをまっすぐに戻してください", "Bring the wheel back to the middle"}, {"アクセルをいっぱいに踏んで、離してください", "Press the accelerator all the way down, then let go"}, {"ブレーキをいっぱいに踏んで、離してください", "Press the brake all the way down, then let go"}};
    int st = std::min(3, (int)learn.step);
    panel(x, y, lw, 132, 14, .92f, 0x3a2a06);
    text(bold, 17, x + 20, y + 12, rgb(GOLD), t("Step ", "手順 ") + I(st + 1) + " / 4");
    text(bold, 22, x + 20, y + 40, IM_COL32_WHITE, ui::t(T[st]), 0, lw - 40);
    if (button(x, y + 146, lw, 48, t("Cancel", "中止"), 0x5a6791) || pad.back) learning = false, pad.back = false;
  } else {
    if (button(x, y, lw, 60, t("SET UP STEERING AND PEDALS", "ハンドルとペダルを登録"), wheel.ready ? VIOLET : RED, Ic::Wheel) && p) learn.begin(p->key), learning = true, assign = -1;
    if (button(x, y + 72, lw, 48, t("Use the usual buttons for this model", "この機種の標準ボタンに戻す"), 0x5a6791)) {
      auto keep = wheel;
      int m = wheel.model >= 0 ? wheel.model : p ? std::max(0, sim::modelOf(*p)) : 1;
      wheel.use(m), wheel.steer = keep.steer, wheel.invert = keep.invert, wheel.range = keep.range, wheel.gas = keep.gas, wheel.brake = keep.brake, wheel.pedals = keep.pedals, wheel.ready = keep.ready, saveWheel();
    }
    if (button(x, y + 132, lw, 48, clutchLearn.on ? t("Press the clutch all the way down…", "クラッチをいっぱいに踏んでください…") : t("Set up the clutch pedal", "クラッチペダルを登録"), clutchLearn.on ? GOLD : 0x5a6791, Ic::Shift) && p) clutchLearn.on ? void(clutchLearn.on = false) : clutchLearn.begin();
  }
  // Buttons
  float bx = x + lw + 36, bw = std::min(390.f, (w - bx - 60) / 2), by = 140, rh = std::min(44.f, (h - by - 150) / 13);
  for (int i = 0; i < sim::ACTS; i++) {
    float rx = bx + (i / 13) * (bw + 14), ry = by + (i % 13) * rh;
    bool f, wait = assign == i, held = wheelNow.held[i];
    if (pressed(rx, ry, bw, rh - 5, &f) && !learning) assign = wait ? -1 : i;
    if (wait && keys[(int)Key::Reverse]) wheel.assign((sim::Act)i, -1), assign = -1, saveWheel(), wait = false;
    l->AddRectFilled({rx * S, ry * S}, {(rx + bw) * S, (ry + rh - 5) * S}, wait ? rgb(0x8a5a00, .95f) : held ? rgb(0x0f7a58, .95f) : f ? rgb(0x2c3c7c, .95f) : rgb(0x141d42, .78f), 9 * S);
    if (f) l->AddRectFilled({rx * S, ry * S}, {(rx + 5) * S, (ry + rh - 5) * S}, rgb(GOLD), 3 * S);
    text(bold, 17, rx + 18, ry + (rh - 5) / 2 - (ja ? 9 : 11), IM_COL32_WHITE, sim::actName((sim::Act)i, ja));
    text(bold, 16, rx + bw - 14, ry + (rh - 5) / 2 - (ja ? 9 : 10), wait ? rgb(GOLD) : wheel.bind[i] >= 0 ? rgb(0x9fe8dc) : rgb(MUTED, .7f), wait ? t("Press a button…", "ボタンを押す…") : wheelButton(wheel.bind[i]), 1);
  }
  text(body, 15.5f, bx, by + 13 * rh + 8, rgb(MUTED), assign >= 0 ? t("Press the button on your wheel now. Backspace: no button. Enter again: leave it as it is.", "ハンドルのボタンを押してください。Backspace：割り当てなし、もう一度 Enter：そのまま。") : t("Choose a line, then press the button on your wheel. In an automatic, paddles set to both do the signals; in a manual they change gear.", "行を選んでからハンドルのボタンを押します。同じパドルに合図とギアを割り当てると、AT では合図、MT では変速になります。"), 0, bw * 2 + 14);
  if (button(68, h - 106, 220, 50, t("Done", "完了"), VIOLET, Ic::Check) || (pad.back && assign < 0)) goBack();
  else if (pad.back) assign = -1;
}
void Game::openUpdate() {
  if (updater.state != Updater::Ready && updater.state != Updater::ByHand) updater.start();
  go(Screen::Update);
}
void Game::menuUpdate() {
  ui::page(19);
  backdrop(W / S, t("UPDATES", "更新"), t("Your version: ", "お使いのバージョン：") + (updater.mine ? updater.mineName : std::string(t("built from the source code", "ソースコードから作成"))));
  const auto st = updater.state.load();
  const float w = W / S, bw = std::min(820.f, w - 100), x = (w - bw) / 2, y = 170;
  const bool news = st == Updater::Loading || st == Updater::Preparing || st == Updater::Ready || st == Updater::ByHand;
  panel(x, y, bw, news ? 376 : 270, 20, .84f);
  const float spin = std::fmod((float)uiClock, 1.2f) / 1.2f;
  auto head = [&](Ic i, uint32_t a, uint32_t b, const std::string &big, const std::string &small) {
    badge(i, x + 66, y + 66, 34, a, b);
    text(heavy, 34, x + 120, y + (ja ? 26 : 22), IM_COL32_WHITE, big);
    text(body, 18, x + 121, y + 70, rgb(0xd9e2ff), small, 0, bw - 160);
  };
  auto bar = [&](float part) { // below zero: nobody knows how long
    const float bx = x + 40, by = y + 146, full = bw - 80;
    dl()->AddRectFilled({bx * S, by * S}, {(bx + full) * S, (by + 18) * S}, rgb(WHITE, .14f), 9 * S);
    if (part < 0) gradient(bx + full * .75f * (.5f - .5f * std::cos(spin * 6.283f)), by, full * .25f, 18, TEAL, BLUE, 9);
    else if (part > .01f) gradient(bx, by, std::max(18.f, full * std::min(1.f, part)), 18, TEAL, BLUE, 9);
  };
  auto mb = [](int64_t v) { return I((double)v / 1e6); };
  const float by = y + (news ? 376 : 270) - 76;
  auto website = [&](float bx) { if (button(bx, by, 260, 52, t("Open the website", "サイトを開く"), 0x5a6791, Ic::Globe)) openLink(ja ? "https://michi-driving-sim.vercel.app/ja/downloads" : "https://michi-driving-sim.vercel.app/downloads"); };
  if (st == Updater::Idle) {
    head(Ic::Restart, BLUE, TEAL, t("Look for a new version", "新しいバージョンを探す"), t("The game asks the website and downloads the new version if there is one.", "サイトに確認し、新しいバージョンがあればダウンロードします。"));
    if (button(x + 40, by, 260, 52, t("Check now", "今すぐ確認"), TEAL, Ic::Restart)) updater.start();
  } else if (st == Updater::Checking) {
    head(Ic::Globe, BLUE, TEAL, t("Looking for a new version…", "新しいバージョンを確認中…"), t("Asking the website.", "サイトに問い合わせています。")), bar(-1);
  } else if (st == Updater::Newest) {
    head(Ic::Check, GREEN, TEAL, t("MICHI is up to date", "MICHI は最新です"), t("You have the newest version. There is nothing to update.", "お使いのゲームは最新バージョンです。更新の必要はありません。"));
    if (button(x + 40, by, 260, 52, t("Check again", "もう一度確認"), BLUE, Ic::Restart)) updater.start();
  } else if (st == Updater::Failed) {
    head(Ic::Warn, RED, GOLD, t("The update did not work", "更新できませんでした"), ui::t(updater.error));
    if (button(x + 40, by, 260, 52, t("Try again", "もう一度"), TEAL, Ic::Restart)) updater.start();
    website(x + 320);
  } else {
    const bool load = st == Updater::Loading, ready = st == Updater::Ready || st == Updater::ByHand;
    head(ready ? Ic::Check : Ic::Globe, ready ? GREEN : TEAL, BLUE, load ? t("Downloading the new version", "新しいバージョンをダウンロード中") : ready ? t("The update is ready", "更新の準備ができました") : t("Getting the update ready…", "更新を準備中…"),
         t("New version: ", "新しいバージョン：") + updater.name);
    bar(st == Updater::Preparing ? -1 : ready ? 1.f : (float)updater.got / (float)std::max<int64_t>(1, updater.size));
    if (load) text(bold, 17, x + bw - 40, y + 172, IM_COL32_WHITE, mb(updater.got) + " / " + mb(updater.size) + " MB", 1);
    text(bold, 16, x + 40, y + 176, rgb(GOLD), t("What is new", "新しくなったこと"));
    text(body, 16.5f, x + 40, y + 202, rgb(0xe2e9ff), ui::t(updater.news), 0, bw - 80);
    if (load && button(x + 40, by, 220, 52, t("Cancel", "中止"), 0x5a6791)) updater.cancel();
    if (ready) {
      const bool hand = st == Updater::ByHand; // the game cannot be replaced where it is
      if (button(x + 40, by, 330, 52, hand ? t("Open the new game", "新しいゲームを開く") : t("Restart and update", "再起動して更新"), GREEN, Ic::Restart) && updater.install(ja)) set.save(), quit = true;
      text(body, 15.5f, x + 390, by + (hand ? 0 : 6), rgb(MUTED), hand ? t("A window opens. Drag MICHI onto the Applications folder there.", "ウィンドウが開きます。MICHI を「アプリケーション」に重ねてください。") : t("The game closes, updates and opens again. Your money, lessons and settings stay.", "ゲームが閉じ、更新後にまた開きます。お金・教習・設定はそのままです。"), 0, bw - 430);
    }
  }
  if (button(68, H / S - 100, 220, 50, t("Back", "戻る"), BLUE) || pad.back) goBack();
}
void Game::menuCredits() {
  ui::page(7);
  backdrop(W / S, t("CREDITS", "クレジット"), t("Thank you to everyone who shares their work", "作品を公開してくださった皆さんに感謝します"));
  static const std::string file = readFile(G.assets + "/credits.txt");
  scroll = std::max(0.f, scroll - ImGui::GetIO().MouseWheel * 30 + (pad.down ? 60 : 0) - (pad.up ? 60 : 0));
  dl()->PushClipRect({0, 130 * S}, {W, H - 120 * S}, true);
  text(body, 16, 70, 140 - scroll, rgb(0xe2e9ff), file, 0, std::min(1100.f, W / S - 140));
  dl()->PopClipRect();
  if (button(68, H / S - 100, 220, 50, t("Back", "戻る"), BLUE) || pad.back) goBack();
}
void Game::menuPause() {
  ui::page(8, true);
  dl()->AddRectFilled({0, 0}, {W, H}, rgb(0x070c26, .45f));
  backdrop(480, t("PAUSED", "一時停止"), d->set.lesson ? ui::t(d->set.lesson->title) : t("Free drive", "自由走行"));
  float x = 56, y = 150, w0 = 400, hw = (w0 - 14) / 2;
  if (card(x, y, w0, 122, Ic::Play, t("CONTINUE", "続ける"), t("Back to the road", "運転に戻る"), TEAL, BLUE, true) || pad.back) return go(Screen::Drive);
  if (card(x, y += 136, w0, 84, Ic::Restart, t("RESTART", "やり直す"), t("From the beginning", "はじめから"), GOLD, 0xff7a2a)) return leave([this] { startDrive(lesson); });
  if (card(x, y += 98, w0, 84, Ic::Map, t("MAP", "地図"), t("Where you are, and everything around", "現在地とまわりのようす"), BLUE, TEAL)) return atlasZoom = 1, atlasPan = {}, go(Screen::Atlas);
  if (lesson < 0) { if (card(x, y += 98, w0, 84, Ic::Flag, t("FINISH", "運転を終える"), t("See your result", "結果を見る"), RED, PINK)) return leave([this] { go(Screen::Results); }); }
  if (card(x, y += 98, hw, 84, Ic::Gear, t("OPTIONS", "設定"), t("Picture, sound", "画質・音"), VIOLET, 0xd355ff)) return go(Screen::Options);
  if (card(x + hw + 14, y, hw, 84, Ic::Keys, t("CONTROLS", "操作方法"), t("All the keys", "キーの一覧"), BLUE, 0x59c2ff)) return go(Screen::Controls);
  if (card(x, y += 98, w0, 84, Ic::Home, t("MAIN MENU", "メニューへ"), t("Leave this drive", "運転をやめる"), 0x7a4a5e, 0xb0627a)) leave([this] { sound.hush(), makeDrive(-1, true), go(Screen::Main); });
}
/** Research data: whose drive was it, and what to keep of it. */
void Game::menuData() {
  ui::page(12, true);
  if (!rec) return after ? after() : go(Screen::Main);
  const float w = W / S, h = H / S, bw = 760, bh = 560, x = w / 2 - bw / 2, y = h / 2 - bh / 2;
  dl()->AddRectFilled({0, 0}, {W, H}, rgb(0x070c26, .72f));
  gradient(x, y, bw, bh, 0x111b4d, 0x2a1a5c, 22, .98f);
  badge(Ic::Gauge, x + 62, y + 58, 27, TEAL, BLUE);
  text(heavy, 34, x + 104, y + 24, IM_COL32_WHITE, t("SAVE YOUR DATA?", "データを保存しますか？"));
  char b[160];
  const int sec = (int)rec->time;
  snprintf(b, sizeof b, t("%s: %d min %d s, %.2f km driven, %d rules broken", "%s：%d分%d秒、走行 %.2f km、違反 %d 件"), ui::t(rec->info.place).c_str(), sec / 60, sec % 60, rec->metres(*d) / 1000, (int)d->penalties.size());
  text(body, 18, x + 105, y + 68, rgb(0xcfd9f7), b);
  // The name: letters come through type()
  text(bold, 18, x + 40, y + 116, rgb(MUTED), t("Name or participant number", "名前または参加者番号"));
  panel(x + 40, y + 144, bw - 80, 58, 12, .9f, 0x070c26);
  dl()->AddRect({(x + 40) * S, (y + 144) * S}, {(x + bw - 40) * S, (y + 202) * S}, rgb(TEAL), 12 * S, 0, 2.5f * S);
  const std::string shown = who + composing;
  if (shown.empty()) text(body, 23, x + 66, y + 157, rgb(0x6f7da8), t("Type here", "ここに入力"));
  if (whoNew && !who.empty()) dl()->AddRectFilled({(x + 56) * S, (y + 154) * S}, {(x + 64) * S + size(bold, 25, who).x, (y + 192) * S}, rgb(BLUE, .55f), 5 * S);
  text(bold, 25, x + 60, y + 155, IM_COL32_WHITE, shown);
  if (std::fmod(uiClock, 1.) < .55) { const float cx = x * S + 62 * S + size(bold, 25, shown).x; dl()->AddRectFilled({cx, (y + 157) * S}, {cx + 2.5f * S, (y + 190) * S}, rgb(GOLD)); }
  auto save = [&](bool csv, bool pdf) {
    saveFailed = false, whoNew = false;
    if (csv) { if (savedCsv = rec->csv(*d, who).filename().empty() ? "" : "CSV"; savedCsv.empty()) saveFailed = true; }
    if (pdf) { if (savedPdf = rec->pdf(*d, who, ja).filename().empty() ? "" : "PDF"; savedPdf.empty()) saveFailed = true; }
    if (!saveFailed) sound.click(2);
  };
  const float third = (bw - 80 - 28) / 3, by = y + 228;
  if (card(x + 40, by, third, 116, Ic::Check, t("BOTH", "両方"), t("CSV and PDF", "CSV と PDF"), TEAL, BLUE, true)) save(true, true);
  if (card(x + 54 + third, by, third, 116, Ic::Gauge, "CSV", t("All data, for analysis", "分析用の全データ"), VIOLET, 0xd355ff)) save(true, false);
  if (card(x + 68 + third * 2, by, third, 116, Ic::Book, "PDF", t("Report with advice", "アドバイス付き"), RED, PINK)) save(false, true);
  const bool any = !savedCsv.empty() || !savedPdf.empty();
  const float ty = y + 364;
  if (saveFailed) text(bold, 18, x + 42, ty, rgb(0xff8a7e), t("The file could not be written. Is it open in another program, or is the disk full?", "ファイルを保存できませんでした。ほかのソフトで開いているか、ディスクがいっぱいの可能性があります。"), 0, bw - 84);
  else if (any) icon(Ic::Check, x + 54, ty + 12, 24, rgb(GREEN)), text(bold, 18, x + 76, ty, rgb(GREEN), (ja ? "保存しました：" : "Saved: ") + savedCsv + (!savedCsv.empty() && !savedPdf.empty() ? " + " : "") + savedPdf + (ja ? "（「MICHI Data」フォルダー）" : " in the folder “MICHI Data”"));
  else text(body, 17, x + 42, ty, rgb(MUTED), t("The files stay on this computer, in the folder “MICHI Data”.", "ファイルはこのパソコンの「MICHI Data」フォルダーに保存されます。"), 0, bw - 84);
  const float ly = y + bh - 118;
  if (any && button(x + 40, ly, 300, 54, t("Open the folder", "フォルダーを開く"), TEAL, Ic::Map)) openFolder(dataDir());
  if (button(x + bw - 340, ly, 300, 54, any ? t("Continue", "続ける") : t("Don’t save", "保存しない"), any ? BLUE : 0x5a6791, any ? Ic::Play : Ic::Cross)) {
    rec.reset();
    auto f = std::move(after);
    return f();
  }
  if (fromPause) text(body, 15.5f, x + 42, y + bh - 42, rgb(MUTED), t("Esc: back to the drive", "Esc：運転に戻る"));
  if (pad.back) goBack();
}
/** Where money is spent. The drive stands still behind it; the pump runs when you are back outside. */
void Game::menuShop() {
  ui::page(16, true);
  sim::Drive &q = *d;
  if (!shop) return go(Screen::Drive);
  const sim::Service &v = *shop;
  const float w = W / S, h = H / S, bw = 860, bh = 590, x = w / 2 - bw / 2, y = h / 2 - bh / 2;
  dl()->AddRectFilled({0, 0}, {W, H}, rgb(0x070c26, .62f));
  gradient(x, y, bw, bh, 0x111b4d, 0x2a1a5c, 22, .98f);
  static const std::pair<Ic, Say> HEAD[4] = {{Ic::Fuel, {"給油所", "Petrol station"}}, {Ic::Shop, {"コンビニ", "Convenience store"}}, {Ic::Drop, {"自動販売機", "Vending machine"}}, {Ic::Phone, {"公衆電話", "Public phone"}}};
  badge(HEAD[v.kind].first, x + 58, y + 54, 28, v.kind == 0 ? RED : TEAL, v.kind == 0 ? GOLD : BLUE);
  text(heavy, 32, x + 102, y + 20, IM_COL32_WHITE, v.name.en.empty() ? ui::t(HEAD[v.kind].second) : ui::t(v.name));
  text(body, 17, x + 103, y + 62, rgb(MUTED), v.kind == 0 ? t("Regular ", "レギュラー ") + yen(v.price) + t(" a litre", "／L") : ui::t(HEAD[v.kind].second));
  text(body, 15, x + bw - 40, y + 24, rgb(MUTED), t("Your money", "所持金"), 1), text(heavy, 30, x + bw - 40, y + 42, rgb(GOLD), yen(set.money), 1);
  auto pay = [&](int price) { set.money -= price, sound.click(6), set.save(); };
  auto poor = [&] { sound.click(3), toast({"お金が足りません。運転や仕事でかせぎましょう", "Not enough money. Drive well or take a job to earn some"}, 2); };
  const float cw = (bw - 80 - 20) / 2;
  if (v.kind == sim::Service::Fuel) {
    Say why;
    const bool can = q.canFill(v, why);
    const float full = (float)std::clamp(q.fuel / q.tank, 0., 1.);
    text(bold, 18, x + 40, y + 112, IM_COL32_WHITE, t("In your tank", "いまの残量")), text(bold, 18, x + bw - 40, y + 112, IM_COL32_WHITE, I(q.fuel) + " / " + I(q.tank) + " L", 1);
    dl()->AddRectFilled({(x + 40) * S, (y + 142) * S}, {(x + bw - 40) * S, (y + 160) * S}, rgb(WHITE, .16f), 9 * S);
    if (full > .01f) dl()->AddRectFilled({(x + 40) * S, (y + 142) * S}, {(x + 40 + (bw - 80) * full) * S, (y + 160) * S}, rgb(full < .15f ? RED : full < .35f ? GOLD : GREEN), 9 * S);
    if (!can) text(bold, 21, x + 40, y + 200, rgb(GOLD), ui::t(why), 0, bw - 80);
    else {
      text(body, 19, x + 40, y + 180, rgb(0xcfd9f7), t("How much do you want to pay?", "いくら分入れますか？"));
      const double room = q.tank - q.fuel;
      const int all = std::max(1, (int)std::ceil(room * v.price));
      const int sum[4] = {1000, 2000, 3000, all};
      static const uint32_t C[4][2] = {{TEAL, BLUE}, {BLUE, VIOLET}, {VIOLET, PINK}, {RED, GOLD}};
      for (int i = 0; i < 4; i++) {
        const int cost = std::min(sum[i], all);
        char b[64];
        snprintf(b, sizeof b, "%.1f L", std::min(room, (double)cost / v.price));
        const std::string sub = set.money < cost ? t("Not enough money", "お金が足りません") : cost < sum[i] ? std::string(b) + t(", then it is full", "で満タン") : b;
        if (card(x + 40 + (i % 2) * (cw + 20), y + 218 + (i / 2) * 116.f, cw, 102, Ic::Fuel, i == 3 ? t("FULL TANK  ", "満タン  ") + yen(all) : yen(sum[i]), sub, set.money < cost ? 0x3b4468 : C[i][0], set.money < cost ? 0x3b4468 : C[i][1], i == 3)) {
          if (set.money < cost) { poor(); break; }
          pay(cost), q.fill(i == 3 || cost == all ? room : (double)cost / v.price);
          if (q.watch) q.watch(sim::Event("refuel").num("yen", cost));
          return go(Screen::Drive);
        }
      }
    }
  } else if (v.kind == sim::Service::Phone) {
    text(body, 19, x + 40, y + 116, rgb(0xcfd9f7), t("Who do you want to call?", "どこに電話しますか？"));
    const bool road = q.needsFuel() && q.fuel < q.tank * .9;
    if (card(x + 40, y + 158, bw - 80, 100, Ic::Route, t("ASK FOR A JOB", "仕事をたのむ"), t("¥10: a new delivery or passenger comes in at once", "10円：すぐに新しい依頼が来ます"), TEAL, BLUE, true)) {
      if (set.money < 10) poor();
      else if (q.job.stage != sim::Job::None) toast({"もう仕事があります", "You already have a job"}, 0);
      else { pay(10), q.callJob(); return go(Screen::Drive); }
    }
    if (card(x + 40, y + 274, bw - 80, 100, Ic::Fuel, t("ROAD SERVICE", "ロードサービス"), road ? t("¥3,000: they bring petrol to your vehicle, a quarter of a tank", "3,000円：車まで燃料を届けます（タンクの4分の1）") : t("You have enough petrol", "燃料は足りています"), road ? RED : 0x3b4468, road ? GOLD : 0x3b4468)) {
      if (!road) toast({"燃料は足りています", "You have enough petrol"}, 0);
      else if (set.money < 3000) poor();
      else { pay(3000), q.fuel = std::min(q.tank, q.fuel + q.tank / 4), toast({"燃料を届けました。お気をつけて！", "Your petrol has been delivered. Drive safely!"}, 1); return go(Screen::Drive); }
    }
  } else {
    struct Item { Say name; int price; double minutes; uint32_t a, b; };
    static const std::vector<Item> STORE = {
      {{"おにぎり（鮭）", "Onigiri rice ball"}, 160, 3, 0x1f7a4d, 0x39d97a}, {{"からあげ弁当", "Fried chicken bento"}, 598, 8, 0xb3441c, 0xffa53c}, {{"たまごサンド", "Egg sandwich"}, 298, 4, 0xc79a1a, 0xffd95c}, {{"メロンパン", "Melon bread"}, 168, 3, 0x7fa020, 0xd5e85c},
      {{"ホットコーヒー", "Hot coffee"}, 140, 3, 0x5a3a26, 0xa8704a}, {{"緑茶", "Green tea"}, 158, 2, 0x2f8f4a, 0x8fd66a}, {{"肉まん", "Steamed pork bun"}, 180, 4, 0x9a6a4a, 0xf0c8a0}, {{"抹茶アイス", "Matcha ice cream"}, 220, 3, 0x3d8a5a, 0xa8e0b0}};
    static const std::vector<Item> MACHINE = {{{"お茶", "Green tea"}, 160, 2, 0x2f8f4a, 0x8fd66a}, {{"缶コーヒー", "Canned coffee"}, 140, 3, 0x5a3a26, 0xa8704a}, {{"天然水", "Water"}, 120, 1, 0x2a6bd6, 0x6fd0ff}, {{"サイダー", "Soda"}, 170, 2, 0x1f8fae, 0x7ff0e0}};
    auto &items = v.kind == sim::Service::Konbini ? STORE : MACHINE;
    text(body, 17, x + 40, y + 108, rgb(0xcfd9f7), t("A drink or a snack keeps you fresh. While you are fresh, each minute of good driving pays ¥15,000 instead of ¥10,000.", "飲み物や軽食で元気が出ます。元気な間は、1分間の安全運転の報酬が10,000円から15,000円になります。"), 0, bw - 80);
    const float ch = items.size() > 4 ? 78 : 100;
    for (size_t i = 0; i < items.size(); i++) {
      auto &it = items[i];
      const bool can = set.money >= it.price;
      if (!card(x + 40 + (i % 2) * (cw + 20), y + 164 + (float)(i / 2) * (ch + 10), cw, ch, std::string("HotGreCanWatSod").find(it.name.en.substr(0, 3)) != std::string::npos ? Ic::Drop : Ic::Heart, ui::t(it.name), yen(it.price) + (can ? "  ·  +" + I(it.minutes) + t(" min fresh", "分元気") : t("  ·  not enough money", "  ·  お金が足りません")), can ? it.a : 0x3b4468, can ? it.b : 0x3b4468)) continue;
      if (!can) { poor(); continue; }
      pay(it.price), q.eat(it.minutes);
      if (q.watch) q.watch(sim::Event("purchase").num("yen", it.price));
      toast({it.name.ja + "を買いました。ごちそうさま！", it.name.en + ": enjoy! You feel fresh"}, 1);
      if (v.kind == sim::Service::Vending) return go(Screen::Drive);
    }
  }
  if (button(x + bw - 260, y + bh - 66, 220, 48, t("Leave", "終わる"), BLUE, Ic::Walker) || pad.back) return go(Screen::Drive);
  if (q.fresh > 0) text(bold, 17, x + 42, y + bh - 52, rgb(0xffc9dc), t("You are fresh for ", "あと") + I(std::ceil(q.fresh / 60)) + t(" more minutes", "分元気です"));
}
void Game::menuQuiz() {
  ui::page(9);
  float w = W / S, h = H / S, x = w / 2 - 380, y = h / 2 - 260;
  dl()->AddRectFilled({0, 0}, {W, H}, rgb(0x070c26, .55f));
  gradient(x, y, 760, 520, 0x111b4d, 0x2a1a5c, 22, .97f);
  if (quizAt >= (int)quiz.size()) {
    d->course.applyQuiz(quizWrong, (int)quiz.size());
    return leave([this] { go(Screen::Results); });
  }
  auto &q = quiz[(size_t)quizAt];
  text(bold, 19, x + 40, y + 26, rgb(GOLD), t("Question ", "学科問題 ") + I(quizAt + 1) + " / " + I(quiz.size()));
  text(body, 25, x + 40, y + 62, IM_COL32_WHITE, ui::t(q.q), 0, 680);
  if (quizPick < 0) {
    bool a = button(x + 60, y + 270, 290, 110, ja ? "○  正しい" : "TRUE", TEAL), b = button(x + 400, y + 270, 290, 110, ja ? "×  誤り" : "FALSE", RED);
    if (pad.left) setFocus(0);
    if (pad.right) setFocus(1);
    if (a || b) quizPick = a ? 1 : 0, quizWrong += (quizPick == 1) != q.answer, sound.click((quizPick == 1) == q.answer ? 2 : 3), chose = false;
  } else {
    bool ok = (quizPick == 1) == q.answer;
    text(heavy, 44, x + 40, y + 206, ok ? rgb(GREEN) : rgb(0xff7a6e), ok ? t("Correct!", "正解！") : t("Not quite", "不正解"));
    text(body, 20, x + 40, y + 268, rgb(0xe2e9ff), ui::t(q.why), 0, 680);
    if (button(x + 60, y + 430, 290, 58, t("Next", "次へ"), GOLD)) quizAt++, quizPick = -1;
  }
}
void Game::menuResults() {
  ui::page(10);
  sim::Drive &q = *d;
  float w = W / S, h = H / S, x = 60, y = 40;
  dl()->AddRectFilled({0, 0}, {W, H}, rgb(0x070c26, .5f));
  gradient(0, 0, w, h, 0x0f1846, 0x2b1656, 0, .82f);
  bool lessonRun = q.set.lesson, caught = q.police.state == sim::Police::Arrested, ok = lessonRun ? q.course.status == 1 && !q.ended() : !q.ended() && q.penalties.empty();
  slant(x - 14, y + 4, 540, 88, 20, ok ? TEAL : RED, ok ? BLUE : PINK);
  text(heavy, 58, x + 22, y + (ja ? 16 : 6), IM_COL32_WHITE, caught ? t("ARRESTED", "逮捕されました") : q.death == sim::Drive::Death::Train ? t("TRAIN ACCIDENT", "踏切事故") : q.dry ? t("OUT OF FUEL", "燃料切れ") : q.wrecked ? t("CRASHED", "事故") : lessonRun ? (ok ? t("PASSED", "合格") : t("NOT PASSED", "不合格")) : ok ? t("SAFE DRIVE", "無事故・無違反") : t("DRIVE RECORD", "運転の記録"));
  if (lessonRun) {
    if (ok && !saved) {
      saved = true;
      int b = best(q.set.lesson->id);
      if (q.course.score > b) std::erase_if(set.done, [&](const std::string &s) { return s.rfind(q.set.lesson->id + ":", 0) == 0; }), set.done.push_back(q.set.lesson->id + ":" + I(q.course.score)), set.save();
    }
    text(bold, 26, x, y + 108, rgb(GOLD), ui::t(q.set.lesson->title));
    const int gain = q.earned - q.fines - q.repairs;
    text(bold, 17, x + 580, y + 6, rgb(MUTED), t("Money in this drive", "今回のお金"));
    text(heavy, 46, x + 580, y + 28, rgb(gain < 0 ? 0xff7a6e : gain ? GOLD : WHITE), signedYen(gain));
    if (q.course.rank) text(heavy, 84, x + 960, y - 6, rgb(GOLD), std::string(1, q.course.rank), .5f);
    if (!ok && !q.course.failReason.en.empty()) text(body, 18, x, y + 142, rgb(0xffc9c2), ui::t(q.course.failReason), 0, w - 120);
    static const Say A[5] = {{"交通ルール", "Rules"}, {"速度", "Speed"}, {"車間・位置", "Distance"}, {"安全確認", "Observation"}, {"操作", "Control"}}, R[4] = {{"優", "Excellent"}, {"良", "Good"}, {"要練習", "Practise"}, {"再教習", "Repeat"}};
    static const uint32_t C[4] = {GREEN, TEAL, GOLD, RED};
    auto rv = q.course.review();
    float bw = std::min(220.f, (w - 120 - 4 * 14) / 5), bx = x;
    for (int i = 0; i < 5; i++, bx += bw + 14) {
      panel(bx, y + 176, bw, 78, 12, .6f);
      static const Ic AI[5] = {Ic::Traffic, Ic::Gauge, Ic::Car, Ic::Mirror, Ic::Wheel};
      icon(AI[i], bx + bw - 28, y + 200, 26, rgb(C[rv.areas[i].rating], .9f));
      text(bold, 17, bx + 16, y + 184, rgb(MUTED), ui::t(A[i]));
      text(heavy, 27, bx + 16, y + 206, rgb(C[rv.areas[i].rating]), ui::t(R[rv.areas[i].rating]));
      dl()->AddRectFilled({bx * S, (y + 250) * S}, {(bx + bw) * S, (y + 254) * S}, rgb(C[rv.areas[i].rating]), 2 * S);
    }
  } else {
    float bx = x;
    auto stat = [&](Ic i, const char *n, const std::string &v, uint32_t c) {
      panel(bx, y + 130, 230, 92, 12, .6f), icon(i, bx + 200, y + 154, 28, rgb(c, .85f)), text(bold, 17, bx + 18, y + 139, rgb(MUTED), n), text(heavy, 38, bx + 18, y + 162, rgb(c), v), bx += 246;
    };
    stat(Ic::Route, t("Distance", "走行距離"), [&] { char b[32]; snprintf(b, sizeof b, "%.2f km", q.car.odometer / 1000); return std::string(b); }(), WHITE);
    stat(Ic::Heart, t("Earned", "かせいだお金"), yen(q.earned), GOLD);
    stat(Ic::Yen, t("Fines", "反則金など"), yen(q.fines), q.fines ? RED : GREEN);
    stat(Ic::Warn, t("Repairs", "修理代"), yen(q.repairs), q.repairs ? RED : GREEN);
    if (w > 1330) stat(Ic::Yen, t("Your money now", "いまの所持金"), yen(set.money), WHITE);
  }
  if (!lessonRun && (caught || q.death == sim::Drive::Death::Train)) {
    text(heavy, 34, x + 560, y + 18, rgb(0xff8a7e), "GAME OVER");
    std::string s = caught ? ui::t(q.police.reason) + (ui::ja ? "。" : ". ") + ui::t(q.police.how) : t("Never enter once the bell rings. Trapped inside? Drive on through the barrier: it gives way.", "警報が鳴ったら入らない。閉じ込められたら、遮断棒を車で押して外に出ましょう。");
    text(body, 18, x + 560, y + 62, rgb(0xffd7d2), s, 0, w - x - 620);
  }
  // What went wrong, and how to do it better
  float ly = y + (lessonRun ? 276 : 246), lim = h - 120;
  bool any = false;
  auto item = [&](const std::string &a, const std::string &b, const std::string &right) {
    if (ly > lim - 44) return;
    any = true;
    panel(x, ly, w - 120, 44, 10, .55f);
    dl()->AddRectFilled({x * S, ly * S}, {(x + 6) * S, (ly + 44) * S}, rgb(RED), 3 * S);
    icon(Ic::Warn, x + 28, ly + 21, 22, rgb(GOLD));
    float aw = size(bold, 19, a).x / S, room = w - 120 - 230;
    text(bold, 19, x + 50, ly + (ja ? 11 : 9), IM_COL32_WHITE, a);
    if (aw + 30 < room) {
      float tw = size(body, 15.5f, b).x / S, mx = room - aw - 30, px = tw > mx ? std::max(11.f, 15.5f * mx / tw) : 15.5f;
      dl()->PushClipRect({x * S, ly * S}, {(x + 50 + room) * S, (ly + 44) * S}, true);
      text(body, px, x + 70 + aw, ly + 13, rgb(0xcfd9f7), b);
      dl()->PopClipRect();
    }
    text(bold, 19, w - 78, ly + (ja ? 11 : 9), rgb(GOLD), right, 1);
    ly += 50;
  };
  if (lessonRun) {
    std::vector<std::pair<std::string, std::pair<int, int>>> sum;
    for (auto &x1 : q.course.deductions) {
      std::string s = ui::t(x1.why);
      auto it = std::find_if(sum.begin(), sum.end(), [&](auto &v) { return v.first == s; });
      if (it == sum.end()) sum.push_back({s, {1, x1.points}});
      else it->second.first++, it->second.second += x1.points;
    }
    for (auto &s : sum) item(s.first, s.second.first > 1 ? "× " + I(s.second.first) : "", "");
  } else
    for (auto &p : q.penalties) item(ui::t(p.name), ui::t(p.advice.en.empty() ? p.detail : p.advice), "−" + yen(p.cost) + (p.fine < 0 ? t(" · criminal", "・刑事") : ""));
  if (!any && !q.ended()) text(bold, 24, x, ly + 10, rgb(GREEN), t("No mistakes. Very well driven!", "減点なし。すばらしい運転です！"));
  float by = h - 88;
  if (button(x, by, 260, 56, t("Drive again", "もう一度"), TEAL, Ic::Restart)) return startDrive(lesson);
  bool nextOk = lessonRun && ok && lesson + 1 < (int)lessons.size() && !lessons[(size_t)lesson + 1].exam;
  if (nextOk && button(x + 300, by, 260, 56, t("Next lesson", "次の教習"), GOLD, Ic::Play)) return startDrive(lesson + 1);
  if (button(x + (nextOk ? 600 : 300), by, 260, 56, t("Menu", "メニュー"), 0x5a6791, Ic::Home) || pad.back) {
    Screen to = lessonRun ? Screen::Lessons : Screen::Main;
    sound.hush();
    makeDrive(-1, true);
    go(to);
  }
  if (pad.left) setFocus(std::max(0, focused() - 1));
  if (pad.right) setFocus(std::min(count() - 1, focused() + 1));
}
