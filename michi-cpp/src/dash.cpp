// The instruments and the centre screen, drawn live into textures.
#include "actors.h"
#include "platform.h"
#include <cmath>
#include <cstring>

static void upload(Texture *t, const std::vector<uint8_t> &px, int w, int h) {
  size_t n = px.size();
  void *c = malloc(n);
  memcpy(c, px.data(), n);
  t->setImage(*G.engine, 0, Texture::PixelBufferDescriptor(c, n, Texture::Format::RGBA, Texture::Type::UBYTE, [](void *b, size_t, void *) { free(b); }));
}
static std::string N(double v) { return std::to_string((int)std::lround(v)); }

void MyVehicle::dash(const DashState &s) {
  {
    const Json &th = pack->extra()["theme"];
    std::string style = th["cluster"].str(), hex = th["accent"].str();
    uint32_t accent = hex.size() == 7 ? (uint32_t)strtoul(hex.c_str() + 1, nullptr, 16) : 0x35c5ff;
    if (gauge) {
      Paint p(pxG, cw, ch, false);
      p.col(0x07090c), p.rect(0, 0, cw, ch);
      p.col(0x2a3440), p.arc(128, 128, 112, M_PI * .75, M_PI * 2.25, 8);
      p.col(0x37d0ff), p.arc(128, 128, 112, M_PI * .75, M_PI * (.75 + 1.5 * std::min(1.0, s.kmh / 180)), 8);
      p.text(N(s.kmh), 128, 118, 84, 0xffffff);
      p.text("km/h", 128, 178, 22, 0x9fb2c8);
      if (id.find("bicycle") == std::string::npos && id.find("bike") == std::string::npos) p.text(s.gear, 128, 216, 30, 0x7cf29a);
      if (!s.on) p.col(0x07090c), p.rect(0, 0, cw, ch); // the key is off
      p.finish(), upload(gauge, pxG, cw, ch);
      return;
    }
    if (cluster) {
      Paint p(pxC, cw, ch, flip);
      double W = cw;
      p.col(0x05070a), p.rect(0, 0, cw, ch);
      auto dial = [&](double cx, double cy, double r, double v, double max, int maj, const char *label, double red, double div) {
        double a0 = M_PI * .75, a1 = M_PI * 2.25;
        p.col(0x2a3440), p.arc(cx, cy, r, a0, a1, 4);
        if (red > 0) p.col(0xd02a1e), p.arc(cx, cy, r - 2, a0 + (a1 - a0) * red / max, a1, 6);
        for (int i = 0; i <= maj; i++) {
          double a = a0 + (a1 - a0) * i / maj;
          p.col(0xe6eefb), p.line(cx + cos(a) * (r - 4), cy + sin(a) * (r - 4), cx + cos(a) * (r - 16), cy + sin(a) * (r - 16), 3);
          p.text(N(max * i / maj / div), cx + cos(a) * (r - 32), cy + sin(a) * (r - 32), r * .17, 0xe6eefb);
        }
        double a = a0 + (a1 - a0) * std::min(v / max, 1.02);
        p.col(accent), p.line(cx, cy, cx + cos(a) * (r - 10), cy + sin(a) * (r - 10), 5);
        p.col(0x202830), p.disc(cx, cy, 12);
        p.text(label, cx, cy + r * .62, 13, 0x8aa0b8, false);
      };
      auto sign = [&](double x, double y, double r) {
        if (s.limit < 0) return;
        p.col(0xffffff), p.disc(x, y, r), p.col(0xd0201e), p.arc(x, y, r * .9, 0, 2 * M_PI, r * .23);
        p.text(N(s.limit), x, y, r * .82, 0x1d3f95);
      };
      uint32_t gc = s.gear == "R" ? 0xffb300 : s.gear == "N" || s.gear == "P" ? 0xffffff : 0x7cf29a;
      if (style == "twin") {
        dial(120, 125, 100, s.rpm, 8000, 8, "×1000 r/min", 6500, 1000), dial(W - 120, 125, 100, s.kmh, 180, 9, "km/h", 0, 1);
        p.text(N(s.kmh), W / 2, 118, 54, 0xffffff), p.text("km/h", W / 2, 152, 14, 0x8aa0b8, false), p.text(s.gear, W / 2 - 30, 196, 32, gc), sign(W / 2 + 30, 196, 19);
      } else if (style == "sport") {
        dial(W / 2, 128, 108, s.rpm, 9000, 9, "", 7000, 1000);
        p.text(N(s.kmh), W / 2, 150, 40, 0xffffff), p.text("km/h", W / 2, 180, 13, 0x8aa0b8, false), p.text(s.gear, W / 2 - 200, 125, 56, gc), sign(W / 2 + 200, 125, 30);
        for (int i = 0; i < 10; i++) p.col(s.rpm > 4000 + i * 350 ? (i < 6 ? 0x2ee06d : i < 8 ? 0xffb300 : 0xff3b2f) : 0x1a1d22), p.rect(W / 2 - 150 + i * 31, 6, 24, 8);
      } else if (style == "center" || style == "digital") {
        for (int i = 0; i < 24; i++) p.col(s.rpm / 7000 > i / 24.0 ? (i > 19 ? 0xff3b2f : accent) : 0x16202a), p.rect(70 + i * 21, 52 + (24 - i) * .6, 16, 14 + i * .5);
        p.text(N(s.kmh), W / 2 - 30, 148, 78, 0xffffff), p.text("km/h", W / 2 + 60, 168, 16, 0x8aa0b8, false);
        p.col(0x16202a), p.rect(W - 170, 110, 70, 70), p.text(s.gear, W - 135, 146, 44, gc);
        if (s.throttle < .35 && s.kmh > 3) p.text("ECO", 110, 150, 22, 0x2ee06d);
        sign(110, 200, 20);
        p.col(0x16202a), p.rect(W - 230, 205, 160, 10), p.col(accent), p.rect(W - 230, 205, 112, 10), p.text("E          F", W - 150, 228, 11, 0x8aa0b8, false);
      } else {
        dial(W / 2, 128, 106, s.kmh, 140, 7, "", 0, 1);
        p.text(N(s.kmh), W / 2, 182, 34, 0xffffff), p.text("km/h", W / 2, 208, 13, 0x8aa0b8, false), p.text(s.gear, W / 2 + 190, 120, 40, gc), sign(W / 2 - 190, 120, 26);
        p.col(0x16202a), p.rect(W / 2 + 160, 170, 80, 8), p.col(0xe6eefb), p.rect(W / 2 + 160, 170, 50, 8), p.text("FUEL", W / 2 + 200, 192, 11, 0x8aa0b8, false);
      }
      double ay = style == "sport" ? 70 : 0, ax = style == "sport" ? 200 : 70;
      auto arrow = [&](double x, int d, bool on) {
        p.col(on ? 0x2ee06d : 0x16301f);
        p.poly({{x + d * 18, 26 + ay}, {x, 12 + ay}, {x, 40 + ay}});
        p.rect(d > 0 ? x - 14 : x, 21 + ay, 14, 10);
      };
      arrow(W / 2 - ax, -1, s.indicator == 1 && s.blink), arrow(W / 2 + ax, 1, s.indicator == 2 && s.blink);
      if (s.lights) p.text("◐ ≡", W / 2 - 120, 30, 16, s.lights == 2 ? 0x3aa0ff : 0x3ddc84);
      if (s.hand) p.text("(P)", W / 2 + 120, 30, 18, 0xff3b30);
      if (!s.on) p.col(0x05070a), p.rect(0, 0, cw, ch);
      p.finish(), upload(cluster, pxC, cw, ch);
    }
    if (screen) {
      Paint p(pxS, sw, sh, flip);
      if (!th["screen"].b()) p.col(0x0b1a10), p.rect(0, 0, sw, sh), p.text("RADIO", sw / 2, sh / 2, 90, 0x7dff9a);
      else {
        p.col(0x2f3a2f), p.rect(0, 0, sw, sh);
        if (s.map) p.save(), s.map(p, sw, sh), p.restore();
        p.col(0x081834, .92f), p.rect(0, 0, sw, s.line2.empty() ? 36 : 62);
        p.text(s.line1, 14, s.line2.empty() ? 18 : 21, 24, 0xffffff, true, -1, sw - 28);
        if (!s.line2.empty()) p.text(s.line2, 14, 47, 17, 0xb9d3f5, false, -1, sw - 28);
      }
      if (!s.on) p.col(0x05070a), p.rect(0, 0, sw, sh);
      p.finish(), upload(screen, pxS, sw, sh);
    }
  }
}

/** The little road map, for the centre screen: roads round the car, its direction pointing up. */
void screenMap(Paint &p, int w, int h, const sim::Drive &d) {
  double yaw = d.car.yaw;
  p.move(w / 2.0, h * .68), p.scale(1.5);
  p.turn(yaw); // left (+x) must point left on the screen, forward up
  auto P = [&](sim::Vec2 v) { return Paint::P{-(v.x - d.car.pos.x), -(v.z - d.car.pos.z)}; };
  for (auto &a : d.map->water) {
    p.col(0x528cc7);
    auto q = P({a[0], a[2]}), r = P({a[1], a[3]});
    p.rect(std::min(q.x, r.x), std::min(q.y, r.y), std::abs(q.x - r.x), std::abs(q.y - r.y));
  }
  for (int pass = 0; pass < 2; pass++)
    for (auto &r : d.map->roads) {
      auto a = P(r.fullStart), b = P(r.fullStart + r.dir * r.fullLength);
      p.col(pass ? 0xededE6 : 0x2e3833), p.line(a.x, a.y, b.x, b.y, r.halfWidth * 2 + (pass ? 0 : 3), true);
    }
  p.turn(-yaw);
  p.col(0xf23326), p.poly({{0, -7}, {5, 6}, {0, 3}, {-5, 6}});
}
