#include "exam.h"
#include "pdf.h"
#include <map>
#include <queue>
namespace sim {
static std::string I(double v) { return std::to_string((long)std::lround(v)); }

void Guide::init(const Map &m) {
  map = &m, spots.clear(), path.clear(), next = {}, left = 0;
  beside.assign(m.lanes.size(), {});
  std::vector<Vec2> rails, stops;
  for (auto &r : m.j["map"]["railCrossings"].a)
    if (const Road *rd = m.road(r["roadId"].str())) rails.push_back(rd->fullStart + rd->dir * r["s"].num());
  for (auto &p : m.j["props"].a) if (p["kind"].str() == "bus_stop") stops.push_back({p["pos"]["x"].num(), p["pos"]["z"].num()});
  for (auto &l : m.lanes) {
    if (!l.lane) continue;
    for (auto &o : m.lanes) if (o.lane && o.id != l.id && o.road == l.road && o.side == l.side && o.toIx == l.toIx && std::abs(o.laneNo - l.laneNo) == 1) beside[(size_t)l.id].push_back(o.id);
    if (l.laneNo != 1 || l.over >= 0 || !m.road(l.road)) continue;
    for (double s = 24; s < l.length - 34; s += 4) {
      const Pose q = l.at(s);
      bool ok = std::abs(wrap(l.at(s - 9).yaw - l.at(s + 9).yaw)) < 0.03 && m.inTunnel(q.p()) <= 0;
      for (auto &c : m.crosswalks) ok &= dist(c.c, q.p()) > 17;
      for (Vec2 c : rails) ok &= dist(c, q.p()) > 32;
      for (Vec2 c : stops) ok &= dist(c, q.p()) > 16;
      if (ok) spots.push_back({l.id, s});
    }
  }
}
Guide::Spot Guide::near(Vec2 p) const {
  Spot best;
  double d = INF;
  for (auto &s : spots)
    if (double x = dist(map->lanes[(size_t)s.lane].at(s.s).p(), p); x < d) d = x, best = s;
  return best;
}
Guide::Spot Guide::under(Vec2 p, double yaw, double y) const {
  Spot best;
  double d = 4.5;
  for (auto &l : map->lanes) {
    if (!l.lane) continue;
    auto [s, x] = l.project(p);
    if (x >= d || std::cos(l.at(s).yaw - yaw) < 0.3 || std::abs(map->laneHeight(l, p) - y) > 2.5) continue;
    d = x, best = {l.id, s};
  }
  return best;
}
double Guide::edge(Spot s) const {
  const Road *r = map->road(map->lanes[(size_t)s.lane].road);
  return r ? r->laneWidth / 2 + r->shoulder : 1.6;
}
Pose Guide::kerb(Spot s, double width) const {
  Pose q = map->lanes[(size_t)s.lane].at(s.s);
  Vec2 p = q.p() + leftOfYaw(q.yaw) * std::max(0.0, edge(s) - width / 2 - 0.35);
  return {p.x, p.z, q.yaw};
}
bool Guide::plan(Spot a, Spot b, std::vector<int> &out, double &metres) const {
  out.clear(), metres = 0;
  if (a.lane < 0 || b.lane < 0) return false;
  auto &L = map->lanes;
  if (a.lane == b.lane && b.s > a.s) return out = {a.lane}, metres = b.s - a.s, true;
  std::vector<double> cost(L.size(), INF);
  std::vector<int> from(L.size(), -1);
  using N = std::pair<double, int>;
  std::priority_queue<N, std::vector<N>, std::greater<N>> open;
  int goal = -1; // the lane of the target, reached from its beginning
  auto push = [&](int id, double c, int by) { if (c < cost[(size_t)id]) cost[(size_t)id] = c, from[(size_t)id] = by, open.push({c, id}); };
  const double rest = L[(size_t)a.lane].length - a.s;
  auto leave = [&](int id, double c) { for (int n : L[(size_t)id].next) push(n, c + (L[(size_t)n].turn ? 12 : 0), id); };
  // The start lane may come back later in the way (once round the block), so it is not marked as visited
  leave(a.lane, rest);
  std::vector<int> first;
  for (int n : beside[(size_t)a.lane]) if (rest > 45) push(n, rest + 25, a.lane), first.push_back(n);
  std::vector<bool> done(L.size());
  while (!open.empty()) {
    auto [c, id] = open.top();
    open.pop();
    if (done[(size_t)id]) continue;
    done[(size_t)id] = true;
    if (id == b.lane) { goal = id; break; }
    const PathEl &l = L[(size_t)id];
    const bool partly = std::find(first.begin(), first.end(), id) != first.end() && from[(size_t)id] == a.lane; // already driven along it
    leave(id, c + (partly ? 0 : l.length));
    if (l.lane && !partly && l.length > 60) for (int n : beside[(size_t)id]) push(n, c + 25, id);
  }
  if (goal < 0) return false;
  for (int id = goal; id >= 0; id = from[(size_t)id]) {
    out.push_back(id);
    if (from[(size_t)id] == a.lane) break;
  }
  out.push_back(a.lane);
  std::reverse(out.begin(), out.end());
  metres = rest + b.s;
  for (size_t i = 1; i + 1 < out.size(); i++) {
    const PathEl &l = L[(size_t)out[i]], &p = L[(size_t)out[i - 1]];
    if (!(l.lane && p.lane)) metres += l.length; // a lane beside the last one costs no way
  }
  return true;
}
void Guide::update(Vec2 p, double yaw, double y, bool on, Vec2 target) {
  if (!map) return;
  const Spot me = on ? under(p, yaw, y) : Spot{};
  if (me.lane >= 0) {
    std::vector<int> w;
    double m;
    Spot to = under(target, 0, map->groundHeight(target)); // the target lies on a lane: take it whichever way it runs
    double d = INF;
    for (auto &l : map->lanes) if (l.lane) if (auto [s, x] = l.project(target); x < d) d = x, to = {l.id, s};
    // On a road with several lanes any of them is right when you go past
    // Two ways may be about as long: stay with the one you were told, as long as you are on it
    std::vector<int> kept;
    double old = INF;
    if (auto at = std::find(path.begin(), path.end(), me.lane); at != path.end() && dist(target, aim) < 1) {
      kept.assign(at, path.end());
      const auto &L = map->lanes;
      const double rest = L[(size_t)me.lane].length - me.s, end = L[(size_t)kept.back()].project(target).first;
      const bool shift = kept.size() > 1 && L[(size_t)kept[1]].lane; // to the lane beside: only while there is room for it
      if (kept.size() == 1) old = end > me.s ? end - me.s : INF;
      else if (!shift || rest > 45) {
        old = rest + end;
        for (size_t i = 1; i + 1 < kept.size(); i++) if (!(L[(size_t)kept[i]].lane && L[(size_t)kept[i - 1]].lane)) old += L[(size_t)kept[i]].length;
      }
    }
    if (plan(me, to, w, m)) path = w, left = m;
    for (int b : beside[(size_t)to.lane]) if (plan(me, {b, to.s}, w, m) && m < left - 5) path = w, left = m;
    if (old < left + 40) path = kept, left = old;
    aim = target;
  }
  next = {};
  double at = 0;
  for (size_t i = 0; i < path.size(); i++) {
    const PathEl &l = map->lanes[(size_t)path[i]];
    if (!l.lane) {
      if (l.turn) { next.away = std::max(0.0, at), next.way = l.turn, next.ix = l.ix; break; }
    } else if (i + 1 < path.size() && map->lanes[(size_t)path[i + 1]].lane) {
      const PathEl &o = map->lanes[(size_t)path[i + 1]];
      if (!next.shift && at < 160) next.shift = true, next.side = o.laneNo < l.laneNo ? 1 : 2;
      continue; // the length counts once
    }
    at += i == 0 && me.lane == path[0] ? l.length - me.s : l.length;
  }
  if (!next.way) next.away = left;
  if (!next.ix.empty()) for (auto &a : map->approaches) if (a.ix == next.ix) next.signal |= a.signal;
}
Say Guide::words(const Next &n) const {
  const Json &name = map->j["names"][n.ix.c_str()];
  const std::string ja = name.a.size() == 2 ? "「" + name[0].str() + "」の" : "次の", en = name.a.size() == 2 ? " “" + name[1].str() + "”" : "";
  Say s{ja + (n.signal ? "信号" : "交差点") + (n.way == 1 ? "を左折してください。" : "を右折してください。"), std::string("Turn ") + (n.way == 1 ? "left" : "right") + (n.signal ? " at the traffic lights" : " at the next junction") + en + "."};
  if (n.shift) s.ja = std::string(n.side == 1 ? "左" : "右") + "の車線に移って、" + s.ja, s.en = std::string("Move into the ") + (n.side == 1 ? "left" : "right") + " lane. " + s.en;
  return s;
}

// ── Planning a drive ───────────────────────────────────────────────────────
struct Goal { Guide::Spot at; Say name; };
static bool goalOf(const Map &m, const Guide &g, const Lesson::Via &v, Goal &out) {
  for (auto &p : m.j["map"]["places"].a)
    if (p["id"].str() == v.at) {
      out = {g.near({p["position"]["x"].num(), p["position"]["z"].num()}), {p["nameJa"].str(), p["name"].str()}};
      return out.at.lane >= 0;
    }
  for (auto &b : m.j["buildings"].a)
    if (b["look"].str() == v.at || b["look"].str().rfind(v.at + ":", 0) == 0) {
      out = {g.near({(b["minX"].num() + b["maxX"].num()) / 2, (b["minZ"].num() + b["maxZ"].num()) / 2}), v.name};
      return out.at.lane >= 0;
    }
  return false;
}
static Step to(const Map &m, const Guide &g, const char *kind, const Goal &q, Say say, double radius) {
  Step s;
  s.kind = kind, s.say = std::move(say), s.radius = radius;
  const Pose p = m.lanes[(size_t)q.at.lane].at(q.at.s);
  s.target = p.p(), s.yaw = p.yaw, s.edge = g.edge(q.at), s.name = q.name;
  return s;
}
bool planTour(const Map &m, Lesson &l, Rng &rng, double width) {
  Guide g;
  g.init(m);
  if (g.spots.empty()) return false;
  l.steps.clear();
  std::vector<int> w;
  double len = 0;
  if (!l.exam) {
    Guide::Spot at = g.near(m.spawn);
    const Pose start = g.kerb(at, width);
    l.start = start.p(), l.yaw = start.yaw;
    double all = 0;
    for (size_t i = 0; i < l.via.size(); i++) {
      Goal q;
      if (!goalOf(m, g, l.via[i], q) || !g.plan(at, q.at, w, len)) return false;
      all += len, at = q.at;
      const bool last = i + 1 == l.via.size();
      const Say say = last ? Say{"ゴールは" + q.name.ja + "です。左に寄せて停車してください。", "The finish is at " + q.name.en + ". Pull in to the left and stop there."} : Say{q.name.ja + "へ向かってください。", "Drive to " + q.name.en + "."};
      l.steps.push_back(to(m, g, last ? "pull_over" : "goto", q, say, last ? 9 : 10));
    }
    l.metres = all, l.par = std::ceil(all / 4 / 5) * 5 + 40; // a careful drive with its red lights and stops: about 15 km/h
    return !l.steps.empty();
  }
  // The exam: about 1.3 km with turns to both sides, two places, one stop at the kerb on the way
  std::vector<Goal> goals;
  for (auto &p : m.j["map"]["places"].a) goals.push_back({g.near({p["position"]["x"].num(), p["position"]["z"].num()}), {p["nameJa"].str(), p["name"].str()}});
  double best = -INF;
  auto any = [&] { return g.spots[(size_t)rng.below((int)g.spots.size())]; };
  for (int n = 0; n < 160; n++) {
    const Guide::Spot from = any(), stop = any(), end = any();
    const Goal &a = goals[(size_t)rng.below((int)goals.size())], &b = goals[(size_t)rng.below((int)goals.size())];
    if (&a == &b) continue;
    const Guide::Spot way[5] = {from, a.at, stop, b.at, end};
    double sum = 0, least = INF;
    int turns[3] = {}, lights = 0;
    bool ok = true;
    for (int i = 0; i < 4 && ok; i++) {
      ok = g.plan(way[i], way[i + 1], w, len), sum += len, least = std::min(least, len);
      for (int id : w) if (const PathEl &e = m.lanes[(size_t)id]; !e.lane) turns[e.turn]++, lights += m.signals.count(e.ix) > 0;
    }
    if (!ok || least < 90) continue;
    const double mark = -std::abs(sum - 1300) / 100 + 2 * std::min(3, turns[1]) + 2 * std::min(3, turns[2]) + std::min(4, lights) + 2 * rng.next();
    if (mark <= best) continue;
    best = mark, l.metres = sum;
    const Pose s = g.kerb(from, width);
    l.start = s.p(), l.yaw = s.yaw, l.steps.clear();
    l.steps.push_back(to(m, g, "goto", a, {"まず、" + a.name.ja + "へ向かってください。", "First, drive to " + a.name.en + "."}, 10));
    l.steps.push_back(to(m, g, "pull_over", {stop, {"停車する場所", "the stopping place"}}, {"印の所で、左に寄せて停車してください。", "Pull in to the left and stop beside the kerb at the marker."}, 9));
    Step off = l.steps.back();
    off.kind = "move_off", off.say = {"安全を確認して、発進してください。", "Look round, signal, and move off again."};
    l.steps.push_back(off);
    l.steps.push_back(to(m, g, "goto", b, {b.name.ja + "へ向かってください。", "Now drive to " + b.name.en + "."}, 10));
    l.steps.push_back(to(m, g, "finish", {end, {"試験の終わりの場所", "the end of the exam"}}, {"最後です。印の所で左に寄せて停車し、サイドブレーキ（スペース）を引いてください。", "The last one: pull in to the left at the marker, stop, and put the parking brake on (Space)."}, 9));
  }
  return !l.steps.empty();
}

Paper Paper::draw(Rng &rng, const std::vector<int> &asked) {
  Paper p;
  const int n = (int)theory().size();
  std::vector<int> fresh, old;
  for (int i = 0; i < n; i++) (std::find(asked.begin(), asked.end(), i) == asked.end() ? fresh : old).push_back(i);
  auto mix = [&](std::vector<int> &v) { for (size_t i = v.size(); i > 1; i--) std::swap(v[i - 1], v[(size_t)rng.below((int)i)]); };
  mix(fresh), mix(old);
  fresh.insert(fresh.end(), old.begin(), old.end());
  fresh.resize(std::min<size_t>(fresh.size(), COUNT));
  p.which = fresh, p.pick.assign(fresh.size(), -1);
  for (size_t i = 0; i < fresh.size(); i++) {
    std::array<int, 4> o{0, 1, 2, 3};
    for (int k = 4; k > 1; k--) std::swap(o[(size_t)k - 1], o[(size_t)rng.below(k)]);
    p.order.push_back(o);
  }
  return p;
}

// ── The certificate ────────────────────────────────────────────────────────
std::filesystem::path examPdf(const ExamSheet &x, const std::string &dir, bool ja) {
  auto t = [&](const char *en, const char *jp) { return std::string(ja ? jp : en); };
  auto s = [&](const Say &v) { return ja ? v.ja : v.en; };
  const bool ok = x.passed();
  const uint32_t INK = 0x14204a, RED = 0xc8261d, GREY = 0x5b6680, GOLD = 0xb98a1e;
  Pdf p;
  p.page();
  const double W = Pdf::W, H = Pdf::H, M = W / 2;
  auto frame = [&](double a, double w, uint32_t c) { p.line({{a, a}, {W - a, a}, {W - a, H - a}, {a, H - a}, {a, a}}, w, c); };
  frame(26, 3, ok ? GOLD : GREY), frame(33, .8, ok ? GOLD : GREY);
  p.text(M, 92, 15, "MICHI 道", INK, true, .5);
  p.text(M, 150, ja ? 38 : 32, ok ? t("Certificate of Passing", "合 格 証") : t("Exam Result", "試験結果"), ok ? RED : INK, true, .5);
  p.text(M, 178, 13, t("MICHI driving exam, after the Japanese licence test", "MICHI 運転免許試験（日本の免許試験にならったもの）"), GREY, false, .5);
  p.text(M, 250, 30, x.name.empty() ? t("(no name)", "（名前なし）") : x.name + (ja ? " 殿" : ""), INK, true, .5);
  p.line({{130, 264}, {W - 130, 264}}, .8, GREY);
  double y = 296;
  for (auto &line : Pdf::wrap(ok ? t("passed the practical and the theory part of the driving exam in the game MICHI.", "あなたは、ゲーム MICHI の運転免許試験において、技能試験と学科試験の両方に合格しました。") : t("took the driving exam in the game MICHI. It was not a pass this time.", "ゲーム MICHI の運転免許試験を受けました。今回は不合格です。"), 14, 400))
    p.text(M, y, 14, line, INK, false, .5), y += 21;
  y += 14;
  auto row = [&](const std::string &a, const std::string &b, uint32_t c = 0x14204a) {
    p.text(110, y, 12.5, a, GREY), p.text(W - 110, y, 13.5, b, c, true, 1);
    p.line({{110, y + 8}, {W - 110, y + 8}}, .5, 0xd5dae6), y += 27;
  };
  const bool stopped = x.course->status == 2 && x.course->score == 0;
  row(t("Practical (70 of 100 needed)", "技能試験（100点中70点以上で合格）"), stopped ? t("stopped", "試験中止") : I(x.course->score) + t(" points", "点"), x.course->status == 1 ? INK : RED);
  row(t("Theory (90 % needed)", "学科試験（90％以上で合格）"), I(x.paper->score()) + " / " + I((double)x.paper->which.size()), x.paper->passed() ? INK : RED);
  row(t("Type of licence", "免許の種類"), s(x.licence));
  row(t("Vehicle", "使用車両"), s(x.vehicle));
  row(t("Place", "試験の場所"), s(x.map));
  row(t("Driving time", "走行時間"), I(std::floor(x.course->elapsed / 60)) + t(" min ", "分") + I(std::fmod(x.course->elapsed, 60)) + t(" s", "秒"));
  row(t("Date", "試験日"), x.date);
  row(t("Number", "番号"), x.number);
  if (ok) { // 朱印
    const double cx = W - 150, cy = 672;
    std::vector<std::pair<double, double>> ring;
    for (int i = 0; i <= 60; i++) ring.push_back({cx + 40 * std::cos(i * PI / 30), cy + 40 * std::sin(i * PI / 30)});
    p.line(ring, 3, RED), p.text(cx, cy + 12, 34, "合格", RED, true, .5);
  }
  y = 745;
  for (auto &line : Pdf::wrap(t("This paper comes from a game. It is not a driving licence and gives no right to drive on public roads. For a real licence, take the official test at a licence centre.", "この証書はゲームの記録です。運転免許証ではなく、公道を運転することはできません。実際の免許は、運転免許試験場などの公式の試験で取得してください。"), 10.5, 430))
    p.text(M, y, 10.5, line, GREY, false, .5), y += 15;

  // Second page: marks and wrong answers
  p.page(), y = 62;
  auto space = [&](double need) { if (y + need > H - 50) p.page(), y = 62; };
  p.text(50, y, 19, t("Practical: marks taken off", "技能試験：減点の内訳"), INK, true), y += 28;
  std::map<std::string, std::pair<int, int>> sum;
  std::vector<std::string> order;
  for (auto &d : x.course->deductions) {
    const std::string k = s(d.why);
    if (!sum.count(k)) order.push_back(k);
    sum[k].first++, sum[k].second += d.points;
  }
  if (order.empty()) p.text(50, y, 12, t("None. Very well driven!", "減点なし。すばらしい運転です。"), INK), y += 22;
  for (auto &k : order) {
    auto lines = Pdf::wrap(k + (sum[k].first > 1 ? " × " + I(sum[k].first) : ""), 11.5, 410);
    space(lines.size() * 16. + 6);
    p.text(W - 50, y, 12, sum[k].second ? "-" + I(sum[k].second) : t("noted", "注意"), RED, true, 1);
    for (auto &v : lines) p.text(50, y, 11.5, v, INK), y += 16;
    y += 5;
  }
  y += 16, space(60);
  p.text(50, y, 19, t("Theory: questions to look at again", "学科試験：まちがえた問題"), INK, true), y += 28;
  bool any = false;
  for (size_t i = 0; i < x.paper->which.size(); i++) {
    if (x.paper->right(i)) continue;
    any = true;
    const Mcq &q = theory()[(size_t)x.paper->which[i]];
    auto a = Pdf::wrap(s(q.q), 11.5, 495, true), b = Pdf::wrap(t("Right: ", "正解：") + s(q.a[0]), 11.5, 495), c = Pdf::wrap(s(q.why), 10.5, 495);
    space((a.size() + b.size() + c.size()) * 15. + 12);
    for (auto &v : a) p.text(50, y, 11.5, v, INK, true), y += 15;
    for (auto &v : b) p.text(50, y, 11.5, v, 0x14764a), y += 15;
    for (auto &v : c) p.text(50, y, 10.5, v, GREY), y += 15;
    y += 10;
  }
  if (!any) p.text(50, y, 12, t("All answers right.", "全問正解です。"), INK);
  std::error_code ec;
  std::filesystem::create_directories(std::filesystem::u8path(dir), ec);
  const auto file = std::filesystem::u8path(dir) / std::filesystem::u8path(std::string(ok ? "MICHI-certificate-" : "MICHI-exam-") + x.number + ".pdf");
  return p.save(file, ok ? "MICHI certificate" : "MICHI exam result") ? file : std::filesystem::path{};
}
} // namespace sim
