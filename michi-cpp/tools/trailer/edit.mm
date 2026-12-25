// The cutting room of the trailer: puts the shots, words, flashes, logo and last scene together.
// edit --film film.txt --shots DIR --logo DIR --page PICTURE --out FILE.mov        makes the whole film (ProRes, silent)
// edit --film … --still T OUT.jpg [T OUT.jpg …]                                     single frames, for looking
// edit --film … --poster SHOT T OUT.jpg                                            the still picture shown before the film
// edit --check FILE                                                                dark, still and jumping frames
// edit --finish IN.mov SOUND.wav OUT.mp4 BITS                                       H.264 + AAC
// edit --frames FILE STEP COLS OUT.jpg [FROM TO]                                    contact sheet of any film
#import <AVFoundation/AVFoundation.h>
#import <AppKit/AppKit.h>
#include <cmath>
#include <fstream>
#include <map>
#include <random>
#include <sstream>
#include <string>
#include <vector>
static const int W = 1920, H = 1080, FPS = 30, LEN = 60 * FPS;
struct Clip { float a, b; std::string shot; float in, z0, z1, cx, cy, vol; };
struct Cap { float a, b, x, y, size; std::string side, en, ja; };
struct Flash { float t, s, d; };
static std::vector<Clip> clips; static std::vector<Cap> caps; static std::vector<Flash> flashes;
static std::string shots; static CGImageRef badge, word, page;
static CGColorSpaceRef RGB() { static CGColorSpaceRef c = CGColorSpaceCreateDeviceRGB(); return c; }
static float cl(float x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
static float out3(float x) { x = 1 - cl(x); return 1 - x * x * x; }
static float inout(float x) { x = cl(x); return x * x * (3 - 2 * x); }
static NSString *S(const std::string &s) { return [NSString stringWithUTF8String:s.c_str()]; }
static CGImageRef load(const std::string &p) { CGImageSourceRef s = CGImageSourceCreateWithURL((__bridge CFURLRef)[NSURL fileURLWithPath:S(p)], nil); CGImageRef i = s ? CGImageSourceCreateImageAtIndex(s, 0, nil) : nil; if (!i) fprintf(stderr, "no %s\n", p.c_str()), exit(1); return i; }

// ── shots: read forward, frame by frame ──
struct Reader {
  AVAssetReader *r = nil; AVAssetReaderTrackOutput *o = nil; int at = -1; CGImageRef img = nil;
  CGImageRef frame(const std::string &f, int n) {
    if (!r || n < at) {
      AVURLAsset *a = [AVURLAsset assetWithURL:[NSURL fileURLWithPath:S(f)]];
      r = [AVAssetReader assetReaderWithAsset:a error:nil];
      #pragma clang diagnostic ignored "-Wdeprecated-declarations"
      AVAssetTrack *t = [a tracksWithMediaType:AVMediaTypeVideo].firstObject;
      if (!t) fprintf(stderr, "no film %s\n", f.c_str()), exit(1);
      o = [AVAssetReaderTrackOutput assetReaderTrackOutputWithTrack:t outputSettings:@{(id)kCVPixelBufferPixelFormatTypeKey : @(kCVPixelFormatType_32BGRA)}];
      [r addOutput:o]; [r startReading]; at = -1;
    }
    while (at < n) {
      CMSampleBufferRef b = [o copyNextSampleBuffer]; at++;
      if (!b) { at = n; break; }
      if (at == n || true) {
        CVPixelBufferRef p = CMSampleBufferGetImageBuffer(b);
        if (p) {
          CVPixelBufferLockBaseAddress(p, 1);
          size_t w = CVPixelBufferGetWidth(p), h = CVPixelBufferGetHeight(p), s = CVPixelBufferGetBytesPerRow(p);
          CFDataRef d = CFDataCreate(nil, (UInt8 *)CVPixelBufferGetBaseAddress(p), s * h); CVPixelBufferUnlockBaseAddress(p, 1);
          CGDataProviderRef q = CGDataProviderCreateWithCFData(d); CFRelease(d);
          if (img) CGImageRelease(img);
          img = CGImageCreate(w, h, 8, 32, s, RGB(), (CGBitmapInfo)kCGImageAlphaNoneSkipFirst | kCGBitmapByteOrder32Little, q, nil, true, kCGRenderingIntentDefault); CGDataProviderRelease(q);
        }
      }
      CFRelease(b);
    }
    return img;
  }
};
static std::map<std::string, Reader> readers;

// ── drawing, with y downwards ──
static CGContextRef C;
static void rgba(float r, float g, float b, float a) { CGContextSetRGBFillColor(C, r, g, b, a); }
static void picture(CGImageRef i, CGRect r, float a = 1) { CGContextSaveGState(C); CGContextSetAlpha(C, a); CGContextTranslateCTM(C, r.origin.x, r.origin.y + r.size.height); CGContextScaleCTM(C, 1, -1); CGContextDrawImage(C, CGRectMake(0, 0, r.size.width, r.size.height), i); CGContextRestoreGState(C); }
static void gradient(CGRect r, const CGFloat (&c)[8], bool across = true) { CGFloat l[2] = {0, 1}; CGGradientRef g = CGGradientCreateWithColorComponents(RGB(), c, l, 2); CGContextSaveGState(C); CGContextClipToRect(C, r); CGContextDrawLinearGradient(C, g, r.origin, across ? CGPointMake(CGRectGetMaxX(r), r.origin.y) : CGPointMake(r.origin.x, CGRectGetMaxY(r)), 3); CGContextRestoreGState(C); CGGradientRelease(g); }
static void glow(float x, float y, float rad, float r, float g, float b, float a) { CGFloat c[8] = {r, g, b, a, r, g, b, 0}, l[2] = {0, 1}; CGGradientRef q = CGGradientCreateWithColorComponents(RGB(), c, l, 2); CGContextDrawRadialGradient(C, q, CGPointMake(x, y), 0, CGPointMake(x, y), rad, 0); CGGradientRelease(q); }
static void slab(CGRect r, float lean, const CGFloat (&c)[8]) { CGContextSaveGState(C); CGContextBeginPath(C); CGContextMoveToPoint(C, r.origin.x + lean, r.origin.y); CGContextAddLineToPoint(C, CGRectGetMaxX(r) + lean, r.origin.y); CGContextAddLineToPoint(C, CGRectGetMaxX(r), CGRectGetMaxY(r)); CGContextAddLineToPoint(C, r.origin.x, CGRectGetMaxY(r)); CGContextClosePath(C); CGContextClip(C); gradient(CGRectMake(r.origin.x, r.origin.y, r.size.width + lean, r.size.height), c); CGContextRestoreGState(C); }
static void round(CGRect r, float q) { CGPathRef p = CGPathCreateWithRoundedRect(r, q, q, nil); CGContextAddPath(C, p); CGPathRelease(p); }
static const char *BIG = "AvenirNextCondensed-HeavyItalic", *MID = "AvenirNextCondensed-DemiBold", *JA = "HiraginoSans-W6";
static CTLineRef line(const std::string &s, const char *font, float size, float track = 0) { CTFontRef f = CTFontCreateWithName((__bridge CFStringRef)S(font), size, nil); NSAttributedString *a = [[NSAttributedString alloc] initWithString:S(s) attributes:@{(id)kCTFontAttributeName : (__bridge id)f, (id)kCTForegroundColorFromContextAttributeName : @YES, (id)kCTKernAttributeName : @(track)}]; CFRelease(f); return CTLineCreateWithAttributedString((__bridge CFAttributedStringRef)a); }
static float widthOf(const std::string &s, const char *font, float size, float track = 0) { CTLineRef l = line(s, font, size, track); float w = CTLineGetTypographicBounds(l, nil, nil, nil); CFRelease(l); return w; }
static void text(const std::string &s, const char *font, float size, float x, float base, float r = 1, float g = 1, float b = 1, float a = 1, float track = 0) { CTLineRef l = line(s, font, size, track); CGContextSaveGState(C); rgba(r, g, b, a); CGContextTranslateCTM(C, x, base); CGContextScaleCTM(C, 1, -1); CGContextSetTextMatrix(C, CGAffineTransformIdentity); CGContextSetTextPosition(C, 0, 0); CTLineDraw(l, C); CGContextRestoreGState(C); CFRelease(l); }

static const CGFloat RED[8] = {.98, .20, .24, 1, 1, .36, .55, 1}, NAVY[8] = {.055, .075, .23, .94, .10, .14, .42, .94};
static void caption(const Cap &c, float t) {
  float in = out3((t - c.a) / .22f), gone = inout((t - (c.b - .13f)) / .13f), s = c.size, tw = widthOf(c.en, BIG, s, s * .01f), js = s * .36f, jw = widthOf(c.ja, JA, js, js * .08f);
  float w = tw + s * .7f, h = s * 1.16f, x = c.x * W, y = c.y * H;
  if (c.side == "centre") x -= w / 2; else if (c.side == "right") x -= w;
  float slide = (1 - in) * -90 + gone * 60;
  CGContextSaveGState(C); CGContextSetAlpha(C, 1 - gone);
  CGContextSetShadowWithColor(C, CGSizeMake(0, -10), 34, CGColorGetConstantColor(kCGColorBlack));
  CGContextBeginTransparencyLayer(C, nil);
  CGContextClipToRect(C, CGRectMake(x - 60, y - 60, (w + 160) * in + 1, h + js * 2 + 140));
  slab(CGRectMake(x + slide, y, w, h), h * .2f, RED);
  slab(CGRectMake(x + slide * .5f - h * .05f, y + h + 4, jw + js * 1.5f, js * 1.75f), js * .35f, NAVY);
  text(c.en, BIG, s, x + slide + s * .36f, y + s * .92f, 1, 1, 1, 1, s * .01f);
  text(c.ja, JA, js, x + slide * .5f + js * .62f, y + h + 4 + js * 1.23f, 1, 1, 1, 1, js * .08f);
  CGContextEndTransparencyLayer(C); CGContextRestoreGState(C);
}
static void petals(float t, float a, int n = 60) {
  std::mt19937 r(7); auto u = [&] { return r() / 4294967296.f; };
  for (int i = 0; i < n; i++) { float d = .4f + u(), x = u() * W * 1.3f, y = u() * H, sp = u(), ph = u() * 6.3f; x = std::fmod(x - t * 130 * d + W * 40, W * 1.2f) - W * .1f; y = std::fmod(y + t * 85 * d + H * 4, H * 1.1f) - H * .05f; CGContextSaveGState(C); CGContextTranslateCTM(C, x + 24 * std::sin(t * 1.5f + ph), y); CGContextRotateCTM(C, t * (1 + sp * 2) + ph); CGContextScaleCTM(C, 1, .3f + .7f * std::fabs(std::sin(t * 2.2f + ph))); rgba(1, .68f, .78f, a * (.35f + .5f * sp)); float s = 7 + 9 * d; CGContextFillEllipseInRect(C, CGRectMake(-s, -s * .55f, 2 * s, 1.1f * s)); CGContextRestoreGState(C); }
}
static void ground(float t, float hot) { gradient(CGRectMake(0, 0, W, H), {.02, .025, .09, 1, .07, .09, .30, 1}, false); glow(W * .5f, H * .46f, 1100, .95f, .16f, .28f, .42f * hot); }
// badge and word side by side, clear of each other
static void logo(float cx, float cy, float h, float in, float a = 1) {
  float ww = h * .86f * 900 / 269 * .62f, wh = h * .62f * .86f, gap = h * .16f, all = h + gap + ww, x = cx - all / 2, k = 1 + 2.4f * (1 - out3(in));
  CGContextSaveGState(C); CGContextTranslateCTM(C, x + h / 2, cy); CGContextScaleCTM(C, k, k); picture(badge, CGRectMake(-h / 2, -h / 2, h, h), a * cl(in * 3)); CGContextRestoreGState(C);
  float w2 = out3((in - .45f) * 1.6f); picture(word, CGRectMake(x + h + gap + (1 - w2) * 260, cy - wh / 2, ww, wh), a * w2);
}
static void centred(const std::string &s, const char *f, float size, float base, float a, float track = 0, float r = 1, float g = 1, float b = 1) { text(s, f, size, W / 2 - (widthOf(s, f, size, track) - track) / 2, base, r, g, b, a, track); }
static void streaks(float t, float a) { std::mt19937 r(3); auto u = [&] { return r() / 4294967296.f; }; for (int i = 0; i < 70; i++) { float an = u() * 6.2832f, sp = 500 + 1900 * u(), d = 120 + sp * out3(t * 1.3f), l = 30 + 130 * u(); CGContextSetRGBStrokeColor(C, 1, .55f + .4f * u(), .35f, a * cl(1 - t * 1.1f)); CGContextSetLineWidth(C, 1.5f + 2 * u()); CGContextMoveToPoint(C, W / 2 + d * std::cos(an), H * .47f + d * std::sin(an)); CGContextAddLineToPoint(C, W / 2 + (d + l) * std::cos(an), H * .47f + (d + l) * std::sin(an)); CGContextStrokePath(C); } }
static void hand(float x, float y, bool down) { CGContextSaveGState(C); CGContextTranslateCTM(C, x, y); float k = down ? 2.7f : 3.0f; CGContextScaleCTM(C, k, k); // a pointing hand in white with a dark line, red cuff: as in the game
  CGMutablePathRef p = CGPathCreateMutable(); CGFloat q[][2] = {{0, 2}, {2, 0}, {4, 2}, {4, 11}, {6, 10}, {8, 11.5}, {10, 11}, {12, 12.5}, {14, 12.5}, {15.5, 14.5}, {15.5, 20}, {13.5, 25}, {3, 25}, {-3.5, 17}, {-3.5, 14.5}, {-1, 14.5}, {0, 16}}; CGPathMoveToPoint(p, nil, q[0][0], q[0][1]); for (auto &v : q) CGPathAddLineToPoint(p, nil, v[0], v[1]); CGPathCloseSubpath(p);
  CGContextSetLineJoin(C, kCGLineJoinRound); CGContextSetShadowWithColor(C, CGSizeMake(0, -6), 12, CGColorGetConstantColor(kCGColorBlack)); CGContextAddPath(C, p); CGContextSetRGBStrokeColor(C, .07, .09, .22, 1); CGContextSetLineWidth(C, 4); CGContextStrokePath(C); CGContextSetShadow(C, CGSizeZero, 0); CGContextAddPath(C, p); rgba(1, 1, 1, 1); CGContextFillPath(C); CGContextAddPath(C, p); CGContextSetRGBStrokeColor(C, 1, 1, 1, 1); CGContextSetLineWidth(C, 1.4); CGContextStrokePath(C); CGPathRelease(p); rgba(.95, .2, .25, 1); CGContextFillRect(C, CGRectMake(2.6, 24.6, 11.4, 4)); CGContextRestoreGState(C); }

static void ending(float t) { // t: 0..10
  ground(t, .7f + .3f * std::exp(-t * 3)); petals(t, .8f);
  static const std::string URL = "michi-driving-sim.vercel.app";
  if (t < 2.5f) {
    float g = 1 - inout((t - 2.25f) / .25f);
    streaks(t, .8f); logo(W / 2, H * .42f, 330, t / .32f, g);
    float u = out3((t - .5f) / .3f) * g; centred("FREE FOR WINDOWS AND MAC", BIG, 92, H * .72f + (1 - u) * 40, u, 2);
    float v = out3((t - .75f) / .3f) * g; centred("Windows と Mac で、無料。", JA, 38, H * .72f + 66, v, 3, 1, .78f, .84f);
  } else if (t < 7.5f) {
    float s = t - 2.5f, g = 1 - inout((t - 7.3f) / .2f), in = out3(s / .35f);
    CGContextSaveGState(C); CGContextSetAlpha(C, g);
    // the window on the right: the real Download page, then the game itself
    float ww = 1020, wh = 660, wx = W - ww - 70 + (1 - in) * 300, wy = 210, bar = 58;
    CGContextSaveGState(C); CGContextSetAlpha(C, in * g); CGContextSetShadowWithColor(C, CGSizeMake(0, -20), 60, CGColorGetConstantColor(kCGColorBlack)); rgba(.93, .94, .96, 1); round(CGRectMake(wx, wy, ww, wh), 18); CGContextFillPath(C); CGContextRestoreGState(C);
    CGContextSaveGState(C); CGContextSetAlpha(C, in * g); round(CGRectMake(wx, wy, ww, wh), 18); CGContextClip(C);
    rgba(.90, .91, .94, 1); CGContextFillRect(C, CGRectMake(wx, wy, ww, bar)); float dots[3][3] = {{1, .37, .34}, {1, .74, .18}, {.16, .79, .25}}; for (int i = 0; i < 3; i++) rgba(dots[i][0], dots[i][1], dots[i][2], 1), CGContextFillEllipseInRect(C, CGRectMake(wx + 22 + i * 28, wy + 20, 17, 17));
    CGRect in2 = CGRectMake(wx, wy + bar, ww, wh - bar);
    if (s < 3) {
      rgba(1, 1, 1, 1); round(CGRectMake(wx + 130, wy + 10, ww - 170, 38), 19); CGContextFillPath(C);
      size_t n = (size_t)(cl((s - .05f) / .5f) * (float)URL.size()); text(URL.substr(0, n), MID, 27, wx + 156, wy + 38, .1f, .12f, .3f);
      rgba(1, 1, 1, 1); CGContextFillRect(C, in2);
      float show = out3((s - .6f) / .2f), ih = ww * 1500 / 1920, top = ih * .078f, scroll = inout((s - 1.05f) / .4f) * (ih * .90f - (wh - bar) - top); // the page, from below its own top bar down to its button
      auto py = [&](float q) { return wy + bar - top - scroll + ih * q / 1500; };
      if (show > 0) CGContextSaveGState(C), CGContextClipToRect(C, in2), picture(page, CGRectMake(wx, py(0), ww, ih), show * in * g), CGContextRestoreGState(C);
      float m = inout((s - 1.2f) / .5f), hx = wx + ww * (.82f + (.575f - .82f) * m), hy = wy + wh * .35f + (py(1125) - wy - wh * .35f) * m;
      bool down = s > 1.95f && s < 2.12f; if (s > 2 && s < 2.5f) { float q = (s - 2) / .5f; CGContextSetRGBStrokeColor(C, 1, .35, .5, 1 - q); CGContextSetLineWidth(C, 7); float d = 20 + 90 * out3(q); CGContextStrokeEllipseInRect(C, CGRectMake(hx - d, hy - d, 2 * d, 2 * d)); }
      if (s > .9f) hand(hx, hy, down);
    } else {
      rgba(.07, .09, .25, 1); CGContextFillRect(C, CGRectMake(wx, wy, ww, bar)); for (int i = 0; i < 3; i++) rgba(dots[i][0], dots[i][1], dots[i][2], 1), CGContextFillEllipseInRect(C, CGRectMake(wx + 22 + i * 28, wy + 20, 17, 17)); text("MICHI", BIG, 30, wx + ww / 2 - 34, wy + 40);
      float q = s - 3; const char *n = q < 1 ? "c7" : "f7"; int f = (int)std::lround((q < 1 ? q : std::min(.96f, q - 1)) * FPS); float ph = ww * 9 / 16, ex = (wh - bar) - ph; picture(readers[std::string("end") + n].frame(shots + "/" + n + ".mov", f), CGRectMake(wx - ex * 16 / 18, wy + bar, ww + ex * 16 / 9, ph + ex));
      rgba(1, 1, 1, cl(1 - q * 4) * .8f); CGContextFillRect(C, in2);
    }
    CGContextRestoreGState(C);
    centred("HOW TO GET THE GAME", BIG, 84, 138, in, 2);
    const char *en[3] = {"GO TO THE WEBSITE", "PRESS DOWNLOAD", "INSTALL AND PLAY"}, *ja[3] = {"michi-driving-sim.vercel.app", "ダウンロードを押す", "入れたら、すぐ遊べる"};
    for (int i = 0; i < 3; i++) {
      float u = out3((s - i * 1.5f) / .3f), y = 250 + i * 205, x = 80 - (1 - u) * 160; bool now = s >= i * 1.5f && (i == 2 || s < (i + 1) * 1.5f);
      if (u <= 0) continue;
      CGContextSaveGState(C); CGContextSetAlpha(C, u * g * (now ? 1 : .72f)); CGContextBeginTransparencyLayer(C, nil);
      if (now) slab(CGRectMake(x, y, 640, 160), 26, RED); else slab(CGRectMake(x, y, 640, 160), 26, NAVY);
      text(std::to_string(i + 1), BIG, 130, x + 40, y + 126); text(en[i], BIG, 58, x + 140, y + 82, 1, 1, 1, 1, .5f); text(ja[i], i ? JA : MID, i ? 29 : 37, x + 140, y + 130);
      CGContextEndTransparencyLayer(C); CGContextRestoreGState(C);
    }
    CGContextRestoreGState(C);
  } else {
    float s = t - 7.5f; streaks(s, .5f); logo(W / 2, H * .36f, 300, s / .28f);
    float u = out3((s - .3f) / .25f), w = widthOf(URL, BIG, 84, 1), x = W / 2 - w / 2 - 50; CGContextSaveGState(C); CGContextSetAlpha(C, u); slab(CGRectMake(x - 10, H * .60f, w + 100, 124), 24, RED); text(URL, BIG, 84, x + 50, H * .60f + 90, 1, 1, 1, 1, 1); CGContextRestoreGState(C);
    float v = out3((s - .5f) / .25f); centred("DOWNLOAD FREE FOR WINDOWS AND MAC", BIG, 50, H * .60f + 206, v, 2); centred("無料ダウンロード", JA, 34, H * .60f + 262, v, 4, 1, .78f, .84f);
    float f = inout((t - 9.35f) / .6f); rgba(0, 0, 0, f); CGContextFillRect(C, CGRectMake(0, 0, W, H));
  }
}
static void draw(int f) {
  float t = (f + .001f) / FPS; rgba(0, 0, 0, 1); CGContextFillRect(C, CGRectMake(0, 0, W, H)); CGContextSetInterpolationQuality(C, kCGInterpolationHigh);
  for (auto &c : clips) if (t >= c.a && t < c.b) {
    int n = (int)std::lround((t - c.a + c.in) * FPS); float k = (t - c.a) / (c.b - c.a), z = c.z0 + (c.z1 - c.z0) * k;
    CGImageRef i = readers[c.shot].frame(shots + "/" + c.shot + ".mov", n); picture(i, CGRectMake(-(z - 1) * W * c.cx, -(z - 1) * H * c.cy, W * z, H * z));
  }
  if (t < 1.3f) rgba(0, 0, 0, 1 - inout((t - .5f) / .8f)), CGContextFillRect(C, CGRectMake(0, 0, W, H));
  if (t >= 8 && t < 10) { float s = t - 8, j = 16 * std::exp(-s * 7); CGContextSaveGState(C); CGContextTranslateCTM(C, j * std::sin(f * 2.4f), j * std::cos(f * 3.1f)); CGContextTranslateCTM(C, W / 2, H / 2); float z = 1 + .035f * s; CGContextScaleCTM(C, z, z); CGContextTranslateCTM(C, -W / 2, -H / 2); gradient(CGRectMake(-60, -60, W + 120, H + 120), {.01, .012, .04, 1, .05, .06, .20, 1}, false); glow(W / 2, H * .45f, 1000, .95f, .14f, .24f, .35f + .4f * std::exp(-s * 3)); streaks(s, 1); petals(s, cl(s)); logo(W / 2, H * .45f, 430, s / .3f); float u = out3((s - .5f) / .3f); centred("DRIVE IN JAPAN", BIG, 80, H * .77f, u, 10); CGContextRestoreGState(C); }
  if (t >= 50) ending(t - 50);
  for (auto &c : caps) if (t >= c.a && t < c.b) caption(c, t);
  for (auto &q : flashes) if (t >= q.t && t < q.t + q.d) { float k = 1 - (t - q.t) / q.d; rgba(1, .97, .94, q.s * k * k); CGContextFillRect(C, CGRectMake(0, 0, W, H)); }
}
static void poster(CGImageRef i) { picture(i, CGRectMake(0, 0, W, H)); gradient(CGRectMake(0, 0, W, H * .46f), {.02, .03, .12, .85, .02, .03, .12, 0}, false); gradient(CGRectMake(0, H * .7f, W, H * .3f), {.02, .03, .12, 0, .02, .03, .12, .75}, false); logo(W / 2, H * .16f, 240, 1.2f); centred("DRIVE IN JAPAN", BIG, 50, H * .335f, 1, 8); }
static CGContextRef canvas(void *p, size_t row) { CGContextRef c = CGBitmapContextCreate(p, W, H, 8, row, RGB(), (CGBitmapInfo)kCGImageAlphaPremultipliedFirst | kCGBitmapByteOrder32Little); CGContextTranslateCTM(c, 0, H); CGContextScaleCTM(c, 1, -1); return c; }
static void jpg(CGContextRef c, const char *f, float q = .88f) { CGImageRef i = CGBitmapContextCreateImage(c); CGImageDestinationRef d = CGImageDestinationCreateWithURL((__bridge CFURLRef)[NSURL fileURLWithPath:@(f)], CFSTR("public.jpeg"), 1, nil); CGImageDestinationAddImage(d, i, (__bridge CFDictionaryRef)@{(id)kCGImageDestinationLossyCompressionQuality : @(q)}); CGImageDestinationFinalize(d); CFRelease(d); CGImageRelease(i); }
static NSDictionary *REC709 = @{AVVideoColorPrimariesKey : AVVideoColorPrimaries_ITU_R_709_2, AVVideoTransferFunctionKey : AVVideoTransferFunction_ITU_R_709_2, AVVideoYCbCrMatrixKey : AVVideoYCbCrMatrix_ITU_R_709_2};
static bool done(AVAssetWriter *w) { dispatch_semaphore_t s = dispatch_semaphore_create(0); [w finishWritingWithCompletionHandler:^{ dispatch_semaphore_signal(s); }]; dispatch_semaphore_wait(s, DISPATCH_TIME_FOREVER); if (w.status != AVAssetWriterStatusCompleted) fprintf(stderr, "%s\n", w.error.description.UTF8String); return w.status == AVAssetWriterStatusCompleted; }
static int film(const char *file) {
  NSURL *u = [NSURL fileURLWithPath:@(file)]; [NSFileManager.defaultManager removeItemAtURL:u error:nil];
  AVAssetWriter *w = [AVAssetWriter assetWriterWithURL:u fileType:AVFileTypeQuickTimeMovie error:nil];
  AVAssetWriterInput *in = [AVAssetWriterInput assetWriterInputWithMediaType:AVMediaTypeVideo outputSettings:@{AVVideoCodecKey : AVVideoCodecTypeAppleProRes422HQ, AVVideoWidthKey : @(W), AVVideoHeightKey : @(H), AVVideoColorPropertiesKey : REC709}];
  AVAssetWriterInputPixelBufferAdaptor *ad = [AVAssetWriterInputPixelBufferAdaptor assetWriterInputPixelBufferAdaptorWithAssetWriterInput:in sourcePixelBufferAttributes:@{(id)kCVPixelBufferPixelFormatTypeKey : @(kCVPixelFormatType_32BGRA), (id)kCVPixelBufferWidthKey : @(W), (id)kCVPixelBufferHeightKey : @(H)}];
  [w addInput:in]; [w startWriting]; [w startSessionAtSourceTime:kCMTimeZero];
  for (int f = 0; f < LEN; f++) @autoreleasepool {
    while (!in.readyForMoreMediaData) usleep(1000);
    CVPixelBufferRef p; CVPixelBufferPoolCreatePixelBuffer(nil, ad.pixelBufferPool, &p); CVPixelBufferLockBaseAddress(p, 0);
    C = canvas(CVPixelBufferGetBaseAddress(p), CVPixelBufferGetBytesPerRow(p)); draw(f); CGContextFlush(C); CGContextRelease(C); CVPixelBufferUnlockBaseAddress(p, 0);
    [ad appendPixelBuffer:p withPresentationTime:CMTimeMake(f, FPS)]; CVPixelBufferRelease(p);
  }
  [in markAsFinished]; [w endSessionAtSourceTime:CMTimeMake(LEN, FPS)]; return !done(w);
}
static int finish(const char *mov, const char *wav, const char *mp4, int bits) {
  NSURL *u = [NSURL fileURLWithPath:@(mp4)]; [NSFileManager.defaultManager removeItemAtURL:u error:nil];
  AVURLAsset *v = [AVURLAsset assetWithURL:[NSURL fileURLWithPath:@(mov)]], *a = [AVURLAsset assetWithURL:[NSURL fileURLWithPath:@(wav)]];
  AVAssetReader *ra = [AVAssetReader assetReaderWithAsset:a error:nil];
  AVAssetTrack *vt = [v tracksWithMediaType:AVMediaTypeVideo].firstObject;
  AVAssetReaderTrackOutput *oa = [AVAssetReaderTrackOutput assetReaderTrackOutputWithTrack:[a tracksWithMediaType:AVMediaTypeAudio].firstObject outputSettings:@{AVFormatIDKey : @(kAudioFormatLinearPCM), AVLinearPCMBitDepthKey : @32, AVLinearPCMIsFloatKey : @YES, AVLinearPCMIsNonInterleaved : @NO, AVLinearPCMIsBigEndianKey : @NO}];
  [ra addOutput:oa]; [ra startReading];
  AVAssetWriter *w = [AVAssetWriter assetWriterWithURL:u fileType:AVFileTypeMPEG4 error:nil]; w.shouldOptimizeForNetworkUse = YES;
  AVAssetWriterInput *iv = [AVAssetWriterInput assetWriterInputWithMediaType:AVMediaTypeVideo outputSettings:@{AVVideoCodecKey : AVVideoCodecTypeH264, AVVideoWidthKey : @(W), AVVideoHeightKey : @(H), AVVideoColorPropertiesKey : REC709, AVVideoCompressionPropertiesKey : @{AVVideoAverageBitRateKey : @(bits), AVVideoProfileLevelKey : AVVideoProfileLevelH264HighAutoLevel, AVVideoH264EntropyModeKey : AVVideoH264EntropyModeCABAC, AVVideoMaxKeyFrameIntervalKey : @90, AVVideoExpectedSourceFrameRateKey : @(FPS), AVVideoAllowFrameReorderingKey : @YES}}];
  iv.performsMultiPassEncodingIfSupported = YES;
  AudioChannelLayout st = {}; st.mChannelLayoutTag = kAudioChannelLayoutTag_Stereo;
  AVAssetWriterInput *ia = [AVAssetWriterInput assetWriterInputWithMediaType:AVMediaTypeAudio outputSettings:@{AVFormatIDKey : @(kAudioFormatMPEG4AAC), AVSampleRateKey : @48000, AVNumberOfChannelsKey : @2, AVEncoderBitRateKey : @192000, AVChannelLayoutKey : [NSData dataWithBytes:&st length:sizeof st]}];
  [w addInput:iv]; [w addInput:ia]; [w startWriting]; [w startSessionAtSourceTime:kCMTimeZero];
  printf("several passes: %s\n", iv.canPerformMultiplePasses ? "yes" : "no");
  dispatch_group_t g = dispatch_group_create(); dispatch_queue_t qa = dispatch_queue_create("a", nil), qv = dispatch_queue_create("v", nil);
  dispatch_group_enter(g); [ia requestMediaDataWhenReadyOnQueue:qa usingBlock:^{ while (ia.readyForMoreMediaData) { CMSampleBufferRef b = [oa copyNextSampleBuffer]; if (!b) { [ia markAsFinished]; dispatch_group_leave(g); return; } [ia appendSampleBuffer:b]; CFRelease(b); } }];
  __block int pass = 0; dispatch_group_enter(g);
  [iv respondToEachPassDescriptionOnQueue:qv usingBlock:^{
    if (!iv.currentPassDescription) { [iv markAsFinished]; dispatch_group_leave(g); return; }
    pass++; printf("pass %d\n", pass); fflush(stdout);
    NSArray<NSValue *> *parts = iv.currentPassDescription.sourceTimeRanges; __block NSUInteger at = 0; __block AVAssetReader *rv = nil; __block AVAssetReaderTrackOutput *ov = nil;
    [iv requestMediaDataWhenReadyOnQueue:qv usingBlock:^{
      while (iv.readyForMoreMediaData) {
        if (!rv) {
          if (at == parts.count) { [iv markCurrentPassAsFinished]; return; }
          rv = [AVAssetReader assetReaderWithAsset:v error:nil]; rv.timeRange = parts[at++].CMTimeRangeValue;
          ov = [AVAssetReaderTrackOutput assetReaderTrackOutputWithTrack:vt outputSettings:@{(id)kCVPixelBufferPixelFormatTypeKey : @(kCVPixelFormatType_420YpCbCr8BiPlanarVideoRange)}]; [rv addOutput:ov]; [rv startReading];
        }
        CMSampleBufferRef b = [ov copyNextSampleBuffer]; if (!b) { rv = nil; continue; } [iv appendSampleBuffer:b]; CFRelease(b);
      }
    }];
  }];
  dispatch_group_wait(g, DISPATCH_TIME_FOREVER); [w endSessionAtSourceTime:CMTimeMake(LEN, FPS)]; return !done(w);
}
static int sheet(const char *file, float step, int cols, const char *out, float from, float to) {
  AVURLAsset *a = [AVURLAsset assetWithURL:[NSURL fileURLWithPath:@(file)]]; AVAssetImageGenerator *g = [AVAssetImageGenerator assetImageGeneratorWithAsset:a]; g.requestedTimeToleranceBefore = g.requestedTimeToleranceAfter = kCMTimeZero; g.maximumSize = CGSizeMake(1920 / cols, 0);
  if (to <= 0) to = CMTimeGetSeconds(a.duration);
  int n = (int)std::ceil((to - from) / step - .001f), w = 1920 / cols, h = w * 9 / 16, rows = (n + cols - 1) / cols; CGContextRef c = CGBitmapContextCreate(nil, w * cols, h * rows, 8, 0, RGB(), (CGBitmapInfo)kCGImageAlphaPremultipliedLast);
  for (int i = 0; i < n; i++) @autoreleasepool { float t = from + i * step; CGImageRef m = [g copyCGImageAtTime:CMTimeMake((int)std::lround(t * FPS) * 20 + 2, FPS * 20) actualTime:nil error:nil]; if (!m) continue; int x = i % cols * w, y = (rows - 1 - i / cols) * h; CGContextDrawImage(c, CGRectMake(x, y, w - 2, h - 2), m); CGImageRelease(m); char b[16]; snprintf(b, 16, "%.2f", t); CTLineRef l = line(b, MID, 20); CGContextSetRGBFillColor(c, 0, 0, 0, .6); CGContextFillRect(c, CGRectMake(x, y, 58, 22)); CGContextSetRGBFillColor(c, 1, 1, 0, 1); CGContextSetTextPosition(c, x + 4, y + 4); CTLineDraw(l, c); CFRelease(l); }
  jpg(c, out, .8f); return 0;
}
// looks at every frame: dark ones, frames that stand still, sudden changes that are not a cut
static int check(const char *file) {
  AVURLAsset *a = [AVURLAsset assetWithURL:[NSURL fileURLWithPath:@(file)]]; AVAssetReader *r = [AVAssetReader assetReaderWithAsset:a error:nil];
  for (AVAssetTrack *t in a.tracks) { CMFormatDescriptionRef d = (__bridge CMFormatDescriptionRef)t.formatDescriptions.firstObject; FourCharCode c = CMFormatDescriptionGetMediaSubType(d); printf("track %c%c%c%c  %.2f s  %.0fx%.0f  %.2f fps  %.0f kbit/s\n", c >> 24, c >> 16 & 255, c >> 8 & 255, c & 255, CMTimeGetSeconds(t.timeRange.duration), t.naturalSize.width, t.naturalSize.height, t.nominalFrameRate, t.estimatedDataRate / 1000); }
  AVAssetReaderTrackOutput *o = [AVAssetReaderTrackOutput assetReaderTrackOutputWithTrack:[a tracksWithMediaType:AVMediaTypeVideo].firstObject outputSettings:@{(id)kCVPixelBufferPixelFormatTypeKey : @(kCVPixelFormatType_420YpCbCr8BiPlanarVideoRange)}]; [r addOutput:o]; [r startReading];
  std::vector<uint8_t> was; int f = 0; CMSampleBufferRef b; std::string dark, same, cut;
  while ((b = [o copyNextSampleBuffer])) { CVPixelBufferRef p = CMSampleBufferGetImageBuffer(b); if (!p) { CFRelease(b); continue; } CVPixelBufferLockBaseAddress(p, 1); uint8_t *y = (uint8_t *)CVPixelBufferGetBaseAddressOfPlane(p, 0); size_t s = CVPixelBufferGetBytesPerRowOfPlane(p, 0); std::vector<uint8_t> now; double m = 0, d = 0; for (int j = 4; j < H; j += 8) for (int i = 4; i < W; i += 8) now.push_back(y[j * s + i]), m += y[j * s + i]; CVPixelBufferUnlockBaseAddress(p, 1); CFRelease(b);
    m /= now.size(); if (!was.empty()) { for (size_t i = 0; i < now.size(); i++) d += abs(now[i] - was[i]); d /= now.size(); } char t[24]; snprintf(t, 24, " %.2f", f / 30.); if (m < 19) dark += t; else if (f && d < .02) same += t; if (d > 22) cut += t; was = now; f++; }
  printf("%d frames\ndark:%s\nstill:%s\nbig changes:%s\n", f, dark.c_str(), same.c_str(), cut.c_str()); return 0;
}
int main(int n, char **v) {
  @autoreleasepool {
    std::string filmTxt, logoDir, pagePic; std::vector<std::pair<float, std::string>> stills; const char *out = nullptr, *posterFile = nullptr; std::string posterShot; float posterAt = 0;
    for (int i = 1; i < n; i++) {
      std::string a = v[i];
      if (a == "--finish") return finish(v[i + 1], v[i + 2], v[i + 3], atoi(v[i + 4]));
      if (a == "--check") return check(v[i + 1]);
      if (a == "--frames") return sheet(v[i + 1], atof(v[i + 2]), atoi(v[i + 3]), v[i + 4], n > i + 5 ? atof(v[i + 5]) : 0, n > i + 6 ? atof(v[i + 6]) : 0);
      if (a == "--film") filmTxt = v[++i]; else if (a == "--shots") shots = v[++i]; else if (a == "--logo") logoDir = v[++i]; else if (a == "--page") pagePic = v[++i]; else if (a == "--out") out = v[++i]; else if (a == "--poster") posterShot = v[i + 1], posterAt = atof(v[i + 2]), posterFile = v[i + 3], i += 3;
      else if (a == "--still") { for (i++; i + 1 < n; i += 2) stills.push_back({(float)atof(v[i]), v[i + 1]}); }
    }
    badge = load(logoDir + "/badge.png"), word = load(logoDir + "/word.png"), page = load(pagePic);
    std::ifstream f(filmTxt); std::string l;
    while (std::getline(f, l)) { std::istringstream s(l); std::string k; s >> k; if (k == "clip") { Clip c; s >> c.a >> c.b >> c.shot >> c.in >> c.z0 >> c.z1 >> c.cx >> c.cy >> c.vol; clips.push_back(c); } else if (k == "cap") { Cap c; s >> c.a >> c.b >> c.x >> c.y >> c.size >> c.side; size_t q = l.find('"'), e = l.rfind('"'); c.en = l.substr(q + 1, e - q - 1), c.ja = l.substr(e + 2); caps.push_back(c); } else if (k == "flash") { Flash q; s >> q.t >> q.s >> q.d; flashes.push_back(q); } }
    for (auto &q : stills) { C = canvas(nil, 0); draw((int)std::lround(q.first * FPS)); jpg(C, q.second.c_str()); CGContextRelease(C); }
    if (posterFile) { C = canvas(nil, 0); CGContextSetInterpolationQuality(C, kCGInterpolationHigh); poster(readers["poster"].frame(shots + "/" + posterShot + ".mov", (int)(posterAt * FPS))); jpg(C, posterFile, .86f); CGContextRelease(C); }
    return out ? film(out) : 0;
  }
}
