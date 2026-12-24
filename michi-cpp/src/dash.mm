// The instruments and the centre screen, drawn live into textures.
#include "actors.h"
#import <Cocoa/Cocoa.h>
#import <CoreText/CoreText.h>

struct Paint {
  CGContextRef c;
  int w, h;
  Paint(std::vector<uint8_t> &px, int W, int H, bool mirrorX) : w(W), h(H) {
    px.assign((size_t)(W * H * 4), 0);
    static CGColorSpaceRef cs = CGColorSpaceCreateWithName(kCGColorSpaceSRGB);
    c = CGBitmapContextCreate(px.data(), (size_t)W, (size_t)H, 8, (size_t)W * 4, cs, (CGBitmapInfo)kCGImageAlphaPremultipliedLast);
    CGContextTranslateCTM(c, 0, H);
    CGContextScaleCTM(c, 1, -1);
    if (mirrorX) CGContextTranslateCTM(c, W, 0), CGContextScaleCTM(c, -1, 1);
  }
  ~Paint() { CGContextRelease(c); }
  void col(uint32_t rgb, float a = 1) {
    CGFloat r = (rgb >> 16 & 255) / 255.0, g = (rgb >> 8 & 255) / 255.0, b = (rgb & 255) / 255.0;
    CGContextSetRGBFillColor(c, r, g, b, a), CGContextSetRGBStrokeColor(c, r, g, b, a);
  }
  void rect(double x, double y, double W, double H) { CGContextFillRect(c, CGRectMake(x, y, W, H)); }
  void line(double x0, double y0, double x1, double y1, double lw) {
    CGContextSetLineWidth(c, lw);
    CGContextMoveToPoint(c, x0, y0), CGContextAddLineToPoint(c, x1, y1), CGContextStrokePath(c);
  }
  void arc(double x, double y, double r, double a, double b, double lw) {
    CGContextSetLineWidth(c, lw);
    CGContextAddArc(c, x, y, r, a, b, 0), CGContextStrokePath(c);
  }
  void disc(double x, double y, double r) { CGContextFillEllipseInRect(c, CGRectMake(x - r, y - r, 2 * r, 2 * r)); }
  /** align −1 left, 0 centre, 1 right; y = middle of the letters. */
  void text(const std::string &t, double x, double y, double size, uint32_t rgb, bool bold = true, int align = 0, double maxW = 0) {
    static std::unordered_map<int, CTFontRef> fonts;
    int key = (int)(size * 2) * 2 + bold;
    CTFontRef &f = fonts[key];
    if (!f) f = CTFontCreateUIFontForLanguage(bold ? kCTFontUIFontEmphasizedSystem : kCTFontUIFontSystem, size, nullptr);
    NSColor *cl = [NSColor colorWithSRGBRed:(rgb >> 16 & 255) / 255.0 green:(rgb >> 8 & 255) / 255.0 blue:(rgb & 255) / 255.0 alpha:1];
    NSString *str = @(t.c_str());
    NSAttributedString *s = [[NSAttributedString alloc] initWithString:str ? str : @"" attributes:@{(id)kCTFontAttributeName : (__bridge id)f, (id)kCTForegroundColorAttributeName : (__bridge id)cl.CGColor}];
    CTLineRef l = CTLineCreateWithAttributedString((__bridge CFAttributedStringRef)s);
    CGFloat as, ds;
    double tw = CTLineGetTypographicBounds(l, &as, &ds, nullptr), k = maxW > 0 && tw > maxW ? maxW / tw : 1;
    CGContextSaveGState(c);
    CGContextTranslateCTM(c, x - (align + 1) * 0.5 * tw * k, y + CTFontGetCapHeight(f) / 2);
    CGContextScaleCTM(c, k, -1);
    CGContextSetTextMatrix(c, CGAffineTransformIdentity);
    CGContextSetTextPosition(c, 0, 0);
    CTLineDraw(l, c);
    CGContextRestoreGState(c);
    CFRelease(l);
  }
};
static void upload(Texture *t, const std::vector<uint8_t> &px, int w, int h) {
  size_t n = px.size();
  void *c = malloc(n);
  memcpy(c, px.data(), n);
  t->setImage(*G.engine, 0, Texture::PixelBufferDescriptor(c, n, Texture::Format::RGBA, Texture::Type::UBYTE, [](void *b, size_t, void *) { free(b); }));
}
static std::string N(double v) { return std::to_string((int)std::lround(v)); }

void MyVehicle::dash(const DashState &s) {
  @autoreleasepool {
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
      upload(gauge, pxG, cw, ch);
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
        CGContextMoveToPoint(p.c, x + d * 18, 26 + ay), CGContextAddLineToPoint(p.c, x, 12 + ay), CGContextAddLineToPoint(p.c, x, 40 + ay), CGContextFillPath(p.c);
        p.rect(d > 0 ? x - 14 : x, 21 + ay, 14, 10);
      };
      arrow(W / 2 - ax, -1, s.indicator == 1 && s.blink), arrow(W / 2 + ax, 1, s.indicator == 2 && s.blink);
      if (s.lights) p.text("◐ ≡", W / 2 - 120, 30, 16, s.lights == 2 ? 0x3aa0ff : 0x3ddc84);
      if (s.hand) p.text("(P)", W / 2 + 120, 30, 18, 0xff3b30);
      upload(cluster, pxC, cw, ch);
    }
    if (screen) {
      Paint p(pxS, sw, sh, flip);
      if (!th["screen"].b()) p.col(0x0b1a10), p.rect(0, 0, sw, sh), p.text("RADIO", sw / 2, sh / 2, 90, 0x7dff9a);
      else {
        p.col(0x2f3a2f), p.rect(0, 0, sw, sh);
        if (s.map) CGContextSaveGState(p.c), s.map(p.c, sw, sh), CGContextRestoreGState(p.c);
        p.col(0x081834, .92f), p.rect(0, 0, sw, s.line2.empty() ? 36 : 62);
        p.text(s.line1, 14, s.line2.empty() ? 18 : 21, 24, 0xffffff, true, -1, sw - 28);
        if (!s.line2.empty()) p.text(s.line2, 14, 47, 17, 0xb9d3f5, false, -1, sw - 28);
      }
      upload(screen, pxS, sw, sh);
    }
  }
}

/** The little road map, for the centre screen: roads round the car, its direction pointing up. */
void screenMap(void *ctx, int w, int h, const sim::Drive &d) {
  auto c = (CGContextRef)ctx;
  double k = 1.5, yaw = d.car.yaw;
  CGContextTranslateCTM(c, w / 2.0, h * .68);
  CGContextScaleCTM(c, k, k);
  // left (+x) must point left on the screen, forward up
  CGContextRotateCTM(c, yaw);
  auto P = [&](sim::Vec2 v) { return CGPointMake(-(v.x - d.car.pos.x), -(v.z - d.car.pos.z)); };
  CGContextSetLineCap(c, kCGLineCapRound);
  for (auto &a : d.map->water) {
    CGContextSetRGBFillColor(c, .32, .55, .78, 1);
    CGPoint p = P({a[0], a[2]}), q = P({a[1], a[3]});
    CGContextFillRect(c, CGRectStandardize(CGRectMake(p.x, p.y, q.x - p.x, q.y - p.y)));
  }
  for (int pass = 0; pass < 2; pass++)
    for (auto &r : d.map->roads) {
      sim::Vec2 e = r.fullStart + r.dir * r.fullLength;
      CGPoint a = P(r.fullStart), b = P(e);
      CGContextSetLineWidth(c, r.halfWidth * 2 + (pass ? 0 : 3));
      if (pass) CGContextSetRGBStrokeColor(c, .93, .93, .90, 1);
      else CGContextSetRGBStrokeColor(c, .18, .22, .2, 1);
      CGContextMoveToPoint(c, a.x, a.y), CGContextAddLineToPoint(c, b.x, b.y), CGContextStrokePath(c);
    }
  CGContextRotateCTM(c, -yaw);
  CGContextSetRGBFillColor(c, .95, .2, .15, 1);
  CGContextMoveToPoint(c, 0, -7), CGContextAddLineToPoint(c, 5, 6), CGContextAddLineToPoint(c, 0, 3), CGContextAddLineToPoint(c, -5, 6), CGContextFillPath(c);
}
