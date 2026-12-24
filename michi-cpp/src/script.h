// Plays a written script without a window and takes pictures, for tests.
#pragma once
#include <cstdint>
#include <string>
struct Game;
int play(Game &game, const std::string &script, const std::string &assets, uint32_t w, uint32_t h, float scale);
