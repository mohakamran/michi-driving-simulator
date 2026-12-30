// The map as you see it: loads the exported world, runs the lamps, grows grass round the viewer.
#pragma once
#include "gfx.h"
#include <functional>

struct World {
  Pack *pack = nullptr;
  struct Lamp {
    MatDesc *m;
    std::string key; // ix|A|green, ped|3|walk, flash|A|yellow…
    int state = -1;
    float3 on;
  };
  std::vector<Lamp> lamps;
  std::vector<float3> lampHeads;
  std::vector<Entity> street; // real lights moved to the nearest lamp heads
  void load(const std::string &file); // "world.pk", "world_town.pk"…
  void unload();
  void setEnv(const Env &e);
  /** `lit(key)`: is this signal lamp burning now? */
  void update(double simTime, float3 eye, const std::function<bool(const std::string &)> &lit);
  /** Lawn at this place? (set by the map) */
  std::function<bool(float, float)> lawn;
  /** Height of the land there (set by the map) */
  std::function<float(float, float)> land;

private:
  struct Tile {
    int ix = 1 << 30, iz = 0;
    Entity e;
  };
  std::vector<Entity> made; // everything standing in this world
  std::vector<MaterialInstance *> tints;
  std::vector<Tile> tiles;
  std::vector<Geo> tufts;
  MaterialInstance *grassMi = nullptr;
  void growGrass(float3 eye);
  mat4f slant(float x, float z, float yaw) const;
  struct Thing { Entity e; float3 at; float r; bool cast, shown, shade; float fine = 1; }; // fine: more for small things with many triangles, such as parked cars
  std::vector<Thing> things;
  size_t next = 0;
  int thinned = -1; // for which picture quality
  
  void thin(float3 eye);
};
