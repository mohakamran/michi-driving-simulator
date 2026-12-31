// Other hardware on the same computer, over the local network interface only: instruments, motion platforms and head trackers.
#pragma once
#include <cstdint>
#include <string>
namespace sim { struct Drive; }
struct Links {
  static constexpr int GAUGE = 4444, MOTION = 4123, TRACKER = 4242; // UDP ports on 127.0.0.1
  /** Where the head is: radians and metres; yaw + left, pitch + up, x + left, y + up, z + forward. */
  struct Head { float yaw = 0, pitch = 0, x = 0, y = 0, z = 0; };
  /** OpenTrack's "UDP over network": six doubles, x y z in cm and yaw pitch roll in degrees. mode 0 off, 1 on, 2 the other way round. */
  const Head &head(int mode, double now);
  bool tracking(double now) const { return now - heard < 1; }
  /** OutGauge (instruments) and OutSim (motion), the packets of Live for Speed that dashboard and motion programs understand. */
  void send(const sim::Drive &d, double now);
  ~Links();

private:
  Head at;
  double heard = -99, sent = -99, tried = -99;
  std::intptr_t in = -1, out = -1;
};
std::string gaugePacket(const sim::Drive &d);  // 92 bytes
std::string motionPacket(const sim::Drive &d); // 64 bytes
bool headPacket(const char *data, int size, bool turned, Links::Head &to);
