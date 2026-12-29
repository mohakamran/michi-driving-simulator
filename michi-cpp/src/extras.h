// Cones, barriers and bend markers: built in code, placed anew on every drive.
#pragma once
#include "gfx.h"
#include "sim/drive.h"
struct Extras {
  void begin(const sim::Drive &d);
  void update(const sim::Drive &d, const sim::Map &map, float3 eye, double t);

private:
  Geo geo[6]; // cone, striped barrier, bend marker, warning lamp, level-crossing barrier (1 m of it), its red lamp
  MaterialInstance *mi = nullptr, *lamp = nullptr;
  std::vector<Entity> cones, boards, lamps, arms, reds;
  MaterialInstance *red[2] = {};
};
