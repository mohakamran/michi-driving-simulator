// The game's own icons, drawn with lines and shapes on a 24 × 24 grid.
#include "ui.h"
#include <cmath>
namespace ui {
void icon(Ic id, float cx, float cy, float size, ImU32 c) {
  if (id == Ic::None) return;
  auto *l = dl();
  const float k = size / 24 * S, ox = cx * S - 12 * k, oy = cy * S - 12 * k, sw = 2.1f * k;
  auto P = [&](float x, float y) { return ImVec2(ox + x * k, oy + y * k); };
  auto line = [&](std::initializer_list<ImVec2> v, bool closed = false, float w = 1) {
    for (auto &p : v) l->PathLineTo(P(p.x, p.y));
    l->PathStroke(c, closed ? ImDrawFlags_Closed : 0, sw * w);
    if (!closed) l->AddCircleFilled(P(v.begin()->x, v.begin()->y), sw * w / 2, c, 10), l->AddCircleFilled(P((v.end() - 1)->x, (v.end() - 1)->y), sw * w / 2, c, 10);
  };
  auto fill = [&](std::initializer_list<ImVec2> v) { for (auto &p : v) l->PathLineTo(P(p.x, p.y)); l->PathFillConcave(c); };
  auto ring = [&](float x, float y, float r, float w = 1) { l->AddCircle(P(x, y), r * k, c, 36, sw * w); };
  auto disc = [&](float x, float y, float r) { l->AddCircleFilled(P(x, y), r * k, c, 28); };
  auto box = [&](float x0, float y0, float x1, float y1, float r = 2, float w = 1) { l->AddRect(P(x0, y0), P(x1, y1), c, r * k, 0, sw * w); };
  auto bar = [&](float x0, float y0, float x1, float y1, float r = 1) { l->AddRectFilled(P(x0, y0), P(x1, y1), c, r * k); };
  auto arc = [&](float x, float y, float r, float a, float b, float w = 1) { l->PathArcTo(P(x, y), r * k, a, b, 24), l->PathStroke(c, 0, sw * w); };
  auto cloud = [&](float dy) { disc(8, 10 + dy, 4), disc(13, 7.5f + dy, 5), disc(17.5f, 10.5f + dy, 3.5f), bar(7.5f, 9 + dy, 18, 14 + dy, 2); };
  auto headlamp = [&] { l->PathArcTo(P(12.5f, 12), 7 * k, -1.35f, 1.35f, 20), l->PathLineTo(P(12, 19)), l->PathLineTo(P(12, 5)), l->PathFillConvex(c); };
  switch (id) {
  case Ic::None: break;
  case Ic::Wheel: ring(12, 12, 9.4f, 1.25f), disc(12, 12, 2.8f), line({{3.4f, 10.5f}, {12, 11.5f}, {20.6f, 10.5f}}, false, 1.1f), line({{12, 13}, {12, 20.6f}}, false, 1.1f); break;
  case Ic::Play: fill({{6, 3.5f}, {20.5f, 12}, {6, 20.5f}}); break;
  case Ic::Book: line({{12, 6}, {9, 4.4f}, {3, 4.2f}, {3, 18.4f}, {9, 18.6f}, {12, 20.4f}, {15, 18.6f}, {21, 18.4f}, {21, 4.2f}, {15, 4.4f}}, true), line({{12, 6}, {12, 20}}); break;
  case Ic::Car:
    fill({{2, 13.5f}, {3.2f, 11.6f}, {5.6f, 11}, {8, 6.6f}, {9.2f, 6}, {15, 6}, {16.4f, 6.6f}, {19, 11}, {21.4f, 11.8f}, {22, 13.5f}, {22, 17}, {2, 17}});
    disc(6.8f, 17.2f, 2.7f), disc(17.2f, 17.2f, 2.7f);
    break;
  case Ic::Moto: ring(5.3f, 16, 3.6f), ring(18.7f, 16, 3.6f), line({{5.3f, 16}, {10, 11}, {15, 11}, {18.7f, 16}}), line({{18.7f, 16}, {15.5f, 7}, {18, 6.4f}}), fill({{8, 11.5f}, {15.5f, 9}, {14.5f, 15.4f}, {10, 15.4f}}), line({{4.6f, 9.6f}, {9.5f, 10.4f}}, false, 1.3f); break;
  case Ic::Bike: ring(5.4f, 15.6f, 4.1f, .85f), ring(18.6f, 15.6f, 4.1f, .85f), line({{5.4f, 15.6f}, {9, 9}, {15.8f, 9}, {11.6f, 15.6f}, {5.4f, 15.6f}}, false, .85f), line({{9, 9}, {11.6f, 15.6f}}, false, .85f), line({{18.6f, 15.6f}, {15.2f, 6.4f}, {17.8f, 5.8f}}, false, .85f), line({{7.2f, 7}, {10.4f, 7}}); break;
  case Ic::Gear: for (int i = 0; i < 8; i++) { float a = i * .7854f, s = std::sin(a), o = std::cos(a); line({{12 + s * 7, 12 + o * 7}, {12 + s * 9.6f, 12 + o * 9.6f}}, false, 1.7f); } ring(12, 12, 6, 1.7f); break;
  case Ic::Keys: box(1.8f, 5.5f, 22.2f, 18.5f, 3), bar(5, 8.6f, 7, 10.6f, .5f), bar(9, 8.6f, 11, 10.6f, .5f), bar(13, 8.6f, 15, 10.6f, .5f), bar(17, 8.6f, 19, 10.6f, .5f), bar(7, 13.6f, 17, 15.6f, .6f); break;
  case Ic::Exit: line({{13, 4}, {4, 4}, {4, 20}, {13, 20}}), line({{9.5f, 12}, {20.5f, 12}}), line({{16.4f, 7.6f}, {20.8f, 12}, {16.4f, 16.4f}}); break;
  case Ic::Restart: arc(12, 12.5f, 7.8f, -1.0f, 4.0f, 1.15f), fill({{17.6f, 1.8f}, {18.2f, 9.2f}, {11.4f, 6.6f}}); break;
  case Ic::Flag: line({{5, 3}, {5, 21.4f}}), box(5, 4, 20, 14, 0), bar(5, 4, 10, 9, 0), bar(15, 4, 20, 9, 0), bar(10, 9, 15, 14, 0); break;
  case Ic::Home: fill({{12, 2.8f}, {22.4f, 11.8f}, {19.4f, 11.8f}, {19.4f, 20.6f}, {14.4f, 20.6f}, {14.4f, 14.4f}, {9.6f, 14.4f}, {9.6f, 20.6f}, {4.6f, 20.6f}, {4.6f, 11.8f}, {1.6f, 11.8f}}); break;
  case Ic::Sun: disc(12, 12, 4.8f); for (int i = 0; i < 8; i++) { float a = i * .7854f, s = std::sin(a), o = std::cos(a); line({{12 + s * 7.6f, 12 + o * 7.6f}, {12 + s * 10.2f, 12 + o * 10.2f}}); } break;
  case Ic::Cloud: cloud(2); break;
  case Ic::Storm: cloud(-1), fill({{13.4f, 13.6f}, {8.6f, 18.6f}, {11.6f, 18.6f}}), fill({{11, 22.4f}, {15.4f, 17}, {11.8f, 17}}); break;
  case Ic::Rain: cloud(-1), line({{8, 16}, {6.6f, 20.4f}}), line({{12.6f, 16}, {11.2f, 21.4f}}), line({{17, 16}, {15.6f, 20.4f}}); break;
  case Ic::Fog: cloud(-2.5f), line({{4, 15.4f}, {20, 15.4f}}), line({{6.6f, 19}, {17.6f, 19}}), line({{9, 22.4f}, {15, 22.4f}}); break;
  case Ic::Snow: for (int i = 0; i < 3; i++) { float a = i * 1.0472f, s = std::sin(a), o = std::cos(a); line({{12 - s * 9.6f, 12 - o * 9.6f}, {12 + s * 9.6f, 12 + o * 9.6f}}, false, .9f); for (int d : {-1, 1}) { float x = 12 + d * s * 6, y = 12 + d * o * 6, u = a + (d < 0 ? 3.1416f : 0); for (float t : {-.8f, .8f}) line({{x, y}, {x + std::sin(u + t) * 3.4f, y + std::cos(u + t) * 3.4f}}, false, .8f); } } break;
  case Ic::Clock: ring(12, 12, 9.3f), line({{12, 6.4f}, {12, 12.2f}, {16, 14.6f}}); break;
  case Ic::Person: disc(12, 4.6f, 2.9f), bar(8.4f, 8.4f, 15.6f, 15.4f, 2.4f), bar(9.2f, 13, 11.5f, 22, 1), bar(12.5f, 13, 14.8f, 22, 1); break;
  case Ic::Walker: disc(13.4f, 3.9f, 2.6f), line({{12.6f, 8.6f}, {11.8f, 14}}, false, 2), line({{11.8f, 14}, {14.6f, 17}, {15.4f, 21.6f}}, false, 1.25f), line({{11.6f, 14}, {10.2f, 18}, {6.8f, 21.4f}}, false, 1.25f), line({{12.2f, 8.4f}, {8.4f, 10.6f}, {7.4f, 14}}, false, 1.05f), line({{13, 8.4f}, {15.6f, 11.6f}, {18.8f, 12.6f}}, false, 1.05f); break;
  case Ic::Traffic: box(7, 1.8f, 17, 22.2f, 4), disc(12, 6.4f, 2.1f), disc(12, 12, 2.1f), disc(12, 17.6f, 2.1f); break;
  case Ic::Paint: line({{4, 4}, {17, 4}, {17, 9}, {4, 9}}, true), bar(4, 4, 17, 9), line({{17, 6.4f}, {20.6f, 6.4f}, {20.6f, 12.4f}, {11, 12.4f}, {11, 15}}), bar(9.4f, 14.6f, 12.6f, 21.8f); break;
  case Ic::Shift: line({{5, 5}, {5, 19}}), line({{12, 5}, {12, 19}}), line({{19, 5}, {19, 12}, {5, 12}}), disc(5, 4.6f, 2.2f), disc(12, 4.6f, 2.2f), disc(19, 4.6f, 2.2f), disc(5, 19.4f, 2.2f), disc(12, 19.4f, 2.2f); break;
  case Ic::Drop: disc(12, 14.6f, 6.4f), fill({{12, 2.2f}, {17.7f, 11.6f}, {6.3f, 11.6f}}); break;
  case Ic::Globe: ring(12, 12, 9.4f), line({{2.8f, 12}, {21.2f, 12}}, false, .8f), l->AddEllipse(P(12, 12), {4.2f * k, 9.4f * k}, c, 0, 32, sw * .85f); break;
  case Ic::Screen: box(2, 4, 22, 17, 2), line({{12, 17}, {12, 20.6f}}), line({{7.4f, 20.8f}, {16.6f, 20.8f}}); break;
  case Ic::Expand: for (int a : {-1, 1}) for (int b : {-1, 1}) line({{12 + a * 3.4f, 12 + b * 8.4f}, {12 + a * 8.4f, 12 + b * 8.4f}, {12 + a * 8.4f, 12 + b * 3.4f}}, false, 1.1f); break;
  case Ic::Camera: box(2, 7, 22, 20, 3), ring(12, 13.4f, 3.8f), fill({{8, 7}, {9.6f, 4}, {14.4f, 4}, {16, 7}}); break;
  case Ic::Volume: fill({{2.6f, 9}, {6.6f, 9}, {12, 4}, {12, 20}, {6.6f, 15}, {2.6f, 15}}), arc(12.4f, 12, 4.4f, -.8f, .8f), arc(12.4f, 12, 8.4f, -.8f, .8f); break;
  case Ic::Teacher: disc(8.4f, 7, 3.6f), l->PathArcTo(P(8.4f, 20.6f), 6.8f * k, 3.1416f, 6.2832f, 24), l->PathFillConvex(c), arc(14, 9.6f, 3, -.8f, .8f, .9f), arc(14, 9.6f, 6.6f, -.8f, .8f, .9f); break;
  case Ic::Engine: fill({{5, 9}, {8, 9}, {9.4f, 7.4f}, {15, 7.4f}, {17, 9.6f}, {17, 12}, {19, 12}, {19, 10}, {22, 10}, {22, 18}, {19, 18}, {19, 16}, {17, 16}, {15.4f, 19}, {8.4f, 19}, {5, 16}}), line({{9, 4.4f}, {15, 4.4f}}), line({{12, 4.4f}, {12, 7.6f}}), line({{2.4f, 9.6f}, {2.4f, 16}}), line({{2.4f, 12.8f}, {5, 12.8f}}); break;
  case Ic::Mirror: l->AddRect(P(3, 5), P(19, 15.6f), c, 4.4f * k, 0, sw), line({{15, 15.6f}, {17.4f, 19}, {21.4f, 19}}), line({{7, 12}, {10.6f, 8.4f}}, false, .8f); break;
  case Ic::Map: line({{3, 6}, {9, 3.6f}, {15, 6}, {21, 3.6f}, {21, 18}, {15, 20.4f}, {9, 18}, {3, 20.4f}}, true), line({{9, 4}, {9, 18}}, false, .8f), line({{15, 6}, {15, 20}}, false, .8f); break;
  case Ic::Fuel: box(4, 3, 14, 21, 2), line({{14, 9}, {17.4f, 11}, {17.4f, 17.6f}, {20.4f, 17.6f}, {20.4f, 8.4f}, {17, 5}}), line({{7, 7.4f}, {11, 7.4f}}); break;
  case Ic::Shop: line({{3, 9}, {4.6f, 3.6f}, {19.4f, 3.6f}, {21, 9}}, true), box(4.4f, 9, 19.6f, 20.6f, 1), line({{10, 20.6f}, {10, 13.6f}, {14, 13.6f}, {14, 20.6f}}); break;
  case Ic::Phone: box(6, 2.4f, 18, 21.6f, 2), line({{9.4f, 6.6f}, {14.6f, 6.6f}}), disc(12, 12, 1.5f), disc(12, 16.6f, 1.5f); break;
  case Ic::Gauge: arc(12, 14, 9.4f, 2.7f, 6.72f, 1.2f), line({{12, 14}, {16.6f, 8.6f}}, false, 1.2f), disc(12, 14, 2.2f); break;
  case Ic::Bell: l->PathArcTo(P(12, 9.6f), 5.8f * k, 3.1416f, 6.2832f, 20), l->PathLineTo(P(17.8f, 13.4f)), l->PathLineTo(P(20, 17.6f)), l->PathLineTo(P(4, 17.6f)), l->PathLineTo(P(6.2f, 13.4f)), l->PathFillConvex(c), disc(12, 20, 2), line({{12, 2.4f}, {12, 5}}); break;
  case Ic::Light: headlamp(); for (int i = 0; i < 4; i++) line({{9.4f, 6 + i * 3.6f}, {3, 8 + i * 3.6f}}, false, .85f); break;
  case Ic::High: headlamp(); for (int i = 0; i < 4; i++) line({{9.4f, 6.4f + i * 3.7f}, {2.6f, 6.4f + i * 3.7f}}, false, .85f); break;
  case Ic::Park: ring(12, 12, 7, .95f), arc(12, 12, 10.6f, 2.35f, 3.93f, .95f), arc(12, 12, 10.6f, -.79f, .79f, .95f), line({{10.4f, 15.8f}, {10.4f, 8.4f}, {12.6f, 8.4f}}, false, .95f), arc(12.6f, 10.5f, 2.1f, -1.57f, 1.57f, .95f), line({{12.6f, 12.6f}, {10.4f, 12.6f}}, false, .95f); break;
  case Ic::Belt: disc(12, 4.8f, 3), l->PathArcTo(P(12, 15.4f), 6.6f * k, 3.1416f, 6.2832f, 24), l->PathFillConvex(c), bar(5.4f, 15, 18.6f, 20.6f, 1.6f), l->AddLine(P(16.4f, 8.6f), P(7, 20.8f), IM_COL32(0, 0, 0, 190), sw * 1.2f); break;
  case Ic::Warn: line({{12, 3}, {22, 20.4f}, {2, 20.4f}}, true, 1.1f), line({{12, 9.4f}, {12, 14.2f}}, false, 1.15f), disc(12, 17.4f, 1.4f); break;
  case Ic::Licence: box(2, 5, 22, 19, 2.4f), disc(7.6f, 10.4f, 2.1f), l->PathArcTo(P(7.6f, 16.4f), 3.4f * k, 3.1416f, 6.2832f, 16), l->PathFillConvex(c), line({{13.4f, 9.6f}, {18.6f, 9.6f}}, false, .9f), line({{13.4f, 14}, {17, 14}}, false, .9f); break;
  case Ic::Yen: ring(12, 12, 9.6f), line({{8.2f, 6.4f}, {12, 12}, {15.8f, 6.4f}}), line({{12, 12}, {12, 18}}), line({{8.6f, 12.4f}, {15.4f, 12.4f}}, false, .8f), line({{8.6f, 15.2f}, {15.4f, 15.2f}}, false, .8f); break;
  case Ic::Check: line({{4.4f, 12.6f}, {9.8f, 18}, {20, 6.4f}}, false, 1.5f); break;
  case Ic::Cross: line({{5.6f, 5.6f}, {18.4f, 18.4f}}, false, 1.5f), line({{18.4f, 5.6f}, {5.6f, 18.4f}}, false, 1.5f); break;
  case Ic::Trophy: fill({{6.6f, 3}, {17.4f, 3}, {17, 9.6f}, {14.6f, 13}, {13.2f, 13.8f}, {13.2f, 17.4f}, {17, 18.6f}, {17, 21.4f}, {7, 21.4f}, {7, 18.6f}, {10.8f, 17.4f}, {10.8f, 13.8f}, {9.4f, 13}, {7, 9.6f}}), arc(6.6f, 7, 3.4f, 1.4f, 4.7f, .9f), arc(17.4f, 7, 3.4f, -1.57f, 1.7f, .9f); break;
  case Ic::Route: disc(6, 18.6f, 2.7f), line({{8.6f, 18.6f}, {15.6f, 18.6f}, {18, 16.6f}, {15.6f, 13}, {8.6f, 12}, {6, 9.2f}, {8.6f, 6}, {15, 5.4f}}), ring(18, 5.4f, 2.5f, 1.1f); break;
  case Ic::Heart: disc(8, 9, 4.4f), disc(16, 9, 4.4f), fill({{4.2f, 11.4f}, {12, 6.8f}, {19.8f, 11.4f}, {12, 20.6f}}); break;
  }
}

/** A round key or badge with an icon in it. */
void badge(Ic i, float cx, float cy, float r, uint32_t a, uint32_t b, float alpha, ImU32 ink) {
  gradient(cx - r, cy - r, 2 * r, 2 * r, a, b, r, alpha);
  icon(i, cx, cy, r * 1.16f, ink);
}
/** A keyboard key. Returns its width. */
float keycap(float x, float y, const std::string &s, float px, float alpha) {
  float w = std::max(px * 1.5f, size(bold, px, s).x / S + px * .8f), h = px * 1.5f;
  dl()->AddRectFilled({x * S, y * S}, {(x + w) * S, (y + h + 3) * S}, rgb(0x7f8db8, alpha), 6 * S);
  dl()->AddRectFilled({x * S, y * S}, {(x + w) * S, (y + h) * S}, rgb(0xf3f6ff, alpha), 6 * S);
  text(bold, px, x + w / 2, y + h / 2 - px * (ja ? .56f : .67f), rgb(0x18224d, alpha), s, .5f);
  return w;
}
void cursor() { // a hand in a white glove, pointing: it lights up on a button and taps when you press
  ImVec2 m = ImGui::GetIO().MousePos;
  float show = ease(-901, pointer ? 1.f : 0.f, 16), hot = ease(-902, hovering ? 1.f : 0.f, 14), press = ease(-903, ImGui::IsMouseDown(0) ? 1.f : 0.f, 30);
  if (show < .02f || m.x < 0 || m.y < 0 || m.x > W || m.y > H) return;
  auto *l = dl();
  float k = S * (1.12f + .08f * hot - .10f * press), dip = 2.6f * press; // the finger bends a little as it presses
  auto at = [&](float x, float y) { return ImVec2(m.x + x * k, m.y + y * k); };
  auto finger = [&](float x0, float y0, float x1, float y1, float r, ImU32 c, float dx, float dy) {
    ImVec2 a = at(x0 + dx, y0 + dy), b = at(x1 + dx, y1 + dy);
    l->AddLine(a, b, c, 2 * r * k);
    l->AddCircleFilled(a, r * k, c, 24), l->AddCircleFilled(b, r * k, c, 24);
  };
  auto hand = [&](ImU32 c, float g, float dx, float dy) { // g: how much larger, for the outline
    finger(0, 3 + dip, 0, 19, 3 + g, c, dx, dy);
    finger(5.9f, 12.6f, 5.9f, 20, 2.9f + g, c, dx, dy);
    finger(11.5f, 13.6f, 11.5f, 20, 2.8f + g, c, dx, dy);
    finger(16.6f, 15.4f, 16.6f, 21, 2.5f + g, c, dx, dy);
    finger(-6.6f, 15.6f, -.6f, 23, 2.7f + g, c, dx, dy);
    l->AddRectFilled(at(-3 - g + dx, 17 - g + dy), at(19.1f + g + dx, 28.5f + g + dy), c, (6 + g) * k);
  };
  if (hot > .02f) for (int i = 3; i > 0; i--) l->AddCircleFilled(at(0, 3), (5 + i * 5) * k, rgb(GOLD, .10f * hot * show), 32);
  hand(IM_COL32(0, 0, 0, (int)(70 * show)), 2.2f, 1.2f, 3);
  hand(rgb(0x16204e, show), 1.9f, 0, 0);
  l->AddRectFilled(at(-.9f, 27), at(17, 34.4f), rgb(0x16204e, show), 3 * k);
  l->AddRectFilled(at(1, 28.5f), at(15.1f, 32.6f), rgb(RED, show), 1.6f * k); // the cuff
  hand(rgb(hot > .5f ? 0xfff3d6 : WHITE, show), 0, 0, 0);
  for (float x : {2.95f, 8.7f, 14.2f}) l->AddLine(at(x, 14.6f), at(x, 20), rgb(0x16204e, .75f * show), 1.1f * k);
}
} // namespace ui
