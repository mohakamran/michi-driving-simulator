#include "vehicle.h"
namespace sim {
static const double KMH[6] = {7.5, 13, 19, 25, 31, 37};
static double per1000(int g) { return g < 0 ? 7 : KMH[std::max(0, std::min(5, g - 1))]; }
double wheelRpm(int g, double kmh) { return g == 0 ? 0 : std::abs(kmh) / per1000(g) * 1000; }
static double torque(double r) { return r >= 6800 ? 0 : r < 1000 ? 0.55 : r < 3000 ? 0.55 + (r - 1000) / 2000 * 0.45 : r < 4500 ? 1 : 1 - (r - 4500) / 2300 * 0.3; }
static double manualRpm(int g, double kmh, double t) {
  if (g == 0) return std::min(6800.0, 800 + t * 5200);
  return std::min(6900.0, std::max(wheelRpm(g, kmh), t > 0.05 ? 1100 + t * 1900 : 800));
}
int autoGear(double kmh, double t) {
  double up = 2200 + t * 2800;
  int g = 0;
  while (g < 5 && std::abs(kmh) / KMH[g] * 1000 > up) g++;
  return g + 1;
}
void Params::load(const Json &j) {
  auto d = [&](const char *k) { return j[k].num(); };
  const std::string &k = j["kind"].str();
  kind = k == "bicycle" ? Kind::Bicycle : k == "scooter" ? Kind::Scooter : k == "motorcycle" ? Kind::Motorcycle : Kind::Car;
  mass = d("mass"), inertiaZ = d("inertiaZ"), length = d("length"), width = d("width"), height = d("height"), cgToFront = d("cgToFront"), cgToRear = d("cgToRear"), cgHeight = d("cgHeight"), trackWidth = d("trackWidth"), wheelRadius = d("wheelRadius"), bodyCentre = d("bodyCentreOffset");
  maxSteer = d("maxSteerAngle"), steerRate = d("steerRate"), steerSpeedRef = d("steerSpeedRef"), cFront = d("corneringStiffnessFront"), cRear = d("corneringStiffnessRear"), mu = d("tyreFriction");
  rwd = j["driveLayout"].str() == "RWD";
  maxDrive = d("maxDriveForce"), maxPower = d("maxPower"), maxReverse = d("maxReverseSpeed"), engineBrake = d("engineBrakeForce"), maxBrake = d("maxBrakeForce"), handbrake = d("handbrakeForce"), rolling = d("rollingResistanceCoeff"), dragArea = d("dragArea");
  suspHz = d("suspensionFrequency"), suspDamp = d("suspensionDamping"), pitchK = d("pitchPerAccel"), rollK = d("rollPerAccel");
  eyeRight = j["driverEye"]["right"].num(), eyeUp = j["driverEye"]["up"].num(), eyeFwd = j["driverEye"]["forward"].num();
}
double steerLimit(const Params &p, double v) {
  double base = p.maxSteer / (1 + std::abs(v) / p.steerSpeedRef);
  double lean = p.kind == Kind::Bicycle ? 0.44 : 0.68; // a rider leans no further; a careful driver keeps some grip in hand
  double a = p.kind == Kind::Car ? 0.9 * 9.81 * p.mu : std::min(9.81 * std::tan(lean), 0.7 * 9.81 * p.mu);
  return std::min(base, std::atan((p.cgToFront + p.cgToRear) * a / std::max(v * v, 1.0)));
}
const Input &Shaper::step(const Keys &k, double dt) {
  Input &o = out;
  o.throttle = approach(o.throttle, k.up, (k.up ? 2.5 : 5) * dt);
  // The key brakes as a careful foot does. Held for three seconds, or together with Space, it becomes an emergency stop.
  o.brake = approach(o.brake, k.down, (!k.down ? 6 : k.hand ? 5 : o.brake < 0.34 ? 2.2 : o.brake < 0.5 ? 0.06 : 1.4) * dt);
  double t = (k.left ? 1 : 0) - (k.right ? 1 : 0);
  bool ret = t == 0 || sgn(t) != sgn(o.steer);
  o.steer = approach(o.steer, t, (ret ? 3.2 : 1.8) * dt);
  o.handbrake = k.hand;
  o.clutch = approach(o.clutch, k.clutch, (k.clutch ? 8 : 1.5) * dt);
  return o;
}

void stepVehicle(Vehicle &s, const Input &in, const Params &p, double dt, double ground, double friction, double grade) {
  const double speed = s.speed(), L = p.cgToFront + p.cgToRear;
  // Gears
  bool still = std::abs(s.vx) < 0.3, keyboard = !in.gear;
  if (keyboard) {
    bool inR = s.manual ? s.mt < 0 : s.gear == 'R', inN = s.manual ? s.mt == 0 : s.gear == 'N';
    if (!inR && !inN && still && in.brake > 0.1 && in.throttle < 0.05) {
      s.reverseHold += dt;
      if (s.reverseHold > 0.35) {
        if (s.manual) s.mt = -1; else s.gear = 'R';
        s.reverseHold = 0;
      }
    } else if (inR && still && in.throttle > 0.1 && in.brake < 0.05) {
      if (s.manual) s.mt = 1; else s.gear = 'D';
      s.reverseHold = 0;
    } else if (!(still && in.brake > 0.1)) s.reverseHold = 0;
    if (s.manual) s.gear = s.mt < 0 ? 'R' : s.mt == 0 ? 'N' : 'D';
  } else if (s.manual) s.gear = s.mt < 0 ? 'R' : s.mt == 0 ? 'N' : 'D';
  else if (s.gear != 'N' && in.gear != s.gear && std::abs(s.vx) < 0.6) s.gear = in.gear;
  bool neutral = s.gear == 'N';
  double drive = neutral ? 0 : !keyboard || s.gear == 'D' ? in.throttle : in.brake;
  double brake = neutral ? in.brake : !keyboard || s.gear == 'D' ? in.brake : in.throttle;
  double kmh = std::abs(s.vx) * 3.6;
  if (s.manual) s.rpm = manualRpm(s.mt, kmh, in.throttle) * s.engaged + manualRpm(0, 0, in.throttle) * (1 - s.engaged);
  else s.rpm = neutral ? std::min(6800.0, 800 + in.throttle * 5200) : std::max(750 + in.throttle * 600, kmh / KMH[autoGear(kmh, in.throttle) - 1] * 1000);
  double dir = s.gear == 'D' ? 1 : -1;
  s.drive = drive;
  s.brake = brake;
  s.steerAngle = approach(s.steerAngle, clampd(in.steer, -1, 1) * steerLimit(p, speed), p.steerRate * dt);
  const double delta = s.steerAngle, W = p.mass * 9.81, transfer = p.mass * s.axLong * p.cgHeight / L;
  const double Fzf = std::max(0.15 * W, W * p.cgToRear / L - transfer), Fzr = std::max(0.15 * W, W * p.cgToFront / L + transfer), mu = p.mu * friction;

  // Longitudinal forces
  double gf = !s.manual ? 1 : s.mt == 0 || wheelRpm(s.mt, kmh) >= 6800 ? 0 : KMH[0] / per1000(s.mt) * torque(manualRpm(s.mt, kmh, drive)) * s.engaged;
  if (!s.manual && s.gear == 'D' && p.kind == Kind::Car) {
    int g = autoGear(kmh, in.throttle);
    if (g > s.lastGear && drive > 0.2 && kmh > 5) s.shiftT = 0.2;
    s.lastGear = g;
  }
  s.shiftT = std::max(0.0, s.shiftT - dt);
  if (s.shiftT > 0) gf *= 0.45;
  double Fd = drive * std::min(p.maxDrive * gf, p.maxPower / std::max(std::abs(s.vx), 1.0));
  if (s.gear == 'R' && !s.manual) Fd *= clampd(p.maxReverse - std::abs(s.vx), 0, 1);
  Fd = std::min(Fd, mu * (p.rwd ? Fzr : Fzf)) * dir;
  double demand = brake * p.maxBrake, Fb = std::min(demand, mu * W);
  double driveDemand = drive * std::min(p.maxDrive, p.maxPower / std::max(std::abs(s.vx), 1.0));
  double resist = Fb + (in.handbrake ? std::min(p.handbrake, mu * Fzr) : 0) + p.rolling * W + 0.5 * 1.225 * p.dragArea * s.vx * s.vx +
                  (drive < 0.02 && !neutral ? p.engineBrake * s.engaged * (s.manual && s.mt > 0 ? 0.6 + 1.4 * KMH[0] / per1000(s.mt) : 1) : 0);

  // Tyres
  double c = std::cos(delta), n = std::sin(delta), vyf = s.vy + p.cgToFront * s.yawRate;
  double vLongF = c * s.vx + n * vyf, vLatF = -n * s.vx + c * vyf;
  double aF = std::atan2(vLatF, std::max(std::abs(vLongF), 0.5));
  double fxF = p.rwd ? 0 : Fd, fxR = p.rwd ? Fd : 0;
  double yfMax = std::sqrt(std::max(0.0, mu * Fzf * mu * Fzf - fxF * fxF)), yf = clampd(-p.cFront * aF, -yfMax, yfMax);
  double aR = std::atan2(s.vy - p.cgToRear * s.yawRate, std::max(std::abs(s.vx), 0.5));
  double yrMax = std::sqrt(std::max(0.0, mu * Fzr * mu * Fzr - fxR * fxR));
  if (in.handbrake && std::abs(s.vx) > 1) yrMax *= 0.3;
  double yr = clampd(-p.cRear * aR, -yrMax, yrMax);
  bool moving = std::abs(s.vx) > 1.5;
  double useF = yfMax > 1 ? std::abs(p.cFront * aF) / yfMax : 1, useR = yrMax > 1 ? std::abs(p.cRear * aR) / yrMax : 1;
  s.abs = moving && demand > mu * W * 1.02;
  s.wheelspin = driveDemand > mu * (p.rwd ? Fzr : Fzf) * 1.02 && drive > 0.05;
  s.grip = moving ? std::min(1.0, std::max({useF, useR, s.abs ? 1 : Fb / (mu * W)})) : s.wheelspin ? 1 : 0;
  s.sideslip = std::abs(s.vx) > 2 ? std::atan2(s.vy, std::abs(s.vx)) : 0;
  double Fx = fxF * c - yf * n + fxR, Fy = fxF * n + yf * c + yr, Mz = p.cgToFront * (fxF * n + yf * c) - p.cgToRear * yr;

  // Motion
  double v0 = s.vx, v1, Fe = Fx - p.mass * 9.81 * std::sin(grade);
  if (std::abs(v0) < 0.05) {
    double net = std::abs(Fe) - resist;
    v1 = net > 0 ? v0 + sgn(Fe) * net * dt / p.mass : 0;
    if (net > 0 && v0 != 0 && sgn(v1) != sgn(v0) && sgn(v1) != sgn(Fe)) v1 = 0;
  } else {
    v1 = v0 + ((Fe - sgn(v0) * resist) / p.mass + s.vy * s.yawRate) * dt;
    if (sgn(v1) != sgn(v0) && sgn(Fe) != sgn(v1)) v1 = 0;
  }
  double vyD = s.vy + (Fy / p.mass - v0 * s.yawRate) * dt, rD = s.yawRate + Mz / p.inertiaZ * dt;
  double rK = v1 * std::tan(delta) / L, vyK = rK * p.cgToRear, w = clampd((std::abs(v1) - 2) / 3, 0, 1);
  double vy = w * vyD + (1 - w) * vyK, r = w * rD + (1 - w) * rK;
  s.axLong = (v1 - v0) / dt - s.vy * s.yawRate;
  s.ayLat = (vy - s.vy) / dt + v0 * s.yawRate;
  s.vx = v1, s.vy = vy, s.yawRate = r;
  s.yaw += r * dt;
  Vec2 d = (fwd(s.yaw) * s.vx + leftOfYaw(s.yaw) * s.vy) * dt;
  s.pos = s.pos + d;
  s.odometer += len(d);
  s.spinF += vLongF / p.wheelRadius * dt;
  if (!(in.handbrake && std::abs(s.vx) > 0.2)) s.spinR += s.vx / p.wheelRadius * dt;

  // Body on its springs
  double wn = 2 * PI * p.suspHz, k = wn * wn, q = 2 * p.suspDamp * wn;
  s.pitchVel += (k * (s.axLong * p.pitchK + s.tilt - s.pitch) - q * s.pitchVel) * dt;
  s.pitch += s.pitchVel * dt;
  s.rollVel += (k * (s.ayLat * p.rollK + s.cant - s.roll) - q * s.rollVel) * dt;
  s.roll += s.rollVel * dt;
  double wh = 2 * PI * 3;
  double climb = s.vx * std::tan(grade); // on a slope the ground itself rises
  s.heightVel += (wh * wh * (ground - s.height) - 0.9 * wh * (s.heightVel - climb)) * dt;
  s.height += s.heightVel * dt;
}

double resolveContact(Vehicle &s, const Contact &ct, const Params &p) {
  Vec2 n = ct.normal;
  s.pos = s.pos + n * (ct.depth + 0.001);
  Vec2 f = fwd(s.yaw), l = leftOfYaw(s.yaw), v = f * s.vx + l * s.vy, r = ct.point - s.pos;
  double w = s.yawRate;
  auto pv = [&] { return Vec2{v.x + w * r.z, v.z - w * r.x}; };
  double vn = dot(pv(), n);
  if (vn >= 0) return 0;
  double rn = crossY(r, n), jn = -1.15 * vn / (1 / p.mass + rn * rn / p.inertiaZ);
  v = v + n * (jn / p.mass);
  w += rn * jn / p.inertiaZ;
  Vec2 t{-n.z, n.x};
  double rt = crossY(r, t), jt = clampd(-dot(pv(), t) / (1 / p.mass + rt * rt / p.inertiaZ), -0.4 * jn, 0.4 * jn);
  v = v + t * (jt / p.mass);
  w += rt * jt / p.inertiaZ;
  s.vx = dot(v, f), s.vy = dot(v, l), s.yawRate = w;
  return -vn;
}
} // namespace sim
