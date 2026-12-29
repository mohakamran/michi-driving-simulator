#include "extras.h"
#include <cmath>
#include <filament/RenderableManager.h>
#include <filament/TextureSampler.h>
#include <filament/TransformManager.h>
#include <utils/EntityManager.h>
using namespace filament;
namespace {
uint32_t lin(uint32_t c) { // written the way you see it, stored the way light adds up
  auto f = [](uint32_t v) { return (uint32_t)std::lround(std::pow(v / 255.f, 2.2f) * 255); };
  return 0xff000000u | f(c & 255) << 16 | f(c >> 8 & 255) << 8 | f(c >> 16 & 255);
}
struct Shape3 {
  std::vector<float3> pos, nor;
  std::vector<float2> uv;
  std::vector<uint32_t> col, idx;
  void quad(float3 a, float3 b, float3 c, float3 d, float3 n, uint32_t k) {
    uint32_t at = (uint32_t)pos.size();
    for (float3 p : {a, b, c, d}) pos.push_back(p), nor.push_back(n), uv.push_back({.5f, .5f}), col.push_back(lin(k));
    for (uint32_t i : {0u, 1u, 2u, 0u, 2u, 3u}) idx.push_back(at + i);
  }
  void box(float3 lo, float3 hi, uint32_t k) {
    float3 p[8];
    for (int i = 0; i < 8; i++) p[i] = {i & 1 ? hi.x : lo.x, i & 2 ? hi.y : lo.y, i & 4 ? hi.z : lo.z};
    quad(p[4], p[5], p[7], p[6], {0, 0, 1}, k), quad(p[1], p[0], p[2], p[3], {0, 0, -1}, k);
    quad(p[5], p[1], p[3], p[7], {1, 0, 0}, k), quad(p[0], p[4], p[6], p[2], {-1, 0, 0}, k);
    quad(p[6], p[7], p[3], p[2], {0, 1, 0}, k), quad(p[0], p[1], p[5], p[4], {0, -1, 0}, k);
  }
  void ring(float y0, float r0, float y1, float r1, uint32_t k) {
    const int N = 20;
    for (int i = 0; i < N; i++) {
      float a = i * 6.2831853f / N, b = (i + 1) * 6.2831853f / N, sl = (r0 - r1) / std::max(1e-4f, y1 - y0);
      uint32_t at = (uint32_t)pos.size();
      for (auto [q, r, y] : {std::tuple{a, r0, y0}, {b, r0, y0}, {b, r1, y1}, {a, r1, y1}}) pos.push_back({std::sin(q) * r, y, std::cos(q) * r}), nor.push_back(normalize(float3(std::sin(q), sl, std::cos(q)))), uv.push_back({.5f, .5f}), col.push_back(lin(k));
      for (uint32_t j : {0u, 1u, 2u, 0u, 2u, 3u}) idx.push_back(at + j);
    }
  }
  /** Slanting stripes on a flat board, front and back. */
  void stripes(float x0, float x1, float y0, float y1, float z, uint32_t a, uint32_t b, float step) {
    for (float side : {1.f, -1.f}) {
      int i = 0;
      float lean = y1 - y0;
      for (float x = x0 - lean; x < x1; x += step, i++) {
        // a slanted cell, cut off at both ends of the board
        auto cut = [&](float v) { return std::max(x0, std::min(x1, v)); };
        float p0 = cut(x), p1 = cut(x + step), q0 = cut(x + lean), q1 = cut(x + step + lean);
        float3 A(p0, y0, z * side), B(p1, y0, z * side), C(q1, y1, z * side), D(q0, y1, z * side);
        if (side > 0) quad(A, B, C, D, {0, 0, 1}, i % 2 ? a : b);
        else quad(B, A, D, C, {0, 0, -1}, i % 2 ? a : b);
      }
    }
  }
  Geo make() { return G.geometry(pos, nor, uv, col, idx); }
};
} // namespace
void Extras::begin(const sim::Drive &d) {
  auto &em = utils::EntityManager::get();
  if (!mi) {
    TextureSampler sm(TextureSampler::MinFilter::LINEAR, TextureSampler::MagFilter::LINEAR);
    mi = G.instance("opaque");
    mi->setParameter("baseMap", G.white, sm), mi->setParameter("normalMap", G.flat, sm), mi->setParameter("ormMap", G.white, sm), mi->setParameter("emissiveMap", G.white, sm);
    mi->setParameter("baseColor", float4(1)), mi->setParameter("emissive", float4(0)), mi->setParameter("emi", float4(1, 1, 0, 0));
    mi->setParameter("surf", float4(.55f, 0, 1, 0)), mi->setParameter("flags", float4(0)), mi->setParameter("env", float4(0));
    G.envInstances.push_back(mi);
    lamp = G.instance("glow");
    const uint32_t OR = 0xff5a14, WH = 0xf4f4f0, BK = 0x1b1b1e, YE = 0xffc814, RD = 0xd81f26, GY = 0x9aa0a6;
    Shape3 c;
    c.box({-.19f, 0, -.19f}, {.19f, .035f, .19f}, BK);
    c.ring(.035f, .145f, .26f, .105f, OR), c.ring(.26f, .106f, .40f, .081f, WH), c.ring(.40f, .080f, .50f, .062f, OR), c.ring(.50f, .063f, .58f, .049f, WH), c.ring(.58f, .048f, .70f, .026f, OR), c.ring(.70f, .026f, .702f, .001f, OR);
    geo[0] = c.make();
    Shape3 b;
    for (float x : {-.52f, .52f}) b.box({x - .025f, 0, -.28f}, {x + .025f, .05f, .28f}, YE), b.box({x - .022f, .05f, -.022f}, {x + .022f, .98f, .022f}, YE);
    for (float y : {.38f, .74f}) b.box({-.64f, y, -.012f}, {.64f, y + .2f, .012f}, YE), b.stripes(-.64f, .64f, y, y + .2f, .0135f, YE, BK, .16f);
    geo[1] = b.make();
    Shape3 m;
    m.box({-.03f, 0, -.03f}, {.03f, 1.05f, .03f}, GY), m.box({-.5f, .42f, -.015f}, {.5f, .98f, .015f}, WH);
    for (float z : {.0165f, -.0165f}) // arrows that point round the bend, both ways
      for (int i = 0; i < 3; i++) {
        float x = -.40f + i * .29f, s = z > 0 ? 1.f : -1.f;
        for (float h : {1.f, -1.f}) {
          float3 A(x, .70f, z), B(x + .13f, .70f, z), C(x + .25f, .70f + h * .23f, z), D(x + .12f, .70f + h * .23f, z);
          if (h * s > 0) m.quad(A, B, C, D, {0, 0, s}, RD);
          else m.quad(D, C, B, A, {0, 0, s}, RD);
        }
      }
    geo[2] = m.make();
    Shape3 l;
    l.ring(.94f, .05f, 1.06f, .05f, 0xffffff), l.ring(1.06f, .05f, 1.065f, .001f, 0xffffff);
    geo[3] = l.make();
    Shape3 a;
    a.box({0, -.045f, -.03f}, {1, .045f, .03f}, YE);
    for (int i = 0; i < 4; i++) a.box({i * .25f, -.047f, -.032f}, {i * .25f + .125f, .047f, .032f}, BK);
    geo[4] = a.make();
    Shape3 r;
    r.ring(0, .115f, .012f, .115f, 0xffffff), r.ring(.012f, .115f, .02f, .001f, 0xffffff);
    geo[5] = r.make();
    red[0] = G.instance("glow"), red[1] = G.instance("glow");
  }
  auto &tm = G.engine->getTransformManager();
  auto fit = [&](std::vector<Entity> &v, size_t n, Geo &g, MaterialInstance *m, bool shadow) {
    while (v.size() < n) {
      Entity e = em.create();
      RenderableManager::Builder(1).geometry(0, RenderableManager::PrimitiveType::TRIANGLES, g.vb, g.ib).material(0, m).boundingBox(g.box).castShadows(shadow).receiveShadows(shadow).build(*G.engine, e);
      tm.create(e), G.scene->addEntity(e), v.push_back(e);
    }
    for (size_t i = 0; i < v.size(); i++) G.show(v[i], i < n);
  };
  size_t zero = 0, one = 0;
  for (auto &b : d.barriers) (b.kind ? one : zero)++;
  for (Entity e : boards) G.scene->remove(e), G.engine->destroy(e), em.destroy(e);
  boards.clear();
  for (auto &b : d.barriers) fit(boards, boards.size() + 1, geo[b.kind ? 2 : 1], mi, true);
  fit(cones, d.cones.size(), geo[0], mi, true), fit(lamps, zero, geo[3], lamp, false);
  (void)one;
  size_t real = 0;
  for (auto &c : d.railway.crossings) real += c.real;
  for (auto *v : {&arms, &reds}) { // rebuilt, because a lamp keeps its material
    for (Entity e : *v) G.scene->remove(e), G.engine->destroy(e), em.destroy(e);
    v->clear();
  }
  fit(arms, real * 4, geo[4], mi, true);
  for (size_t i = 0; i < real * 4; i++) fit(reds, i + 1, geo[5], red[i % 2], false);
}
void Extras::update(const sim::Drive &d, const sim::Map &map, float3 eye, double t) {
  auto near = [&](sim::Vec2 p) { return std::hypot(p.x - eye.x, p.z - eye.z) < 170; };
  for (size_t i = 0; i < cones.size() && i < d.cones.size(); i++) {
    auto &c = d.cones[i];
    G.show(cones[i], near(c.pos));
    float y = (float)(c.hit ? map.groundHeight(c.pos) : c.y) + (float)c.up + (float)c.fall * .15f;
    G.setPose(cones[i], yawAt((float)c.pos.x, y, (float)c.pos.z, (float)c.yaw) * mat4f::rotation((float)c.fall * 1.45f, float3(1, 0, 0)));
  }
  // 踏切: barriers and red lamps
  size_t n = 0, m2 = 0;
  for (int i = 0; i < 2; i++) red[i]->setParameter("baseColor", float4((std::fmod(t, .9) < .45) == (i == 0) ? float3(1, .03f, .02f) * (G.env.daylight() ? 3.f : .8f) : float3(.10f, .005f, .005f), 1));
  for (auto &c : d.railway.crossings) {
    if (!c.real) continue;
    bool seen = near(c.c);
    for (int side : {1, -1})
      for (int k : {1, -1}) {
        sim::Vec2 go = c.dir * side, p = c.c - go * c.reach + leftOf(go) * (k * (c.half + .6));
        const auto &bar = c.bar[(side < 0 ? 2 : 0) + (k < 0)];
        float open = (1 - (float)c.arm[k < 0]) * 1.48f - (bar.broken ? .16f : 0), swing = (float)(bar.swing * bar.way * k), y = (float)c.y + .15f;
        if (bar.over) open = std::max(open, .3f); // it rests on the roof
        if (n >= arms.size()) break;
        G.show(arms[n], seen);
        if (seen) G.setPose(arms[n], yawAt((float)p.x, y + .92f, (float)p.z, (float)sim::yawOf(go * -k)) * mat4f::rotation(swing, float3(0, 1, 0)) * mat4f::translation(float3(0, 0, -.27f * k)) * mat4f::rotation(open, float3(0, 0, 1)) * mat4f::scaling(float3((float)c.half + .35f, 1, 1)));
        n++;
        if (k < 0) continue;
        for (float x : {-.32f, .32f}) {
          bool lit = seen && c.closed;
          G.show(reds[m2], lit);
          if (lit) G.setPose(reds[m2], yawAt((float)p.x, y, (float)p.z, (float)sim::yawOf(go * -1)) * mat4f::translation(float3(x, 2.45f, .112f)) * mat4f::rotation(1.5708f, float3(1, 0, 0)));
          m2++;
        }
      }
  }
  size_t k = 0;
  bool on = std::fmod(t, 1) < .5;
  lamp->setParameter("baseColor", float4(float3(1, .32f, .03f) * (on ? (G.env.daylight() ? 1.6f : .5f) : .0f), 1));
  for (size_t i = 0; i < boards.size() && i < d.barriers.size(); i++) {
    auto &b = d.barriers[i];
    mat4f m = yawAt((float)b.pos.x, (float)b.y + .15f, (float)b.pos.z, (float)b.yaw);
    G.show(boards[i], near(b.pos)), G.setPose(boards[i], m);
    if (!b.kind && k < lamps.size()) G.show(lamps[k], on && near(b.pos)), G.setPose(lamps[k++], m);
  }
}
