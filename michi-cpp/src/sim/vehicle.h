// Vehicle physics: a single-track model with tyres, load transfer, gears and body motion.
#pragma once
#include "core.h"
namespace sim {
enum class Kind { Car, Bicycle, Scooter, Motorcycle };
struct Params {
  Kind kind = Kind::Car;
  double mass, inertiaZ, length, width, height, cgToFront, cgToRear, cgHeight, trackWidth, wheelRadius, bodyCentre;
  double maxSteer, steerRate, steerSpeedRef, cFront, cRear, mu;
  bool rwd = false;
  double maxDrive, maxPower, maxReverse, engineBrake, maxBrake, handbrake, rolling, dragArea, suspHz, suspDamp, pitchK, rollK;
  double eyeRight, eyeUp, eyeFwd;
  void load(const Json &j);
};
struct Input {
  double throttle = 0, brake = 0, steer = 0;
  bool handbrake = false;
  char gear = 0; // 'D' / 'R' = pedals decide nothing by themselves; 0 = keyboard rules
  double clutch = 0; // 1: pressed down
};
struct Vehicle {
  Vec2 pos;
  double height = 0, heightVel = 0, yaw = 0, vx = 0, vy = 0, yawRate = 0, steerAngle = 0;
  char gear = 'D';
  bool manual = false;
  double engaged = 1; // how far the clutch joins engine and wheels
  int mt = 1;
  double rpm = 800, reverseHold = 0, axLong = 0, ayLat = 0, pitch = 0, pitchVel = 0, roll = 0, rollVel = 0, spinF = 0, spinR = 0, odometer = 0, slope = 0;
  double drive = 0, brake = 0, grip = 0, sideslip = 0;
  double tilt = 0, cant = 0; // the ground under the wheels: nose up, left side up
  int lastGear = 1;
  double shiftT = 0; // an automatic gearbox takes a moment to change
  bool abs = false, wheelspin = false;
  double speed() const { return std::hypot(vx, vy); }
};
double steerLimit(const Params &p, double speed);
void stepVehicle(Vehicle &s, const Input &in, const Params &p, double dt, double ground, double friction, double grade);
double resolveContact(Vehicle &s, const Contact &c, const Params &p); // returns the closing speed
double wheelRpm(int gear, double kmh);
int autoGear(double kmh, double throttle);

struct Keys {
  bool up = false, down = false, left = false, right = false, hand = false, clutch = false;
  bool any() const { return up || down || left || right || hand; }
};
struct Shaper {
  Input out;
  const Input &step(const Keys &k, double dt);
};
} // namespace sim
