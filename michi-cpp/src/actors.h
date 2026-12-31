// Everything that moves: your vehicle with its cockpit, the other vehicles with their drivers, and people on foot.
#pragma once
#include "gfx.h"
#include "sim/drive.h"

/** The people pack, shared by pedestrians, drivers, riders, the instructor and your own arms. */
struct Cast {
  struct Clip { const float *bones = nullptr, *marks = nullptr; int n = 1; float dur = 1, stride = 1; };
  struct Person { std::string id; float height = 1.7f; std::vector<const PackMesh *> meshes; std::unordered_map<std::string, Clip> clips; };
  Pack *pack = nullptr;
  std::unordered_map<std::string, Person> people;
  std::unordered_map<std::string, std::vector<const PackMesh *>> props; // bag, cap, cane, phone, umbrella, helmet_*
  void load();
  std::vector<const PackMesh *> &prop(const std::string &n) { return props[n]; }
};
extern Cast cast;

/** One person being drawn. */
struct Body {
  Entity root;
  std::vector<Entity> skin;
  std::vector<MaterialInstance *> own;
  bool shown = true;
  void make(const std::string &person, float3 tint, Entity parent = {});
  void rows(const float *a, const float *b, float t); // 23 bones as 3×4 rows, mixed
  void show(bool on);
  void destroy();
};
/** A baked rider or driver: rows of bones for each steering, crank or glance position, and a helmet. */
struct Seated {
  Body body;
  const float *bones = nullptr, *hel = nullptr;
  int frames = 1;
  std::vector<Entity> helmet;
  std::vector<MaterialInstance *> own;
  float last = -1e9f;
  void make(Pack &p, const Json &j, Entity parent, bool withHelmet = true);
  void set(float frame, bool wrap = false);
  void show(bool on);
  void wear(bool on); // the helmet
  bool worn = true;
  void destroy();
};
/** A few loose parts (bag, umbrella…) under one node. */
struct Prop {
  Entity root;
  std::vector<Entity> parts;
  MaterialInstance *mi = nullptr;
  void make(const std::string &name, const float3 *color, Entity parent = {});
  void set(const mat4f &m, bool on);
  void destroy();
  bool shown = true;
};

struct DashState {
  double kmh = 0, rpm = 0, limit = -1, throttle = 0;
  std::string gear = "P";
  int indicator = 0, lights = 0;
  bool blink = false, hand = false, belt = false, engine = true, flip = false;
  std::string line1, line2, clock;
  bool on = true; // the key is turned
  std::function<void(struct Paint &p, int w, int h)> map; // draws the little map
};

struct MyVehicle {
  std::string id;
  Pack *pack = nullptr;
  bool bike = false, flip = false; // flip = left-hand drive
  Entity root, body;
  float3 eye{0};
  std::vector<float3> mirrorAt;
  float gripDip = 0; // how far below the eye the hands lie (two-wheelers)
  float roof = 1.5f, zc = 0, length = 4, width = 1.7f;
  void load(const std::string &id, float3 paint, bool lhd, bool lesson);
  void unload();
  void setPaint(float3 c);
  struct Frame { float3 at; float yaw, slope = 0, pitch, roll, spinF, spinR, steer, wheel, crank, speed; bool helmet = true, inside, onFoot, brake, reverse, blink; int indicator, lights; double t; bool own, passenger = false; };
  void update(const Frame &f);
  void dash(const DashState &s);
  mat4f bodyMatrix() const { return bodyM; }
  std::vector<Mirror *> mirrors; // rear, left, right as the driver sees them
  void aimMirrors(bool on, bool due, int tick, float yawTrim, float pitchTrim);

private:
  struct Part { Entity e; int group; bool cast; };
  std::vector<Part> parts;
  std::vector<Entity> nodes;
  std::vector<mat4f> local, rest;
  std::vector<int> wheelF, wheelR, pivots;
  int steering = -1, crank = -1, interior = -1;
  struct Bar { Entity e; mat4f m; };
  std::vector<Bar> bars; // skinned handlebar parts
  float3 axisP{0}, axisD{0, 1, 0};
  Seated own, driver, teacher, teacherOut;
  bool hasTeacher = false;
  mat4f bodyM;
  int inside = -1, lights = -1;
  std::vector<int> byTag(const char *t) const;
  Texture *cluster = nullptr, *screen = nullptr, *gauge = nullptr;
  std::vector<uint8_t> pxC, pxS, pxG;
  int cw = 0, ch = 0, sw = 0, sh = 0;
  Entity lampE[2];
  Entity glow;
};

struct Others {
  void load();
  void begin(const sim::Drive &d); // new drive: new vehicles and people
  void clear();
  void update(const sim::Drive &d, float alpha, float dt, float3 eye, bool rain, float night);

private:
  Pack *ai = nullptr;
  struct Car {
    int type = 0;
    Entity root;
    std::vector<Entity> parts;
    std::vector<int> role; // 0 plain, 1 tail, 2 blinkL, 3 blinkR, 4 head, 5 the red lamps of an ambulance
    std::vector<int> tailM;
    MaterialInstance *paint = nullptr;
    Seated rider, teacher;
    bool shown = true;
    int state = -1;
    Entity turning[3]; // the front wheels, left and right, and the rear ones
    float3 axle[3];
    float radius = 0;
  };
  std::vector<Car> cars;
  struct Walker {
    Cast::Person *who;
    Body body;
    float scale, yaw = 0, phase = 0, move = 0, run = 0;
    bool placed = false, cane = false;
    Prop bag, cap, stick, phone, umbrella;
    bool child = false;
  };
  std::vector<Walker> walkers;
  std::vector<MaterialInstance *> tail[3], blink[2], head[2], bar[2]; // per pack material: off/on states
  float clock = 0;
};
/** You, on foot. */
struct Me {
  Body body;
  Cast::Person *who = nullptr;
  float phase = 0, move = 0;
  bool made = false;
  void update(bool on, float3 at, float yaw, float v, float dt, bool firstPerson);
};
