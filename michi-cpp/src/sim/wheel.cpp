#include "wheel.h"
#include <algorithm>
#include <cmath>
#include <sstream>

namespace sim {
using B = std::vector<std::pair<Act, int>>;
static const B HATS = {{Act::Lights, HAT}, {Act::LookR, HAT + 1}, {Act::LookB, HAT + 2}, {Act::LookL, HAT + 3}};
static B with(B b) { b.insert(b.end(), HATS.begin(), HATS.end()); return b; }
const std::vector<WheelModel> &wheelModels() {
  static const Pedal Z{2, 1, -1}, RZ{5, 1, -1}, Y{1, 1, -1};
  static const std::vector<WheelModel> M = {
      {"Another wheel", {}, {}, 0, Z, RZ, with({{Act::GearUp, 5}, {Act::GearDown, 4}, {Act::IndR, 5}, {Act::IndL, 4}, {Act::Ok, 0}, {Act::Pause, 9}}), false},
      {"Logitech G29 / G920 / G923", {0x046d}, {0xc24f, 0xc262, 0xc266, 0xc267, 0xc26d, 0xc26e, 0xc268, 0xc272}, 0, Z, RZ,
       with({{Act::GearUp, 4}, {Act::GearDown, 5}, {Act::IndR, 4}, {Act::IndL, 5}, {Act::Reverse, 0}, {Act::Hand, 1}, {Act::Camera, 2}, {Act::Leave, 3}, {Act::RearCam, 7}, {Act::High, 6}, {Act::Ok, 8}, {Act::Pause, 9}, {Act::Reset, 10}, {Act::Map, 11},
             {Act::Horn, 23}, {Act::G1, 12}, {Act::G2, 13}, {Act::G3, 14}, {Act::G4, 15}, {Act::G5, 16}, {Act::G6, 17}, {Act::GR, 18}}), true},
      {"Logitech G25 / G27 / Driving Force GT", {0x046d}, {0xc29b, 0xc299, 0xc29a, 0xc298, 0xc295, 0xca03}, 0, Z, RZ,
       with({{Act::GearUp, 4}, {Act::GearDown, 5}, {Act::IndR, 4}, {Act::IndL, 5}, {Act::Reverse, 0}, {Act::Hand, 1}, {Act::Camera, 2}, {Act::Leave, 3}, {Act::Ok, 8}, {Act::Pause, 9}}), false},
      {"Fanatec CSL DD / GT DD / ClubSport / Podium", {0x0eb7}, {}, 0, Y, Z,
       with({{Act::GearUp, 5}, {Act::GearDown, 4}, {Act::IndR, 5}, {Act::IndL, 4}, {Act::Reverse, 0}, {Act::Hand, 1}, {Act::Camera, 2}, {Act::Leave, 3}, {Act::Ok, 8}, {Act::Pause, 9}}), false},
      {"Thrustmaster T300 / T150 / T248 / TMX / T128", {0x044f}, {}, 0, Z, RZ,
       with({{Act::GearUp, 0}, {Act::GearDown, 1}, {Act::IndR, 0}, {Act::IndL, 1}, {Act::Hand, 2}, {Act::Leave, 3}, {Act::Reverse, 4}, {Act::Camera, 5}, {Act::Ok, 8}, {Act::Pause, 9}}), false},
      {"MOZA R3 / R5 / R9 / R12", {0x346e}, {}, 0, {2, -1, 1}, {3, -1, 1},
       with({{Act::GearUp, 5}, {Act::GearDown, 4}, {Act::IndR, 5}, {Act::IndL, 4}, {Act::Reverse, 0}, {Act::Hand, 1}, {Act::Camera, 2}, {Act::Leave, 3}, {Act::Ok, 8}, {Act::Pause, 9}}), false},
      {"HORI / PXN", {0x0f0d, 0x11ff}, {}, 0, Z, RZ,
       with({{Act::GearUp, 5}, {Act::GearDown, 4}, {Act::IndR, 5}, {Act::IndL, 4}, {Act::Reverse, 0}, {Act::Hand, 1}, {Act::Camera, 2}, {Act::Leave, 3}, {Act::Ok, 8}, {Act::Pause, 9}}), false},
  };
  return M;
}
int modelOf(const RawPad &p) {
  int maker = 0, product = 0;
  if (sscanf(p.key.c_str(), "%x:%x", (unsigned *)&maker, (unsigned *)&product) != 2) return -1;
  auto &M = wheelModels();
  for (size_t i = 1; i < M.size(); i++)
    if (std::count(M[i].makers.begin(), M[i].makers.end(), maker) && (M[i].products.empty() || std::count(M[i].products.begin(), M[i].products.end(), product))) return (int)i;
  return -1;
}

void WheelSettings::use(int m) {
  auto &M = wheelModels()[(size_t)std::max(0, m)];
  clutch = std::count(M.makers.begin(), M.makers.end(), 0x046d) ? Pedal{1, 1, -1} : std::count(M.makers.begin(), M.makers.end(), 0x0eb7) ? Pedal{5, 1, -1} : Pedal{};
  steer = M.steer, gas = M.gas, brake = M.brake, invert = 1, range = 1, pedals.clear(), ready = M.sure;
  for (int &b : bind) b = -1;
  for (auto &[a, b] : M.buttons) bind[(int)a] = b;
}
static bool gearAct(int a) { return a == (int)Act::GearUp || a == (int)Act::GearDown; }
static bool signalAct(int a) { return a == (int)Act::IndL || a == (int)Act::IndR; }
void WheelSettings::assign(Act a, int button) {
  for (int i = 0; i < ACTS; i++)
    if (button >= 0 && i != (int)a && bind[i] == button && !(gearAct(i) && signalAct((int)a)) && !(signalAct(i) && gearAct((int)a))) bind[i] = -1;
  bind[(int)a] = button;
}
std::string WheelSettings::write() const {
  std::ostringstream o;
  auto s = [](const std::string &x) { return x.empty() ? std::string("-") : x; };
  o << "on " << on << "\nmodel " << model << "\ndevice " << s(device) << "\npedals " << s(pedals) << "\nsteer " << steer << ' ' << invert << ' ' << range << "\ngas " << gas.axis << ' ' << gas.rest << ' ' << gas.full << "\nbrake " << brake.axis << ' ' << brake.rest << ' ' << brake.full << "\nforce " << force << "\nready " << ready << "\nbind " << ACTS;
  for (int b : bind) o << ' ' << b;
  o << "\nclutch " << clutch.axis << ' ' << clutch.rest << ' ' << clutch.full << '\n';
  return o.str();
}
void WheelSettings::read(const std::string &text) {
  std::istringstream in(text);
  std::string line, k;
  while (std::getline(in, line)) {
    std::istringstream f(line);
    f >> k;
    if (k == "on") f >> on;
    else if (k == "model") f >> model;
    else if (k == "device") f >> device;
    else if (k == "pedals") f >> pedals;
    else if (k == "steer") f >> steer >> invert >> range;
    else if (k == "gas") f >> gas.axis >> gas.rest >> gas.full;
    else if (k == "brake") f >> brake.axis >> brake.rest >> brake.full;
    else if (k == "clutch") f >> clutch.axis >> clutch.rest >> clutch.full;
    else if (k == "force") f >> force;
    else if (k == "ready") f >> ready;
    else if (k == "bind") {
      int n = 0, b;
      f >> n;
      for (int i = 0; i < n && f >> b; i++) if (i < ACTS) bind[i] = b >= 0 && b < BUTTONS ? b : -1;
    }
  }
  if (device == "-") device.clear();
  if (pedals == "-") pedals.clear();
  if (model >= (int)wheelModels().size()) model = -1;
  if (steer < 0 || steer >= AXES) steer = 0;
  if (!(range > .05f && range <= 1)) range = 1;
  if (invert != -1) invert = 1;
  force = std::min(1.f, std::max(0.f, force));
}

const RawPad *WheelReader::pad(const WheelSettings &s, const std::vector<RawPad> &pads) const {
  for (auto &p : pads) if (!s.device.empty() && p.key == s.device) return &p;
  for (auto &p : pads) if (modelOf(p) >= 0 && p.has[wheelModels()[(size_t)modelOf(p)].steer]) return &p;
  return s.model >= 0 && !pads.empty() ? &pads[0] : nullptr;
}
static float at(const RawPad *p, int a) { return p && a >= 0 && a < AXES ? p->axis[a] : 0; }
static float pressed(float v, const Pedal &p) {
  float d = p.full - p.rest;
  return std::abs(d) < 1e-3f ? 0 : std::min(1.f, std::max(0.f, (v - p.rest) / d));
}
WheelOut WheelReader::read(WheelSettings &s, const std::vector<RawPad> &pads, bool manual) {
  WheelOut o;
  const RawPad *w = s.on ? pad(s, pads) : nullptr;
  if (w && w->key != s.device) { // a wheel seen for the first time brings its own layout
    s.device = w->key;
    s.use(s.model >= 0 ? s.model : modelOf(*w));
  }
  auto down = [&](Act a) { int b = s.bind[(int)a]; return w && b >= 0 && b < BUTTONS && w->button[b]; };
  for (int i = 0; i < ACTS; i++) {
    Act a = (Act)i;
    bool d = down(a);
    // The paddles change gear in a manual car and signal in an automatic, when they are set to do both.
    if (d && signalAct(i) && manual && (s.bind[i] == s.bind[(int)Act::GearUp] || s.bind[i] == s.bind[(int)Act::GearDown])) d = false;
    if (d && gearAct(i) && !manual && (s.bind[i] == s.bind[(int)Act::IndL] || s.bind[i] == s.bind[(int)Act::IndR])) d = false;
    if (d != was[i]) o.edges.push_back({a, d});
    o.held[i] = was[i] = d;
  }
  if (!w) return awake[0] = awake[1] = awake[2] = false, o;
  o.present = true;
  float v = at(w, s.steer) * s.invert / std::max(.05f, s.range);
  if (std::abs(v) < .004f) v = 0;
  o.steer = -std::min(1.f, std::max(-1.f, v));
  const RawPad *f = w;
  for (auto &p : pads) if (!s.pedals.empty() && p.key == s.pedals) f = &p;
  const Pedal *P[3] = {&s.gas, &s.brake, &s.clutch};
  float *out[3] = {&o.gas, &o.brake, &o.clutch};
  for (int i = 0; i < 3; i++) { // a pedal counts once it has been seen let go: some wheels report "half pressed" until it moves
    if (P[i]->axis < 0) continue;
    float x = pressed(at(f, P[i]->axis), *P[i]);
    if (s.ready && x < .15f) awake[i] = true;
    *out[i] = awake[i] && s.ready ? (x < .02f ? 0 : x) : 0;
  }
  if (down(Act::GR)) o.gear = -1;
  for (int g = 0; g < 6; g++) if (down((Act)((int)Act::G1 + g))) o.gear = g + 1;
  float now[3] = {o.steer, o.gas, o.brake};
  for (int i = 0; i < 3; i++) if (std::abs(now[i] - seen[i]) > .03f) o.moved = true, seen[i] = now[i];
  return o;
}

bool ClutchLearner::update(const std::vector<RawPad> &pads, WheelSettings &s) {
  if (!on) return false;
  const std::string where = s.pedals.empty() ? s.device : s.pedals;
  for (auto &p : pads) {
    if (p.key != where) continue;
    if (first.empty()) { first.push_back({p.key, {p.axis, p.axis + AXES}}); return false; }
    for (int a = 0; a < AXES; a++) {
      const float from = first[0].second[(size_t)a];
      if (!p.has[a] || a == s.gas.axis || a == s.brake.axis || (s.pedals.empty() && a == s.steer) || std::abs(p.axis[a] - from) < .8f) continue;
      s.clutch = {a, from < 0 ? -1.f : 1.f, from < 0 ? 1.f : -1.f}, on = false;
      return true;
    }
  }
  return false;
}
void WheelLearner::begin(const std::string &d) { *this = WheelLearner(), device = d; }
void WheelLearner::update(const std::vector<RawPad> &pads, float dt) {
  if (step == Done) return;
  for (auto &p : pads) {
    auto it = std::find_if(seen.begin(), seen.end(), [&](auto &x) { return x.first == p.key; });
    if (it == seen.end()) seen.push_back({p.key, std::vector<Travel>(AXES)}), it = seen.end() - 1;
    for (int a = 0; a < AXES; a++) {
      Travel &t = it->second[(size_t)a];
      float v = p.axis[a];
      if (!p.has[a]) continue;
      if (!t.any) { t = {true, v, v, v, v, 0}; continue; }
      t.lo = std::min(t.lo, v), t.hi = std::max(t.hi, v);
      if (std::abs(v - t.last) < .02f) t.still += dt;
      else t.still = 0, t.last = v;
    }
  }
  if (step == Steer) {
    for (auto &[k, ts] : seen) {
      if (k != device) continue;
      int best = -1;
      for (int a = 0; a < AXES; a++) if (ts[(size_t)a].any && ts[(size_t)a].hi - ts[(size_t)a].lo > .25f && (best < 0 || ts[(size_t)a].hi - ts[(size_t)a].lo > ts[(size_t)best].hi - ts[(size_t)best].lo)) best = a;
      if (best < 0 || ts[(size_t)best].still < .7f || std::abs(ts[(size_t)best].last) < .25f) continue;
      axis = best, end = ts[(size_t)best].last;
      return next(Centre);
    }
  } else if (step == Centre) {
    for (auto &p : pads) if (p.key == device && std::abs(p.axis[axis]) < .08f) return next(Gas);
  } else {
    float most = 0;
    Pedal found;
    std::string where;
    for (auto &[k, ts] : seen)
      for (int a = 0; a < AXES; a++) {
        const Travel &t = ts[(size_t)a];
        if (!t.any || (k == device && a == axis) || (step == Brake && a == gas.axis && k == (pedals.empty() ? device : pedals))) continue;
        float d = t.hi - t.lo;
        // Pressed well down and let go again. The end where the movement began is the released one.
        if (d < .6f || t.still < .4f || d <= most) continue;
        bool low = t.first - t.lo < t.hi - t.first;
        float rest = low ? t.lo : t.hi, full = low ? t.hi : t.lo;
        if (std::abs(t.last - rest) > d * .12f) continue;
        most = d, found = {a, rest, rest + (full - rest) * .97f}, where = k;
      }
    if (found.axis < 0) return;
    if (step == Gas) gas = found, pedals = where == device ? "" : where, next(Brake);
    else brake = found, next(Done);
  }
}
void WheelLearner::apply(WheelSettings &s) const {
  if (step != Done) return;
  s.steer = axis, s.invert = end > 0 ? -1 : 1, s.range = std::min(1.f, std::abs(end)), s.gas = gas, s.brake = brake, s.pedals = pedals, s.ready = true;
}
const char *actName(Act a, bool ja) {
  static const char *N[ACTS][2] = {{"Signal left", "左の合図"}, {"Signal right", "右の合図"}, {"Gear up", "ギアを上げる"}, {"Gear down", "ギアを下げる"}, {"Reverse on / off", "後退の切り替え"}, {"Parking brake", "駐車ブレーキ"}, {"Horn", "ホーン"}, {"Change the camera", "カメラを変える"}, {"Back camera", "バックカメラ"},
      {"Look left", "左を見る"}, {"Look right", "右を見る"}, {"Look behind", "後ろを見る"}, {"Headlights", "ライト"}, {"High beam", "ハイビーム"}, {"Get out / in", "降りる・乗る"}, {"Back on the road", "道路に戻す"}, {"Map", "地図"}, {"OK / start the car", "決定・発進準備"}, {"Menu", "メニュー"},
      {"Shifter: 1st gear", "シフター：1速"}, {"Shifter: 2nd gear", "シフター：2速"}, {"Shifter: 3rd gear", "シフター：3速"}, {"Shifter: 4th gear", "シフター：4速"}, {"Shifter: 5th gear", "シフター：5速"}, {"Shifter: 6th gear", "シフター：6速"}, {"Shifter: reverse", "シフター：後退"}};
  return N[(int)a][ja];
}
void padInput(RawPad &p, int page, int use, long raw, long lo, long hi) {
  if (page == 9) { // buttons
    if (use >= 1 && use <= HAT) p.button[use - 1] = raw != 0;
    return;
  }
  if (hi <= lo) return;
  if (page == 1 && use == 0x39) { // the hat: clockwise from the top in 4 or 8 steps; anything else: let go
    long n = hi - lo + 1, k = raw - lo;
    bool in = k >= 0 && k < n;
    int d = in ? (int)(k * 8 / n) : -1;
    p.button[HAT] = in && (d == 7 || d <= 1), p.button[HAT + 1] = in && d >= 1 && d <= 3, p.button[HAT + 2] = in && d >= 3 && d <= 5, p.button[HAT + 3] = in && d >= 5;
    return;
  }
  int a = page == 1 ? use - 0x30 : page == 2 ? (use == 0xC4 ? 10 : use == 0xC5 ? 11 : use == 0xC6 ? 12 : use == 0xC8 ? 13 : -1) : -1;
  if (a < 0 || a >= AXES || a == 9) return;
  p.axis[a] = (float)(((double)raw - (double)lo) / (double)(hi - lo) * 2 - 1), p.has[a] = true;
}
} // namespace sim
