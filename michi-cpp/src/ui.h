// Menu and HUD drawing on top of Dear ImGui's draw list: fonts, colours and the few controls the game uses.
#pragma once
#include "sim/lessons.h"
#include <imgui.h>
#include <string>
#include <vector>

namespace ui {
extern bool ja;
inline const std::string &t(const sim::Say &s) { return ja ? s.ja : s.en; }
inline const char *t(const char *en, const char *jp) { return ja ? jp : en; }

enum class Ic { None, Wheel, Play, Book, Car, Moto, Bike, Gear, Keys, Exit, Restart, Flag, Home, Sun, Rain, Fog, Snow, Clock, Person, Walker, Traffic, Paint, Shift, Drop, Globe, Screen, Expand, Camera, Volume, Teacher, Engine, Mirror, Map, Gauge, Bell, Light, High, Park, Belt, Warn, Licence, Yen, Check, Cross, Trophy, Route, Heart, Fuel, Shop, Phone, Cloud, Storm };
/** A round arrow button for the mouse: d -1 back, 1 forward. */
bool arrowButton(float x, float y, int d, bool on);
constexpr ImU32 rgb(uint32_t c, float a = 1) { return IM_COL32(c >> 16 & 255, c >> 8 & 255, c & 255, (int)(a * 255)); }
constexpr uint32_t RED = 0xff4b3e, PINK = 0xff5f9e, GOLD = 0xffc23c, TEAL = 0x1fd0bd, BLUE = 0x3d8bff, VIOLET = 0x8a5bff, INK = 0x0b1230, GREEN = 0x39d97a, WHITE = 0xffffff, MUTED = 0xb4bfdc;

extern ImFont *body, *bold, *heavy; // text, headings, big titles
void fonts();
struct Pad { bool up = false, down = false, left = false, right = false, ok = false, back = false, prev = false, next = false, fwd = false; };
extern Pad pad; // pressed this frame (keyboard or controller)
extern float W, H, S; // screen in points, and a scale from its height
extern float dt, time;

void begin(float w, float h);
ImDrawList *dl();
ImVec2 size(ImFont *f, float px, const std::string &s, float wrap = 0);
/** align: 0 left, 0.5 centre, 1 right. Returns the height drawn. */
float text(ImFont *f, float px, float x, float y, ImU32 c, const std::string &s, float align = 0, float wrap = 0, bool shadow = false);
void panel(float x, float y, float w, float h, float r = 14, float a = .78f, uint32_t c = INK);
void gradient(float x, float y, float w, float h, uint32_t a, uint32_t b, float r = 0, float alpha = 1);
void slant(float x, float y, float w, float h, float k, uint32_t a, uint32_t b, float alpha = 1);
float ease(int id, float target, float speed = 12); // animated value kept per id

void icon(Ic i, float cx, float cy, float size, ImU32 c);
void badge(Ic i, float cx, float cy, float r, uint32_t a, uint32_t b, float alpha = 1, ImU32 ink = IM_COL32_WHITE);
float keycap(float x, float y, const std::string &s, float px = 15, float alpha = 1);
void cursor();
extern bool pointer, hovering; // the mouse is in use; it is over something to click

/** Controls on the current page take the focus in the order they are drawn. */
void page(int id, bool spatial = false); // spatial: the arrow keys go to the nearest control that way
int focused();
void setFocus(int i);
int count();
bool pressed(float x, float y, float w, float h, bool *focus = nullptr, bool horizontal = false); // register one control
/** A menu card with an icon. `lit` keeps its colours on when it is not chosen. */
bool card(float x, float y, float w, float h, Ic i, const std::string &label, const std::string &sub, uint32_t a, uint32_t b, bool lit = false);
int tabs(float x, float y, const std::vector<std::pair<Ic, std::string>> &names, int at, float maxW = 0); // never wider than maxW, or than the window
bool button(float x, float y, float w, float h, const std::string &label, uint32_t c = RED, Ic i = Ic::None);
bool choice(float x, float y, float w, const std::string &label, const std::vector<std::string> &opts, int &v, Ic i = Ic::None);
bool slider(float x, float y, float w, const std::string &label, float &v, float lo, float hi, const std::string &shown, Ic i = Ic::None);
void row(float x, float y, float w, const std::string &label, bool f, Ic i, float h = 46);
bool colours(float x, float y, float w, const std::string &label, const std::vector<std::pair<std::string, uint32_t>> &c, int &v, Ic i = Ic::None);
extern bool moved, chose; // for the click sounds
} // namespace ui
