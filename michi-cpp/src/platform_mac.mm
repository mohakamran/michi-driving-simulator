// Pictures and the instruments' canvas on the Mac.
#include "platform.h"
#import <Cocoa/Cocoa.h>
#import <CoreText/CoreText.h>
#import <ImageIO/ImageIO.h>
#include <mach/mach.h>
#include <unordered_map>

/** MICHI_GRAPHICS=opengl tries what old Windows computers get (needs materials made with matc -a opengl). */
filament::Engine::Backend pickBackend() {
  const char *e = getenv("MICHI_GRAPHICS");
  return e && !strcmp(e, "opengl") ? filament::Engine::Backend::OPENGL : filament::Engine::Backend::METAL;
}
void openLink(const std::string &url) { [NSWorkspace.sharedWorkspace openURL:[NSURL URLWithString:@(url.c_str())]]; }
void openFolder(const std::string &path) { [NSWorkspace.sharedWorkspace openURL:[NSURL fileURLWithPath:@(path.c_str())]]; }
double memoryMB() {
  task_vm_info_data_t ti;
  mach_msg_type_number_t n = TASK_VM_INFO_COUNT;
  task_info(mach_task_self(), TASK_VM_INFO, (task_info_t)&ti, &n);
  return ti.phys_footprint / 1e6;
}
PixelMap decodePixels(const std::string &path) {
  PixelMap p;
  @autoreleasepool {
    NSURL *u = [NSURL fileURLWithPath:@(path.c_str())];
    CGImageSourceRef s = CGImageSourceCreateWithURL((__bridge CFURLRef)u, nullptr);
    if (!s) return p;
    CGImageRef im = CGImageSourceCreateImageAtIndex(s, 0, nullptr);
    CFRelease(s);
    if (!im) return p;
    p.w = (uint32_t)CGImageGetWidth(im);
    p.h = (uint32_t)CGImageGetHeight(im);
    p.px = (uint8_t *)calloc(p.w * p.h, 4);
    CGColorSpaceRef cs = CGImageGetColorSpace(im); // the numbers as they are: no colour conversion
    CGColorSpaceRef rgb = cs && CGColorSpaceGetModel(cs) == kCGColorSpaceModelRGB ? CGColorSpaceRetain(cs) : CGColorSpaceCreateDeviceRGB();
    CGContextRef c = CGBitmapContextCreate(p.px, p.w, p.h, 8, p.w * 4, rgb, (CGBitmapInfo)kCGImageAlphaPremultipliedLast);
    CGContextSetBlendMode(c, kCGBlendModeCopy);
    CGContextDrawImage(c, CGRectMake(0, 0, p.w, p.h), im);
    CGContextRelease(c);
    CGColorSpaceRelease(rgb);
    CGImageRelease(im);
    for (size_t i = 0; i < (size_t)p.w * p.h; i++) {
      uint8_t *q = p.px + i * 4;
      if (q[3] && q[3] < 255)
        for (int k = 0; k < 3; k++) q[k] = (uint8_t)std::min(255, q[k] * 255 / q[3]);
    }
  }
  return p;
}
void savePixels(const std::string &path, uint8_t *px, uint32_t w, uint32_t h) {
  @autoreleasepool {
    for (size_t i = 0; i < (size_t)w * h; i++) px[i * 4 + 3] = 255;
    CGColorSpaceRef cs = CGColorSpaceCreateWithName(kCGColorSpaceSRGB);
    CGContextRef c = CGBitmapContextCreate(px, w, h, 8, w * 4, cs, (CGBitmapInfo)kCGImageAlphaPremultipliedLast);
    CGImageRef im = CGBitmapContextCreateImage(c);
    bool jpg = path.size() > 4 && path.substr(path.size() - 4) == ".jpg";
    CGImageDestinationRef d = CGImageDestinationCreateWithURL((__bridge CFURLRef)[NSURL fileURLWithPath:@(path.c_str())], jpg ? CFSTR("public.jpeg") : CFSTR("public.png"), 1, nullptr);
    if (d) {
      CGImageDestinationAddImage(d, im, (__bridge CFDictionaryRef) @{(id)kCGImageDestinationLossyCompressionQuality : @0.9});
      CGImageDestinationFinalize(d);
      CFRelease(d);
    }
    CGImageRelease(im);
    CGContextRelease(c);
    CGColorSpaceRelease(cs);
  }
}


#define C ((CGContextRef)c)
Paint::Paint(std::vector<uint8_t> &out, int W, int H, bool mirrorX) : px(out), w(W), h(H) {
  px.assign((size_t)(W * H * 4), 0);
  static CGColorSpaceRef cs = CGColorSpaceCreateWithName(kCGColorSpaceSRGB);
  c = CGBitmapContextCreate(px.data(), (size_t)W, (size_t)H, 8, (size_t)W * 4, cs, (CGBitmapInfo)kCGImageAlphaPremultipliedLast);
  CGContextTranslateCTM(C, 0, H), CGContextScaleCTM(C, 1, -1);
  if (mirrorX) CGContextTranslateCTM(C, W, 0), CGContextScaleCTM(C, -1, 1);
}
Paint::~Paint() { CGContextRelease(C); }
void Paint::finish() { CGContextFlush(C); }
void Paint::col(uint32_t rgb, float a) {
  CGFloat r = (rgb >> 16 & 255) / 255.0, g = (rgb >> 8 & 255) / 255.0, b = (rgb & 255) / 255.0;
  CGContextSetRGBFillColor(C, r, g, b, a), CGContextSetRGBStrokeColor(C, r, g, b, a);
}
void Paint::rect(double x, double y, double W, double H) { CGContextFillRect(C, CGRectMake(x, y, W, H)); }
void Paint::line(double x0, double y0, double x1, double y1, double lw, bool roundEnds) {
  CGContextSetLineCap(C, roundEnds ? kCGLineCapRound : kCGLineCapButt), CGContextSetLineWidth(C, lw);
  CGContextMoveToPoint(C, x0, y0), CGContextAddLineToPoint(C, x1, y1), CGContextStrokePath(C);
}
void Paint::arc(double x, double y, double r, double a, double b, double lw) {
  CGContextSetLineCap(C, kCGLineCapButt), CGContextSetLineWidth(C, lw);
  CGContextAddArc(C, x, y, r, a, b, 0), CGContextStrokePath(C);
}
void Paint::disc(double x, double y, double r) { CGContextFillEllipseInRect(C, CGRectMake(x - r, y - r, 2 * r, 2 * r)); }
void Paint::poly(const std::vector<P> &p) {
  for (size_t i = 0; i < p.size(); i++) i ? CGContextAddLineToPoint(C, p[i].x, p[i].y) : CGContextMoveToPoint(C, p[i].x, p[i].y);
  CGContextFillPath(C);
}
void Paint::save() { CGContextSaveGState(C); }
void Paint::restore() { CGContextRestoreGState(C); }
void Paint::move(double x, double y) { CGContextTranslateCTM(C, x, y); }
void Paint::scale(double k) { CGContextScaleCTM(C, k, k); }
void Paint::turn(double a) { CGContextRotateCTM(C, a); }
void Paint::text(const std::string &t, double x, double y, double size, uint32_t rgb, bool bold, int align, double maxW) {
  @autoreleasepool {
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
    CGContextSaveGState(C);
    CGContextTranslateCTM(C, x - (align + 1) * 0.5 * tw * k, y + CTFontGetCapHeight(f) / 2);
    CGContextScaleCTM(C, k, -1);
    CGContextSetTextMatrix(C, CGAffineTransformIdentity);
    CGContextSetTextPosition(C, 0, 0);
    CTLineDraw(l, C);
    CGContextRestoreGState(C);
    CFRelease(l);
  }
}
