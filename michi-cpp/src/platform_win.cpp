// Pictures (WIC), the instruments' canvas (GDI+) and the choice of graphics driver on Windows.
#include "platform.h"
#include <windows.h>
#include <shellapi.h>
#include <objidl.h>
#include <algorithm>
namespace Gdiplus { using std::max; using std::min; }
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <gdiplus.h>
#include <psapi.h>
#include <wincodec.h>
#include <wrl/client.h>
using Microsoft::WRL::ComPtr;
namespace gp = Gdiplus;

static std::wstring wide(const std::string &s) {
  int n = MultiByteToWideChar(CP_UTF8, 0, s.data(), (int)s.size(), nullptr, 0);
  std::wstring w((size_t)n, 0);
  MultiByteToWideChar(CP_UTF8, 0, s.data(), (int)s.size(), w.data(), n);
  return w;
}

/** Vulkan when a driver offers a graphics chip through it, else OpenGL. MICHI_GRAPHICS=opengl or vulkan decides by hand. */
filament::Engine::Backend pickBackend() {
  using B = filament::Engine::Backend;
  if (const char *e = getenv("MICHI_GRAPHICS")) return !strcmp(e, "opengl") ? B::OPENGL : B::VULKAN;
  HMODULE m = LoadLibraryA("vulkan-1.dll");
  if (!m) return B::OPENGL;
  struct Info { int type; const void *next; unsigned flags; const void *application; unsigned layers; const char *const *layerNames; unsigned ext; const char *const *extNames; } info{1, nullptr, 0, nullptr, 0, nullptr, 0, nullptr}; // VkInstanceCreateInfo
  auto create = (int(__stdcall *)(const Info *, const void *, void **))GetProcAddress(m, "vkCreateInstance");
  auto list = (int(__stdcall *)(void *, unsigned *, void **))GetProcAddress(m, "vkEnumeratePhysicalDevices");
  auto destroy = (void(__stdcall *)(void *, const void *))GetProcAddress(m, "vkDestroyInstance");
  void *inst = nullptr;
  unsigned n = 0;
  if (create && list && destroy && create(&info, nullptr, &inst) == 0 && inst) list(inst, &n, nullptr), destroy(inst, nullptr);
  return n ? B::VULKAN : B::OPENGL;
}
void openLink(const std::string &url) { ShellExecuteA(nullptr, "open", url.c_str(), nullptr, nullptr, SW_SHOWNORMAL); }
void openFolder(const std::string &path) { ShellExecuteA(nullptr, "open", path.c_str(), nullptr, nullptr, SW_SHOWNORMAL); }
double memoryMB() {
  PROCESS_MEMORY_COUNTERS_EX c{};
  GetProcessMemoryInfo(GetCurrentProcess(), (PROCESS_MEMORY_COUNTERS *)&c, sizeof c);
  return (double)c.PrivateUsage / 1e6;
}

// ── Pictures ───────────────────────────────────────────────────────────────

static IWICImagingFactory *wic() { // one for each thread
  thread_local ComPtr<IWICImagingFactory> f;
  if (!f) {
    CoInitializeEx(nullptr, COINIT_MULTITHREADED);
    CoCreateInstance(CLSID_WICImagingFactory, nullptr, CLSCTX_INPROC_SERVER, IID_PPV_ARGS(&f));
  }
  return f.Get();
}
PixelMap decodePixels(const std::string &path) {
  PixelMap p;
  auto *f = wic();
  ComPtr<IWICBitmapDecoder> d;
  ComPtr<IWICBitmapFrameDecode> fr;
  ComPtr<IWICFormatConverter> c;
  if (!f || FAILED(f->CreateDecoderFromFilename(wide(path).c_str(), nullptr, GENERIC_READ, WICDecodeMetadataCacheOnDemand, &d)) || FAILED(d->GetFrame(0, &fr)) || FAILED(f->CreateFormatConverter(&c))) return p;
  if (FAILED(c->Initialize(fr.Get(), GUID_WICPixelFormat32bppRGBA, WICBitmapDitherTypeNone, nullptr, 0, WICBitmapPaletteTypeCustom))) return p;
  UINT w = 0, h = 0;
  c->GetSize(&w, &h);
  auto *px = (uint8_t *)malloc((size_t)w * h * 4);
  if (!px || FAILED(c->CopyPixels(nullptr, w * 4, w * h * 4, px))) { free(px); return p; }
  p.w = w, p.h = h, p.px = px;
  return p;
}
void savePixels(const std::string &path, uint8_t *px, uint32_t w, uint32_t h) {
  bool jpg = path.size() > 4 && path.substr(path.size() - 4) == ".jpg";
  std::vector<uint8_t> bgr((size_t)w * h * 3);
  for (size_t i = 0; i < (size_t)w * h; i++) bgr[i * 3] = px[i * 4 + 2], bgr[i * 3 + 1] = px[i * 4 + 1], bgr[i * 3 + 2] = px[i * 4];
  auto *f = wic();
  ComPtr<IWICStream> s;
  ComPtr<IWICBitmapEncoder> e;
  ComPtr<IWICBitmapFrameEncode> fr;
  if (!f || FAILED(f->CreateStream(&s)) || FAILED(s->InitializeFromFilename(wide(path).c_str(), GENERIC_WRITE)) || FAILED(f->CreateEncoder(jpg ? GUID_ContainerFormatJpeg : GUID_ContainerFormatPng, nullptr, &e))) return (void)fprintf(stderr, "cannot write %s\n", path.c_str());
  WICPixelFormatGUID kind = GUID_WICPixelFormat24bppBGR;
  e->Initialize(s.Get(), WICBitmapEncoderNoCache), e->CreateNewFrame(&fr, nullptr), fr->Initialize(nullptr), fr->SetSize(w, h), fr->SetPixelFormat(&kind);
  fr->WritePixels(h, w * 3, (UINT)bgr.size(), bgr.data()), fr->Commit(), e->Commit();
}

// ── The instruments' canvas ────────────────────────────────────────────────

struct Canvas {
  gp::Bitmap bmp;
  gp::Graphics g;
  gp::Color ink;
  std::vector<gp::GraphicsState> kept;
  Canvas(int w, int h) : bmp(w, h, PixelFormat32bppPARGB), g(&bmp) {
    g.SetSmoothingMode(gp::SmoothingModeAntiAlias), g.SetTextRenderingHint(gp::TextRenderingHintAntiAliasGridFit), g.SetPixelOffsetMode(gp::PixelOffsetModeHalf);
  }
};
#define V (*(Canvas *)c)
#define F(x) (gp::REAL)(x)
Paint::Paint(std::vector<uint8_t> &out, int W, int H, bool mirrorX) : px(out), w(W), h(H) {
  static ULONG_PTR token = [] { ULONG_PTR t; gp::GdiplusStartupInput in; gp::GdiplusStartup(&t, &in, nullptr); return t; }();
  (void)token;
  c = new Canvas(W, H);
  if (mirrorX) V.g.TranslateTransform(F(W), 0), V.g.ScaleTransform(-1, 1);
}
Paint::~Paint() { delete (Canvas *)c; }
void Paint::finish() {
  px.resize((size_t)w * h * 4);
  gp::BitmapData d;
  gp::Rect all(0, 0, w, h);
  V.g.Flush(gp::FlushIntentionSync);
  if (V.bmp.LockBits(&all, gp::ImageLockModeRead, PixelFormat32bppPARGB, &d) == gp::Ok) {
    for (int y = 0; y < h; y++) {
      auto *s = (const uint8_t *)d.Scan0 + y * d.Stride;
      auto *o = px.data() + (size_t)y * w * 4;
      for (int x = 0; x < w; x++, s += 4, o += 4) o[0] = s[2], o[1] = s[1], o[2] = s[0], o[3] = s[3];
    }
    V.bmp.UnlockBits(&d);
  }
}
void Paint::col(uint32_t rgb, float a) { V.ink = gp::Color((BYTE)(a * 255), (BYTE)(rgb >> 16), (BYTE)(rgb >> 8), (BYTE)rgb); }
void Paint::rect(double x, double y, double W, double H) { gp::SolidBrush b(V.ink); V.g.FillRectangle(&b, F(x), F(y), F(W), F(H)); }
void Paint::line(double x0, double y0, double x1, double y1, double lw, bool roundEnds) {
  gp::Pen p(V.ink, F(lw));
  if (roundEnds) p.SetStartCap(gp::LineCapRound), p.SetEndCap(gp::LineCapRound);
  V.g.DrawLine(&p, F(x0), F(y0), F(x1), F(y1));
}
void Paint::arc(double x, double y, double r, double a, double b, double lw) {
  gp::Pen p(V.ink, F(lw));
  const double D = 180 / 3.14159265358979;
  V.g.DrawArc(&p, F(x - r), F(y - r), F(2 * r), F(2 * r), F(a * D), F((b - a) * D));
}
void Paint::disc(double x, double y, double r) { gp::SolidBrush b(V.ink); V.g.FillEllipse(&b, F(x - r), F(y - r), F(2 * r), F(2 * r)); }
void Paint::poly(const std::vector<P> &p) {
  std::vector<gp::PointF> q;
  for (auto &v : p) q.push_back({F(v.x), F(v.y)});
  gp::SolidBrush b(V.ink);
  V.g.FillPolygon(&b, q.data(), (INT)q.size());
}
void Paint::save() { V.kept.push_back(V.g.Save()); }
void Paint::restore() { V.g.Restore(V.kept.back()), V.kept.pop_back(); }
void Paint::move(double x, double y) { V.g.TranslateTransform(F(x), F(y)); }
void Paint::scale(double k) { V.g.ScaleTransform(F(k), F(k)); }
void Paint::turn(double a) { V.g.RotateTransform(F(a * 180 / 3.14159265358979)); }
void Paint::text(const std::string &t, double x, double y, double size, uint32_t rgb, bool bold, int align, double maxW) {
  if (t.empty()) return;
  static gp::FontFamily face(L"Segoe UI");
  int style = bold ? gp::FontStyleBold : gp::FontStyleRegular;
  gp::Font f(&face, F(size), style, gp::UnitPixel);
  std::wstring s = wide(t);
  gp::StringFormat sf(gp::StringFormat::GenericTypographic());
  sf.SetFormatFlags(sf.GetFormatFlags() | gp::StringFormatFlagsNoWrap | gp::StringFormatFlagsMeasureTrailingSpaces);
  gp::RectF box;
  V.g.MeasureString(s.c_str(), (INT)s.size(), &f, gp::PointF(0, 0), &sf, &box);
  double k = maxW > 0 && box.Width > maxW ? maxW / box.Width : 1, up = size * face.GetCellAscent(style) / face.GetEmHeight(style);
  save();
  V.g.TranslateTransform(F(x - (align + 1) * .5 * box.Width * k), F(y + size * .35 - up)), V.g.ScaleTransform(F(k), 1);
  gp::SolidBrush b(gp::Color(255, (BYTE)(rgb >> 16), (BYTE)(rgb >> 8), (BYTE)rgb));
  V.g.DrawString(s.c_str(), (INT)s.size(), &f, gp::PointF(0, 0), &sf, &b);
  restore();
}
