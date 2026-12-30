// Finds surfaces that lie in the same place and so flicker: two materials within a millimetre of one plane, facing the same way.
//   c++ -O2 -std=c++20 tools/flicker.cpp -o build/flicker && build/flicker FILE.tri [PAIRS]     (tools/flicker.py does all this)
#include <algorithm>
#include <array>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <map>
#include <unordered_map>
#include <vector>
struct Tri { float p[9]; int32_t mesh, mat, copy, first, color; float uv[6]; }; // first: its number in the mesh
using P = std::array<double, 2>;
static double cut(const P *a, const P *b) { // area shared by two triangles, both counter-clockwise
  std::vector<P> v(a, a + 3), w;
  for (int e = 0; e < 3 && !v.empty(); e++) {
    P s = b[e], t = b[(e + 1) % 3];
    auto side = [&](const P &q) { return (t[0] - s[0]) * (q[1] - s[1]) - (t[1] - s[1]) * (q[0] - s[0]); };
    w.clear();
    for (size_t i = 0; i < v.size(); i++) {
      P q = v[i], r = v[(i + 1) % v.size()];
      double x = side(q), y = side(r);
      if (x >= 0) w.push_back(q);
      if ((x >= 0) != (y >= 0)) w.push_back({q[0] + (r[0] - q[0]) * x / (x - y), q[1] + (r[1] - q[1]) * x / (x - y)});
    }
    v.swap(w);
  }
  double s = 0;
  for (size_t i = 0; i < v.size(); i++) s += v[i][0] * v[(i + 1) % v.size()][1] - v[i][1] * v[(i + 1) % v.size()][0];
  return s / 2;
}
// Do both show the same bit of the picture? Asked in the middle of the first.
static bool same(const Tri &a, const Tri &b) {
  double m[3], u[3], v[3], w[3], uu = 0, uv = 0, vv = 0, wu = 0, wv = 0;
  for (int k = 0; k < 3; k++) {
    m[k] = (a.p[k] + a.p[3 + k] + a.p[6 + k]) / 3;
    u[k] = b.p[3 + k] - b.p[k], v[k] = b.p[6 + k] - b.p[k], w[k] = m[k] - b.p[k];
    uu += u[k] * u[k], uv += u[k] * v[k], vv += v[k] * v[k], wu += w[k] * u[k], wv += w[k] * v[k];
  }
  double d = uu * vv - uv * uv, s = (wu * vv - wv * uv) / d, t = (wv * uu - wu * uv) / d;
  for (int k = 0; k < 2; k++) {
    double e = (a.uv[k] + a.uv[2 + k] + a.uv[4 + k]) / 3 - (b.uv[k] + s * (b.uv[2 + k] - b.uv[k]) + t * (b.uv[4 + k] - b.uv[k]));
    if (std::abs(e - std::round(e)) > .01) return false;
  }
  return true;
}
// Two materials, or two colours of one material.
int main(int n, char **a) {
  FILE *f = fopen(a[1], "rb");
  fseek(f, 0, SEEK_END);
  std::vector<Tri> t(ftell(f) / sizeof(Tri));
  rewind(f), fread(t.data(), sizeof(Tri), t.size(), f), fclose(f);
  const float gap = .0009f;
  struct Flat { double nx, ny, nz, d; P q[3]; int ax; };
  std::vector<Flat> F(t.size());
  std::unordered_map<uint64_t, std::vector<int>> cells;
  const double C = 1;
  auto key = [](int ax, int s, int d, int u, int v) { return ((uint64_t)(ax * 2 + s) << 61) ^ ((uint64_t)(uint32_t)d * 0x9E3779B97F4A7C15ull) ^ ((uint64_t)(uint32_t)(u + 100000) << 20) ^ (uint32_t)(v + 100000); };
  struct Hit { double area = 0; float at[3]; int count = 0; };
  std::map<std::array<int, 2>, Hit> hits;
  FILE *out = n > 2 ? fopen(a[2], "wb") : nullptr;
  for (size_t i = 0; i < t.size(); i++) {
    float *p = t[i].p;
    double u[3], v[3];
    for (int k = 0; k < 3; k++) u[k] = p[3 + k] - p[k], v[k] = p[6 + k] - p[k];
    double x = u[1] * v[2] - u[2] * v[1], y = u[2] * v[0] - u[0] * v[2], z = u[0] * v[1] - u[1] * v[0], l = std::sqrt(x * x + y * y + z * z);
    if (l < 6e-3) continue; // smaller than 30 cm²: nobody sees it
    Flat &g = F[i];
    g = {x / l, y / l, z / l, 0, {}, 0};
    g.d = g.nx * p[0] + g.ny * p[1] + g.nz * p[2];
    double N[3] = {g.nx, g.ny, g.nz};
    g.ax = std::abs(N[1]) > .6 ? 1 : std::abs(N[0]) > std::abs(N[2]) ? 0 : 2;
    int s = N[g.ax] > 0, a1 = (g.ax + 1) % 3, a2 = (g.ax + 2) % 3;
    double lo[2] = {1e9, 1e9}, hi[2] = {-1e9, -1e9};
    for (int k = 0; k < 3; k++) {
      int c = s ? k : 2 - k;
      g.q[k] = {p[3 * c + a1], p[3 * c + a2]};
      for (int e = 0; e < 2; e++) lo[e] = std::min(lo[e], g.q[k][e]), hi[e] = std::max(hi[e], g.q[k][e]);
    }
    std::vector<int> seen;
    int cu = std::floor(lo[0] / C), cv = std::floor(lo[1] / C), eu = std::floor(hi[0] / C), ev = std::floor(hi[1] / C);
    if ((double)(eu - cu + 1) * (ev - cv + 1) > 6000) continue; // the land itself
    for (int U = cu; U <= eu; U++)
      for (int V = cv; V <= ev; V++) {
        // where the plane crosses the middle of the cell, along its main axis: slanted planes sort well too
        double w = (g.d - N[a1] * (U + .5) * C - N[a2] * (V + .5) * C) / N[g.ax];
        int D = std::floor(w / .02);
        for (int e = -1; e <= 1; e++) {
          double edge = w / .02 - D;
          if ((e < 0 && edge > .1) || (e > 0 && edge < .9)) continue;
          auto it = cells.find(key(g.ax, s, D + e, U, V));
          if (it == cells.end()) continue;
          for (int j : it->second) {
            Flat &h = F[j];
            if ((t[j].mat == t[i].mat && t[j].color == t[i].color && same(t[i], t[j])) || h.ax != g.ax || g.nx * h.nx + g.ny * h.ny + g.nz * h.nz < .99995) continue;
            double far = 0;
            for (int k = 0; k < 3; k++) far += std::abs(g.nx * t[j].p[3 * k] + g.ny * t[j].p[3 * k + 1] + g.nz * t[j].p[3 * k + 2] - g.d) / 3;
            if (far > gap) continue;
            if (std::find(seen.begin(), seen.end(), j) != seen.end()) continue;
            seen.push_back(j);
            double A = cut(g.q, h.q);
            if (A < 1e-3) continue;
            Hit &q = hits[{std::min(t[i].mat, t[j].mat), std::max(t[i].mat, t[j].mat)}];
            if (!q.count) for (int k = 0; k < 3; k++) q.at[k] = (p[k] + p[3 + k] + p[6 + k]) / 3;
            q.area += A, q.count++;
            if (out) { int w[2] = {(int)i, j}; fwrite(w, 4, 2, out); }
          }
        }
        cells[key(g.ax, s, D, U, V)].push_back((int)i);
      }
  }
  if (out) fclose(out);
  double all = 0;
  int count = 0;
  std::vector<std::pair<std::array<int, 2>, Hit>> l(hits.begin(), hits.end());
  std::sort(l.begin(), l.end(), [](auto &a, auto &b) { return a.second.area > b.second.area; });
  for (auto &[k, h] : l) {
    all += h.area, count += h.count;
    printf("%.2f %d %d %d %.1f %.2f %.1f\n", h.area, h.count, k[0], k[1], h.at[0], h.at[1], h.at[2]);
  }
  printf("total %.1f %d\n", all, count);
}
