// Racing wheels, pedals and their buttons. No system code in here: each platform fills in `RawPad`s
// (hid_mac.mm on the Mac) and everything else, from known models to the set-up steps, is shared and tested.
#pragma once
#include <functional>
#include <string>
#include <vector>

namespace sim {
constexpr int AXES = 16, BUTTONS = 72; // the last eight are the directions of the hat (64 up, 65 right, 66 down, 67 left)
constexpr int HAT = 64;
struct RawPad {
  std::string key; // "046d:c24f", maker and product
  std::string name;
  float axis[AXES] = {}; // −1…1 in the order X, Y, Z, Rx, Ry, Rz, slider, dial, wheel, –, accelerator, brake, clutch, steering
  bool has[AXES] = {};
  bool button[BUTTONS] = {};
};

enum class Act { IndL, IndR, GearUp, GearDown, Reverse, Hand, Horn, Camera, RearCam, LookL, LookR, LookB, Lights, High, Leave, Reset, Map, Ok, Pause, G1, G2, G3, G4, G5, G6, GR, Count };
constexpr int ACTS = (int)Act::Count;

struct Pedal { int axis = -1; float rest = 1, full = -1; };
struct WheelModel {
  const char *name;
  std::vector<int> makers; // USB maker numbers
  std::vector<int> products; // empty: all of this maker
  int steer;
  Pedal gas, brake;
  std::vector<std::pair<Act, int>> buttons;
  bool sure; // the pedals are the same on every model, so the wheel works without the set-up steps
};
const std::vector<WheelModel> &wheelModels(); // 0 is "another wheel"
int modelOf(const RawPad &p); // −1: not a known wheel

struct WheelSettings {
  bool on = true;
  int model = -1; // −1: recognise it
  std::string device, pedals; // keys; empty: the first wheel found, pedals on the wheel
  int steer = 0;
  float invert = 1, range = 1; // range: share of the wheel's travel that gives full lock
  Pedal gas, brake, clutch; // clutch axis −1: there is none
  float force = .5f; // how firmly the wheel comes back to the middle (Logitech)
  bool ready = false; // pedals known or shown
  int bind[ACTS];
  WheelSettings() { for (int &b : bind) b = -1; }
  void use(int m); // take over a model's layout
  void assign(Act a, int button); // a button does one thing (gear paddles may signal in an automatic)
  std::string write() const;
  void read(const std::string &text);
};

struct WheelOut {
  bool present = false, moved = false;
  float steer = 0, gas = 0, brake = 0, clutch = 0; // steer: + is left
  bool held[ACTS] = {};
  std::vector<std::pair<Act, bool>> edges;
  int gear = 99; // of the H-shifter: −1 reverse, 1…6, 99 none
};
class WheelReader {
public:
  const RawPad *pad(const WheelSettings &s, const std::vector<RawPad> &pads) const;
  WheelOut read(WheelSettings &s, const std::vector<RawPad> &pads, bool manual);

private:
  bool was[ACTS] = {}, awake[3] = {};
  float seen[3] = {};
};

/** Finds the clutch pedal: press it well down once. */
struct ClutchLearner {
  bool on = false;
  void begin() { *this = {}, on = true; }
  bool update(const std::vector<RawPad> &pads, WheelSettings &s); // true: found
private:
  std::vector<std::pair<std::string, std::vector<float>>> first;
};
/** Learns the wheel from what you do: wheel fully left, back to the middle, accelerator, brake. */
class WheelLearner {
public:
  enum Step { Steer, Centre, Gas, Brake, Done } step = Steer;
  void begin(const std::string &device);
  void update(const std::vector<RawPad> &pads, float dt);
  void apply(WheelSettings &s) const;

private:
  struct Travel { bool any = false; float first = 0, lo = 0, hi = 0, last = 0, still = 0; };
  std::vector<std::pair<std::string, std::vector<Travel>>> seen;
  std::string device, pedals;
  int axis = 0;
  float end = 0;
  Pedal gas, brake;
  void next(Step s) { step = s, seen.clear(); }
};
const char *actName(Act a, bool ja);
/** One value as USB reports it: usage page and usage, the number, its range. The same on every system. */
void padInput(RawPad &p, int page, int use, long raw, long lo, long hi);
} // namespace sim
