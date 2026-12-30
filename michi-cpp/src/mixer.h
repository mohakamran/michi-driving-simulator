// The sounds themselves, worked out sample by sample; the same on every system.
#pragma once
#include "audio.h"
#include <algorithm>
#include <array>
#include <atomic>
#include <cmath>
#include <cstring>
#include <mutex>
#include <random>
#include <unordered_map>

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
  Smooth gMaster, gOwn, gRoad, gScrub, gScreech, gTraffic, gRain, gWind, gMurmur, gHorn, gMotor, gStart, gSqueal, gn[3], pn[3];
  Filter fRoad, fScrub, fScreech, fTraffic, fRain, fWind, fMurmur, fHorn, fOwn, fExtL, fExtR;
  float phMotor = 0, phStart = 0, phA = 0, phB = 0, phSq = 0;
  double startAt = -9, nextCuckoo = 0, nextPiyo = 0, nextStep = 0, nextBell = 0;
  bool lastOn = false, petrol = true;
  int lastBlink = -1;
  double nextGong = 0, nextJoint = 0;
  Smooth gTrain, gSiren, gPeepo;
  Filter fTrain, fSiren;
  float phSi = 0, phPp = 0;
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
      if (live.bell > .004f && nextGong < now + .1) { // カンカン
        double t = std::max(now, nextGong);
        for (auto &b : {std::array<float, 3>{712, .20f, .42f}, {748, .16f, .40f}, {1430, .05f, .22f}, {2160, .03f, .12f}}) tones.push_back({t, b[0], b[0], b[2], b[1] * live.bell, 4, b[0] < 800 ? 1 : 0, 0, {}, 0});
        nextGong = t + .46;
      }
      if (live.train > .01f && live.trainV > 1 && nextJoint < now + .05) { // wheels over the rail joints, two and two
        for (double at : {now, now + 2.0 / live.trainV}) {
          Tone t{at, 0, 0, .09f, .5f * live.train, 7, 2, 0, {}, 0};
          t.fl.set(260, 1.6f, rate), tones.push_back(t);
        }
        nextJoint = now + 10 / live.trainV;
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
    fRoad.set(500, .7f, rate), fScrub.set(850, 1.2f, rate), fScreech.set(1500, 7, rate), fTraffic.set(380, 1, rate), fRain.set(1800, .5f, rate), fWind.set(330, 2.2f, rate);
    fMurmur.set(550 + std::sin((float)now * 2.3f) * 120 + std::sin((float)now * 5.1f) * 80, 3, rate);
    fTrain.set(220, .8f, rate), fSiren.set(1100, .7f, rate);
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
      fRain.run(z), s += fRain.h * gRain.to(fx * q.rain * (q.inCar ? .10f : .06f), slow);
      if (gWind.v > 1e-4f || q.wind > 0) { // gusts
        fWind.run(z), s += fWind.bp * gWind.to(fx * q.wind * (q.inCar ? .16f : .3f) * (.55f + .45f * std::sin((float)std::fmod(now * .9, 6.2832)) * std::sin((float)std::fmod(now * .37, 6.2832))), slow);
      }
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
      fTrain.run(z), s += (fTrain.lo * 1.1f + fTrain.bp * .35f) * gTrain.to(fx * q.train, slow) * .8f;
      { // the patrol car's wail: up for four seconds, and down again
        float w = (float)std::fmod(t, 8), u = w < 4 ? 1 - std::exp(-w * 1.1f) : std::exp(-(w - 4) * .75f);
        phSi += (430 + 440 * u) / rate;
        if (phSi > 1) phSi -= 1;
        fSiren.run(std::tanh(std::sin(phSi * TAU) * 2.4f)), s += fSiren.lo * gSiren.to(fx * q.siren * .38f, slow);
      }
      { // 救急車 ピーポー: 960 Hz and 770 Hz, 0.65 s each
        phPp += (std::fmod(t, 1.3) < .65 ? 960 : 770) / rate;
        if (phPp > 1) phPp -= 1;
        s += (std::sin(phPp * TAU) + .22f * std::sin(phPp * TAU * 2)) * gPeepo.to(fx * q.peepo * .16f, slow);
      }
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
extern Mixer mix;

// The system's side: audio_mac.mm, audio_win.cpp
void audioStart(); // calls mix.render from now on
void voiceStop();
void voiceQueue(const std::vector<std::string> &files); // one after the other
void voiceSpeak(const std::string &text, bool ja);      // no recording: the system's own voice
size_t voiceWaiting();
void personPlay(const std::string &file);
