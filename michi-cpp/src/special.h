// The trains on the railway and the patrol car: models that come out only now and then.
#pragma once
#include "actors.h"
/** A model from its own file, put together node by node. */
struct Model {
  Entity root;
  std::vector<Entity> parts, nodes;
  std::vector<mat4f> local;
  std::vector<MaterialInstance *> own; // copies of the lamps, one set for each model
  std::unordered_map<std::string, std::vector<MaterialInstance *>> lamps; // by tag
  bool shown = true;
  /** `kind`: only the tree below this node ("" = everything). */
  void make(Pack &p, const std::string &kind);
  void lit(const char *tag, float3 colour, float k);
  void show(bool on);
  void destroy();
};
struct Special {
  void begin(const sim::Drive &d);
  void update(const sim::Drive &d, float alpha, float3 eye, float night);

private:
  void build(const sim::Train &t, std::vector<Model> &v); // its next carriage
  std::vector<int> madeOf; // Train::made of the models
  Pack *trains = nullptr, *police = nullptr;
  std::vector<std::vector<Model>> cars; // the carriages of each train, the first one in front
  Model patrol;
  Seated officer;
  std::vector<int> wheels, pivots;
  bool made = false;
};
