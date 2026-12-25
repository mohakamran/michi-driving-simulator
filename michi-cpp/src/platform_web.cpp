// The browser's own ways: files fetched in packs, pictures, the instruments' canvas and the letters of the menu.
#include "platform.h"
#include "ui.h"
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <emscripten.h>
#include <emscripten/heap.h>
#include <imgui_internal.h>
#define STB_IMAGE_IMPLEMENTATION
#define STBI_ONLY_JPEG
#define STBI_ONLY_PNG
#include <stb_image.h>

filament::Engine::Backend pickBackend() { return filament::Engine::Backend::OPENGL; } // WebGL 2
double memoryMB() { return (double)emscripten_get_heap_size() / 1e6; }

/** Asks the page for a pack of files; true once they are all in place. */
EM_JS(int, askPack, (const char *name), { return Module.want(UTF8ToString(name)) ? 1 : 0; });
bool filesReady(const std::vector<std::string> &packs) {
  bool all = true;
  for (auto &p : packs) all &= askPack(p.c_str()) != 0;
  return all;
}

PixelMap decodePixels(const std::string &path) {
  PixelMap p;
  int w = 0, h = 0, n = 0;
  p.px = stbi_load(path.c_str(), &w, &h, &n, 4);
  p.w = (uint32_t)w, p.h = (uint32_t)h;
  return p;
}
EM_JS(void, savePicture, (const char *name, const uint8_t *px, int w, int h), {
  const c = document.createElement('canvas');
  c.width = w, c.height = h;
  c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(HEAPU8.slice(px, px + w * h * 4)), w, h), 0, 0);
  const a = document.createElement('a'), f = UTF8ToString(name);
  a.download = f.slice(f.lastIndexOf('/') + 1), a.href = c.toDataURL('image/png'), a.click();
});
void savePixels(const std::string &path, uint8_t *px, uint32_t w, uint32_t h) { savePicture(path.c_str(), px, (int)w, (int)h); }

// ── The instruments' canvas ────────────────────────────────────────────────

EM_JS(int, cvNew, (int w, int h, int mirror), {
  const M = Module.cv || (Module.cv = {free: [], all: []});
  let i = M.all.findIndex((x) => !x.busy && x.c.width === w && x.c.height === h);
  if (i < 0) {
    const c = document.createElement('canvas');
    c.width = w, c.height = h;
    i = M.all.push({c, g: c.getContext('2d', {willReadFrequently: true})}) - 1;
  }
  const o = M.all[i], g = o.g;
  o.busy = true, g.setTransform(1, 0, 0, 1, 0, 0), g.clearRect(0, 0, w, h), g.save();
  if (mirror) g.translate(w, 0), g.scale(-1, 1);
  return i;
});
EM_JS(void, cvFree, (int i), { Module.cv.all[i].g.restore(), Module.cv.all[i].busy = false; });
EM_JS(void, cvRead, (int i, uint8_t *to), { const o = Module.cv.all[i]; HEAPU8.set(o.g.getImageData(0, 0, o.c.width, o.c.height).data, to); });
EM_JS(void, cvCol, (int i, int rgb, float a), { const g = Module.cv.all[i].g; g.fillStyle = g.strokeStyle = `rgba(${rgb >> 16 & 255},${rgb >> 8 & 255},${rgb & 255},${a})`; });
EM_JS(void, cvRect, (int i, double x, double y, double w, double h), { Module.cv.all[i].g.fillRect(x, y, w, h); });
EM_JS(void, cvLine, (int i, double a, double b, double c, double d, double w, int r), { const g = Module.cv.all[i].g; g.lineCap = r ? 'round' : 'butt', g.lineWidth = w, g.beginPath(), g.moveTo(a, b), g.lineTo(c, d), g.stroke(); });
EM_JS(void, cvArc, (int i, double x, double y, double r, double a, double b, double w), { const g = Module.cv.all[i].g; g.lineCap = 'butt', g.beginPath(), g.arc(x, y, r, a, b); if (w > 0) g.lineWidth = w, g.stroke(); else g.fill(); });
EM_JS(void, cvPoly, (int i, const double *p, int n), { const g = Module.cv.all[i].g; g.beginPath(); for (let k = 0; k < n; k++) g.lineTo(HEAPF64[(p >> 3) + k * 2], HEAPF64[(p >> 3) + k * 2 + 1]); g.closePath(), g.fill(); });
EM_JS(void, cvTurn, (int i, int what, double a, double b), { const g = Module.cv.all[i].g; what === 0 ? g.save() : what === 1 ? g.restore() : what === 2 ? g.translate(a, b) : what === 3 ? g.scale(a, a) : g.rotate(a); });
EM_JS(void, cvText, (int i, const char *t, double x, double y, double size, int rgb, int bold, int align, double max), {
  const g = Module.cv.all[i].g, s = UTF8ToString(t);
  g.font = `${bold ? 700 : 400} ${size}px "Avenir Next", "Segoe UI", "Hiragino Sans", "Noto Sans JP", sans-serif`;
  g.textAlign = align < 0 ? 'left' : align > 0 ? 'right' : 'center', g.textBaseline = 'alphabetic', g.fillStyle = `rgb(${rgb >> 16 & 255},${rgb >> 8 & 255},${rgb & 255})`;
  max > 0 ? g.fillText(s, x, y + size * .35, max) : g.fillText(s, x, y + size * .35);
});
#define I ((int)(intptr_t)c)
Paint::Paint(std::vector<uint8_t> &out, int W, int H, bool mirrorX) : px(out), w(W), h(H) { c = (void *)(intptr_t)cvNew(W, H, mirrorX); }
Paint::~Paint() { cvFree(I); }
void Paint::finish() { px.resize((size_t)w * h * 4), cvRead(I, px.data()); }
void Paint::col(uint32_t rgb, float a) { cvCol(I, (int)rgb, a); }
void Paint::rect(double x, double y, double W, double H) { cvRect(I, x, y, W, H); }
void Paint::line(double x0, double y0, double x1, double y1, double lw, bool roundEnds) { cvLine(I, x0, y0, x1, y1, lw, roundEnds); }
void Paint::arc(double x, double y, double r, double a, double b, double lw) { cvArc(I, x, y, r, a, b, lw); }
void Paint::disc(double x, double y, double r) { cvArc(I, x, y, r, 0, 6.2831853, 0); }
void Paint::poly(const std::vector<P> &p) { cvPoly(I, &p[0].x, (int)p.size()); }
void Paint::save() { cvTurn(I, 0, 0, 0); }
void Paint::restore() { cvTurn(I, 1, 0, 0); }
void Paint::move(double x, double y) { cvTurn(I, 2, x, y); }
void Paint::scale(double k) { cvTurn(I, 3, k, 0); }
void Paint::turn(double a) { cvTurn(I, 4, a, 0); }
void Paint::text(const std::string &t, double x, double y, double size, uint32_t rgb, bool bold, int align, double maxW) { cvText(I, t.c_str(), x, y, size, (int)rgb, bold, align, maxW); }
#undef I

// ── The menu's letters, drawn by the browser from the fonts of the computer (Japanese too) ─────────────

EM_JS(double, letter, (int face, int code, double px, int *box, uint8_t *to, int cap), {
  if (!Module.ltr) {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d', {willReadFrequently: true}), jp = '"Hiragino Sans", "Yu Gothic", "Meiryo", "Noto Sans CJK JP", "Noto Sans JP", sans-serif';
    g.font = '40px monospace';
    const w = (f) => (g.font = `40px "${f}", monospace`, g.measureText('MICHI drives').width), base = w('no such font');
    Module.condensed = w('Avenir Next Condensed') !== base;
    const cond = Module.condensed ? '"Avenir Next Condensed", ' : '';
    Module.ltr = {c, g, f: [['500', '"Avenir Next", "Segoe UI", ' + jp], ['700', cond + '"Segoe UI", ' + jp], ['italic 900', cond + '"Segoe UI", ' + jp]]};
  }
  const {c, g, f} = Module.ltr, s = String.fromCodePoint(code), set = () => { g.font = `${f[face][0]} ${px}px ${f[face][1]}`, g.textBaseline = 'alphabetic', g.fillStyle = '#fff'; };
  set();
  const m = g.measureText(s), x0 = Math.floor(-m.actualBoundingBoxLeft) - 1, y0 = Math.floor(-m.actualBoundingBoxAscent) - 1, x1 = Math.ceil(m.actualBoundingBoxRight) + 1, y1 = Math.ceil(m.actualBoundingBoxDescent) + 1, w = x1 - x0, h = y1 - y0;
  const seen = m.actualBoundingBoxRight + m.actualBoundingBoxLeft > .01 && w > 0 && h > 0;
  if (box) HEAP32[box >> 2] = x0, HEAP32[(box >> 2) + 1] = y0, HEAP32[(box >> 2) + 2] = seen ? w : 0, HEAP32[(box >> 2) + 3] = seen ? h : 0;
  if (to && seen && w * h <= cap) {
    if (c.width < w || c.height < h) c.width = Math.max(c.width, w), c.height = Math.max(c.height, h), set();
    g.clearRect(0, 0, w, h), g.fillText(s, -x0, -y0);
    const d = g.getImageData(0, 0, w, h).data;
    for (let i = 0; i < w * h; i++) HEAPU8[to + i] = d[i * 4 + 3];
  }
  return m.width;
});
EM_JS(int, hasCondensed, (), { return Module.condensed ? 1 : 0; });
static constexpr float EM = 1 / 1.366f; // letters for each line height, as with the Mac's font
static int faceOf(ImFontConfig *s) { return (int)s->FontNo; }
static bool loadGlyph(ImFontAtlas *atlas, ImFontConfig *src, ImFontBaked *baked, void *, ImWchar code, ImFontGlyph *out, float *advance) {
  if (code < 32) return false;
  float den = src->RasterizerDensity * baked->RasterizerDensity, px = baked->Size * EM * den;
  int box[4];
  float adv = (float)letter(faceOf(src), (int)code, px, box, nullptr, 0) / den;
  if (advance) return *advance = adv, true;
  out->Codepoint = code, out->AdvanceX = adv;
  int w = box[2], h = box[3];
  if (!w) return true;
  ImFontAtlasRectId id = ImFontAtlasPackAddRect(atlas, w, h);
  if (id == ImFontAtlasRectId_Invalid) return false;
  ImTextureRect *r = ImFontAtlasPackGetRect(atlas, id);
  auto &tmp = atlas->Builder->TempBuffer;
  tmp.resize(w * h);
  memset(tmp.Data, 0, (size_t)(w * h));
  letter(faceOf(src), (int)code, px, nullptr, tmp.Data, w * h);
  float base = std::round(baked->Ascent);
  out->X0 = (float)box[0] / den, out->Y0 = (float)box[1] / den + base, out->X1 = (float)(box[0] + w) / den, out->Y1 = (float)(box[1] + h) / den + base;
  out->Visible = true, out->PackId = id;
  ImFontAtlasBakedSetFontGlyphBitmap(atlas, baked, src, out, r, tmp.Data, ImTextureFormat_Alpha8, w);
  return true;
}
namespace ui { ImFont *webFont(int face); bool webCondensed(); }
ImFont *ui::webFont(int face) {
  static ImFontLoader L;
  L.Name = "browser";
  L.FontSrcInit = [](ImFontAtlas *, ImFontConfig *) { return true; };
  L.FontSrcContainsGlyph = [](ImFontAtlas *, ImFontConfig *, ImWchar c) { return c >= 32; };
  L.FontBakedInit = [](ImFontAtlas *, ImFontConfig *, ImFontBaked *b, void *) { b->Ascent = std::ceil(b->Size * EM), b->Descent = std::floor(-b->Size * .366f * EM); return true; };
  L.FontBakedLoadGlyph = loadGlyph;
  ImFontConfig c;
  c.FontLoader = &L, c.FontNo = (ImU32)face, c.SizePixels = 24;
  snprintf(c.Name, sizeof c.Name, "face %d", face);
  letter(0, 'M', 20, nullptr, nullptr, 0);
  return ImGui::GetIO().Fonts->AddFont(&c);
}
bool ui::webCondensed() { return hasCondensed() != 0; }
