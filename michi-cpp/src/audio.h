// Sound: engines worked out live from their cylinders and exhaust, the road, signals, people, horn and the instructor's voice.
#pragma once
#include <string>
#include <vector>
struct Sound {
  struct Near { int id = -1; const char *engine = "small"; float rpm = 800, load = 0, run = 0, gain = 0, pan = 0; };
  struct Frame {
    bool active = false, engineOn = false, inCar = false;
    float rain = 0, wind = 0;
    std::string vehicle;
    float kmh = 0, throttle = 0, rpm = 800, brake = 0, grip = 0, traffic = 0, crowd = 0, steps = 0;
    int blink = -1; // -1 off, else lamp state
    float cuckoo = 0, piyo = 0;
    float walk = 0; // your own steps, metres per second
    bool menu = false;
    float music = 0;
    float bell = 0, train = 0, trainV = 0, siren = 0, peepo = 0; // the level crossing, the train itself, the patrol car, an ambulance
    int horn = 0; // 1 car, 2 motorcycle, 3 bell
    Near near[3];
  };
  void init(const std::string &assets);
  void update(const Frame &f, float volume, bool engine, bool effects);
  void impact(float v);
  void thunder(float k);
  void fatal(float v, bool train); // the crash that ends it: metal and glass, ringing ears, a heart that stops, an ambulance far away
  void kerb(float v); // wheels over a kerb
  void logo(); // the sound of MICHI: three plucked notes, a drum and a bell
  void click(int kind); // 0 move, 1 choose, 2 good, 3 bad, 4 instructor, 5 too fast, 6 money, 7 work on offer, 8 belt or strap, 9 key, 10 lever or stand
  /** Speak a sentence with the recorded voice when there is one, else with the system's own voice. */
  void say(const std::string &text, bool ja, bool urgent);
  void person(const std::string &clip);
  void hush();
  float voiceVolume = 1;
};
extern Sound sound;
const char *engineOfVehicle(const std::string &id);
const char *engineOfStyle(const std::string &style);
float soundRpm(const char *engine, float rpm, float throttle, float kmh);
