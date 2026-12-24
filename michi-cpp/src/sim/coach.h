// The instructor's teaching: what to say when a rule is broken, and a word of warning before it is.
#pragma once
#include "lessons.h"
namespace sim {
struct Drive;
/** What was wrong and how to do it right. `what` names the fault (free driving), `how` teaches. */
struct Teaching { Say what, how; };
Teaching teaching(const std::string &event, double limit);
struct Coach {
  bool early = true; // warn before the mistake
  /** Looks ahead; returns a warning to speak, or nothing. */
  bool look(const Drive &d, Say &out);
  bool may(const std::string &key, double now, double gap); // not the same thing again and again
private:
  std::unordered_map<std::string, double> said;
  double lastAny = -99, signalOdo = 0;
};
/** Every sentence above, for recording the voice. */
std::vector<Say> coachLines();
} // namespace sim
