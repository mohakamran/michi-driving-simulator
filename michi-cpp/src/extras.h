// Cones, barriers and bend markers: built in code, placed anew on every drive.
#pragma once
#include "gfx.h"
#include "sim/drive.h"
struct Extras {
  void begin(const sim::Drive &d);
  void update(const sim::Drive &d, const sim::Map &map, float3 eye, double t);

private:
  Geo geo[4]; // cone, striped barrier, bend marker, warning lamp
  MaterialInstance *mi = nullptr, *lamp = nullptr;
  std::vector<Entity> cones, boards, lamps;
};
