// The trailer hears the game without a loudspeaker.
#include "mixer.h"
#include <fstream>
extern double filmT;
static std::ofstream voiceLog;
void filmSound(const std::string &log) { voiceLog.close(), voiceLog.clear(), voiceLog.open(log); }
void filmRender(float *l, float *r, uint32_t n) { mix.render(l, r, n); }
void audioStart() { mix.rate = 48000; }
void voiceStop() { if (voiceLog.is_open()) voiceLog << filmT << " stop\n"; }
size_t voiceWaiting() { return 0; }
void voiceQueue(const std::vector<std::string> &f) { for (auto &x : f) if (voiceLog.is_open()) voiceLog << filmT << " " << x << "\n"; }
void voiceSpeak(const std::string &t, bool) { if (voiceLog.is_open()) voiceLog << filmT << " missing " << t << "\n"; }
void personPlay(const std::string &f) { if (voiceLog.is_open()) voiceLog << filmT << " " << f << "\n"; }

