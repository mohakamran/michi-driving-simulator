#include "game.h"
#include "update.h"
#include <map>
#include <cstdlib>
#include <ctime>
#include "platform.h"
#include <filesystem>
#include <fstream>
#include <random>
using namespace ui;
using sim::Say;

struct Paint;
void screenMap(Paint &p, int w, int h, const sim::Drive &d);
static std::string I(double v) { return std::to_string((long)std::lround(v)); }
[[maybe_unused]] static std::string yen(int v) { std::string s = std::to_string(v); for (int i = (int)s.size() - 3; i > 0; i -= 3) s.insert((size_t)i, ","); return (ui::ja ? s + "円" : "¥" + s); }
static uint32_t hexOf(const std::string &s) { return s.size() == 7 ? (uint32_t)strtoul(s.c_str() + 1, nullptr, 16) : 0xffffff; }
static float3 lin(uint32_t c) { auto f = [](uint32_t v) { return std::pow((float)v / 255.f, 2.2f); }; return {f(c >> 16 & 255), f(c >> 8 & 255), f(c & 255)}; }

const MapInfo MAPS[5] = {
    {"jp-school-01", "", "school", {"教習所", "Driving school"}, {"はじめての方に", "Start here"}, {"S字・クランク・坂道・踏切・駐車の練習コースと、川の向こうの小さな街。", "S-curve, crank, hill, level crossing and parking bays, with a small town across the river."}, {"教習所コースです。左側通行で、安全運転を。", "Welcome to the driving school. Keep left and drive safely."}},
    {"jp-urban-01", "_town", "town", {"桜ヶ丘の街", "Sakuragaoka town"}, {"日常の運転", "Everyday driving"}, {"商店街、スクールゾーン、2本の川、丘の住宅地と田んぼ。バスやトラックも走ります。", "Shops, a school zone, two rivers, hillside homes and rice fields, with buses and trucks."}, {"桜ヶ丘の街です。スクールゾーンと横断歩道に気をつけて。", "Welcome to Sakuragaoka. Watch the school zone and the crossings."}},
    {"jp-country-01", "_country", "country", {"みどり里", "Midorisato valley"}, {"静かな道", "Quiet roads"}, {"田んぼと集落、みどりトンネルのある山道、6つの踏切、中央線のない細い道。", "Rice fields and hamlets, a mountain road with a tunnel, six level crossings and narrow lanes."}, {"みどり里です。踏切では必ず一時停止しましょう。", "Welcome to Midorisato. Always stop at the level crossings."}},
    {"jp-city-01", "_city", "city", {"みなと中央", "Minato Chuo city"}, {"交通量が多い", "Heavy traffic"}, {"高層ビル街、片側3車線の大通り、右折矢印、みなと大橋と運河。人も車も多い街です。", "Towers, avenues with three lanes each way, turn arrows, a long bridge and crowds."}, {"みなと中央です。車線と右折矢印をよく見て走りましょう。", "Welcome to Minato Chuo. Choose your lane early and watch for the turn arrows."}},
    {"jp-oldtown-01", "_old", "old", {"なかま旧市街", "Nakama old town"}, {"昔ながらの町並み", "Old streets"}, {"木造の町家と土蔵、石畳の旧街道、神社、駅前、川沿いの屋台と飲み屋街。", "Wooden town houses, a stone-paved old highway, a shrine, the station, riverside food stalls and bar streets."}, {"なかま旧市街です。細い道と見通しの悪い角では、カーブミラーを見ましょう。", "Welcome to the old town. In the narrow streets, look into the mirrors at the corners."}},
};
int Game::placeOf(const std::string &id) {
  for (int i = 0; i < 5; i++)
    if (id == MAPS[i].id) return i;
  return 0;
}

// ── Settings kept on this computer ──────────────────────────────────────────────

static std::string home(const char *var, const char *rest) { auto *h = getenv(var); return std::string(h ? h : ".") + rest; }
#ifdef _WIN32
static std::string settingsDir() { return home("APPDATA", "/MICHI"); }
static std::string picturesDir() { return home("USERPROFILE", "/Pictures/MICHI"); }
std::string dataDir() { return getenv("MICHI_DATA") ? getenv("MICHI_DATA") : home("USERPROFILE", "\\MICHI Data"); }
#else
static std::string settingsDir() { return home("HOME", "/Library/Application Support/MICHI"); }
static std::string picturesDir() { return home("HOME", "/Pictures/MICHI"); }
std::string dataDir() { return getenv("MICHI_DATA") ? getenv("MICHI_DATA") : home("HOME", "/MICHI Data"); }
#endif
static std::string settingsFile() {
  std::string dir = settingsDir();
  if (auto *e = getenv("MICHI_SETTINGS")) return e;
  std::error_code ec;
  std::filesystem::create_directories(dir, ec);
  return dir + "/settings.txt";
}
template <class F> static void eachSetting(Settings &s, F f) {
  f("vehicle", s.vehicle), f("colour", s.colour), f("lhd", s.lhd), f("manual", s.manual), f("time", s.time), f("weather", s.weather), f("sky", s.change), f("traffic", s.traffic), f("people", s.people);
  f("quality", s.quality), f("ja", s.ja), f("engine", s.engine), f("effects", s.effects), f("map", s.map), f("place", s.place), f("camera", s.camera), f("fps", s.fps), f("fullscreen", s.fullscreen), f("tellFree", s.tellFree), f("tellLesson", s.tellLesson), f("backAuto", s.backAuto), f("keys", s.keys), f("money", s.money), f("fuelUse", s.fuelUse), f("jobs", s.jobs), f("sprays", s.sprays), f("research", s.research), f("rate", s.rate), f("same", s.same);
  f("prepare", s.prepare), f("clutch", s.clutch), f("vibrate", s.vibrate), f("telemetry", s.telemetry), f("headTrack", s.headTrack);
  for (int i = 0; i < 20; i++) f(("fuel" + std::to_string(i)).c_str(), s.fuel[i]);
}
template <class F> static void eachReal(Settings &s, F f) { f("intensity", s.intensity), f("darkness", s.darkness), f("volume", s.volume), f("voice", s.voice), f("mirrorYaw", s.mirrorYaw), f("mirrorPitch", s.mirrorPitch), f("wide", s.wide), f("seat", s.seat), f("music", s.music); }
void Settings::load() {
  std::ifstream f(settingsFile());
  std::string k, v;
  while (f >> k >> v) {
    eachSetting(*this, [&](const char *n, int &x) { if (k == n) x = atoi(v.c_str()); });
    eachReal(*this, [&](const char *n, float &x) { if (k == n) x = (float)atof(v.c_str()); });
    if (k == "done") done.push_back(v);
    if (k == "asked") asked.push_back(atoi(v.c_str()));
  }
  money = std::max(money, START_MONEY);
  auto fix = [](int &x, int lo, int hi) { x = std::max(lo, std::min(hi, x)); };
  fix(time, 0, 4), fix(weather, 0, 5), fix(change, 0, 3), fix(traffic, 0, 3), fix(people, 0, 3), fix(quality, 0, 2), fix(vehicle, 0, 19), fix(camera, 0, 10), fix(colour, 0, 17), fix(money, 0, 99999999), fix(jobs, 0, 1000000), fix(fuelUse, 0, 1), fix(research, 0, 1), fix(rate, 0, 4), fix(same, 0, 1), fix(tellFree, 0, 3), fix(tellLesson, 0, 3), fix(place, 0, 4), fix(prepare, 0, 1), fix(clutch, 0, 1), fix(vibrate, 0, 1), fix(telemetry, 0, 1), fix(headTrack, 0, 2);
  seat = std::max(-.1f, std::min(.15f, seat));
}
void Settings::save() const {
  std::ofstream f(settingsFile());
  auto &s = const_cast<Settings &>(*this);
  eachSetting(s, [&](const char *n, int &x) { f << n << ' ' << x << '\n'; });
  eachReal(s, [&](const char *n, float &x) { f << n << ' ' << x << '\n'; });
  for (auto &x : done) f << "done " << x << '\n';
  for (int x : asked) f << "asked " << x << '\n';
}
void Game::saveWheel() const {
  if (settingsFile() != "/dev/null") std::ofstream(settingsFile() + ".wheel") << wheel.write();
}
int Game::best(const std::string &id) const {
  int b = -1;
  for (auto &x : set.done)
    if (x.rfind(id + ":", 0) == 0) b = std::max(b, atoi(x.c_str() + id.size() + 1));
  return b;
}

// ── Loading ────────────────────────────────────────────────────────────────

void Game::init(const std::string &assets) {
  updater.init(assets);
  set.load();
  wheel.read(readFile(settingsFile() + ".wheel"));
  ui::ja = set.ja;
  ui::fonts();
}
void Game::loadStep() {
  if (stage == 0) map.load(readFile(G.assets + "/data/map.json")), lessons = sim::loadLessons(map);
  if (stage == 1) placeNow = -1, loadPlace(set.place), world.lawn = [this](float x, float z) { return map.lawn(x, z); }, world.land = [this](float x, float z) { return (float)map.land(x, z); };
  if (stage == 2) others.load();
  if (stage == 3) {
    showVehicle(false);
    std::vector<float3> pos, nor;
    std::vector<float2> uv;
    std::vector<uint32_t> col, idx;
    for (int i = 0; i < 32; i++) {
      float a = i * 0.19635f, b = a + 0.19635f;
      uint32_t at = (uint32_t)pos.size();
      for (auto [q, y] : {std::pair{a, 0.f}, {b, 0.f}, {a, 5.f}, {b, 5.f}}) pos.push_back({std::cos(q) * 2.2f, y, std::sin(q) * 2.2f}), nor.push_back({0, 1, 0}), uv.push_back({0, y / 5}), col.push_back(y > 0 ? 0x00000000u : 0xffffffffu);
      for (uint32_t k : {0, 1, 2, 2, 1, 3, 0, 2, 1, 1, 2, 3}) idx.push_back(at + k);
      at = (uint32_t)pos.size();
      for (auto [q, r] : {std::pair{a, 2.f}, {b, 2.f}, {a, 2.35f}, {b, 2.35f}}) pos.push_back({std::cos(q) * r, 0.04f, std::sin(q) * r}), nor.push_back({0, 1, 0}), uv.push_back({0, 0}), col.push_back(0xffffffffu);
      for (uint32_t k : {0, 1, 2, 2, 1, 3, 0, 2, 1, 1, 2, 3}) idx.push_back(at + k);
    }
    static Geo g;
    g = G.geometry(pos, nor, uv, col, idx);
    beaconMi = G.instance("glow");
    beaconMi->setParameter("baseColor", float4(1, 0.35f, 0.05f, 1));
    beacon = utils::EntityManager::get().create();
    RenderableManager::Builder(1).geometry(0, RenderableManager::PrimitiveType::TRIANGLES, g.vb, g.ib).material(0, beaconMi).boundingBox(g.box).castShadows(false).receiveShadows(false).priority(6).build(*G.engine, beacon);
    G.engine->getTransformManager().create(beacon);
    G.scene->addEntity(beacon);
    G.show(beacon, false);
  }
  if (stage == 4) {
    rng = sim::Rng{(uint32_t)std::random_device{}()};
    G.setQuality(set.quality);
    applyEnv(set.time, set.weather);
    makeDrive(-1, true);
    for (const char *n : {"opaque", "paint", "masked", "fade", "glass", "unlit", "glow", "ground", "water", "grass", "ui", "fall"}) G.material(n);
    G.compileAll();
    compileAt = nowSeconds();
  }
  if (stage == 5 && G.toCompile > 0 && nowSeconds() - compileAt < 30) return; // the graphics chip gets its programs ready
  stage++;
}
void Game::loadPlace(int p) {
  if (p == placeNow) return;
  world.unload();
  G.engine->flushAndWait(); // the old map's memory is free before the new one comes
  if (p || placeNow >= 0) map.load(readFile(G.assets + "/data/map" + MAPS[p].file + ".json"));
  world.load(std::string("world") + MAPS[p].file + ".pk");
  placeNow = p;
  blocks.clear();
  for (auto &b : map.j["buildings"].a) {
    const float y = (float)map.land((b["minX"].num() + b["maxX"].num()) / 2, (b["minZ"].num() + b["maxZ"].num()) / 2);
    blocks.push_back({{b["minX"].f() - .4f, y - 9, b["minZ"].f() - .4f}, {b["maxX"].f() + .4f, y + b["height"].f() + .6f, b["maxZ"].f() + .4f}});
  }
  env.clear();
}
void Game::travel(int p, std::function<void()> then) {
  if (p == placeNow) return then();
  sound.hush();
  goingTo = p, goingTick = 0, arrived = std::move(then);
}
void Game::applyEnv(int time, int weather, bool soft) {
  std::string k = I(time) + "," + I(weather) + "," + std::to_string(set.intensity) + "," + std::to_string(set.darkness);
  if (k == env) return;
  env = k;
  Env e;
  e.time = (TimeOfDay)time, e.weather = (Weather)weather, e.intensity = set.intensity, e.darkness = set.darkness;
  G.setEnv(e, soft);
  world.setEnv(e);
}
// Paints you buy with the money you earn
const Spray SPRAY[SPRAYS] = {{{"アイスブルー", "Ice blue"}, 0x9fd4ee, 80000}, {{"抹茶", "Matcha green"}, 0x7f9a4e, 100000}, {{"夕焼けオレンジ", "Sunset orange"}, 0xff6a2b, 140000}, {{"桜ピンク", "Sakura pink"}, 0xf59bbb, 160000}, {{"夜桜バイオレット", "Midnight violet"}, 0x42307f, 200000}, {{"シャンパンゴールド", "Champagne gold"}, 0xc9a24a, 300000}};
int Game::rankOf(int j) { return j >= 60 ? 5 : j >= 30 ? 4 : j >= 15 ? 3 : j >= 6 ? 2 : j >= 1 ? 1 : 0; }
std::vector<std::pair<std::string, uint32_t>> Game::paints(int v) const {
  std::vector<std::pair<std::string, uint32_t>> o;
  for (auto &c : veh(v)["colors"].a) o.push_back({c["name"].str(), hexOf(c["hex"].str())});
  if (o.empty()) o.push_back({"White", 0xeeeeea});
  for (int i = 0; i < SPRAYS; i++) if (set.sprays >> i & 1) o.push_back({SPRAY[i].name.en, SPRAY[i].hex});
  return o;
}
void Game::showVehicle(bool inLesson) {
  const std::string &id = veh(set.vehicle)["id"].str();
  auto p = paints(set.vehicle);
  set.colour = std::max(0, std::min((int)p.size() - 1, set.colour));
  float3 c = lin(p[(size_t)set.colour].second);
  if (id != shownVehicle || set.lhd != shownLhd || inLesson != shownLesson) mine.load(id, c, set.lhd, inLesson), shownVehicle = id, shownLhd = set.lhd, shownLesson = inLesson;
  else if (set.colour != shownColour) mine.setPaint(c);
  shownColour = set.colour;
}
void Game::takeMoney(int yen) {
  const bool some = set.money > 0;
  set.money = std::max(0, set.money - yen), set.save();
  if (some && !set.money) toast({"お金がなくなりました。安全運転でかせぎましょう", "Your money is gone. Drive carefully to earn some"}, 3);
}
void Game::makeDrive(int l, bool background) {
  lesson = l;
  auto n = std::make_unique<sim::Drive>();
  sim::Setup s;
  s.vehicle = veh(set.vehicle)["id"].str();
  s.prepare = !background && set.prepare, s.clutch = !background && set.clutch;
  s.manual = set.manual, s.traffic = set.traffic, s.people = set.people, s.time = set.time, s.weather = set.weather, s.change = background || l >= 0 ? 0 : set.change, s.intensity = set.intensity, s.darkness = set.darkness, s.coach = tells() ? 2 : 0;
  if (l >= 0 && lessons[(size_t)l].tour) { // another way each time
    auto &x = lessons[(size_t)l];
    sim::Rng r{(uint32_t)rng.below(1 << 30) + 1};
    const auto &size = veh(set.vehicle)["params"];
    bool ok = false;
    for (int i = 0; i < 8 && !ok; i++) ok = sim::planTour(map, x, r, size["width"].num(1.7));
    if (!ok) l = lesson = -1; // no way there: just drive
    if (x.exam) {
      static const int TIME[4] = {1, 2, 4, 1}, SKY[4] = {0, 1, 0, 0};
      x.hasEnv = true, x.time = TIME[examSky], x.weather = SKY[examSky];
      if (examSky == 3) x.time = r.below(5), x.weather = std::array{0, 4, 1, 2, 0, 5}[(size_t)r.below(6)];
    }
  }
  s.lesson = l >= 0 ? &lessons[(size_t)l] : nullptr;
  s.seed = set.research && set.same ? 20261229 : (uint32_t)rng.below(1 << 30) + 1; // research: the same traffic for every participant
  showVehicle(l >= 0);
  toasts.clear(), slips.clear(), spoken.at = -99, task = {}, endAt = -1, saved = false, quiz.clear(), quizAt = quizWrong = 0, quizPick = -1;
  acc = 0, crankA = 0;
  const bool exam = l >= 0 && lessons[(size_t)l].exam; // no hints, no warnings: everything is told at the end
  n->note = [this, exam](const sim::Note &x) { if (exam && x.rule) return; if (!x.rule || (tells() & 2)) toast(x.text, x.tone); };
  n->say = [this, exam](const Say &x, sim::SayKind k) {
    if (d->dead() || (exam && (k == sim::SayKind::Warning || k == sim::SayKind::Feedback))) return;
    if (k == sim::SayKind::Instruction) task = x;
    if (k == sim::SayKind::Instruction || (tells() & 2)) spoken = {x, (int)k, uiClock}; // what to do next is always written
    if (!(tells() & 1)) return;
    if (k == sim::SayKind::Warning) sound.click(4);
    if (set.voice > 0.01f) sound.say(ui::t(x), ui::ja, k == sim::SayKind::Instruction || k == sim::SayKind::Warning);
  };
  n->onPenalty = [this, exam](const sim::Penalty &p) { if (exam) return; if (tells() & 2) slips.push_back({p, uiClock}); if (tells() & 1) sound.click(3); paid.at = -99, takeMoney(p.cost); };
  n->onOffer = [] { sound.click(7); };
  n->onPay = [this](int yen, const Say &why, bool work) {
    paid = {yen, why, uiClock};
    if (yen < 0) return takeMoney(-yen);
    set.money = std::min(99999999, set.money + yen), sound.click(6);
    if (work) set.jobs++;
    set.save();
  };
  n->paying = !background && !exam;
  n->jobs = !background && l < 0;
  paid.at = -99;
  n->onEvent = [this](const std::string &e) {
    if (e == "collision" || e == "barrier_pushed") sound.impact((float)d->hitSpeed);
    if (e == "kerb" || e == "cone") sound.kerb((float)d->kerbHit);
    if (e == "walk_bump") sound.kerb(.5f);
    if (e == "sky") veilAt = uiClock;
    if (e == "job_fetched" || e == "fuel_done") sound.click(2);
    if (e == "fuel_low") sound.click(5);
    if (e == "stall") sound.kerb(1.5f), buzz = 1;
    if (e == "collision" || e == "barrier_pushed") buzz = std::min(1.f, .5f + (float)d->hitSpeed / 10);
    if (e == "kerb" || e == "cone") buzz = std::max(buzz, .5f);
  };
  d = std::move(n);
  if (background) d->say = nullptr, d->note = nullptr, d->onPenalty = nullptr;
  d->useFuel = set.fuelUse && !background, d->fuel = std::max(set.fuel[set.vehicle], 25) / 100.; // nobody starts with an empty tank
  d->init(map, s);
  rec.reset();
  if (set.lhd) d->par.eyeRight = -d->par.eyeRight;
  applyEnv(d->set.time, d->set.weather);
  if (!background && d->dark() && l < 0) d->setLights(1);
  if (!background && set.research) record();
  others.begin(*d);
  extras.begin(*d);
  special.begin(*d);
  snap = true;
}
void Game::keepFuel() {
  if (d && d->needsFuel()) set.fuel[set.vehicle] = std::clamp((int)std::lround(100 * d->fuel / d->tank), 0, 100);
}
void Game::record() {
  sim::Research::Info i;
  i.map = MAPS[placeNow].id, i.vehicle = veh(set.vehicle)["id"].str(), i.place = MAPS[placeNow].name, i.car = {veh(set.vehicle)["nameJa"].str(), veh(set.vehicle)["name"].str()};
  if (d->set.lesson) i.lesson = d->set.lesson->title;
  i.leftHand = set.lhd;
  rec = std::make_unique<sim::Research>();
  rec->begin(*d, i, sim::Research::RATES[set.rate], dataDir());
  d->watch = [this](const sim::Event &e) { if (rec) rec->event(e, *d); };
}
/** The drive is over: with research data switched on, ask what to do with it first. */
void Game::leave(std::function<void()> then) {
  if (!rec || !rec->any()) return then();
  fromPause = screen == Screen::Paused, after = std::move(then);
  savedCsv.clear(), savedPdf.clear(), composing.clear(), saveFailed = false, whoNew = true;
  go(Screen::Data);
}
void Game::askQuit() {
  if (screen == Screen::Data || loading() || !rec || !rec->any()) quit = true;
  else leave([this] { quit = true; });
}
void Game::type(const std::string &x) {
  if (x == "\b") {
    if (whoNew) who.clear();
    while (!who.empty() && ((unsigned char)who.back() & 0xc0) == 0x80) who.pop_back();
    if (!who.empty()) who.pop_back();
  } else {
    if (whoNew) who.clear(); // the name from the last time gives way to a new one
    if (sim::utf16(who + x).size() <= 40) for (char c : x) if ((unsigned char)c >= 32 && c != 127) who += c;
  }
  whoNew = false;
}
void Game::startDrive(int l) {
  if (int p = l >= 0 ? placeOf(lessons[(size_t)l].map) : set.place; p != placeNow) return travel(p, [this, l] { startDrive(l); });
  sound.hush();
  if (l >= 0) { // lessons are for cars
    const std::string &k = veh(set.vehicle)["kind"].str();
    if (lessons[(size_t)l].exam ? k == "bicycle" : k != "car") set.vehicle = 0, set.colour = 0; // the exam is for motorbikes too
  }
  set.money = std::max(set.money, Settings::START_MONEY); // every drive begins with two million yen, or with more if you have earned it
  makeDrive(l, false);
  go(Screen::Drive);
  set.save();
  if (l < 0) toast(MAPS[placeNow].hello, 1);
}
void Game::turnTo(Screen s) {
  if (screen == Screen::Options || screen == Screen::Garage || screen == Screen::Setup || screen == Screen::Wheel) set.save(), saveWheel(); // whichever way a page is left
  learning = false, clutchLearn.on = false, assign = -1, scroll = 0;
  screen = s;
  if (s != Screen::Drive) for (auto &k : keys) k = false;
}
void Game::go(Screen s) {
  auto road = [](Screen x) { return x == Screen::Drive || x == Screen::Quiz || x == Screen::Results || x == Screen::Data || x == Screen::Theory || x == Screen::Verdict; };
  if (s == Screen::Atlas || screen == Screen::Atlas || s == Screen::Shop || screen == Screen::Shop) return turnTo(s); // a look at the map leaves no trace
  if (trailAt > 0 && trail[trailAt - 1] == s) trailAt--; // the way back: Forward stays possible
  else if (road(s) || road(screen) || (screen == Screen::Paused && s == Screen::Main)) trail = {s}, trailAt = 0; // a new start
  else if (s != screen) trail.resize(trailAt + 1), trail.push_back(s), trailAt++;
  turnTo(s);
}
void Game::goBack() {
  if (screen == Screen::Atlas || screen == Screen::Shop) return turnTo(Screen::Drive);
  if (screen == Screen::Theory || screen == Screen::Verdict) return;
  if (screen == Screen::Data) { if (fromPause) go(Screen::Paused); return; }
  if (trailAt > 0) turnTo(trail[--trailAt]);
  else if (screen == Screen::Paused) go(Screen::Drive);
  else if (screen != Screen::Main) trail = {Screen::Main, screen}, trailAt = 0, turnTo(Screen::Main);
}
void Game::goForward() {
  if (canForward()) turnTo(trail[++trailAt]);
}
void Game::openPage(int p, int tab) { optionsTab = tab, go((Screen)p); }
void Game::toast(const Say &s, int tone) {
  if (!toasts.empty() && toasts.back().text.en == s.en && uiClock - toasts.back().at < 4) { toasts.back().at = uiClock; return; }
  std::erase_if(toasts, [&](auto &x) { return s.en.rfind("Camera", 0) == 0 && x.text.en.rfind("Camera", 0) == 0; }); // only the camera you have now
  toasts.push_back({s, tone, uiClock});
  if (toasts.size() > 5) toasts.erase(toasts.begin());
}

// ── Input ──────────────────────────────────────────────────────────────────

void Game::look(float dx, float dy) {
  if (screen != Screen::Drive) return;
  mouseYaw = std::max(-2.4f, std::min(2.4f, mouseYaw - dx * 0.005f));
  mousePitch = std::max(-0.6f, std::min(0.5f, mousePitch - dy * 0.004f));
}
void Game::key(Key k, bool down) {
  bool was = keys[(int)k];
  keys[(int)k] = down;
  if (down) typed = !fromPad;
  if (!down || (was && k != Key::Up && k != Key::Down && k != Key::Left && k != Key::Right)) return;
  if (loading()) return;
  if (k == Key::Shot) {
    std::error_code ec;
    std::string dir = picturesDir();
    std::filesystem::create_directories(dir, ec);
    shot = dir + "/michi-" + std::to_string((long long)std::time(nullptr)) + ".png";
    toast({"写真を保存しました（ピクチャ › MICHI）", "Picture saved (Pictures › MICHI)"}, 1);
    return;
  }
  if (screen != Screen::Drive) {
    if (typing() && k != Key::Up && k != Key::Down && k != Key::Left && k != Key::Right && k != Key::Enter && k != Key::Pause && k != Key::Back) return;
    if (k == Key::Up) pad.up = true;
    if (k == Key::Down) pad.down = true;
    if (k == Key::Left) pad.left = true;
    if (k == Key::Right) pad.right = true;
    if (k == Key::Enter || k == Key::Hand) pad.ok = true;
    if (k == Key::Map && screen == Screen::Atlas) pad.back = true;
    if (k == Key::Pause || k == Key::Back || k == Key::Reverse) pad.back = true;
    if (k == Key::Leave || k == Key::Help) pad.fwd = true;
    if (k == Key::Prev || k == Key::IndL) pad.prev = true;
    if (k == Key::Next || k == Key::IndR) pad.next = true;
    return;
  }
  actions(k);
}
void Game::actions(Key k) {
  sim::Drive &q = *d;
  bool routine = q.hasRoutine && !q.routine.complete();
  const double foot = q.last.brake; // your own, not what holds the vehicle
  if (examining() && (k == Key::Reset || (k == Key::Leave && !routine))) return toast({"試験中はできません", "Not during the exam"}, 2);
  switch (k) {
  case Key::Pause: go(Screen::Paused); break;
  case Key::Help: help = !help; break;
  case Key::Map: atlasZoom = 1, atlasPan = {}, go(Screen::Atlas); break;
  case Key::Mute: set.volume = set.volume > 0 ? 0 : .8f; break;
  case Key::Camera: {
    if (q.walking) { footCam = !footCam, snap = true; toast(footCam ? Say{"カメラ：後ろから", "Camera: from behind"} : Say{"カメラ：自分の目", "Camera: your own eyes"}, 0); break; }
    static const Say names[] = {{"追跡カメラ", "Chase"}, {"運転席", "Driver’s eye"}, {"助手席", "Passenger seat"}, {"後部座席", "Back seat"}, {"ボンネット", "Bonnet"}, {"バンパー", "Bumper"}, {"歩道側", "Kerb side"}, {"遠い追跡", "Far chase"}, {"ドローン", "Drone"}, {"シネマ", "Cinematic"}, {"真上", "Overhead"}};
    do set.camera = (set.camera + 1) % 11; while (mine.bike && (set.camera == 2 || set.camera == 3));
    snap = true;
    toast({"カメラ：" + names[set.camera].ja, "Camera: " + names[set.camera].en}, 0);
    break;
  }
  case Key::Leave: {
    if (routine) { q.routine.action('b', foot); break; }
    Say why;
    if (q.walking) {
      if (q.getIn()) snap = true;
      else toast({"車のそばまで歩いてから F で乗りましょう", "Walk up to your vehicle, then press F"}, 0);
    } else if (!q.getOut(why)) toast(why, 2);
    else snap = true;
    break;
  }
  case Key::Ignition: if (routine) q.routine.action('i', foot); else if (q.ignition()) buzz = std::max(buzz, .55f); break;
  case Key::Shift: if (routine) q.routine.action('s', foot); break;
  case Key::Hand: // with a controller or a wheel one button does whatever comes next
    if (routine && q.routine.quick && (wheelUsed || padUsed || (padOn && !typed))) q.routine.next(foot);
    else if (routine) q.routine.action('r', foot);
    break;
  case Key::Enter: if (auto *v = q.dead() ? nullptr : q.service()) { shop = v, go(Screen::Shop); break; } if (q.dead()) { if (endAt >= 0 && uiClock - endAt > 3) endAt = uiClock - AGAIN; } else if (routine && !examining()) q.routine.autoComplete(); else if (q.job.stage == sim::Job::Offer) q.jobKey(), sound.click(2); else if (q.button() && q.pressButton()) sound.click(2); break;
  case Key::Job:
    if (routine && q.routine.quick) { q.routine.action('i', foot); break; }
    if (q.job.stage == sim::Job::None) toast(q.set.lesson ? Say{"仕事は自由走行で受けられます", "Jobs are offered in free driving"} : Say{"いまは仕事がありません。走っていると依頼が来ます", "No job right now. One will come while you drive"}, 0);
    else q.jobKey(), sound.click(1);
    break;
  case Key::Horn: if (q.walking && !q.greet()) toast({"近くに人がいません", "Nobody is close enough to greet"}, 0); break;
  case Key::IndR: if (auto *v = q.service()) { shop = v, go(Screen::Shop); break; } if (q.walking) { if (q.pressButton()) sound.click(2); else toast({"お店・自販機・給油機・押しボタンのそばで使えます", "Works beside a shop till, a vending or petrol machine, a phone, or a crossing button"}, 0); } else q.setIndicator(q.indicator == 2 ? 0 : 2); break;
  case Key::IndL: if (!q.walking) q.setIndicator(q.indicator == 1 ? 0 : 1); break;
  case Key::Lights: q.setLights(q.lights ? 0 : 1); break;
  case Key::High: q.setLights(q.lights == 2 ? 1 : 2); break;
  case Key::BackCam: // only for parking, and only when you ask for it
    if (mine.bike) { toast({"バックカメラは車だけです", "Only cars have a back camera"}, 0); break; }
    backCam = !backCam;
    toast(backCam ? Say{"駐車用バックカメラ：オン（P で切る）", "Parking camera on (P: off)"} : Say{"駐車用バックカメラ：オフ", "Parking camera off"}, 0);
    break;
  case Key::Reset: q.reset(); snap = true; break;
  case Key::Reverse: q.toggleReverse(); break;
  case Key::GearUp: q.shift(1); break;
  case Key::GearDown: q.shift(-1); break;
  case Key::Time: if (lesson < 0) set.time = q.set.time = (q.set.time + 1) % 5, applyEnv(q.set.time, q.set.weather); break;
  case Key::Weather: if (lesson < 0) {
    static const int NEXT[6] = {4, 5, 3, 0, 1, 2}; // clear, cloudy, rain, storm, fog, snow
    set.weather = q.set.weather = q.traffic.weather = NEXT[q.set.weather], applyEnv(q.set.time, q.set.weather, true);
  } break;
  default: break;
  }
}

/** The camera of a two-wheeler: higher and a little further back where the fairing would hide the road. */
static float riderLift(const std::string &v) { return v == "cruiser-1300" ? .26f : v == "motorcycle" || v == "sport-1000" ? .10f : .06f; }
static float riderBack(const std::string &v) { return v == "cruiser-1300" ? -.10f : v == "motorcycle" || v == "sport-1000" ? -.04f : 0; }

/** What goes out to other hardware: vibration in the controller, dashboards and motion platforms. */
void Game::hardwareOut(float dt) {
  sim::Drive &q = *d;
  buzz *= std::exp(-dt * 7);
  rumbleLow = rumbleHigh = 0;
  if (dt <= 0) return;
  if (set.vibrate && padUsed && !q.walking) {
    const float slip = (q.car.abs || q.car.wheelspin || (q.car.grip > .97 && q.car.speed() > 3)) ? .35f : 0;
    rumbleLow = buzz, rumbleHigh = std::max(slip, buzz * .6f);
  }
  if (set.telemetry && !q.walking) links.send(q, uiClock);
}
float Game::wheelForce() const {
  if (!wheel.on || !d) return 0;
  return wheel.force * (playing() && !d->walking ? .35f + .65f * std::min(1.f, (float)d->car.speed() / 22) : .3f);
}
void Game::hardware(const std::vector<sim::RawPad> &pads, float dt) {
  using sim::Act;
  rigsWas = std::move(rigs), rigs = pads;
  if (loading()) return;
  const sim::RawPad *w = rig(), *before = nullptr;
  if (w) for (auto &p : rigsWas) if (p.key == w->key) before = &p;
  if (learning) {
    learn.update(rigs, dt);
    if (learn.step == sim::WheelLearner::Done) learning = false, learn.apply(wheel), saveWheel(), sound.click(2);
  }
  if (clutchLearn.update(rigs, wheel)) saveWheel(), sound.click(2);
  wheelNow = wheelIn.read(wheel, rigs, d && d->car.manual);
  if (w && greeted != w->key) {
    greeted = w->key, saveWheel();
    toast(wheel.ready ? Say{"ハンドルを接続しました：" + w->name, "Steering wheel connected: " + w->name} : Say{"ハンドルを接続しました。設定 › ハンドルでペダルを登録してください", "Steering wheel connected. Set up its pedals in Options › Steering wheel"}, 1);
  } else if (!w) greeted.clear(), wheelUsed = false;
  if (!w) return;
  auto fresh = [&](int b) { return w->button[b] && before && !before->button[b]; };
  if (screen == Screen::Wheel) { // buttons are shown or assigned here, they do nothing else
    if (assign >= 0) for (int b = 0; b < sim::BUTTONS; b++) if (fresh(b)) { wheel.assign((Act)assign, b), assign = -1, saveWheel(), sound.click(2); break; }
    return;
  }
  if (!playing()) {
    static const Key N[4] = {Key::Up, Key::Right, Key::Down, Key::Left};
    for (int i = 0; i < 4; i++) if (fresh(sim::HAT + i)) key(N[i], true), key(N[i], false);
    for (auto &[a, down] : wheelNow.edges) {
      Key k = a == Act::Ok || a == Act::Reverse ? Key::Enter : a == Act::Pause || a == Act::Camera ? Key::Back : a == Act::GearUp || a == Act::IndR ? Key::Next : a == Act::GearDown || a == Act::IndL ? Key::Prev : Key::Count;
      if (k != Key::Count && down) key(k, true), key(k, false);
    }
    return;
  }
  static const std::pair<Act, Key> M[] = {{Act::IndL, Key::IndL}, {Act::IndR, Key::IndR}, {Act::GearUp, Key::GearUp}, {Act::GearDown, Key::GearDown}, {Act::Reverse, Key::Reverse}, {Act::Hand, Key::Hand}, {Act::Horn, Key::Horn}, {Act::Camera, Key::Camera}, {Act::RearCam, Key::BackCam},
      {Act::LookL, Key::LookL}, {Act::LookR, Key::LookR}, {Act::LookB, Key::LookB}, {Act::Lights, Key::Lights}, {Act::High, Key::High}, {Act::Leave, Key::Leave}, {Act::Reset, Key::Reset}, {Act::Map, Key::Map}, {Act::Ok, Key::Enter}, {Act::Pause, Key::Pause}};
  for (auto &[a, down] : wheelNow.edges)
    for (auto &[from, to] : M) if (from == a) key(to, down);
  if (d->car.manual && wheelNow.gear != 99 && wheelNow.gear != d->car.mt && uiClock > gearAt) gearAt = uiClock + .06, d->shift(wheelNow.gear > d->car.mt ? 1 : -1);
}

// ── Cameras ────────────────────────────────────────────────────────────────

int Game::cam() const { return mine.bike && (set.camera == 2 || set.camera == 3) ? 1 : set.camera; }
bool Game::inside() const { int c = cam(); return screen == Screen::Drive || still() ? c >= 1 && c <= 3 : false; }
static float mixAngle(float a, float b, float k) { return a + (float)sim::wrap(b - a) * k; }

/** From what the camera looks at towards the camera: stops in front of a building. Comes closer at once, goes back gently. */
float3 Game::clear(float3 from, float3 to, float dt) {
  float free = 1;
  const float3 r = to - from;
  for (auto &b : blocks) {
    float t0 = 0, t1 = 1;
    for (int k = 0; k < 3 && t0 <= t1; k++) {
      if (std::abs(r[k]) < 1e-5f) { if (from[k] < b.lo[k] || from[k] > b.hi[k]) t1 = -1; continue; }
      float a = (b.lo[k] - from[k]) / r[k], c = (b.hi[k] - from[k]) / r[k];
      t0 = std::max(t0, std::min(a, c)), t1 = std::min(t1, std::max(a, c));
    }
    if (t0 <= t1 && t0 > 0) free = std::min(free, t0);
  }
  free = std::max(.12f, free);
  room = snap || free < room ? free : room + (free - room) * (1 - std::exp(-dt * 3));
  return from + r * room;
}
void Game::camera(float dt, float aspect, float alpha) {
  sim::Drive &q = *d;
  float x = (float)(q.prev.x + (q.car.pos.x - q.prev.x) * alpha), z = (float)(q.prev.z + (q.car.pos.z - q.prev.z) * alpha);
  float yaw = (float)(q.prev.yaw + sim::wrap(q.car.yaw - q.prev.yaw) * alpha), y = (float)(q.prevHeight + (q.car.height - q.prevHeight) * alpha);
  float v = (float)q.car.speed();
  auto put = [&](float3 p, float3 at, float f, float nearZ, float3 up = {0, 1, 0}, bool soft = true) {
    fov = snap || !soft ? f : fov + (f - fov) * std::min(1.f, dt * 6);
    if (float low = (float)map.land(p.x, p.z) + .3f; p.y < low) p.y = low;
    if (q.dead() && endAt >= 0) { // thrown about, and down to the ground
      const float e = (float)(uiClock - endAt), k = std::exp(-e * 2.6f), down = std::min(1.f, e / .9f), s = down * down * (3 - 2 * down);
      const float3 f = normalize(at - p), r = normalize(cross(f, up));
      const float3 jolt = r * (std::sin(e * 47) * .09f * k) + up * (std::sin(e * 61 + 1) * .08f * k);
      if (q.walking) {
        const float ground = (float)q.walker.y + .22f;
        const float3 to(p.x, ground, p.z);
        p += (to - p) * s, at = p + normalize(f + float3(0, .35f * s, 0)), up = normalize(up * (1 - .92f * s) + r * s);
      } else up = normalize(up + r * (s * (inside() ? .55f : .12f)));
      p += jolt, at += jolt * -3.f;
    }
    eye = p;
    G.cam->setProjection(fov, aspect, nearZ, 3500, Camera::Fov::VERTICAL);
    G.cam->lookAt(double3(p), double3(at), double3(up));
  };
  camTime += dt;
  G.backOn = false;
  if (watch) return put(float3(watchFrom), float3(watchAt), 55, .1f, {0, 1, 0}, false);
  if (screen != Screen::Drive && !still()) {
    // Menu: circle slowly round your vehicle, which stands to the right of the menu.
    float a = yaw + 0.75f + 0.09f * camTime, r = (screen == Screen::Garage ? 1.35f : 1.65f) * std::max(3.2f, mine.bike ? 2.6f : (float)q.par.length);
    float3 c(x, y + 0.75f, z), p = c + float3(std::sin(a) * r, 0.85f + 0.25f * std::sin(camTime * 0.2f), std::cos(a) * r);
    float3 f = normalize(c - p), right = normalize(cross(f, float3(0, 1, 0)));
    put(p, c - right * r * 0.22f, 42, 0.1f);
    snap = true;
    return;
  }
  G.backOn = false;
  if (snap) smoothYaw = yaw, smoothY = y, head = {0, 0, 0};
  float lookT = (keys[(int)Key::LookL] ? 1.25f : 0) - (keys[(int)Key::LookR] ? 1.25f : 0) + (keys[(int)Key::LookB] ? 2.5f : 0) + mouseYaw;
  const Links::Head &hd = links.head(set.headTrack, uiClock); // a head tracker turns the driver's head
  lookT += hd.yaw;
  lookYaw = snap ? lookT : lookYaw + (lookT - lookYaw) * (1 - std::exp(-dt * 7));
  lookPitch += (mousePitch + hd.pitch - lookPitch) * (1 - std::exp(-dt * 7));
  q.headYaw = lookT;
  mouseYaw *= std::exp(-dt * 0.8f), mousePitch *= std::exp(-dt * 0.8f);
  auto dir = [](float yw, float p) { return float3(std::sin(yw) * std::cos(p), std::sin(p), std::cos(yw) * std::cos(p)); };
  if (q.walking) {
    float wy = (float)q.walker.yaw;
    smoothYaw = snap ? wy : mixAngle(smoothYaw, wy, 1 - std::exp(-dt * 6));
    float3 p((float)q.walker.pos.x, (float)q.walker.y, (float)q.walker.pos.z);
    const bool indoors = map.inStore(q.walker.pos); // the walls would hide you
    if (footCam && !indoors) put(clear(p + float3(0, 1.6f, 0), p + float3(0, 2.0f, 0) - dir(smoothYaw + lookYaw, 0) * 3.4f, dt), p + float3(0, 1.35f, 0) + dir(smoothYaw + lookYaw, 0) * 2, 55, 0.1f);
    else {
      float bob = std::sin((float)q.walker.phase * 4.2f) * 0.02f * std::min(1.f, std::abs((float)q.walker.v));
      float3 e = p + float3(0, 1.6f + bob, 0);
      put(e, e + dir(wy + lookYaw, lookPitch - 0.05f), 66, 0.05f);
    }
    snap = false;
    return;
  }
  smoothYaw = mixAngle(smoothYaw, yaw, 1 - std::exp(-dt * 4.5f));
  smoothY += (y - smoothY) * (1 - std::exp(-dt * 8));
  const mat4f &B = mine.bodyMatrix();
  float roll = seenRoll;
  float pitch = (float)(q.car.pitch + q.car.slope);
  auto upOf = [&](float yw, float k) { float3 l(std::cos(yw), 0, -std::sin(yw)); return normalize(float3(0, std::cos(roll * k), 0) - l * std::sin(roll * k)); };
  int c = cam();
  float len = (float)q.par.length, sp = std::min(v, 30.f);
  float3 at(x, y, z);
  if (c == 0 || c == 7) {
    float dist = (c ? 11.5f : 6.4f) + sp * (c ? .06f : .035f), a = smoothYaw + lookYaw;
    if (mine.bike) dist *= .72f;
    float3 p = float3(x, smoothY + (c ? 4.6f : mine.bike ? 2.1f : 2.35f), z) - dir(a, 0) * dist;
    put(clear(float3(x, smoothY + 1.6f, z), p, dt), float3(x, smoothY + 1.0f, z) + dir(a, 0) * 3.5f, (c ? 50 : 48) + sp * .25f, .1f);
  } else if (c == 1) {
    float3 to(mine.bike ? 0 : -(float)q.car.ayLat * .004f, std::sin(camTime * 23) * .0015f * std::min(v / 15, 1.f), -(float)q.car.axLong * .005f);
    if (!mine.bike) to.x += std::sin(lookYaw) * .03f, to.z += std::abs(std::sin(lookYaw)) * .08f;
    head += (to - head) * (1 - std::exp(-dt * 6));
    // Both door mirrors belong in the picture, whole: the seat goes back as far as this car needs, then the view widens.
    float bias = 0, hf = 1.745f, seat = 0, most = 2 * std::atan(std::tan(39.f / 57.2958f) * std::max(aspect, .5f));
    if (!mine.bike && mine.mirrorAt.size() >= 2) {
      // Here the door pillar would come in front of the right mirror
      static const std::map<int, float> ROOM = {{4, .07f}, {7, .03f}, {9, -.10f}, {11, .01f}};
      auto it = ROOM.find(set.vehicle);
      float room = it == ROOM.end() ? .27f : it->second;
      for (seat = std::min(0.f, room);; seat += .02f) {
        float lo = 9, hi = -9;
        for (auto &m : mine.mirrorAt)
          for (float edge : {-.10f, .16f}) { // the inner and outer edge of the glass
            float an = std::atan2(m.x + (m.x > 0 ? edge : -edge) - mine.eye.x, m.z - mine.eye.z + seat);
            lo = std::min(lo, an), hi = std::max(hi, an);
          }
        bias = std::max(-.36f, std::min(.36f, (lo + hi) / 2)), hf = 2 * (std::max(hi - bias, bias - lo) + .02f);
        if (hf < most || seat + .02f > room) break;
      }
      hf = std::max(1.6f, hf) * (.86f + .28f * set.wide);
    }
    const float3 lift(0, set.seat + (mine.bike ? riderLift(shownVehicle) : 0), mine.bike ? riderBack(shownVehicle) : 0);
    float3 p = xform(B, mine.eye + lift + head + (set.headTrack ? float3(hd.x, hd.y, hd.z) : float3(0)) - float3(0, 0, seat));
    float tilt = mine.bike ? std::max(q.par.kind == sim::Kind::Bicycle ? .17f : .11f, mine.gripDip - .5f) : .10f;
    float a = yaw + lookYaw + bias, pt = pitch - tilt - (mine.bike ? 0 : .10f * std::abs(std::sin(lookYaw))) + lookPitch;
    float vf = 2 * std::atan(std::tan(hf / 2) / std::max(aspect, .5f)) * 57.2958f;
    put(p, p + dir(a, pt), std::max(46.f, std::min(102.f, vf)) + (mine.bike ? 0 : 12) * std::abs(std::sin(lookYaw)), .05f, upOf(a, 1));
  } else if (c == 2 || c == 3) {
    bool rear = c == 3;
    float s = mine.flip ? -1.f : 1.f;
    float3 p = xform(B, rear ? float3(0, mine.eye.y + .04f, mine.eye.z - .78f) : float3(-mine.eye.x, mine.eye.y, mine.eye.z - .05f));
    float a = yaw + lookYaw - (rear ? 0 : .22f * s);
    put(p, p + dir(a, pitch - (rear ? .09f : .12f) + lookPitch), rear ? 64 : 66, .05f, upOf(a, 1));
  } else if (c == 4 || c == 5) {
    static const std::map<int, float> LONG = {{2, .42f}, {3, .3f}, {4, .4f}, {6, .5f}, {8, .4f}, {9, .6f}, {10, .42f}}; // the windscreen reaches further forward
    auto far = LONG.find(set.vehicle);
    float3 p = xform(B, c == 4 ? float3(0, mine.eye.y + (mine.bike ? .12f : .06f), mine.eye.z + (mine.bike ? .55f : 1.05f + (far == LONG.end() ? 0 : far->second))) : float3(0, .6f, (float)q.par.bodyCentre + len / 2 + .05f));
    put(p, p + dir(yaw + lookYaw, pitch - (c == 4 ? .06f : .02f)), c == 4 ? 62 : 68, .05f, upOf(yaw, 1));
  } else if (c == 6) {
    float3 p = xform(yawAt(x, smoothY, z, yaw), float3((float)q.par.width / 2 + .85f, 1.05f, -len / 2 - .9f));
    put(p, p + dir(yaw - .12f, -.14f), 60, .05f);
  } else if (c == 8) put(clear(float3(x, smoothY + 1.6f, z), float3(x, smoothY + 21, z) - dir(smoothYaw, 0) * 24.f, dt), float3(x, smoothY, z) + dir(smoothYaw, 0) * 9.f, 52, .5f);
  else if (c == 9) {
    float a = smoothYaw + 2.36f + camTime * .12f;
    put(clear(float3(x, smoothY + 1.4f, z), float3(x + std::sin(a) * 7.5f, smoothY + 1.4f, z + std::cos(a) * 7.5f), dt), at + float3(0, .7f, 0), 44, .1f);
  } else put(float3(x, y + 85, z), float3(x, y, z), 55, 1, {0, 0, -1});
  snap = false;
}

// ── One frame ──────────────────────────────────────────────────────────────

void Game::updateWorld(float dt, float alpha) {
  sim::Drive &q = *d;
  auto &c = q.car;
  MyVehicle::Frame f;
  f.at = float3((float)(q.prev.x + (c.pos.x - q.prev.x) * alpha), (float)(q.prevHeight + (c.height - q.prevHeight) * alpha), (float)(q.prev.z + (c.pos.z - q.prev.z) * alpha));
  f.yaw = (float)(q.prev.yaw + sim::wrap(c.yaw - q.prev.yaw) * alpha);
  f.pitch = (float)c.pitch, f.slope = (float)c.slope;
  if (mine.bike) {
    float to = -std::max(-.65f, std::min(.65f, (float)std::atan(c.vx * c.yawRate / 9.81)));
    lean = snap ? to : lean + (to - lean) * (1 - std::exp(-dt * 5));
    // A rider keeps the head upright: from the saddle the bars stay in the middle and the horizon nearly level.
    bool rider = cam() == 1 && inside() && !q.walking;
    seenRoll = rider ? std::max(-.07f, std::min(.07f, lean * .16f)) : lean;
  } else seenRoll = (float)c.roll;
  f.roll = seenRoll;
  f.spinF = (float)c.spinF, f.spinR = (float)c.spinR, f.steer = (float)c.steerAngle, f.wheel = (float)q.last.steer;
  if (q.last.throttle > .05 && screen == Screen::Drive) crankA += c.vx > .2 ? (float)(c.vx / q.par.wheelRadius / 2.2) * dt : 3 * dt;
  f.crank = crankA, f.speed = (float)c.speed();
  f.inside = inside() && !q.walking;
  f.helmet = !q.hasRoutine || q.routine.belt;
  bool menu = screen != Screen::Drive && !still();
  f.onFoot = q.walking || (menu && !mine.bike);
  if (menu) f.onFoot = true;
  f.own = cam() == 1, f.passenger = cam() == 2;
  f.brake = c.brake > .05 && q.par.kind != sim::Kind::Bicycle && !menu;
  f.reverse = c.gear == 'R' && !q.walking;
  f.blink = (int)std::floor(q.time * 2.5) % 2 == 0;
  f.indicator = q.indicator, f.lights = menu ? (G.env.night() > .2f ? 1 : 0) : q.lights, f.t = q.time;
  mine.update(f);
  others.update(q, alpha, dt, eye, G.env.raining() || G.env.weather == Weather::Snow, G.env.night());
  float3 foot((float)q.walker.pos.x, (float)q.walker.y, (float)q.walker.pos.z);
  me.update(q.walking, foot, (float)q.walker.yaw, (float)q.walker.v, dt, !footCam || map.inStore(q.walker.pos));
  // Lamps of the signals
  const sim::Vec2 seen{eye.x, eye.z};
  G.shelter(eye.y - map.land(seen) < 4.6 && (map.inStore(seen) || map.service(seen, sim::Service::Fuel, 5.6)));
  G.roof((float)map.inTunnel(q.walking ? q.walker.pos : q.car.pos));
  world.update(q.time, eye, [&](const std::string &k) {
    size_t a = k.find('|'), b = k.find('|', a + 1);
    std::string id = k.substr(0, a), g = k.substr(a + 1, b - a - 1), w = k.substr(b + 1);
    if (id == "flash") return std::fmod(q.time, 1) < .5;
    if (id == "ped") {
      size_t i = (size_t)atoi(g.c_str());
      if (i >= q.people.links.size()) return false;
      int s = q.people.signalFor(q.people.links[i], q.time);
      return w == "stop" ? s <= 0 : s == 2 || (s == 1 && (int)std::floor(q.time * 2) % 2 == 0);
    }
    auto it = map.signals.find(id);
    if (it == map.signals.end()) return false;
    int gi = g == "B";
    if (w == "arrow") return it->second.arrow(gi, q.time);
    if (w == "ahead") return it->second.arrow(gi, q.time, 3);
    auto as = it->second.aspect(gi, q.time);
    return w == "green" ? as == sim::Aspect::Green : w == "yellow" ? as == sim::Aspect::Yellow : as == sim::Aspect::Red;
  });
  extras.update(q, map, eye, q.time);
  special.update(q, alpha, eye, G.env.night());
  // Where the lesson or the job wants you
  sim::Vec2 t;
  bool on = screen == Screen::Drive && q.set.lesson && q.course.status == 0 && !(q.hasRoutine && !q.routine.complete()) && q.course.target(t);
  bool work = screen == Screen::Drive && !q.set.lesson && !q.walking && q.job.stage >= sim::Job::Fetch;
  if (work) t = q.job.target(), on = true;
  const sim::Service *pump = screen == Screen::Drive && !q.walking && !work && q.lowFuel() ? map.service(q.car.pos, sim::Service::Fuel) : nullptr;
  if (pump) t = pump->p, on = true;
  G.show(beacon, on);
  if (on) {
    float pulse = 1 + .08f * std::sin(clock * 4);
    G.setPose(beacon, mat4f::translation(float3((float)t.x, (float)map.groundHeight(t), (float)t.z)) * mat4f::scaling(float3(pulse, 1, pulse)));
    float b = G.env.daylight() ? .9f : .25f;
    beaconMi->setParameter("baseColor", float4((pump ? float3(1, .65f, .05f) : work ? float3(.05f, .8f, .65f) : float3(1, .35f, .05f)) * b, 1));
  }
  if (f.inside && uiClock - dashAt > .08) {
    dashAt = uiClock;
    DashState s;
    s.kmh = c.speed() * 3.6, s.rpm = q.engineOn() ? c.rpm : 0, s.limit = q.loc.limit, s.throttle = q.last.throttle, s.gear = q.gear(), s.indicator = q.indicator, s.lights = q.lights, s.blink = f.blink, s.hand = q.last.handbrake;
    if (q.set.lesson) s.line1 = ui::t(q.set.lesson->title), s.line2 = q.course.cur() ? ui::t(q.course.cur()->say) : "";
    else {
      auto *r = map.road(q.loc.road);
      s.line1 = r ? r->name : ui::t(MAPS[placeNow].name);
      s.line2 = ui::t("Free drive", "自由走行");
    }
    s.on = q.powered();
    s.map = [&](Paint &p, int w, int h) { screenMap(p, w, h, q); };
    mine.dash(s);
  }
}
void Game::sounds() {
  sim::Drive &q = *d;
  Sound::Frame f;
  const double gone = q.dead() && endAt >= 0 ? uiClock - endAt : 0;
  f.active = screen == Screen::Drive && gone < .3;
  f.menu = !f.active && screen != Screen::Drive && screen != Screen::Paused && screen != Screen::Quiz && screen != Screen::Data && screen != Screen::Atlas && screen != Screen::Shop, f.music = set.music;
  f.walk = q.walking ? (float)std::abs(q.walker.v) : 0;
  f.vehicle = q.set.vehicle;
  f.engineOn = q.engineOn() && q.par.kind != sim::Kind::Bicycle;
  f.inCar = inside() && !q.walking && !mine.bike;
  f.rain = G.flakes ? 0 : G.fall * (G.env.weather == Weather::Storm ? 2.1f : 1), f.wind = G.env.weather == Weather::Storm ? 1 : 0;
  for (size_t i = thunderAt.size(); i-- > 0;) if (uiClock > thunderAt[i]) sound.thunder(f.active ? f.inCar ? .6f : 1 : 0), thunderAt.erase(thunderAt.begin() + (long)i);
  f.kmh = (float)q.car.speed() * 3.6f, f.throttle = (float)q.last.throttle, f.rpm = (float)q.car.rpm, f.brake = (float)q.car.brake, f.grip = (float)q.car.grip;
  f.blink = q.indicator ? (int)std::floor(q.time * 2.5) % 2 == 0 : -1;
  sim::Vec2 L = q.walking ? q.walker.pos : q.car.pos;
  double yaw = q.walking ? q.walker.yaw : q.car.yaw;
  int walkers = 0;
  double nearest = 99;
  for (auto &l : q.people.links) {
    if (l.signal.empty()) continue;
    double dd = dist((l.kerb[0] + l.kerb[1]) * .5, L);
    if (dd > 70 || q.people.signalFor(l, q.time) != 2) continue;
    float v = (float)((1 - dd / 70) * (1 - dd / 70));
    bool ns = std::abs(l.kerb[0].x - l.kerb[1].x) < std::abs(l.kerb[0].z - l.kerb[1].z);
    (ns ? f.piyo : f.cuckoo) = std::max(ns ? f.piyo : f.cuckoo, v);
  }
  for (auto &p : q.people.peds) {
    double dd = dist({p.pose.x, p.pose.z}, L);
    if (dd < 30) f.crowd += (float)(1 - dd / 30);
    if (dd < 14 && !p.blocked && (p.mode == sim::PedMode::Walk || p.mode == sim::PedMode::Cross)) walkers++, nearest = std::min(nearest, dd);
  }
  f.steps = walkers ? (float)(1 - nearest / 14) : 0;
  std::vector<std::pair<double, const sim::Agent *>> cars;
  for (auto &a : q.traffic.agents) {
    if (a.style == "bicycle") continue;
    double dd = dist({a.pose.x, a.pose.z}, L);
    if (dd < 45) f.traffic += (float)((.25 + a.v / 15) * (1 - dd / 45) * (1 - dd / 45)), cars.push_back({dd, &a});
  }
  std::sort(cars.begin(), cars.end(), [](auto &a, auto &b) { return a.first < b.first; });
  for (size_t i = 0; i < 3 && i < cars.size(); i++) {
    auto &a = *cars[i].second;
    double dd = cars[i].first, dx = a.pose.x - L.x, dz = a.pose.z - L.z;
    auto &n = f.near[i];
    n.engine = engineOfStyle(a.style);
    float load = std::max(0.f, std::min(1.f, .15f + (float)a.acc / 2.5f)), kmh = (float)a.v * 3.6f;
    double towards = dd > 1 ? -(dx * std::sin(a.pose.yaw) * a.v + dz * std::cos(a.pose.yaw) * a.v) / dd : 0;
    n.rpm = soundRpm(n.engine, (float)sim::wheelRpm(sim::autoGear(kmh, load), kmh), load, kmh) * (1 + (float)towards / 343);
    n.load = load, n.run = 1;
    n.gain = (float)(.5 * std::pow(1 - dd / 45, 1.5) / (1 + dd / 7));
    n.pan = dd > .5 ? (float)std::max(-.85, std::min(.85, -(dx * std::cos(yaw) - dz * std::sin(yaw)) / dd)) : 0;
  }
  if (auto &R = q.railway; R.has) {
    for (auto &c : R.crossings)
      if (c.closed) if (double dd = dist(c.c, L); dd < 75) f.bell = std::max(f.bell, (float)((1 - dd / 75) * (1 - dd / 75)));
    const sim::Train *T = nullptr;
    int k = 0;
    if (double dd = R.nearest(L, T, k, true); dd < 90) f.train = (float)((1 - dd / 90) * (1 - dd / 90) * std::min(1.0, .15 + T->v / 15)), f.trainV = (float)T->v;
  }
  if (q.police.active() && q.police.out) if (double dd = dist(q.police.pose.p(), L); dd < 220) f.siren = (float)((1 - dd / 220) * (1 - dd / 220));
  for (auto &a : q.traffic.agents)
    if (a.call) if (double dd = dist(a.pose.p(), L); dd < 160) f.peepo = std::max(f.peepo, (float)((1 - dd / 160) * (1 - dd / 160)));
  f.horn = keys[(int)Key::Horn] && screen == Screen::Drive && !q.walking ? (q.par.kind == sim::Kind::Bicycle ? 3 : q.par.kind == sim::Kind::Car ? 1 : 2) : 0;
  q.horn = f.horn != 0;
  // Over the limit: a beep that goes on until you slow down
  bool over = f.active && !examining() && (tells() & 1) && !q.walking && q.par.kind != sim::Kind::Bicycle && q.loc.limit > 0 && f.kmh > q.loc.limit + 1;
  if (!over) beepAt = uiClock + .4;
  else if (uiClock > beepAt) beepAt = uiClock + 1.3, sound.click(5);
  sound.voiceVolume = set.voice * std::min(1.f, set.volume * 1.25f);
  sound.update(f, set.volume, set.engine, set.effects);
}
void Game::frame(float dt, float w, float h, float scale) {
  dt = std::min(dt, .1f);
  uiClock += dt;
  ImGuiIO &io = ImGui::GetIO();
  io.DisplaySize = {w, h};
  io.DisplayFramebufferScale = {scale, scale};
  io.DeltaTime = std::max(dt, .0005f);
  ImGui::NewFrame();
  ui::begin(w, h);
  if (loading()) {
    drawLoading();
    ImGui::Render();
    G.uiDraw(ImGui::GetDrawData());
    G.frame(uiClock, eye, {}, shot.empty() ? nullptr : &shot);
    if (tick++ > 1) loadStep();
    if (!loading()) shot.clear();
    pad = {};
    return;
  }
  if (!named) named = true, sound.logo();
  if (goingTo >= 0) { // on the way to another map
    drawLoading();
    ImGui::Render();
    G.uiDraw(ImGui::GetDrawData());
    G.frame(uiClock, eye, {}, nullptr);
    if (goingTick++ > 2) {
      loadPlace(goingTo);
      makeDrive(-1, true);
      goingTo = -1;
      auto f = std::move(arrived);
      f();
    }
    pad = {};
    return;
  }
  sim::Drive &q = *d;
  bool live = screen == Screen::Drive, menu = !live && !still();
  float alpha = 1;
  if (live || menu) {
    if (live) {
      q.keys = {keys[(int)Key::Up], keys[(int)Key::Down], keys[(int)Key::Left], keys[(int)Key::Right], keys[(int)Key::Hand], keys[(int)Key::Shift]};
      if (padOn && (std::abs(padSteer) > .06f || padGas > .05f || padBrake > .05f)) padUsed = true;
      if (q.keys.any()) padUsed = false;
      q.analogOn = padOn && padUsed && !q.walking;
      if (wheelNow.present && wheelNow.moved) wheelUsed = true, padUsed = false;
      if (keys[(int)Key::Up] || keys[(int)Key::Down] || keys[(int)Key::Left] || keys[(int)Key::Right]) wheelUsed = false;
      if (wheelUsed && wheelNow.present && !q.walking) {
        q.analogOn = true;
        q.analog.throttle = wheelNow.gas, q.analog.brake = wheelNow.brake, q.analog.steer = wheelNow.steer, q.analog.handbrake = keys[(int)Key::Hand], q.analog.gear = q.car.gear;
      } else if (q.analogOn) q.analog.throttle = padGas, q.analog.brake = padBrake, q.analog.steer = -padSteer * std::abs(padSteer), q.analog.handbrake = keys[(int)Key::Hand], q.analog.gear = q.car.gear;
      if (q.analogOn) q.analog.clutch = std::max(wheelNow.present ? (double)wheelNow.clutch : 0., q.shaper.step(q.keys, dt).clutch);
    } else q.keys = {false, true, false, false, true};
    if (menu) { // the town goes on while you read the menu; your vehicle stays parked
      double k = std::min((double)dt, .05);
      acc += k;
      while (acc >= sim::Drive::DT) {
        sim::Vehicle keep = q.car;
        q.step();
        q.car = keep, q.prev = {keep.pos.x, keep.pos.z, keep.yaw};
        acc -= sim::Drive::DT;
      }
    } else {
      acc += std::min((double)dt, .1) * simSpeed * (q.dead() ? .22 : 1); // a fatal accident goes by slowly
      while (acc >= sim::Drive::DT) {
        q.step(), acc -= sim::Drive::DT;
        if (rec) rec->step(q);
      }
    }
    alpha = (float)(acc / sim::Drive::DT);
    clock += dt;
  }
  updateWorld(live || menu ? dt : 0, alpha);
  camera(live || menu ? dt : 0, w / h, alpha);
  sounds();
  prepareSounds();
  if (backCam && live && (q.walking || q.car.vx * 3.6 > 15)) backCam = false; // parking is over
  hardwareOut(live ? dt : 0);
  if (live) keepFuel();
  if (live && examining() && q.course.status == 0 && (q.dead() || q.ended())) { // an accident ends the exam as well
    q.course.status = 2, q.course.score = 0;
    if (q.course.failReason.en.empty()) q.course.failReason = q.death == sim::Drive::Death::Train ? Say{"踏切事故", "Accident on a level crossing"} : q.police.state == sim::Police::Arrested ? Say{"逮捕されたため試験中止", "Arrested: the exam is over"} : q.dry ? Say{"燃料切れ", "Out of fuel"} : Say{"事故のため試験中止", "The exam ended with an accident"};
  }
  if (live && examining() && q.course.status != 0) { // practical over: the theory comes next, whatever the result
    if (endAt < 0) endAt = uiClock, sound.click(q.course.status == 1 ? 2 : 3);
    if (uiClock - endAt > 4) leave([this] { beginTheory(); });
  } else if (live && q.dead()) { // the picture goes black, and the drive begins again by itself
    if (endAt < 0) {
      endAt = uiClock, sound.hush();
      if (set.effects) sound.fatal((float)q.hitSpeed, q.death == sim::Drive::Death::Train);
    }
    if (uiClock - endAt > AGAIN) leave([this] { startDrive(lesson); });
  } else if (live && q.set.lesson && (q.course.status != 0 || q.ended())) {
    if (endAt < 0) endAt = uiClock, sound.click(q.course.status == 1 ? 2 : 3);
    if (uiClock - endAt > 3.2) {
      quiz = q.course.status == 1 ? sim::questions(map, lessons, lessons[(size_t)lesson], rng) : std::vector<sim::Question>{};
      quizAt = quizWrong = 0, quizPick = -1;
      if (quiz.empty()) leave([this] { go(Screen::Results); });
      else go(Screen::Quiz);
    }
  } else if (live && q.ended()) {
    if (endAt < 0) endAt = uiClock, sound.click(3);
    if (uiClock - endAt > 3) leave([this] { go(Screen::Results); });
  }
  if ((pad.fwd || forwardClick) && assign < 0 && screen != Screen::Drive) goForward();
  forwardClick = false;
  switch (screen) {
  case Screen::Main: menuMain(); break;
  case Screen::Lessons: menuLessons(); break;
  case Screen::Garage: menuGarage(); break;
  case Screen::Setup: menuSetup(); break;
  case Screen::Options: menuOptions(); break;
  case Screen::Controls: menuControls(); break;
  case Screen::Credits: menuCredits(); break;
  case Screen::Drive: if (!bare) drawHud(); break;
  case Screen::Paused: menuPause(); break;
  case Screen::Quiz: menuQuiz(); break;
  case Screen::Results: menuResults(); break;
  case Screen::Maps: menuMaps(); break;
  case Screen::Wheel: menuWheel(); break;
  case Screen::Data: menuData(); break;
  case Screen::Atlas: menuAtlas(); break;
  case Screen::Shop: menuShop(); break;
  case Screen::Exam: menuExam(); break;
  case Screen::Theory: menuTheory(); break;
  case Screen::Verdict: menuVerdict(); break;
  case Screen::Update: menuUpdate(); break;
  }
  if (ui::chose) sound.click(1);
  else if (ui::moved) sound.click(0);
  if (screen != Screen::Drive) ui::cursor();
  if (set.fps) text(bold, 16, W / S - 14, 8, rgb(GREEN), I(fps) + " fps", 1, 0, true);
  pad = {};
  io.MouseWheel = 0;
  ImGui::Render();
  G.uiDraw(ImGui::GetDrawData());
  bool showMirrors = inside() && !q.walking && live;
  int every = G.quality == 2 ? 1 : G.quality == 1 ? 2 : 4;
  mine.aimMirrors(showMirrors && (cam() == 1 || cam() == 2), tick % every == 0, tick / every, set.mirrorYaw, set.mirrorPitch);
  tick++;
  if (screen == Screen::Drive && d->set.change && uiClock - veilAt > .8) applyEnv(d->set.time, d->set.weather, true); // in the middle of the dip
  if (G.drift(std::min(dt, .1f))) thunderAt.push_back(uiClock + .7 + 2.6 * (rand() % 100) / 100.);
  bool drawn = G.frame(uiClock, eye, mine.mirrors, shot.empty() ? nullptr : &shot);
  static double since = nowSeconds();
  static int n = 0;
  if (drawn) shot.clear(), n++;
  if (double now = nowSeconds(); now - since > .5) fps = (float)(n / (now - since)), n = 0, since = now;
}
