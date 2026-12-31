// The game: menu, driving, lessons, cameras and HUD. Knows nothing about windows, so tests can play it too.
#pragma once
#include "actors.h"
#include "links.h"
#include "audio.h"
#include "ui.h"
#include "world.h"
#include "extras.h"
#include "special.h"
#include "sim/research.h"
#include "sim/exam.h"
#include "sim/wheel.h"

/** The maps: the driving school and three places with public roads. */
struct MapInfo {
  const char *id, *file, *icon;
  sim::Say name, sub, about, hello;
};
extern const MapInfo MAPS[5];
struct Spray { sim::Say name; uint32_t hex; int price; };
constexpr int SPRAYS = 6;
extern const Spray SPRAY[SPRAYS];
struct Settings {
  int place = 0; // which map free driving uses
  int vehicle = 0, colour = 0, lhd = 0, manual = 0;
  int change = 0; // what goes on by itself while you play: 1 the weather, 2 the hours, 3 both
  int time = 1, weather = 0, traffic = 2, people = 2;
  float intensity = .5f, darkness = .5f, volume = .8f, voice = 1, mirrorYaw = 0, mirrorPitch = 0, wide = .5f, music = .6f;
  static constexpr int START_MONEY = 2000000; // yen
  int prepare = 1, clutch = 0, vibrate = 1, telemetry = 0, headTrack = 0; // headTrack: 2 the other way round
  float seat = 0; // the eye higher or lower, metres
  int quality = 1, ja = 0, engine = 1, effects = 1, map = 1, camera = 1, fps = 0, wheel = 1, fullscreen = 1, tellFree = 2, tellLesson = 3, backAuto = 0, keys = 1, money = 0, jobs = 0, fuelUse = 1, fuel[20] = {70, 70, 70, 70, 70, 70, 70, 70, 70, 70, 70, 70, 70, 70, 70, 70, 70, 70, 70, 70}, sprays = 0, research = 0, rate = 2, same = 0;
  std::vector<std::string> done; // lessons passed, "id:score"
  std::vector<int> asked;        // theory questions of the last exams: others come first next time
  void load(), save() const;
};
enum class Key { Up, Down, Left, Right, Hand, LookL, LookR, LookB, Horn, Shift, IndL, IndR, Lights, High, Camera, Reset, Reverse, GearUp, GearDown, Leave, Ignition, Map, Time, Weather, Pause, Enter, Mute, Help, Back, Prev, Next, Shot, BackCam, Job, Count };

std::string dataDir(); // where research data is saved
struct Game {
  Settings set;
  bool quit = false, bare = false; // bare: pictures without the display
  bool watch = false; // for pictures: look from here to there
  double3 watchFrom, watchAt;
  std::string shot; // save the next frame here
  std::function<void(bool)> onFullscreen;
  double simSpeed = 1;

  void init(const std::string &assets);
  void loadStep(); // called once per frame while loading
  bool loading() const { return stage < 6; }
  void frame(float dt, float w, float h, float scale);
  void key(Key k, bool down);
  void look(float dx, float dy); // mouse drag
  bool fromPad = false; // the key comes from a controller
  void padInput(bool present, float steer, float gas, float brake) { padOn = present, padSteer = steer, padGas = gas, padBrake = brake; }
  /** Racing wheels and pedals, as they stand now (see hid.h). */
  void hardware(const std::vector<sim::RawPad> &pads, float dt);
  sim::WheelSettings wheel;
  float wheelForce() const;
  float rumbleLow = 0, rumbleHigh = 0; // for the motors of a controller, 0 to 1
  bool playing() const { return screen == Screen::Drive; }
  void startDrive(int lesson); // −1 free
  sim::Drive *drive() { return d.get(); }
  void setCamera(int c) { set.camera = c, snap = true; }
  void openUpdate(); // "Check for updates"
  void openPage(int p, int tab = 0);
  /** Letters for the name on the page that saves research data; "\b" takes one away. */
  bool typing() const { return screen == Screen::Data || screen == Screen::Verdict; }
  void type(const std::string &letters);
  std::string composing; // Japanese letters that are not finished yet
  void askQuit(); // the window is being closed: first ask for the data, if there is any
  float fps = 60;

  void newTrains() { special.begin(*d); } // for the script
  void setFuel(double part) { d->fuel = d->tank * part; }
private:
  enum class Screen { Main, Lessons, Garage, Setup, Options, Controls, Credits, Drive, Paused, Quiz, Results, Maps, Wheel, Data, Atlas, Shop, Exam, Theory, Verdict, Update } screen = Screen::Main;
  std::vector<Screen> trail{Screen::Main}; // the menu pages visited, for Back and Forward
  size_t trailAt = 0;
  bool forwardClick = false;
  void turnTo(Screen s);
  void goBack();
  void goForward();
  bool canForward() const { return trailAt + 1 < trail.size(); }
  int placeNow = 0; // the map that is loaded
  int goingTo = -1, goingTick = 0;
  std::function<void()> arrived;
  double compileAt = 0;
  int stage = 0;
  sim::Map map;
  std::vector<sim::Lesson> lessons;
  World world;
  MyVehicle mine;
  Others others;
  Extras extras;
  Special special;
  // Getting ready: prepare.cpp
  void drawPrepare();
  void prepareSounds();
  void hardwareOut(float dt);
  int preparedWas = 0;
  double wornAt = -99; // when the helmet went on
  float buzz = 0;
  bool typed = false; // the last thing used was the keyboard
  Links links;
  bool named = false; // the name has sounded
  struct Pay { int yen; sim::Say why; double at; } paid{0, {}, -99};
  int spray = 0;
  // research data
  std::unique_ptr<sim::Research> rec;
  std::function<void()> after; // what comes once the data is saved or thrown away
  std::string who, savedCsv, savedPdf;
  bool whoNew = false, fromPause = false, saveFailed = false;
  void leave(std::function<void()> then);
  void record();
  void menuData();
  bool still() const { return screen == Screen::Paused || screen == Screen::Quiz || screen == Screen::Results || screen == Screen::Data || screen == Screen::Atlas || screen == Screen::Shop || screen == Screen::Theory || screen == Screen::Verdict; } // the drive stands still behind a page
  struct Block { float3 lo, hi; };
  std::vector<Block> blocks; // buildings, for the cameras outside
  float room = 1;            // how far the camera may go back before it is inside a building
  float3 clear(float3 from, float3 to, float dt);
  static int rankOf(int jobs);
  Me me;
  std::unique_ptr<sim::Drive> d;
  std::string shownVehicle;
  int shownColour = -1, shownLhd = -1;
  bool shownLesson = false;
  int lesson = -1, pick = 0;
  double acc = 0, clock = 0, dashAt = -1, uiClock = 0;
  float crankA = 0;
  int tick = 0, mirrorTick = 0;
  bool keys[(int)Key::Count] = {};
  bool wantOk = false, wantBack = false;
  // camera
  bool snap = true;
  float lean = 0, seenRoll = 0; // how far a two-wheeler leans, and how much of it the view shows
  float smoothYaw = 0, smoothY = 0, lookYaw = 0, lookPitch = 0, mouseYaw = 0, mousePitch = 0, fov = 60, camTime = 0, scroll = 0;
  float3 head{0}, eye{0, 2, 0};
  int footCam = 1;
  // controller
  bool padOn = false, padUsed = false;
  float padSteer = 0, padGas = 0, padBrake = 0;
  sim::WheelReader wheelIn;
  sim::WheelOut wheelNow;
  sim::WheelLearner learn;
  sim::ClutchLearner clutchLearn;
  std::vector<sim::RawPad> rigs, rigsWas;
  bool wheelUsed = false, learning = false, backCam = false;
  int assign = -1, optionsTab = 0, keysTab = 0;
  double gearAt = 0;
  std::string greeted;
  const sim::RawPad *rig() const { return wheelIn.pad(wheel, rigs); }
  void saveWheel() const;
  // messages
  struct Toast { sim::Say text; int tone; double at; };
  std::vector<Toast> toasts;
  struct Line { sim::Say text; int kind; double at; } spoken{{}, 0, -99};
  sim::Say task; // the instruction you are following
  double beepAt = 0;
  struct Slip { sim::Penalty p; double at; };
  std::vector<Slip> slips;
  size_t eventAt = 0;
  // quiz and results
  std::vector<sim::Question> quiz;
  int quizAt = 0, quizWrong = 0, quizPick = -1;
  double endAt = -1;
  bool saved = false, help = false;
  Entity beacon;
  MaterialInstance *beaconMi = nullptr;
  std::string env;
  sim::Rng rng{1};

  void loadPlace(int p);
  void travel(int p, std::function<void()> then); // to another map, behind a loading screen
  static int placeOf(const std::string &id);
  void menuMaps();
  void applyEnv(int time, int weather, bool soft = false);
  void skyRows(float x, float &y, float w, float s); // hour and weather, in the menus
  double veilAt = -9; // the light dips for a moment when the sky changes
  std::vector<double> thunderAt;
  void showVehicle(bool inLesson);
  void makeDrive(int lesson, bool background);
  void camera(float dt, float aspect, float alpha);
  void sounds();
  void updateWorld(float dt, float alpha);
  void actions(Key k);
  static constexpr double AGAIN = 10, BLACK = 1.5; // seconds from a fatal accident to the new start, and until everything is black
  void drawDeath();
  void toast(const sim::Say &s, int tone);
  /** The instructor and the warnings about broken rules: 1 heard, 2 read, 3 both, 0 neither. Free driving and lessons are set apart. */
  int tells() const { return lesson >= 0 ? set.tellLesson : set.tellFree; }
  void drawHud();
  void drawMap(float cx, float cy, float r);
  void menuShop(); // petrol pump, convenience store, vending machine or phone booth
  const sim::Service *shop = nullptr;
  // the licence exam (exam_ui.cpp)
  sim::Paper paper;
  int paperAt = 0, examPlace = 0, examSky = 0;
  std::string examNumber, examDate, examFile;
  int examOf(int place) const;
  sim::Say licenceOf(int vehicle) const;
  bool examining() const { return lesson >= 0 && lessons[(size_t)lesson].exam; }
  void menuExam(), menuTheory(), menuVerdict(), beginTheory(), drawWay();
  void keepFuel(); // the tank stays as it is until the next drive
  void menuAtlas(); // the whole map, with you on it
  float atlasZoom = 1;
  sim::Vec2 atlasPan;
  void tellRow(float x, float y, float w, const char *name, bool lessons);
  void menuMain(), menuLessons(), menuGarage(), menuSetup(), menuOptions(), menuControls(), menuCredits(), menuPause(), menuQuiz(), menuResults(), menuWheel(), drawLoading();
  void drawBack();
  void menuUpdate();

  void backdrop(float w, const std::string &title, const std::string &sub);
  void go(Screen s);
  std::vector<std::pair<std::string, uint32_t>> paints(int v) const;
  const Json &veh(int i) const { return map.j["vehicles"][(size_t)i]; }
  std::string vname(int i) const { return veh(i)[ui::ja ? "nameJa" : "name"].str(); }
  int best(const std::string &id) const;
  void takeMoney(int yen);
  ui::Ic kindIcon(int vehicle) const;
  bool inside() const;
  int cam() const;
};
