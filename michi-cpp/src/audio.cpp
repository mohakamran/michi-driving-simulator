// Everything about sound that is the same on every system.
#include "mixer.h"
#include "speech.h"
#include <filesystem>

Sound sound;
Mixer mix;
static std::string voiceDir;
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

void Sound::init(const std::string &assets) { voiceDir = assets + "/voice", audioStart(); }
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
void Sound::thunder(float k) {
  if (k <= 0) return;
  std::lock_guard<std::mutex> g(mix.m);
  const double t = mix.now;
  mix.burst(t, .5f, .5f * k, 700, 0), mix.tone(t, 60, 30, 1.6f, .5f * k, 0, 2);
  for (int i = 0; i < 7; i++) mix.burst(t + .15 + i * .38 + .1 * (rand() % 3), .9f, .75f * k * std::exp(-.33f * (float)i), 150 + 30 * (float)(rand() % 4), 0);
}
void Sound::fatal(float v, bool train) {
  std::lock_guard<std::mutex> g(mix.m);
  const double t = mix.now;
  const float k = std::min(1.f, .55f + v / 40);
  mix.tone(t, train ? 62 : 84, 28, .9f, .9f * k, 0, 4), mix.burst(t, .7f, 1.1f * k, 420, 0), mix.burst(t + .03, .45f, .7f * k, 1500, 1, 2); // the blow and the metal
  for (int i = 0; i < 16; i++) { // glass
    const float f = 2600 + 420 * (float)((i * 7) % 11);
    mix.tone(t + .06 + .045 * i + .02 * (i % 3), f, f * .97f, .16f, .07f * k, 0, 6);
  }
  if (train) for (int i = 0; i < 9; i++) mix.burst(t + .25 + i * .13, .16f, .5f * k, 300 + 60 * (float)(i % 3), 0); // dragged along the rails
  mix.tone(t + .15, 3400, 3380, 3.6f, .075f, 0, 3); // ears
  for (double at : {1.9, 2.85, 4.0, 5.5}) mix.tone(t + at, 58, 40, .2f, .55f, 0, 5), mix.tone(t + at + .24, 50, 36, .2f, .38f, 0, 5); // slower and slower
  for (int i = 0; i < 6; i++) mix.tone(t + 5.9 + i * .65, i % 2 ? 770 : 960, i % 2 ? 770 : 960, .64f, .012f + .004f * (float)i, 1); // ピーポー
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
  if (kind == 8) mix.burst(t, .05f, .35f, 1800, 1, 2), mix.burst(t + .32, .04f, .7f, 2600, 1, 2), mix.tone(t + .32, 1500, 900, .04f, .2f, 1); // a strap or belt, and the buckle: click
  if (kind == 9) mix.burst(t, .12f, .22f, 3600, 1, 2), mix.burst(t + .3, .03f, .6f, 2200, 1, 2), mix.tone(t + .42, 1320, 1320, .1f, .07f, 1), mix.tone(t + .56, 1320, 1320, .1f, .07f, 1); // key in, turned, the dashboard answers
  if (kind == 10) mix.burst(t, .05f, .7f, 900, 1, 1), mix.tone(t, 150, 90, .09f, .35f, 0, 5); // a lever or a stand: clunk
  if (kind == 3) mix.tone(t, 330, 300, .16f, .13f, 1), mix.tone(t + .15, 247, 220, .26f, .13f, 1);
}
void Sound::say(const std::string &text, bool ja, bool urgent) {
  if (voiceDir.empty() || voiceVolume <= 0) return;
  std::string tidy = speakable(text, ja);
  if (urgent) voiceStop();
  std::vector<std::string> clips;
  bool all = true;
  for (auto &p : sentences(tidy, ja)) {
    char name[24];
    snprintf(name, sizeof name, "/%s/%08x.mp3", ja ? "ja" : "en", clipOf(p));
    if (std::filesystem::exists(voiceDir + name)) clips.push_back(voiceDir + name);
    else all = false;
  }
  if (all && !clips.empty()) return voiceQueue(clips);
  if (getenv("MICHI_LOG")) fprintf(stderr, "no clip: %s\n", tidy.c_str());
  voiceSpeak(tidy, ja);
}
void Sound::person(const std::string &clip) { if (!voiceDir.empty()) personPlay(voiceDir + "/people/" + clip + ".mp3"); }
void Sound::hush() { if (!voiceDir.empty()) voiceStop(); }
