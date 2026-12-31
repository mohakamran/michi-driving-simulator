#include "ui.h"
#include <cmath>
#include <filesystem>
#include <unordered_map>
namespace ui {
bool ja = false;
ImFont *body, *bold, *heavy;
Pad pad;
float W = 1440, H = 900, S = 1, dt = 0, time = 0;
bool moved = false, chose = false;
static int cur = -1, focus = 0, n = 0, lastN = 0;
static std::unordered_map<int, int> kept;
static std::unordered_map<int, float> anim;
static bool mouseMoved = false;
bool pointer = false, hovering = false;

#if defined(_WIN32)
// Windows has no narrow bold face of its own, so Segoe's letters are drawn a little narrower.
static float narrow(const ImFont *f) { return f == heavy ? .84f : f == bold ? .86f : .98f; }
#else
static float narrow(const ImFont *) { return 1; }
#endif
void fonts() {
  auto &a = *ImGui::GetIO().Fonts;
  auto make = [&](const char *file, int no, std::initializer_list<const char *> jp) -> ImFont * {
    ImFontConfig c;
    c.FontNo = (ImU32)no;
    c.OversampleH = 2;
    ImFont *f = std::filesystem::exists(file) ? a.AddFontFromFileTTF(file, 24, &c) : nullptr;
    ImFontConfig m;
    m.MergeMode = true;
    for (auto *j : jp)
      if (f && std::filesystem::exists(j)) { a.AddFontFromFileTTF(j, 22, &m); break; }
    return f ? f : a.AddFontDefault();
  };
#ifdef _WIN32
#define FONT(x) "C:/Windows/Fonts/" x
  body = make(FONT("segoeui.ttf"), 0, {FONT("YuGothM.ttc"), FONT("meiryo.ttc"), FONT("msgothic.ttc")});
  bold = make(FONT("segoeuib.ttf"), 0, {FONT("YuGothB.ttc"), FONT("meiryob.ttc"), FONT("msgothic.ttc")});
  heavy = make(FONT("seguibli.ttf"), 0, {FONT("YuGothB.ttc"), FONT("meiryob.ttc"), FONT("msgothic.ttc")});
#else
  const char *av = "/System/Library/Fonts/Avenir Next Condensed.ttc", *av2 = "/System/Library/Fonts/Avenir Next.ttc";
  body = make(av2, 5, {"/System/Library/Fonts/ヒラギノ角ゴシック W4.ttc"});
  bold = make(av, 2, {"/System/Library/Fonts/ヒラギノ角ゴシック W6.ttc"});
  heavy = make(av, 9, {"/System/Library/Fonts/ヒラギノ角ゴシック W8.ttc"});
#endif
}
void begin(float w, float h) {
  W = w, H = h, S = std::min(h / 900, w / 1300);
  dt = ImGui::GetIO().DeltaTime, time += dt;
  auto d = ImGui::GetIO().MouseDelta;
  mouseMoved = std::abs(d.x) + std::abs(d.y) > 0.5f;
  moved = chose = hovering = false;
  if (mouseMoved || ImGui::IsMouseClicked(0)) pointer = true;
  if (pad.up || pad.down || pad.left || pad.right || pad.ok) pointer = false; // the keyboard is in use
}
ImDrawList *dl() { return ImGui::GetForegroundDrawList(); }
ImVec2 size(ImFont *f, float px, const std::string &s, float wrap) {
  float q = narrow(f);
  ImVec2 z = f->CalcTextSizeA(px * S, FLT_MAX, wrap > 0 ? wrap * S / q : 0, s.c_str());
  return {z.x * q, z.y};
}
static void letters(ImFont *f, float px, ImVec2 p, ImU32 c, const std::string &s, float w) {
  float q = narrow(f);
  int v0 = dl()->VtxBuffer.Size;
  dl()->AddText(f, px * S, p, c, s.c_str(), nullptr, w / q);
  if (q != 1)
    for (int i = v0; i < dl()->VtxBuffer.Size; i++) dl()->VtxBuffer[i].pos.x = p.x + (dl()->VtxBuffer[i].pos.x - p.x) * q;
}
/** Japanese has no spaces: break its lines anywhere. */
static std::string folded(ImFont *f, float px, const std::string &s, float wrap) {
  if (!ja || wrap <= 0) return s;
  std::string out, line;
  for (size_t i = 0; i < s.size();) {
    size_t k = 1;
    unsigned char c = (unsigned char)s[i];
    if (c >= 0xf0) k = 4; else if (c >= 0xe0) k = 3; else if (c >= 0xc0) k = 2;
    std::string g = s.substr(i, k);
    if (g != "。" && g != "、" && size(f, px, line + g).x > wrap * S) out += line + "\n", line.clear();
    line += g;
    if (g == "\n") out += line, line.clear();
    i += k;
  }
  return out + line;
}
float text(ImFont *f, float px, float x, float y, ImU32 c, const std::string &s0, float align, float wrap, bool shadow) {
  std::string s = folded(f, px, s0, wrap);
  ImVec2 z = size(f, px, s, wrap);
  ImVec2 p(std::floor(x * S - z.x * align), std::floor(y * S));
  float w = wrap > 0 ? wrap * S + 1 : 0;
  if (shadow) letters(f, px, {p.x + 1.5f * S, p.y + 2 * S}, IM_COL32(0, 0, 0, 150), s, w);
  letters(f, px, p, c, s, w);
  return z.y / S;
}
void panel(float x, float y, float w, float h, float r, float a, uint32_t c) {
  dl()->AddRectFilled({x * S, y * S}, {(x + w) * S, (y + h) * S}, rgb(c, a), r * S);
  dl()->AddRect({x * S, y * S}, {(x + w) * S, (y + h) * S}, IM_COL32(255, 255, 255, 26), r * S);
}
void gradient(float x, float y, float w, float h, uint32_t a, uint32_t b, float r, float alpha) {
  if (r <= 0) return dl()->AddRectFilledMultiColor({x * S, y * S}, {(x + w) * S, (y + h) * S}, rgb(a, alpha), rgb(b, alpha), rgb(b, alpha), rgb(a, alpha));
  int v0 = dl()->VtxBuffer.Size;
  dl()->AddRectFilled({x * S, y * S}, {(x + w) * S, (y + h) * S}, IM_COL32_WHITE, r * S);
  for (int i = v0; i < dl()->VtxBuffer.Size; i++) {
    auto &v = dl()->VtxBuffer[i];
    float k = std::min(1.f, std::max(0.f, (v.pos.x / S - x) / w)), al = (v.col >> 24) / 255.f * alpha;
    auto m = [&](int sh) { return (int)((a >> sh & 255) * (1 - k) + (b >> sh & 255) * k); };
    v.col = IM_COL32(m(16), m(8), m(0), (int)(al * 255));
  }
}
void slant(float x, float y, float w, float h, float k, uint32_t a, uint32_t b, float alpha) {
  int v0 = dl()->VtxBuffer.Size;
  dl()->AddQuadFilled({(x + k) * S, y * S}, {(x + w + k) * S, y * S}, {(x + w) * S, (y + h) * S}, {x * S, (y + h) * S}, IM_COL32_WHITE);
  for (int i = v0; i < dl()->VtxBuffer.Size; i++) {
    auto &v = dl()->VtxBuffer[i];
    float q = std::min(1.f, std::max(0.f, (v.pos.x / S - x) / (w + k))), al = (v.col >> 24) / 255.f * alpha;
    auto m = [&](int sh) { return (int)((a >> sh & 255) * (1 - q) + (b >> sh & 255) * q); };
    v.col = IM_COL32(m(16), m(8), m(0), (int)(al * 255));
  }
}
float ease(int id, float target, float speed) {
  auto it = anim.find(id);
  if (it == anim.end()) return anim[id] = target;
  return it->second += (target - it->second) * (1 - std::exp(-speed * std::min(dt, .1f)));
}
struct Box { float x, y, w, h; };
static std::vector<Box> boxes, before; // where this page's controls are, and were in the last frame
void page(int id, bool spatial) {
  before.swap(boxes), boxes.clear();
  if (id != cur) {
    kept[cur] = focus;
    cur = id;
    focus = kept.count(id) ? kept[id] : 0;
    n = lastN = 0;
    return;
  }
  lastN = n;
  n = 0;
  int was = focus;
  if (spatial && focus < (int)before.size()) {
    int dx = (pad.right ? 1 : 0) - (pad.left ? 1 : 0), dy = (pad.down ? 1 : 0) - (pad.up ? 1 : 0);
    const Box &a = before[(size_t)focus];
    float bestD = 1e9f;
    for (int i = 0; (dx || dy) && i < (int)before.size(); i++) {
      const Box &b = before[(size_t)i];
      float X = b.x - a.x, Y = b.y - a.y; // left edges line up in every menu
      float along = dx ? X * dx : Y * dy, off = std::abs(dx ? Y : X);
      if (i == was || along < 8 || (dx && off > a.h)) continue;
      if (float D = along + off * 2; D < bestD) bestD = D, focus = i;
    }
  } else {
    if (pad.down) focus++;
    if (pad.up) focus--;
    if (lastN) focus = (focus + lastN) % lastN;
  }
  if (focus != was) moved = true;
}
int focused() { return focus; }
void setFocus(int i) { focus = i; }
int count() { return n; }
bool pressed(float x, float y, float w, float h, bool *f, bool) {
  int id = n++;
  ImVec2 m = ImGui::GetIO().MousePos;
  bool over = m.x >= x * S && m.x <= (x + w) * S && m.y >= y * S && m.y <= (y + h) * S;
  boxes.push_back({x, y, w, h});
  if (over) hovering = true;
  if (over && mouseMoved && focus != id) focus = id, moved = true;
  bool on = focus == id;
  if (f) *f = on;
  bool go = (on && pad.ok) || (over && ImGui::IsMouseClicked(0));
  if (go) focus = id, chose = true;
  return go;
}
bool card(float x, float y, float w, float h, Ic i, const std::string &label, const std::string &sub, uint32_t a, uint32_t b, bool lit) {
  bool f;
  int id = n;
  bool go = pressed(x, y, w, h, &f);
  float k = ease(cur * 100 + id, f ? 1.f : 0.f, 14), g = 3 * k, r = 16, big = h > 120 ? 1.45f : h > 84 ? 1.12f : 1;
  auto *l = dl();
  for (int j = 3; j > 0 && k > .02f; j--) l->AddRectFilled({(x - g - j * 5) * S, (y - g - j * 5 + 4) * S}, {(x + w + g + j * 5) * S, (y + h + g + j * 5 + 4) * S}, rgb(a, .10f * k), (r + j * 5) * S);
  l->AddRectFilled({(x - g) * S, (y - g) * S}, {(x + w + g) * S, (y + h + g) * S}, rgb(0x141d45, .80f), r * S);
  float on = lit ? .82f + .18f * k : k;
  if (on > .01f) gradient(x - g, y - g, w + 2 * g, h + 2 * g, a, b, r, on);
  l->PushClipRect({(x - g) * S, (y - g) * S}, {(x + w + g) * S, (y + h + g) * S}, true);
  if (on > .01f) icon(i, x + w - h * .36f, y + h * .60f, h * 1.25f, rgb(WHITE, .13f * on)); // the icon again, large and faint
  if (k > .3f) { // a gleam passes over the chosen card
    float q = std::fmod(time * .45f, 1.6f) * (w + 160) - 120;
    l->AddQuadFilled({(x + q + 40) * S, (y - g) * S}, {(x + q + 86) * S, (y - g) * S}, {(x + q + 46) * S, (y + h + g) * S}, {(x + q) * S, (y + h + g) * S}, rgb(WHITE, .10f * k));
  }
  l->PopClipRect();
  l->AddRect({(x - g) * S, (y - g) * S}, {(x + w + g) * S, (y + h + g) * S}, rgb(WHITE, .14f + .76f * k), r * S, 0, (1 + 1.4f * k) * S);
  float br = std::min(h * .30f, 25 * big), bx = x + 18 + br, cy = y + h / 2;
  if (on > .5f) l->AddCircleFilled({bx * S, cy * S}, br * S, rgb(WHITE, .22f), 40), icon(i, bx, cy, br * 1.22f, IM_COL32_WHITE);
  else badge(i, bx, cy, br, a, b);
  float tx = bx + br + 16, tp = 27 * big, sp = 14.5f + 2 * (big - 1), room = x + w - 10 - tx;
  float tw = size(heavy, tp, label).x / S;
  if (tw > room) tp *= room / tw;
  float sw = size(body, sp, sub).x / S;
  if (sw > room) sp *= room / sw;
  float th = tp * 1.12f, all = th + sp * 1.4f, ty = cy - all / 2;
  text(heavy, tp, tx, ty - (ja ? 0 : 2), IM_COL32_WHITE, label);
  text(body, sp, tx + 1, ty + th + 1, on > .5f ? rgb(WHITE, .95f) : rgb(MUTED), sub);
  return go;
}
int tabs(float x, float y, const std::vector<std::pair<Ic, std::string>> &names, int at, float maxW) {
  int m = (int)names.size(), was = at;
  if (pad.prev) at = (at + m - 1) % m;
  if (pad.next) at = (at + 1) % m;
  // Smaller letters and gaps when the row would be too long for its place, whatever the language or the font
  const float full = std::min(maxW > 0 ? maxW : 1e9f, W / S - x - 24) - 84;
  float px = 20, pad2 = 62, gap = 10;
  for (; px > 11; px -= .5f, pad2 = 42 + px, gap = std::max(4.f, gap - .5f)) {
    float sum = -gap;
    for (auto &n : names) sum += size(bold, px, n.second).x / S + pad2 + gap;
    if (sum <= full) break;
  }
  float kx = x;
  x += keycap(kx, y + 9, "Q", 15) + 12;
  ImVec2 q = ImGui::GetIO().MousePos;
  for (int i = 0; i < m; i++) {
    float w = size(bold, px, names[(size_t)i].second).x / S + pad2;
    bool over = q.x > x * S && q.x < (x + w) * S && q.y > y * S && q.y < (y + 42) * S;
    if (over) hovering = true;
    if (over && ImGui::IsMouseClicked(0)) at = i;
    float k = ease(7000 + cur * 20 + i, i == at ? 1.f : 0.f, 14);
    dl()->AddRectFilled({x * S, y * S}, {(x + w) * S, (y + 42) * S}, rgb(over ? 0x2c3c7c : 0x141d42, .8f), 21 * S);
    if (k > .01f) gradient(x, y, w, 42, VIOLET, PINK, 21, k);
    const float ix = pad2 * .39f;
    icon(names[(size_t)i].first, x + ix, y + 21, px * 1.05f, IM_COL32_WHITE);
    text(bold, px, x + ix + px * .8f + 2, y + 21 - px * (ja ? .55f : .65f), IM_COL32_WHITE, names[(size_t)i].second);
    x += w + gap;
  }
  keycap(x + 2, y + 9, "E", 15);
  if (at != was) moved = true, focus = 0;
  return at;
}
bool button(float x, float y, float w, float h, const std::string &label, uint32_t c, Ic i) {
  bool f;
  int id = n;
  bool go = pressed(x, y, w, h, &f);
  float k = ease(cur * 100 + id, f ? 1.f : 0.f, 14);
  float r = std::min(h / 2, 18.f), g = 2 * k;
  dl()->AddRectFilled({(x - g) * S, (y - g) * S}, {(x + w + g) * S, (y + h + g) * S}, rgb(0x24305c, .92f), r * S);
  uint32_t c2 = c == RED ? PINK : c == TEAL ? BLUE : c == GOLD ? 0xff8a2a : c == VIOLET ? 0xd355ff : c == BLUE ? 0x59c2ff : 0x7f8db8;
  if (float on = i != Ic::None && h > 54 ? .88f + .12f * k : k; on > .01f) gradient(x - g, y - g, w + 2 * g, h + 2 * g, c, c2, r, on);
  dl()->AddRect({(x - g) * S, (y - g) * S}, {(x + w + g) * S, (y + h + g) * S}, rgb(WHITE, .16f + .74f * k), r * S, 0, (1 + 1.2f * k) * S);
  float px = std::min(24.f, h * .52f), iw = i == Ic::None ? 0 : px * 1.5f;
  if (iw > 0) icon(i, x + w / 2 - size(bold, px, label).x / S / 2 - 4, y + h / 2, px * 1.1f, IM_COL32_WHITE);
  text(bold, px, x + w / 2 + iw / 2, y + h / 2 - px * (ja ? .58f : .68f), IM_COL32_WHITE, label, .5f);
  return go;
}
bool arrowButton(float x, float y, int d, bool on) {
  ImVec2 m = ImGui::GetIO().MousePos;
  bool over = on && std::hypot(m.x - x * S, m.y - y * S) < 25 * S;
  float k = ease(d < 0 ? 990001 : 990002, over ? 1.f : 0.f, 14), a = on ? 1.f : .28f, r = (22 + 2 * k) * S, s = 9 * S;
  dl()->AddCircleFilled({x * S, y * S}, r, rgb(0x24305c, .95f * a));
  if (on) dl()->AddCircleFilled({x * S, y * S}, r, rgb(BLUE, .55f + .45f * k));
  dl()->AddCircle({x * S, y * S}, r, rgb(WHITE, (.25f + .7f * k) * a), 0, (1.2f + k) * S);
  ImU32 c = rgb(WHITE, a);
  float tip = x * S + (float)d * s;
  dl()->AddLine({x * S - (float)d * s, y * S}, {tip, y * S}, c, 3 * S);
  ImVec2 p[3] = {{tip - (float)d * s * .85f, y * S - s * .85f}, {tip, y * S}, {tip - (float)d * s * .85f, y * S + s * .85f}};
  dl()->AddPolyline(p, 3, c, 0, 3 * S);
  bool hit = over && ImGui::IsMouseClicked(0);
  if (hit) chose = true;
  return hit;
}
void row(float x, float y, float w, const std::string &label, bool f, Ic i, float h) {
  dl()->AddRectFilled({x * S, y * S}, {(x + w) * S, (y + h) * S}, f ? rgb(0x2c3c7c, .95f) : rgb(0x141d42, .75f), 10 * S);
  if (f) dl()->AddRectFilled({x * S, y * S}, {(x + 5) * S, (y + h) * S}, rgb(GOLD), 3 * S);
  if (i != Ic::None) icon(i, x + 30, y + h / 2, 23, f ? rgb(GOLD) : rgb(0x8ea4ea));
  text(bold, 21, x + (i == Ic::None ? 20 : 54), y + h / 2 - (ja ? 12 : 14), f ? IM_COL32_WHITE : rgb(0xdbe3fb), label);
}
static bool arrowAt(float x, float y, int d, bool f) {
  ImVec2 m = ImGui::GetIO().MousePos;
  bool over = std::abs(m.x - x * S) < 18 * S && std::abs(m.y - y * S) < 20 * S;
  float s = 7 * S;
  dl()->AddTriangleFilled({x * S + d * s, y * S}, {x * S - d * s * .6f, y * S - s}, {x * S - d * s * .6f, y * S + s}, over ? rgb(GOLD) : f ? IM_COL32_WHITE : rgb(MUTED, .7f));
  return over && ImGui::IsMouseClicked(0);
}
bool choice(float x, float y, float w, const std::string &label, const std::vector<std::string> &o, int &v, Ic ic) {
  bool f;
  float cw = std::min(300.f, w * .46f), cx = x + w - cw;
  bool go = pressed(x, y, w, 46, &f);
  row(x, y, w, label, f, ic);
  int m = (int)o.size(), was = v;
  if (v < 0 || v >= m) v = 0;
  bool l = arrowAt(cx + 12, y + 23, -1, f), r = arrowAt(x + w - 24, y + 23, 1, f);
  if (l || (f && pad.left)) v = (v + m - 1) % m;
  else if (r || (f && pad.right) || go) v = (v + 1) % m;
  if (v != was) moved = true;
  text(bold, 21, cx + cw / 2 - 6, y + (ja ? 11 : 9), f ? rgb(GOLD) : IM_COL32_WHITE, o[(size_t)v], .5f);
  float dw = std::min(14.f, (cw - 70) / m);
  for (int i = 0; i < m && m <= 12; i++) dl()->AddRectFilled({(cx + cw / 2 - 6 + (i - m / 2.f) * dw + 1) * S, (y + 38) * S}, {(cx + cw / 2 - 6 + (i + 1 - m / 2.f) * dw - 1) * S, (y + 40.5f) * S}, i == v ? rgb(GOLD) : rgb(WHITE, .2f));
  return v != was;
}
bool slider(float x, float y, float w, const std::string &label, float &v, float lo, float hi, const std::string &shown, Ic ic) {
  bool f;
  float cw = std::min(300.f, w * .46f), cx = x + w - cw + 8, bw = cw - 90, was = v;
  pressed(x, y, w, 46, &f);
  row(x, y, w, label, f, ic);
  if (f && pad.left) v -= (hi - lo) / 10;
  if (f && pad.right) v += (hi - lo) / 10;
  ImVec2 m = ImGui::GetIO().MousePos;
  if (ImGui::IsMouseDown(0) && m.y > y * S && m.y < (y + 46) * S && m.x > (cx - 12) * S && m.x < (cx + bw + 12) * S) v = lo + (hi - lo) * (m.x / S - cx) / bw;
  v = std::min(hi, std::max(lo, v));
  float k = (v - lo) / (hi - lo);
  dl()->AddRectFilled({cx * S, (y + 20) * S}, {(cx + bw) * S, (y + 26) * S}, rgb(WHITE, .18f), 3 * S);
  gradient(cx, y + 20, std::max(6.f, bw * k), 6, TEAL, BLUE, 3);
  dl()->AddCircleFilled({(cx + bw * k) * S, (y + 23) * S}, (f ? 9 : 7) * S, IM_COL32_WHITE);
  text(bold, 19, x + w - 18, y + (ja ? 12 : 10), f ? rgb(GOLD) : IM_COL32_WHITE, shown, 1);
  return v != was;
}
bool colours(float x, float y, float w, const std::string &label, const std::vector<std::pair<std::string, uint32_t>> &c, int &v, Ic ic) {
  bool f;
  int m = (int)c.size(), was = v;
  pressed(x, y, w, 46, &f);
  row(x, y, w, label, f, ic);
  if (v < 0 || v >= m) v = 0;
  if (f && pad.left) v = (v + m - 1) % m;
  if (f && pad.right) v = (v + 1) % m;
  ImVec2 q = ImGui::GetIO().MousePos;
  for (int i = 0; i < m; i++) {
    float cx = x + w - 28 - (m - 1 - i) * 36, cy = y + 23;
    dl()->AddCircleFilled({cx * S, cy * S}, 13 * S, rgb(c[(size_t)i].second));
    dl()->AddCircle({cx * S, cy * S}, (i == v ? 16 : 13) * S, i == v ? rgb(GOLD) : rgb(WHITE, .35f), 0, (i == v ? 3 : 1) * S);
    if (ImGui::IsMouseClicked(0) && std::hypot(q.x - cx * S, q.y - cy * S) < 16 * S) v = i;
  }
  if (v != was) moved = true;
  return v != was;
}
} // namespace ui
