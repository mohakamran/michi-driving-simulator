// Wheels and pedals straight from USB. One implementation per system (hid_mac.mm).
#pragma once
#include "sim/wheel.h"
std::vector<sim::RawPad> rawPads(); // what is connected, and how it stands now
/** Logitech wheels: turning range, and the spring that pulls the wheel to the middle (0…1). */
void wheelSpring(const std::string &key, float strength);
