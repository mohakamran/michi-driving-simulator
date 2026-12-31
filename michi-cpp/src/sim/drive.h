// One drive: steps physics, traffic, people and signals 120 times a second and checks every rule.
#pragma once
#include "coach.h"
#include "exam.h"
#include "lessons.h"
#include "people.h"
#include "police.h"
#include "traffic.h"
namespace sim {
/** Weather: 0 clear, 1 rain, 2 fog, 3 snow, 4 cloudy, 5 storm. */
inline bool rainy(int w) { return w == 1 || w == 5; }
inline bool fair(int w) { return w == 0 || w == 4; }
struct Setup {
  std::string vehicle = "compact-rhd";
  bool manual = false;
  bool clutch = false;  // with a manual gearbox: you work the clutch yourself, and the engine can stall
  bool prepare = false; // belt or helmet, key and engine before you can drive
  int traffic = 2, people = 2; // 0 none … 3 many
  int time = 1, weather = 0;
  double intensity = 0.5, darkness = 0.5;
  const Lesson *lesson = nullptr;
  uint32_t seed = 1;
  int change = 0; // while you play: 1 the weather changes, 2 the hours pass, 3 both
  double limitAt = 0;
  int coach = 2; // the instructor's advice: 0 off, 1 in lessons, 2 always
};
struct Penalty {
  std::string code;
  Say name, detail, advice;
  int fine = 0; // yen, −1 = criminal case
  int cost = 0; // yen that you lose for it in the game
  double t = 0;
};
struct Note { // short message for the driver
  Say text;
  int tone = 0; bool rule = false; // 0 plain, 1 good, 2 warning, 3 violation
};
struct Walker {
  Vec2 pos;
  double yaw = 0, v = 0, phase = 0, y = 0;
  int bridge = -1; // the footbridge you are on
};
/** Things that stand in the way on purpose: cones fly off, barriers do not. */
struct Cone {
  Vec2 pos, vel;
  double yaw = 0, fall = 0, spin = 0, up = 0, upV = 0;
  bool hit = false;
  double y = 0; // height of the ground
};
struct Barrier { Vec2 pos; double yaw = 0; int kind = 0; double y = 0; }; // 0 striped board, 1 bend marker
/** Paid work in free driving: fetch something or somebody and bring it, gently. */
struct Job {
  enum Stage { None, Offer, Fetch, Deliver } stage = None;
  int kind = 0; // 0 parcel, 1 passenger, 2 lunch, 3 glass, 4 medicine
  Vec2 from, to;
  double metres = 0, wait = 0, offered = 0;
  int pay = 0;
  double tip = 1; // falls with every rough or forbidden thing you do
  int slips = 0;
  Vec2 target() const { return stage == Deliver ? to : from; }
};
const Say &jobText(const Job &j);
struct Drive {
  static constexpr double DT = 1.0 / 120;
  Map *map = nullptr;
  Setup set;
  Params par;
  const Json *info = nullptr;
  Vehicle car;
  Pose prev;
  double prevHeight = 0;
  Traffic traffic;
  Pedestrians people;
  Police police;
  Railway railway;
  /** 死亡事故: a train always kills. Vehicles only do at a speed nobody survives: any other crash damages the vehicle. */
  enum class Death { None, Train, Struck, Crash } death = Death::None; // Struck: by a vehicle, on foot
  bool dead() const { return death != Death::None; }
  /** Speed of an impact (m/s) that kills the driver: 70 km/h in a car, with belt and airbag; 45 km/h on two wheels. */
  double deadly() const { return par.kind == Kind::Car ? 19.4 : 12.5; }
  static constexpr double DEADLY_ON_FOOT = 8.3; // 30 km/h
  Course course;
  Guide way; // drives between places: which way to go
  bool guided() const { return set.lesson && set.lesson->tour && course.status == 0; }
  Coach coach;
  Routine routine;
  bool hasRoutine = false;
  double time = 0;
  long steps = 0;
  // driver
  Keys keys;
  bool analogOn = false;
  Input analog;
  Shaper shaper;
  Input last;
  double headYaw = 0; // where the driver looks: + left
  int indicator = 0, lights = 0; // 0 off, 1 low, 2 high
  bool horn = false;
  std::vector<Cone> cones;
  std::vector<Barrier> barriers;
  Job job;
  bool jobs = false; // work is offered (free driving, not in the menu)
  int earned = 0, jobsDone = 0;
  // 燃料: the tank empties as you drive (free driving only) and is filled on foot at a petrol pump
  bool useFuel = false; // set before init(); lessons and bicycles never need any
  double fuel = 1, tank = 40; // litres; before init(): how full it is, 0 to 1
  static constexpr double METRES_PER_LITRE = 500; // of a 40-litre tank: a full one lasts 20 km, whatever its size
  static constexpr double LOW = 0.15, VERY_LOW = 0.05; // of the tank
  double toFill = 0, filled = 0; // litres still to come, and put in so far
  bool needsFuel() const { return useFuel && !set.lesson && par.kind != Kind::Bicycle; }
  bool lowFuel() const { return needsFuel() && fuel < tank * LOW; }
  bool dry = false; // stopped with an empty tank: the drive is over
  const Service *service() const; // what you can use where you stand
  /** Why this pump cannot fill your vehicle now, or nothing. */
  bool canFill(const Service &pump, Say &why) const;
  void fill(double litres) { toFill = std::min(litres, tank - fuel), filled = 0; }
  double fresh = 0; // seconds: a drink or a bite keeps you awake, and careful driving pays more
  void eat(double minutes) { fresh = std::min(900.0, fresh + minutes * 60); }
  void callJob() { if (job.stage == Job::None) job.offered = 0; } // over the phone
  std::function<void(int yen, const Say &why, bool work)> onPay; // work: for a job
  std::function<void()> onOffer; // a job has come in
  bool jobKey(); // take the job on offer, or give up the one you have
  bool greet(); // on foot: say hello to somebody close by
  bool onFootNear() const; // is somebody close enough to talk to?
  double kerbHit = 0; // how hard the last kerb was, for the sound
  bool walking = false;
  Walker walker;
  int walkSignal = -1;    // the crossing you stand at: −1 no signal, 0 red, 1 flashing, 2 green
  double kerbAway = 99;   // metres to it
  bool onCrossing = false;
  const Link *kerbLink = nullptr; // that crossing
  Signal *button() const; // the push button you can reach, or null
  bool buttonLit() const { auto *s = button(); return s && s->wanted >> kerbLink->group & 1; }
  bool pressButton();
  // results
  Location loc;
  std::vector<Penalty> penalties;
  // Money: careful driving pays, breaking rules and damage cost. (The exam counts marks instead.)
  static constexpr int GOOD_ACT = 5000, GOOD_MINUTE = 10000, FRESH_MINUTE = 15000, REPAIR = 3000; // REPAIR: for each percent of damage to a car
  bool paying = false; // set by the game
  int fines = 0, repairs = 0;
  double goodT = 0; // seconds of driving without a mistake: 60 pay
  double damage = 0;
  int collisions = 0;
  bool wrecked = false;
  bool ended() const { return wrecked || dry || dead() || police.state == Police::Arrested; }
  double lastHit = -99, hitSpeed = 0;
  double leadGap = -1, guide = 0;
  std::function<void(const Note &)> note;
  std::function<void(const Say &, SayKind)> say;
  std::function<void(const Penalty &)> onPenalty;
  std::function<void(const std::string &)> onEvent;
  std::function<void(const Event &)> watch; // everything that happens, for the research data

  void init(Map &m, const Setup &s);
  void step();
  bool mustBrake() const; // is there a good reason to brake hard?
  bool dark() const; // must the headlights be on?
  double friction() const;
  void setIndicator(int side);
  void setLights(int l);
  void shift(int dir);
  void toggleReverse();
  std::string gear() const;
  bool canLeave(Say &why) const;
  bool getOut(Say &why);
  bool getIn(); // when standing by the vehicle
  double toVehicle() const { return dist(walker.pos, car.pos); }
  void reset();
  bool ownClutch() const { return set.clutch && car.manual && hasRoutine && routine.quick; }
  double clutch = 0; // how far down it is
  bool cut = false;  // the engine has stalled, or you have turned it off
  bool ignition();   // the key: start the engine, or turn it off when you stand still
  bool powered() const { return !walking && (!hasRoutine || routine.engine || routine.key); } // lamps and instruments
  bool engineOn() const { return !walking && !cut && (!hasRoutine || routine.engine) && !(needsFuel() && fuel <= 0); }
  Shape box() const;
  Vec2 front() const { return car.pos + fwd(car.yaw) * (par.bodyCentre + par.length / 2); }
  const ApproachDef *upcoming(double &d, Aspect &a) const;

  void hit(const std::string &key, double v, const std::string &what); // a crash at v m/s
  void walk(double dt);
  void skyStep(double dt);
  void emit(Event e); // something has happened
private:
  void advise(const Event &e, double gap);
  void assess(const Event &e);
  void collisionsStep();
  void monitors(double dt);
  void kerbs(double dt, const Pose &was, double vxWas);
  void works();
  void conesStep(double dt);
  void jobStep(double dt);
  void moneyStep(double dt);
  void reward(int yen, const Say &why);
  void goodAct(const std::string &place, const Say &why);
  std::map<std::string, double> thanked; // when each place last paid
  bool jobSpot(Vec2 near, double lo, double hi, Vec2 &out);
  double wheelZ[4] = {}, kerbSaid = -99, goodM = 0, lastOdo = 0, charged = 0, bumpAt = -99, knocked = -99;
  bool wheelZok = false;
  Rng jobRng{1};
  void walkRules(double dt);
  bool onRoad = false;
  bool heldOver = false, prevHand = false, geared = false, footStill = false;
  double lugT = 0, cutTold2 = -99;
  std::unordered_map<std::string, double> contacts;
  struct Ap { bool has = false, waited = false; double d = 0, minV = INF, wait = -1; int arrow = 0; // which arrows were lit when you crossed the line
    Vec2 from; double yaw = 0, v = 0; };
  std::vector<Ap> aps;
  Rng skyRng{1};
  double skyAt = 0, hourAt = 0, gripWas = 1, gripT = 99;
  void clutchStep(Input &in, double dt);
  void fuelStep(double dt);
  int fuelTold = 0; double dryT = 0, fuelOdo = 0;
  void railStep(double dt);
  void barStep(double dt);
  double stuckT = 0, blockT = 0, hornT = 0; bool cutTold = false, left = false; int horns = 0;
  std::unordered_map<int, double> beside;
  std::vector<Vec2> busStops;
  bool hornNeed = false;
  bool behind() const;
  bool noStopping(Vec2 p, Say &why) const;
  struct Rail { Vec2 line, dir; double half; bool has = false; double d = 0, minV = INF; };
  std::vector<Rail> rails;
  struct Cw { bool in = false; double gaveAt = -1; }; // when you stood still for somebody crossing
  double lineAt = -99; // when you last drove over a stop line with a signal
  std::vector<Cw> cws;
  std::unordered_map<std::string, double> wheels;
  std::unordered_map<int, double> nearMiss;
  double brakeT = 0, brakeFrom = 0; bool brakeOn = false;
  struct Struck { Vec2 at; double t = -99, stood = 0; } struck; // somebody you hit and have not stopped for yet
  void lawStep(double dt);
  void tourStep(double dt);
  double saidT = 0, startT = 0, slowT = 0, cornerV = 0; std::string toldTurn; int toldStep = -1;
  void called();
  bool arrestTold = false;
  double over = 0, under = 0, maxV = 0, limitStart = 0; bool speeding = false;
  bool off = false, wrongSide = false; double wrongT = 0;
  Location lastLane; bool hasLane = false;
  std::string turnIx; double turnYaw = 0; int turnSig = 0; bool reminded = false;
  std::vector<std::pair<double, double>> yawHist;
  double closeT = 0, warnT = 0, lastWarn = -99; bool warned = false, tail = false;
  double cycleT = 0; bool cycleOn = false;
  double darkT = 0, glareT = 0, lastGlare = -99; bool darkWarned = false;
  double indOn[3] = {-99, -99, -99}, look[3] = {-99, -99, -99}, indYaw = 0;
  double lastLimit = -1;
  std::vector<Shape> boxes;
  std::vector<Mover> movers;
};
} // namespace sim
