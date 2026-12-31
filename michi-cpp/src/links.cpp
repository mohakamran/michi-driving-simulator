// Our own files first: the Windows ones turn words like "near" into something else
#include "links.h"
#include "sim/drive.h"
#ifdef _WIN32
#include <winsock2.h>
#include <ws2tcpip.h>
#else
#include <arpa/inet.h>
#include <fcntl.h>
#include <netinet/in.h>
#include <sys/socket.h>
#include <unistd.h>
#endif
#include <algorithm>
#include <cmath>
#include <cstring>

namespace {
#ifdef _WIN32
using Sock = SOCKET;
void shut(std::intptr_t s) { if (s != -1) closesocket((Sock)s); }
bool ready() { static const bool ok = [] { WSADATA w; return WSAStartup(MAKEWORD(2, 2), &w) == 0; }(); return ok; }
void calm(Sock s) { u_long on = 1; ioctlsocket(s, FIONBIO, &on); }
#else
using Sock = int;
void shut(std::intptr_t s) { if (s != -1) close((Sock)s); }
bool ready() { return true; }
void calm(Sock s) { fcntl(s, F_SETFL, O_NONBLOCK); }
#endif
sockaddr_in here(int port) { // this computer, nobody else
  sockaddr_in a{};
  a.sin_family = AF_INET, a.sin_port = htons((uint16_t)port), a.sin_addr.s_addr = htonl(INADDR_LOOPBACK);
  return a;
}
std::intptr_t open(int port) {
  if (!ready()) return -1;
  const std::intptr_t s = (std::intptr_t)socket(AF_INET, SOCK_DGRAM, 0);
  if (s == -1) return -1;
  calm((Sock)s);
  sockaddr_in a = here(port);
  if (port && bind((Sock)s, (sockaddr *)&a, sizeof a) != 0) return shut(s), -1;
  return s;
}
template <class T> void put(std::string &o, T v) { o.append((const char *)&v, sizeof v); }
} // namespace

Links::~Links() { shut(in), shut(out); }
bool headPacket(const char *data, int size, bool turned, Links::Head &to) {
  if (size < 48) return false;
  double v[6];
  std::memcpy(v, data, 48);
  for (double x : v) if (!std::isfinite(x)) return false;
  auto lim = [](double x, double m) { return (float)std::clamp(x, -m, m); };
  const double k = turned ? -1 : 1, rad = 3.14159265358979 / 180;
  to = {lim(v[3] * k * rad, 2.6), lim(v[4] * rad, .7), lim(v[0] * k / 100, .25), lim(v[1] / 100, .15), lim(-v[2] / 100, .25)};
  return true;
}
const Links::Head &Links::head(int mode, double now) {
  if (!mode) return shut(in), in = -1, heard = -99, at = {};
  if (in == -1 && now - tried > 2) tried = now, in = open(TRACKER);
  char b[256];
  if (in != -1)
    for (int i = 0; i < 64; i++) { // the newest one counts
      const int n = (int)recv((Sock)in, b, sizeof b, 0);
      if (n <= 0) break;
      if (headPacket(b, n, mode == 2, at)) heard = now;
    }
  if (now - heard > 1) at = {};
  return at;
}

std::string gaugePacket(const sim::Drive &d) {
  std::string o;
  const auto &c = d.car;
  const bool blink = (int)std::floor(d.time * 2.5) % 2 == 0;
  const std::string g = d.gear();
  put(o, (uint32_t)(d.time * 1000)), o.append("MICH", 4), put(o, (uint16_t)(1 << 14 | 1 << 15)); // km/h and bar
  put(o, (uint8_t)(g == "R" ? 0 : g == "N" || g == "P" ? 1 : c.manual ? c.mt + 1 : sim::autoGear(c.speed() * 3.6, d.last.throttle) + 1)), put(o, (uint8_t)0);
  put(o, (float)c.speed()), put(o, d.engineOn() && d.par.kind != sim::Kind::Bicycle ? (float)c.rpm : 0.f), put(o, 0.f), put(o, 88.f), put(o, d.needsFuel() ? (float)(d.fuel / d.tank) : 1.f), put(o, 3.f), put(o, 92.f);
  put(o, (uint32_t)(1 << 1 | 1 << 2 | 1 << 5 | 1 << 6 | 1 << 8 | 1 << 9 | 1 << 10)); // the lamps there are
  put(o, (uint32_t)((d.lights == 2 ? 1 << 1 : 0) | (d.last.handbrake || (d.hasRoutine && d.routine.parking) ? 1 << 2 : 0) | (d.indicator == 1 && blink ? 1 << 5 : 0) | (d.indicator == 2 && blink ? 1 << 6 : 0) |
                    (!d.engineOn() && d.powered() ? 1 << 8 | 1 << 9 : 0) | (c.abs ? 1 << 10 : 0)));
  put(o, (float)d.last.throttle), put(o, (float)d.last.brake), put(o, (float)d.clutch);
  char text[32] = {};
  snprintf(text, 16, "%.0f km/h", c.speed() * 3.6);
  if (d.loc.limit > 0) snprintf(text + 16, 16, "Limit %.0f", (double)d.loc.limit);
  o.append(text, 32);
  return o;
}
std::string motionPacket(const sim::Drive &d) {
  // Their axes: x to the east (our −x), y to the north (our z), z up. Heading anticlockwise from north, as ours.
  std::string o;
  const auto &c = d.car;
  const sim::Vec2 f = sim::fwd(c.yaw), l = sim::leftOfYaw(c.yaw), a = f * c.axLong + l * c.ayLat, v = f * c.vx + l * c.vy;
  put(o, (uint32_t)(d.time * 1000));
  put(o, (float)c.pitchVel), put(o, (float)c.rollVel), put(o, (float)c.yawRate);
  put(o, (float)c.yaw), put(o, (float)(c.pitch + c.slope)), put(o, (float)c.roll);
  put(o, (float)-a.x), put(o, (float)a.z), put(o, 0.f);
  put(o, (float)-v.x), put(o, (float)v.z), put(o, (float)c.heightVel);
  put(o, (int32_t)(-c.pos.x * 65536)), put(o, (int32_t)(c.pos.z * 65536)), put(o, (int32_t)(c.height * 65536));
  return o;
}
void Links::send(const sim::Drive &d, double now) {
  if (now - sent < 1 / 100.) return;
  if (out == -1) {
    if (now - tried < 2) return;
    tried = now, out = open(0);
    if (out == -1) return;
  }
  sent = now;
  for (auto &[port, p] : {std::pair{GAUGE, gaugePacket(d)}, {MOTION, motionPacket(d)}}) {
    const sockaddr_in to = here(port);
    sendto((Sock)out, p.data(), (int)p.size(), 0, (const sockaddr *)&to, sizeof to);
  }
}
