// Turning a sentence on the screen into what is spoken, exactly as the recordings were made. Tested against the recorder's rules.
#pragma once
#include <string>
#include <vector>
std::string speakable(const std::string &text, bool ja);
std::vector<std::string> sentences(const std::string &spoken, bool ja);
unsigned clipOf(const std::string &sentence); // the name of its recording
