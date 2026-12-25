// What each system does its own way. One implementation per system: *_mac.mm and *_win.cpp.
#pragma once
#include <cstdint>
#include <filament/Engine.h>
#include <string>
#include <vector>

filament::Engine::Backend pickBackend(); // how the graphics chip is spoken to
double memoryMB();
/** Are these packs of files here? On a computer always; a browser fetches them (web/pack.py says what is in each). */
#ifdef __EMSCRIPTEN__
bool filesReady(const std::vector<std::string> &packs);
#else
inline bool filesReady(const std::vector<std::string> &) { return true; }
#endif
#ifdef __EMSCRIPTEN__
constexpr bool WEB = true;
#else
constexpr bool WEB = false;
#endif

struct PixelMap {
  uint32_t w = 0, h = 0;
  uint8_t *px = nullptr; // RGBA, from malloc
};
PixelMap decodePixels(const std::string &path); // px stays null when it cannot be read; called from many threads
void savePixels(const std::string &path, uint8_t *px, uint32_t w, uint32_t h); // .jpg or .png

/** A small 2-D canvas for the instruments: y goes down, angles are clockwise from the right. */
struct Paint {
  Paint(std::vector<uint8_t> &px, int W, int H, bool mirrorX);
  ~Paint();
  void finish(); // the picture is complete in px: call before using it
  void col(uint32_t rgb, float a = 1);
  void rect(double x, double y, double W, double H);
  void line(double x0, double y0, double x1, double y1, double lw, bool roundEnds = false);
  void arc(double x, double y, double r, double a, double b, double lw);
  void disc(double x, double y, double r);
  struct P { double x, y; };
  void poly(const std::vector<P> &p);
  void save();
  void restore();
  void move(double x, double y);
  void scale(double k);
  void turn(double a);
  /** align -1 left, 0 centre, 1 right; y = middle of the letters. */
  void text(const std::string &t, double x, double y, double size, uint32_t rgb, bool bold = true, int align = 0, double maxW = 0);
  void *c;
  std::vector<uint8_t> &px;
  int w, h;
};
