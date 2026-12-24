#include "audio.h"
#import <AVFoundation/AVFoundation.h>
#include <atomic>
#include <cmath>
#include <cstring>
#include <mutex>
#include <random>
#include <unordered_map>

Sound sound;
struct Profile { const char *id; int n; float fire[4]; float idle, rev; bool cvt; float pipe, muffler, open, tick, intake, turbo, hybrid, gain; };
#define T3 3, {0, 1 / 3.f, 2 / 3.f, 0}
#define T4 4, {0, .25f, .5f, .75f}
static const Profile ENGINES[] = {
    {"small", T4, 760, 1, false, 2.8f, 380, 1500, .35f, .5f, 0, 0, .95f},
    {"kei", T3, 850, 1.25f, false, 2.3f, 420, 1500, .5f, .5f, 0, 0, .95f},
    {"keiTurbo", T3, 900, 1.3f, false, 1.9f, 520, 2300, .45f, .7f, .5f, 0, 1},
    {"sedan", T4, 700, .95f, false, 3.3f, 330, 1300, .3f, .45f, 0, 0, .95f},
    {"sports", T4, 850, 1.15f, false, 2.6f, 560, 2900, .3f, .9f, .6f, 0, 1.1f},
    {"hybrid", T4, 950, .85f, false, 3.2f, 330, 1100, .3f, .4f, 0, 40, .85f},
    {"scooter", 1, {0, 0, 0, 0}, 1700, 1, true, .75f, 750, 2400, .5f, .7f, 0, 0, .8f},
    {"twin", 2, {0, .25f, 0, 0}, 1300, 1.75f, false, 1.25f, 650, 3200, .45f, .8f, 0, 0, .95f},
    {"superbike", T4, 1150, 1.7f, false, 1.15f, 700, 4200, .35f, 1, 0, 0, 1.05f},
    {"bigbike", T4, 1000, 1.3f, false, 1.45f, 560, 3200, .35f, .9f, 0, 0, 1.05f},
};
static const Profile &profileOf(const char *id) {
  for (auto &p : ENGINES)
    if (!strcmp(p.id, id)) return p;
  return ENGINES[0];
}
const char *engineOfVehicle(const std::string &v) {
  static const std::unordered_map<std::string, const char *> M = {{"compact-rhd", "small"}, {"kei-wagon", "kei"}, {"sedan-fr", "sedan"}, {"minivan", "sedan"}, {"sports-fr", "sports"}, {"suv", "hybrid"}, {"wagon", "small"}, {"kei-truck", "kei"}, {"kei-van", "kei"}, {"hybrid", "hybrid"}, {"taxi", "sedan"}, {"kei-sport", "keiTurbo"}, {"scooter", "scooter"}, {"motorcycle", "twin"}, {"sport-1000", "superbike"}, {"cruiser-1300", "bigbike"}};
  auto i = M.find(v);
  return i == M.end() ? "small" : i->second;
}
const char *engineOfStyle(const std::string &s) {
  static const std::unordered_map<std::string, const char *> M = {{"kei", "kei"}, {"sedan", "sedan"}, {"liftback", "hybrid"}, {"scooter", "scooter"}, {"motorcycle", "twin"}, {"sport", "superbike"}, {"cruiser", "bigbike"}};
  auto i = M.find(s);
  return i == M.end() ? "small" : i->second;
}
float soundRpm(const char *e, float rpm, float th, float kmh) {
  auto &p = profileOf(e);
  if (p.cvt) return p.idle + std::min(1.f, kmh / 6 + th * .6f) * (2300 + th * 2700) + kmh * 18;
  return p.idle + std::max(0.f, rpm - 800) * p.rev;
}

static constexpr float TAU = 6.2831853f;
/** Gas pulses from each cylinder, a pipe that rings, a muffler, the intake and the valve gear. */
struct Engine {
  const Profile *p = &ENGINES[0];
  float rate = 44100;
  std::vector<float> pipe;
  float amp[4], last[4], strength[4];
  float phase = 0, rpm = 800, load = 0, run = 0, pipeLp = 0, m1 = 0, m2 = 0, dcIn = 0, dcOut = 0, gas = 0, in1 = 0, in2 = 0, tickEnv = 0, tickLp = 0, whistle = 0, boost = 0, wander = 0;
  size_t w = 0;
  uint32_t seed = 22222;
  float noise() { seed = seed * 1664525u + 1013904223u; return (float)(int32_t)seed / 2147483648.f; }
  void set(const Profile *q, float r) {
    p = q, rate = r;
    pipe.assign((size_t)std::max(8.f, std::round(r * q->pipe * 2 / 480)), 0);
    w = 0, m1 = m2 = pipeLp = dcIn = dcOut = in1 = in2 = 0;
    for (int i = 0; i < 4; i++) amp[i] = last[i] = 1, strength[i] = 1 - .13f * ((i * 7) % 3);
  }
  float tr = 800, tl = 0, tu = 0;
  float kr = 0, kl, kb, kt;
  void block() { kr = 1 - std::exp(-1 / (rate * .05f)), kl = 1 - std::exp(-1 / (rate * .04f)), kb = 1 - std::exp(-1 / (rate * .45f)), kt = std::exp(-1 / (rate * .0016f)); }
  float next() {
    rpm += (tr - rpm) * kr, load += (tl - load) * kl, run += (tu - run) * kl;
    wander += noise() * .0009f - wander * .00006f;
    float revs = std::min(1.f, rpm / 7000);
    phase += rpm * (1 + wander * (1 - revs) * .12f) / 120 / rate;
    if (phase >= 1) phase -= 1;
    float push = 0, flow = 0;
    for (int c = 0; c < p->n; c++) {
      float x = phase - p->fire[c];
      if (x < 0) x += 1;
      if (x < last[c]) amp[c] = strength[c] * (1 + noise() * (.2f - .13f * revs)), tickEnv = 1;
      last[c] = x;
      if (x < .34f) {
        float a = x / .022f, blow = a * std::exp(1 - a), sweep = std::sin(x / .34f * 3.14159f);
        push += amp[c] * (blow + sweep * .22f);
        flow += amp[c] * (blow * .7f + sweep * .3f);
      }
    }
    float force = (.3f + .7f * load) * run;
    gas += (noise() - gas) * .35f;
    float src = (push + gas * flow * (.3f + .3f * load)) * force, back = pipe[w];
    pipeLp += (back - pipeLp) * .42f;
    float wave = src - pipeLp * .62f;
    pipe[w] = wave;
    w = w + 1 == pipe.size() ? 0 : w + 1;
    float cut = 1 - std::exp(-TAU * (p->muffler + p->open * (.65f * load + .35f * revs)) / rate);
    m1 += (wave + pipeLp * .5f - m1) * cut, m2 += (m1 - m2) * cut;
    float ex = m2 * .85f + m1 * .15f;
    dcOut = ex - dcIn + .9965f * dcOut, dcIn = ex;
    float gulp = .4f + .6f * std::max(0.f, std::sin(TAU * p->n * phase)), f = TAU * (210 + 260 * revs) / rate;
    in1 += f * (noise() * gulp - in2 - in1 * .55f), in2 += f * in1;
    tickEnv *= kt;
    float t = noise() * (tickEnv + .12f * revs);
    tickLp += (t - tickLp) * .45f;
    float y = dcOut * .62f + in2 * p->intake * load * (.12f + .4f * revs) * run + (t - tickLp) * p->tick * .03f * run;
    if (p->turbo > 0) {
      boost += (load * revs - boost) * kb;
      whistle += TAU * (2600 + 5200 * boost) / rate;
      if (whistle > TAU) whistle -= TAU;
      y += (std::sin(whistle) * .25f + noise() * .12f) * boost * boost * p->turbo * .09f * run;
    }
    y *= p->gain;
    return y / (1 + std::abs(y) * .55f);
  }
};
struct Filter { // state-variable filter, stable at any pitch and damping
  float lo = 0, bp = 0, h = 0, q = 1;
  float g = .1f, a = 1, i1 = 0, i2 = 0;
  void set(float hz, float Q, float rate) { g = std::tan(3.14159f * std::min(hz, rate * .45f) / rate), q = 1 / std::max(.4f, Q), a = 1 / (1 + g * (g + q)); }
  void run(float x) {
    h = (x - (g + q) * i1 - i2) * a;
    bp = g * h + i1, i1 = g * h + bp;
    lo = g * bp + i2, i2 = g * bp + lo;
  }
};
struct Tone { double at; float f0, f1, dur, vol, decay; int wave; float ph; Filter fl; int band; }; // wave 0 sine 1 triangle 2 noise burst
struct Smooth { float v = 0; float to(float t, float k) { return v += (t - v) * k; } };

struct Mixer {
  std::mutex m;
  float rate = 44100;
  Sound::Frame f, live;
  float volume = 0;
  bool engineSound = true, effects = true;
  Engine own, near[3];
  std::vector<Tone> tones, fresh;
  double now = 0;
  Smooth gMaster, gOwn, gRoad, gScrub, gScreech, gTraffic, gRain, gMurmur, gHorn, gMotor, gStart, gSqueal, gn[3], pn[3];
  Filter fRoad, fScrub, fScreech, fTraffic, fRain, fMurmur, fHorn, fOwn, fExtL, fExtR;
  float phMotor = 0, phStart = 0, phA = 0, phB = 0, phSq = 0;
  double startAt = -9, nextCuckoo = 0, nextPiyo = 0, nextStep = 0, nextBell = 0;
  bool lastOn = false, petrol = true;
  int lastBlink = -1;
  double nextMine = 0, themeAt = 0;
  int themeStep = 0;
  uint32_t seed = 7;
  float noise() { seed = seed * 1664525u + 1013904223u; return (float)(int32_t)seed / 2147483648.f; }
  void tone(double at, float f0, float f1, float dur, float vol, int wave = 0, float decay = 0) { fresh.push_back({at, f0, f1, dur, vol, decay, wave, 0, {}, 0}); }
  void burst(double at, float dur, float vol, float hz, int band, float q = 1) {
    Tone t{at, hz, hz, dur, vol, 6, 2, 0, {}, band};
    t.fl.set(hz, q, rate);
    fresh.push_back(t);
  }
  /** A plucked koto string: the note, its overtones and the click of the plectrum. */
  void pluck(std::vector<Tone> &out, double at, float f, float v, float len = 1.5f) {
    out.push_back({at, f * 1.012f, f, len, v, 5.5f, 1, 0, {}, 0});
    out.push_back({at, f * 2.01f, f * 2, len * .6f, v * .42f, 6.5f, 0, 0, {}, 0});
    out.push_back({at, f * 3.02f, f * 3.01f, len * .35f, v * .24f, 6, 0, 0, {}, 0});
    Tone t{at, 0, 0, .02f, v * .5f, 5, 2, 0, {}, 1};
    t.fl.set(std::min(6000.f, f * 5), 2, rate), out.push_back(t);
  }
  void drum(std::vector<Tone> &out, double at, float v) {
    out.push_back({at, 118, 52, .7f, v, 5, 0, 0, {}, 0});
    Tone t{at, 0, 0, .09f, v * .5f, 6, 2, 0, {}, 0};
    t.fl.set(420, .8f, rate), out.push_back(t);
  }
  /** The tune of the menu: slow koto in the old yo scale, over a warm low note. It begins with the MICHI motif. */
  void theme() {
    static const float A4 = 440, B4 = 493.88f, D5 = 587.33f, E5 = 659.26f, G5 = 783.99f, A5 = 880, B5 = 987.77f, D6 = 1174.66f, G4 = 392, E4 = 329.63f, D4 = 293.66f;
    static const float TUNE[64] = {A4, 0, D5, 0, A5, 0, 0, E5, 0, G5, 0, E5, D5, 0, 0, 0, B4, 0, D5, 0, E5, 0, 0, G5, 0, E5, 0, D5, B4, 0, 0, 0,
                                   G4, 0, B4, 0, D5, 0, 0, E5, 0, G5, 0, A5, B5, 0, 0, A5, 0, G5, 0, E5, D5, 0, 0, B4, 0, A4, 0, E4, A4, 0, 0, 0};
    static const float LOW[8] = {146.83f, 146.83f, 123.47f, 164.81f, 98, 98, 130.81f, 146.83f};
    const double beat = 60 / 76. / 2;
    if (!live.menu || live.music < .01f) { themeAt = 0; return; }
    if (themeAt == 0) themeAt = now + 2.6, themeStep = 0; // after the sound of the name
    while (themeAt < now + .15) {
      int i = themeStep % 64;
      float v = .085f * live.music, f = TUNE[i];
      double at = themeAt + std::abs(noise()) * .012;
      if (f > 0) pluck(tones, at, f, v * (i % 8 == 0 ? 1.15f : .85f + .2f * std::abs(noise())), 2.2f);
      if (f > 0 && i % 16 == 12) pluck(tones, at + .05, f * 2, v * .3f, 1.8f);
      if (i % 8 == 0) {
        float b = LOW[i / 8];
        for (auto [k, a] : {std::pair{1.f, .055f}, {1.5f, .028f}, {2.003f, .020f}}) tones.push_back({at, b * k, b * k, (float)(beat * 8.4), a * live.music, 0, 0, 0, {}, 0});
        if (i % 32 == 0) drum(tones, at, .16f * live.music);
      }
      (void)D6, (void)D4;
      themeAt += beat, themeStep++;
    }
  }
  void plan() { // once per block
    live = f;
    tones.insert(tones.end(), fresh.begin(), fresh.end());
    fresh.clear();
    const auto *pr = &profileOf(engineOfVehicle(live.vehicle));
    if (own.p != pr || own.pipe.empty()) own.set(pr, rate);
    for (int i = 0; i < 3; i++) {
      auto *q = &profileOf(live.near[i].engine);
      if (near[i].p != q || near[i].pipe.empty()) near[i].set(q, rate);
      near[i].tr = live.near[i].rpm, near[i].tl = live.near[i].load, near[i].tu = live.near[i].run;
      near[i].block();
    }
    if (live.engineOn && !lastOn && live.active) startAt = now;
    lastOn = live.engineOn;
    float since = (float)(now - startAt), rpm = live.rpm;
    bool crank = live.engineOn && since < .8f;
    if (live.engineOn && !crank && since < 2.2f) rpm = std::max(rpm, 800 + 700 * std::exp(-(since - .8f) * 2.5f) * std::min(1.f, (since - .8f) * 8));
    if (pr->hybrid > 0) petrol = since < 3 || live.throttle > .55f || live.kmh > pr->hybrid || (petrol && (live.throttle > .35f || live.kmh > pr->hybrid - 8));
    else petrol = true;
    own.tr = crank ? 220 : soundRpm(pr->id, rpm, live.throttle, live.kmh);
    own.tl = live.throttle;
    own.tu = live.engineOn && !crank && petrol ? 1 : 0;
    own.block();
    if (live.active && effects) {
      if (live.blink >= 0 && lastBlink >= 0 && live.blink != lastBlink) {
        Tone t{now, 0, 0, .03f, .35f, 6, 2, 0, {}, 1};
        t.fl.set(live.blink ? 3200 : 2300, 4, rate);
        tones.push_back(t);
      }
      auto add = [&](double at, float a, float b, float d, float v, int w) { tones.push_back({at, a, b, d, v, 0, w, 0, {}, 0}); };
      if (live.cuckoo > .01f && nextCuckoo < now + .1) {
        double t = std::max(now, nextCuckoo);
        add(t, 1170, 1170, .2f, .22f * live.cuckoo, 1), add(t + .26, 920, 920, .38f, .22f * live.cuckoo, 1);
        nextCuckoo = t + 1.6;
      }
      if (live.piyo > .01f && nextPiyo < now + .1) {
        double t = std::max(now, nextPiyo);
        add(t, 2300, 3300, .09f, .16f * live.piyo, 0), add(t + .14, 2500, 3400, .1f, .16f * live.piyo, 0);
        nextPiyo = t + 1;
      }
      if (live.steps > .01f && nextStep < now) {
        Tone t{now, 0, 0, .06f, .12f * live.steps + .03f, 6, 2, 0, {}, 1};
        t.fl.set(900 + 700 * std::abs(noise()), 1.5f, rate);
        tones.push_back(t);
        nextStep = now + .28 + .2 * std::abs(noise());
      }
      if (live.horn == 3 && now >= nextBell) {
        for (double at : {now, now + .13})
          for (auto &b : {std::array<float, 3>{1, .09f, .9f}, {2.32f, .05f, .55f}, {4.25f, .03f, .3f}}) tones.push_back({at, 2350 * b[0], 2350 * b[0], b[2], b[1], 5, 0, 0, {}, 0});
        nextBell = now + .45;
      }
      if (live.horn != 3) nextBell = 0;
    }
    if (live.active && effects && live.walk > .2f && now >= nextMine) { // your own shoes
      Tone t{now, 0, 0, .07f, .18f + .08f * std::min(2.f, live.walk), 6, 2, 0, {}, 1};
      t.fl.set(620 + 260 * std::abs(noise()), 1.2f, rate);
      tones.push_back(t), tones.push_back({now, 105, 70, .06f, .10f, 5, 0, 0, {}, 0});
      nextMine = now + std::max(.27, .72 / std::max(.6f, live.walk));
    }
    theme();
    lastBlink = live.blink;
    fRoad.set(500, .7f, rate), fScrub.set(850, 1.2f, rate), fScreech.set(1500, 7, rate), fTraffic.set(380, 1, rate), fRain.set(1800, .5f, rate);
    fMurmur.set(550 + std::sin((float)now * 2.3f) * 120 + std::sin((float)now * 5.1f) * 80, 3, rate);
    fHorn.set(live.horn == 2 ? 1300 : 900, .8f, rate);
    fOwn.set(live.inCar ? 1500 + live.throttle * 2200 : 9000, .5f, rate);
    fExtL.set(live.inCar ? 2600 : 9000, .6f, rate), fExtR.set(live.inCar ? 2600 : 9000, .6f, rate);
  }
  void render(float *L, float *R, uint32_t n) {
    if (m.try_lock()) plan(), m.unlock();
    auto &q = live;
    float k = 1 - std::exp(-1 / (rate * .06f)), slow = 1 - std::exp(-1 / (rate * .25f)), fast = 1 - std::exp(-1 / (rate * .01f));
    float on = q.active ? volume : (tones.empty() ? 0 : volume);
    float act = q.active ? 1.f : 0.f, eng = act * (engineSound ? 1.f : 0.f), fx = act * (effects ? 1.f : 0.f);
    float since = (float)(now - startAt);
    bool crank = q.engineOn && since < .8f;
    bool hyb = profileOf(engineOfVehicle(q.vehicle)).hybrid > 0;
    for (uint32_t i = 0; i < n; i++) {
      double t = now + i / (double)rate;
      float z = noise(), s = 0;
      fOwn.run(own.next());
      s += fOwn.lo * gOwn.to(eng * (q.engineOn ? 1 : 0) * (q.inCar ? .42f : .6f) * (.75f + q.throttle * .35f), k);
      fRoad.run(z), s += fRoad.bp * fRoad.q * gRoad.to(eng * std::min(1.f, q.kmh / 110) * .35f, slow);
      fScrub.run(z), s += fScrub.bp * fScrub.q * gScrub.to(fx * (q.brake > .15f && q.kmh > 8 ? q.brake * std::min(1.f, q.kmh / 60) * .12f : 0), k);
      fScreech.run(z), s += fScreech.bp * fScreech.q * gScreech.to(fx * (q.grip > .97f && q.kmh > 10 ? .5f : 0), k);
      fRain.run(z), s += fRain.h * gRain.to(fx * (q.rain ? (q.inCar ? .10f : .06f) : 0), slow);
      phSq += TAU * 3600 / rate;
      if (phSq > TAU) phSq -= TAU;
      s += std::sin(phSq) * gSqueal.to(fx * (q.brake > .25f && q.kmh > 1 && q.kmh < 9 ? .006f : 0), slow);
      phMotor += TAU * (180 + q.kmh * 24) / rate;
      if (phMotor > TAU) phMotor -= TAU;
      s += std::sin(phMotor) * gMotor.to(eng * (hyb && q.engineOn && q.kmh > 1 ? .006f + q.throttle * .012f : 0), slow);
      phStart += (150 + since * 40) / rate;
      if (phStart > 1) phStart -= 1;
      s += (phStart * 2 - 1) * .5f * gStart.to(eng * (crank ? .12f * (.6f + .4f * std::sin((float)t * TAU * 9)) : 0), k);
      bool blare = q.horn == 1 || q.horn == 2;
      phA += (q.horn == 2 ? 560 : 415) / rate, phB += (q.horn == 2 ? 700 : 520) / rate;
      if (phA > 1) phA -= 1;
      if (phB > 1) phB -= 1;
      fHorn.run(std::tanh(((phA < .5f ? 1 : -1) + (phB < .5f ? 1 : -1)) * 1.1f)), s += fHorn.bp * fHorn.q * gHorn.to(blare && act > 0 ? (q.horn == 1 ? .3f : .22f) : 0, fast);
      // Outside: other vehicles, crowd, signals
      float l = 0, r = 0;
      for (int c = 0; c < 3; c++) {
        float g = gn[c].to(eng * q.near[c].gain, k), pan = pn[c].to(q.near[c].pan, k);
        if (g < 1e-4f) continue;
        float y = near[c].next() * g;
        l += y * std::sqrt(.5f * (1 - pan)) * 1.3f, r += y * std::sqrt(.5f * (1 + pan)) * 1.3f;
      }
      fTraffic.run(z);
      float o = fTraffic.lo * gTraffic.to(eng * std::min(.3f, q.traffic * .2f), slow);
      fMurmur.run(noise()), o += fMurmur.bp * fMurmur.q * gMurmur.to(fx * std::min(.1f, q.crowd * .025f), slow);
      for (auto &x : tones) {
        float a = (float)(t - x.at);
        if (a < 0 || a > x.dur) continue;
        float u = a / x.dur, env = x.decay > 0 ? std::exp(-u * x.decay) * std::min(1.f, a / .003f) : std::min(1.f, a / .012f) * std::min(1.f, (1 - u) / .3f), y;
        if (x.wave == 2) x.fl.run(noise()), y = x.band == 0 ? x.fl.lo : x.band == 1 ? x.fl.bp * x.fl.q * 2 : x.fl.h;
        else {
          x.ph += (x.f0 + (x.f1 - x.f0) * u) / rate;
          float h = x.ph - std::floor(x.ph);
          y = x.wave == 1 ? 4 * std::abs(h - .5f) - 1 : std::sin(h * TAU);
        }
        s += y * env * x.vol;
      }
      fExtL.run(l + o), fExtR.run(r + o);
      float g = gMaster.to(on, k);
      L[i] = std::tanh((s + fExtL.lo) * g * 1.25f);
      R[i] = std::tanh((s + fExtR.lo) * g * 1.25f);
    }
    now += n / (double)rate;
    std::erase_if(tones, [&](const Tone &x) { return now > x.at + x.dur; });
  }
};
static Mixer mix;
static AVAudioEngine *engine;
static NSString *voiceDir;

@interface Voice : NSObject <AVAudioPlayerDelegate>
@property NSMutableArray<NSURL *> *queue;
@property AVAudioPlayer *player;
@property AVSpeechSynthesizer *synth;
@property AVAudioPlayer *person;
@property int turn;
@end
@implementation Voice
- (instancetype)init {
  self = [super init];
  _queue = [NSMutableArray new];
  _synth = [AVSpeechSynthesizer new];
  return self;
}
- (void)next {
  if (!_queue.count) return;
  NSURL *u = _queue.firstObject;
  [_queue removeObjectAtIndex:0];
  _player = [[AVAudioPlayer alloc] initWithContentsOfURL:u error:nil];
  _player.delegate = self;
  _player.volume = sound.voiceVolume;
  [_player play];
}
- (void)audioPlayerDidFinishPlaying:(AVAudioPlayer *)p successfully:(BOOL)ok {
  if (p != _player) return;
  int turn = _turn;
  dispatch_after(dispatch_time(DISPATCH_TIME_NOW, 180 * NSEC_PER_MSEC), dispatch_get_main_queue(), ^{ if (turn == self->_turn) [self next]; });
}
- (BOOL)busy { return _player.playing || _queue.count || _synth.speaking; }
- (void)stop {
  _turn++;
  [_queue removeAllObjects];
  [_player stop];
  [_synth stopSpeakingAtBoundary:AVSpeechBoundaryImmediate];
}
@end
static Voice *voice;

void Sound::init(const std::string &assets) {
  @autoreleasepool {
    voiceDir = [@(assets.c_str()) stringByAppendingPathComponent:@"voice"];
    voice = [Voice new];
    engine = [AVAudioEngine new];
    double sr = [engine.outputNode outputFormatForBus:0].sampleRate;
    if (sr < 8000) sr = 44100;
    mix.rate = (float)sr;
    AVAudioFormat *fm = [[AVAudioFormat alloc] initStandardFormatWithSampleRate:sr channels:2];
    AVAudioSourceNode *src = [[AVAudioSourceNode alloc] initWithFormat:fm renderBlock:^OSStatus(BOOL *, const AudioTimeStamp *, AVAudioFrameCount n, AudioBufferList *o) {
      float *l = (float *)o->mBuffers[0].mData, *r = o->mNumberBuffers > 1 ? (float *)o->mBuffers[1].mData : l;
      mix.render(l, r, n);
      return noErr;
    }];
    [engine attachNode:src];
    [engine connect:src to:engine.mainMixerNode format:fm];
    if (getenv("MICHI_LOG")) // a check: how loud is it?
      [engine.mainMixerNode installTapOnBus:0 bufferSize:48000 format:nil block:^(AVAudioPCMBuffer *b, AVAudioTime *) {
        float top = 0, sum = 0;
        for (AVAudioFrameCount i = 0; i < b.frameLength; i++) { float v = b.floatChannelData[0][i]; top = std::max(top, std::abs(v)), sum += v * v; }
        fprintf(stderr, "sound level %.3f, peak %.3f\n", std::sqrt(sum / std::max(1u, b.frameLength)), top);
      }];
    NSError *e = nil;
    if (![engine startAndReturnError:&e]) fprintf(stderr, "sound: %s\n", e.localizedDescription.UTF8String);
    [NSNotificationCenter.defaultCenter addObserverForName:AVAudioEngineConfigurationChangeNotification object:engine queue:NSOperationQueue.mainQueue usingBlock:^(NSNotification *) { [engine startAndReturnError:nil]; }];
  }
}
void Sound::update(const Frame &f, float vol, bool eng, bool fx) {
  std::lock_guard<std::mutex> g(mix.m);
  mix.f = f, mix.volume = vol, mix.engineSound = eng, mix.effects = fx;
}
void Sound::impact(float v) {
  std::lock_guard<std::mutex> g(mix.m);
  float k = std::min(1.f, v / 8);
  mix.burst(mix.now, .35f + k * .3f, .3f + k * .7f, 500 + k * 900, 0);
  mix.tone(mix.now, 90, 45, .25f, .25f + k * .4f);
}
void Sound::kerb(float v) {
  std::lock_guard<std::mutex> g(mix.m);
  float k = std::min(1.f, .25f + v / 10);
  mix.tone(mix.now, 82, 44, .16f, .55f * k, 0, 4), mix.burst(mix.now, .09f, .45f * k, 260, 0);
  mix.burst(mix.now + .015, .05f, .12f * k, 1900, 1, 2); // something rattles
}
void Sound::logo() {
  std::lock_guard<std::mutex> g(mix.m);
  double t = mix.now + .15;
  mix.drum(mix.fresh, t, .5f), mix.drum(mix.fresh, t + .84, .34f);
  mix.pluck(mix.fresh, t + .02, 440, .20f, 2), mix.pluck(mix.fresh, t + .28, 587.33f, .20f, 2), mix.pluck(mix.fresh, t + .84, 880, .24f, 2.6f), mix.pluck(mix.fresh, t + .86, 440, .10f, 2.6f);
  for (auto [m, v] : {std::pair{1.f, .05f}, {2.41f, .025f}, {3.9f, .012f}}) mix.fresh.push_back({t + .84, 1760 * m, 1760 * m, 2.4f, v, 6, 0, 0, {}, 0}); // a small temple bell
}
void Sound::click(int kind) {
  std::lock_guard<std::mutex> g(mix.m);
  double t = mix.now;
  if (kind == 0) mix.tone(t, 880, 900, .04f, .05f, 1);
  if (kind == 1) mix.tone(t, 660, 660, .06f, .10f, 1), mix.tone(t + .05, 990, 990, .10f, .10f, 1);
  if (kind == 2) mix.tone(t, 784, 784, .12f, .12f, 1), mix.tone(t + .11, 988, 988, .12f, .12f, 1), mix.tone(t + .22, 1318, 1318, .28f, .12f, 1);
  if (kind == 4) mix.tone(t, 1175, 1175, .16f, .13f, 1), mix.tone(t + .14, 880, 880, .30f, .13f, 1); // ding-dong: listen
  if (kind == 5) mix.tone(t, 1960, 1960, .07f, .07f, 1), mix.tone(t + .12, 1960, 1960, .07f, .07f, 1);
  if (kind == 6) for (int i = 0; i < 3; i++) for (float m : {1.f, 2.76f}) mix.tone(t + i * .075, (1568 + 330 * i) * m, (1568 + 330 * i) * m, .34f, m > 2 ? .05f : .13f, 0, 5);
  if (kind == 7) mix.pluck(mix.fresh, t, 587.33f, .16f, .9f), mix.pluck(mix.fresh, t + .14, 880, .16f, 1.1f);
  if (kind == 3) mix.tone(t, 330, 300, .16f, .13f, 1), mix.tone(t + .15, 247, 220, .26f, .13f, 1);
}
static NSString *sub(NSString *s, const char *re, NSString *to) {
  return [[NSRegularExpression regularExpressionWithPattern:@(re) options:0 error:nil] stringByReplacingMatchesInString:s options:0 range:NSMakeRange(0, s.length) withTemplate:to];
}
/** The same tidying as the recordings were made with, so that every sentence finds its clip. */
static NSString *speakable(NSString *s, bool ja) {
  if (!ja) s = sub(s, "止まれ(?= sign)", @"stop"), s = sub(s, "止まれ", @"the stop sign");
  s = sub(s, "(\\d)\\s*[–-]\\s*(\\d)", ja ? @"$1から$2" : @"$1 to $2");
  s = sub(s, "(\\d)\\s*km/h", ja ? @"$1キロ" : @"$1 kilometres per hour");
  s = sub(s, "(\\d)\\s*m\\b", ja ? @"$1メートル" : @"$1 metres");
  s = sub(s, "[（(][^）)]*[）)]", @"");
  s = sub(s, "[▶◀★☆✓•]", @"");
  s = sub(s, "\\s*[—–]\\s*", ja ? @"、" : @", ");
  if (!ja) s = sub(s, "[\\u3000-\\u9fff]+", @"");
  s = sub(s, "\\s{2,}", @" ");
  s = sub(s, "\\s+([.,!?])", @"$1");
  return [s stringByTrimmingCharactersInSet:NSCharacterSet.whitespaceCharacterSet];
}
void Sound::say(const std::string &text, bool ja, bool urgent) {
  if (!voice || voiceVolume <= 0) return;
  @autoreleasepool {
    NSString *s = speakable(@(text.c_str()), ja);
    s = ja ? sub(s, "([。！？])\\s*", @"$1\n") : sub(s, "([.!?])\\s+", @"$1\n");
    if (urgent) [voice stop];
    if (voice.queue.count > 3) [voice.queue removeAllObjects];
    NSMutableArray *clips = [NSMutableArray new];
    bool all = true;
    for (NSString *l in [s componentsSeparatedByString:@"\n"]) {
      NSString *p = [l stringByTrimmingCharactersInSet:NSCharacterSet.whitespaceCharacterSet];
      if (!p.length) continue;
      uint32_t h = 2166136261u;
      for (const char *c = p.UTF8String; *c; c++) h = (h ^ (uint8_t)*c) * 16777619u;
      NSString *path = [voiceDir stringByAppendingFormat:@"/%s/%08x.mp3", ja ? "ja" : "en", h];
      if ([NSFileManager.defaultManager fileExistsAtPath:path]) [clips addObject:[NSURL fileURLWithPath:path]];
      else all = false;
    }
    if (all && clips.count) {
      BOOL idle = !voice.busy;
      [voice.queue addObjectsFromArray:clips];
      if (idle) [voice next];
    } else {
      if (getenv("MICHI_LOG")) fprintf(stderr, "no clip: %s\n", s.UTF8String);
      AVSpeechUtterance *u = [AVSpeechUtterance speechUtteranceWithString:s];
      u.voice = [AVSpeechSynthesisVoice voiceWithLanguage:ja ? @"ja-JP" : @"en-GB"];
      u.volume = voiceVolume;
      [voice.synth speakUtterance:u];
    }
  }
}
void Sound::person(const std::string &clip) {
  if (!voice) return;
  NSURL *u = [NSURL fileURLWithPath:[voiceDir stringByAppendingFormat:@"/people/%s.mp3", clip.c_str()]];
  voice.person = [[AVAudioPlayer alloc] initWithContentsOfURL:u error:nil];
  voice.person.volume = voiceVolume;
  [voice.person play];
}
void Sound::hush() { [voice stop]; }
