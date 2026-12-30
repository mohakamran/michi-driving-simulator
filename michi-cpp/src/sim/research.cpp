// The recorder: one table of columns, the sums, the CSV files and the PDF report.
#include "research.h"
#include <ctime>
#include <fstream>
namespace sim {
namespace fs = std::filesystem;
static constexpr double NONE = std::numeric_limits<double>::quiet_NaN(), DEG = 180 / PI;
static const char *TIME[] = {"morning", "midday", "afternoon", "dusk", "night"}, *WEATHER[] = {"clear", "rain", "fog", "snow", "cloudy", "storm"}, *LEVEL[] = {"none", "few", "normal", "many"};
static std::string fixed(double v, int digits) {
  if (!std::isfinite(v)) return "";
  char b[48];
  snprintf(b, sizeof b, "%.*f", digits, v);
  return std::strtod(b, nullptr) == 0 && b[0] == '-' ? b + 1 : b;
}
static std::string I(double v) { return std::to_string(std::lround(v)); }
static std::string yen(int v, bool ja) {
  std::string s = I(v);
  for (int i = (int)s.size() - 3; i > 0; i -= 3) s.insert((size_t)i, ",");
  return ja ? s + "円" : "¥" + s;
}
static std::string quoted(const std::string &s) {
  if (s.find_first_of(",\"\n\r") == std::string::npos) return s;
  std::string o = "\"";
  for (char c : s) o += c, c == '"' ? o += c : o;
  return o + "\"";
}
/** Metres between two boxes, 0 when they touch. */
static double between(const Shape &a, const Shape &b) {
  double m = INF;
  for (auto p : corners(a)) m = std::min(m, inBox(p, b) ? 0 : dist(p, closestOnBox(p, b)));
  for (auto p : corners(b)) m = std::min(m, inBox(p, a) ? 0 : dist(p, closestOnBox(p, a)));
  return m;
}

std::vector<Column> Research::table() {
  using N = const Now &;
  std::vector<Column> c;
  auto num = [&](const char *n, const char *u, int digits, std::function<double(N)> f, const char *about) { c.push_back({n, u, about, digits, std::move(f), nullptr}); };
  auto car = [&](const char *n, const char *u, int digits, std::function<double(N)> f, const char *about) { num(n, u, digits, [f](N x) { return x.foot ? NONE : f(x); }, about); };
  auto txt = [&](const char *n, std::function<std::string(N)> f, const char *about) { c.push_back({n, "text", about, 0, nullptr, std::move(f)}); };
  // The drive (the same in every line)
  txt("map", [](N n) { return n.r.info.map; }, "Map: jp-school-01, jp-urban-01, jp-country-01, jp-city-01 or jp-oldtown-01");
  txt("mode", [](N n) { return n.d.set.lesson ? n.d.set.lesson->id : std::string("free"); }, "free, or the number of the lesson");
  txt("vehicle", [](N n) { return n.r.info.vehicle; }, "Vehicle model");
  txt("vehicle_type", [](N n) { return std::string(n.d.par.kind == Kind::Car ? "car" : n.d.par.kind == Kind::Bicycle ? "bicycle" : n.d.par.kind == Kind::Scooter ? "scooter" : "motorcycle"); }, "car, bicycle, scooter or motorcycle");
  txt("gearbox", [](N n) { return std::string(n.d.car.manual ? "manual" : "automatic"); }, "manual or automatic");
  txt("driver_side", [](N n) { return std::string(n.r.info.leftHand ? "left" : "right"); }, "Side of the steering wheel");
  txt("traffic_level", [](N n) { return std::string(LEVEL[n.d.set.traffic & 3]); }, "Vehicles on the road: none, few, normal, many");
  txt("people_level", [](N n) { return std::string(LEVEL[n.d.set.people & 3]); }, "People on foot: none, few, normal, many");
  // Time and surroundings
  num("time_s", "s", 3, [](N n) { return n.r.time; }, "Time since the start of the drive");
  num("traffic_seed", "", 0, [](N n) { return n.d.set.seed; }, "Drives with the same number, map and settings start with the same traffic and events");
  num("on_foot", "0/1", 0, [](N n) { return n.foot; }, "1 while the player walks, 0 while driving or riding");
  txt("time_of_day", [](N n) { return std::string(TIME[n.d.set.time % 5]); }, "morning, midday, afternoon, dusk or night");
  txt("weather", [](N n) { return std::string(WEATHER[n.d.set.weather % 6]); }, "clear, cloudy, rain, storm, fog or snow");
  num("weather_strength", "0-1", 2, [](N n) { return fair(n.d.set.weather) ? 0 : n.d.set.intensity; }, "How strong the rain, fog or snow is");
  num("road_grip", "0-1", 2, [](N n) { return n.d.friction(); }, "Grip of the road: 1 dry, lower when wet or snowy");
  num("lights_needed", "0/1", 0, [](N n) { return n.d.dark(); }, "1 when the law asks for headlights");
  // Place
  num("x_m", "m", 2, [](N n) { return n.pos.x; }, "Position to the east");
  num("z_m", "m", 2, [](N n) { return n.pos.z; }, "Position to the south");
  num("height_m", "m", 2, [](N n) { return n.y; }, "Height");
  num("heading_deg", "deg", 1, [](N n) { double a = 180 - n.yaw * DEG; return a - 360 * std::floor(a / 360); }, "Compass direction: 0 north, 90 east");
  txt("place", [](N n) { static const char *P[] = {"road", "junction", "pavement", "car_park", "practice_course", "off_road"}; return std::string(P[(int)n.loc.kind]); }, "road, junction, pavement, car_park, practice_course or off_road");
  txt("road_id", [](N n) { return n.loc.road; }, "Road");
  txt("junction_id", [](N n) { return n.loc.ix; }, "Junction, while inside one");
  num("lane", "number", 0, [](N n) { return n.loc.lane ? n.loc.lane : NONE; }, "Lane: 1 is the one at the kerb");
  num("lanes", "number", 0, [](N n) { auto *r = n.d.map->road(n.loc.road); return n.loc.lane && r ? r->lanes : NONE; }, "Lanes in this direction");
  car("lane_offset_m", "m", 2, [](N n) { return n.laneOff; }, "Distance from the middle of the lane, + towards the kerb");
  car("over_lane_line", "0/1", 0, [](N n) { return n.overLine; }, "1 while a side of the vehicle is over a lane line");
  car("wrong_side", "0/1", 0, [](N n) { return n.loc.kind == Place::Road && n.loc.side * dot(fwd(n.yaw), n.d.map->road(n.loc.road)->dir) < -.3; }, "1 while on the half of the road for oncoming traffic");
  num("speed_limit_kmh", "km/h", 0, [](N n) { return n.limit; }, "Speed limit here");
  // Motion
  num("speed_kmh", "km/h", 2, [](N n) { return n.v * 3.6; }, "Speed, of the vehicle or on foot");
  car("over_limit_kmh", "km/h", 2, [](N n) { return std::max(0.0, n.v * 3.6 - n.limit) + n.limit * 0; }, "How much faster than the limit, 0 when within it");
  num("distance_m", "m", 1, [](N n) { return n.r.metres(n.d); }, "Metres driven so far");
  num("distance_on_foot_m", "m", 1, [](N n) { return n.r.footDist; }, "Metres walked so far");
  car("accel_long_ms2", "m/s2", 3, [](N n) { return n.ax; }, "Acceleration forwards, braking is negative");
  car("accel_lat_ms2", "m/s2", 3, [](N n) { return n.ay; }, "Acceleration sideways, + to the left");
  car("jerk_ms3", "m/s3", 2, [](N n) { return n.jerk; }, "Change of the forward acceleration");
  car("yaw_rate_degs", "deg/s", 2, [](N n) { return n.yawRate * DEG; }, "Turning speed, + to the left");
  car("sideslip_deg", "deg", 2, [](N n) { return n.d.car.sideslip * DEG; }, "Angle between where the vehicle points and where it goes");
  car("roll_deg", "deg", 2, [](N n) { return n.d.car.roll * DEG; }, "Body roll");
  car("pitch_deg", "deg", 2, [](N n) { return n.d.car.pitch * DEG; }, "Body pitch");
  car("slope_pct", "%", 1, [](N n) { return n.d.car.slope * 100; }, "Gradient of the road, + uphill");
  car("engine_rpm", "1/min", 0, [](N n) { return n.d.par.kind == Kind::Bicycle ? NONE : n.d.car.rpm; }, "Engine speed");
  txt("gear", [](N n) { return n.foot ? "" : n.d.gear(); }, "Gear: P, R, N, D or 1 to 6");
  // What the driver does
  car("throttle", "0-1", 3, [](N n) { return n.d.last.throttle; }, "Accelerator");
  car("brake", "0-1", 3, [](N n) { return n.d.last.brake; }, "Brake");
  car("steering", "-1-1", 3, [](N n) { return n.d.last.steer; }, "Steering input, + to the left");
  car("wheel_angle_deg", "deg", 2, [](N n) { return n.d.car.steerAngle * DEG; }, "Angle of the front wheels, + to the left");
  car("parking_brake", "0/1", 0, [](N n) { return n.d.last.handbrake; }, "Parking brake");
  txt("indicator", [](N n) { return std::string(n.foot ? "" : n.d.indicator == 1 ? "left" : n.d.indicator == 2 ? "right" : "off"); }, "off, left or right");
  txt("headlights", [](N n) { return std::string(n.foot ? "" : n.d.lights == 2 ? "high" : n.d.lights ? "low" : "off"); }, "off, low or high");
  car("horn", "0/1", 0, [](N n) { return n.d.horn; }, "Horn or bell");
  car("head_turn_deg", "deg", 1, [](N n) { return n.d.headYaw * DEG; }, "Where the driver looks: 0 ahead, + to the left");
  car("analog_controls", "0/1", 0, [](N n) { return n.d.analogOn; }, "1 with a steering wheel or controller, 0 with the keyboard");
  car("abs_active", "0/1", 0, [](N n) { return n.d.car.abs; }, "Anti-lock brakes at work");
  car("wheelspin", "0/1", 0, [](N n) { return n.d.car.wheelspin; }, "Driven wheels spinning");
  // Others on the road
  car("lead_gap_m", "m", 2, [](N n) { return n.leadGap; }, "Gap to the vehicle ahead in the same lane, bumper to bumper, up to 80 m");
  car("lead_speed_kmh", "km/h", 1, [](N n) { return n.leadV * 3.6; }, "Its speed");
  txt("lead_type", [](N n) { return n.foot || !n.lead ? "" : n.lead->style; }, "Its type");
  car("closing_speed_kmh", "km/h", 1, [](N n) { return (n.v - n.leadV) * 3.6; }, "How fast the gap closes, negative when it opens");
  car("headway_s", "s", 2, [](N n) { return n.headway; }, "Time headway: gap divided by own speed, above 5 km/h");
  car("ttc_s", "s", 2, [](N n) { return n.ttc; }, "Time to collision with the vehicle ahead, while closing");
  car("safe_gap_m", "m", 1, [](N n) { return n.lead ? n.d.guide : NONE; }, "Gap the driving school asks for at this speed");
  car("behind_gap_m", "m", 2, [](N n) { return n.behindGap; }, "Gap to the vehicle behind, up to 80 m");
  car("behind_speed_kmh", "km/h", 1, [](N n) { return n.behindV * 3.6; }, "Its speed");
  num("nearest_vehicle_m", "m", 2, [](N n) { return n.nearCar; }, "Distance to the nearest vehicle in any direction, side to side, up to 50 m");
  num("nearest_two_wheeler_m", "m", 2, [](N n) { return n.nearBike; }, "The same for bicycles and motorcycles");
  num("nearest_person_m", "m", 2, [](N n) { return n.nearPed; }, "Distance to the nearest person on foot, up to 50 m");
  num("vehicles_within_50m", "number", 0, [](N n) { return n.cars50; }, "Traffic density");
  num("people_within_30m", "number", 0, [](N n) { return n.peds30; }, "People on foot close by");
  // Signals, crossings and railways
  car("stop_line_m", "m", 1, [](N n) { return n.ap ? n.apD : NONE; }, "Distance to the next stop line with a signal or stop sign, up to 90 m");
  txt("signal", [](N n) { return std::string(n.foot || !n.ap ? "" : n.ap->stop && !n.ap->signal ? "stop_sign" : n.aspect == Aspect::Green ? "green" : n.aspect == Aspect::Yellow ? "yellow" : "red"); }, "What it shows: green, yellow, red or stop_sign");
  txt("signal_arrows", [](N n) {
    std::string o;
    if (n.foot || !n.ap || !n.ap->signal) return o;
    auto &s = n.d.map->signals.at(n.ap->ix);
    for (auto [bit, w] : {std::pair{2, "left"}, {1, "straight"}, {4, "right"}}) if (s.arrow(n.ap->group, n.d.time, bit)) o += (o.empty() ? "" : "+") + std::string(w);
    return o;
  }, "Green arrows that are lit: left, straight, right");
  car("signal_change_s", "s", 1, [](N n) { return n.change; }, "Seconds until that signal changes");
  num("crosswalk_m", "m", 1, [](N n) { return n.cross; }, "Distance to the next pedestrian crossing ahead, up to 60 m");
  num("crosswalk_in_use", "0/1", 0, [](N n) { return std::isfinite(n.cross) ? n.crossBusy : NONE; }, "1 when somebody is on it");
  num("level_crossing_m", "m", 1, [](N n) { return n.rail; }, "Distance to the nearest level crossing, up to 100 m");
  num("level_crossing_closed", "0/1", 0, [](N n) { return std::isfinite(n.rail) ? n.shut : NONE; }, "1 when its bell rings or its barriers are down");
  num("nearest_train_m", "m", 1, [](N n) { return n.train; }, "Distance to the nearest train on the ground, up to 200 m");
  // On foot
  txt("walk_signal", [](N n) { return std::string(!n.foot || n.d.walkSignal < 0 ? "" : n.d.walkSignal == 2 ? "green" : n.d.walkSignal ? "flashing" : "red"); }, "On foot: the signal of the crossing you stand at");
  num("on_crosswalk", "0/1", 0, [](N n) { return n.foot ? n.d.onCrossing : NONE; }, "On foot: 1 while on a pedestrian crossing");
  num("on_roadway", "0/1", 0, [](N n) { return n.foot ? (n.loc.kind == Place::Road || n.loc.kind == Place::Intersection) && !n.d.onCrossing : NONE; }, "On foot: 1 while on the road outside a crossing");
  num("to_own_vehicle_m", "m", 1, [](N n) { return n.foot ? n.d.toVehicle() : NONE; }, "On foot: distance to your own vehicle");
  // Counters: how often it has happened so far
  static const struct { const char *name, *event, *about; } COUNT[] = {
      {"collisions_people", "collision_pedestrian", "People hit"},
      {"red_light_violations", "red_light_violation", "Stop lines crossed on red"},
      {"yellow_entries", "entered_on_yellow", "Stop lines crossed on yellow"},
      {"stop_sign_violations", "stop_sign_violation", "Stop signs without a full stop"},
      {"stop_sign_stops", "stop_sign_compliance", "Stop signs with a full stop"},
      {"speeding_events", "speeding_start", "Times the speed limit was broken for a second or longer"},
      {"tailgating_events", "tailgating_start", "Times much too close to the vehicle ahead for 3 s"},
      {"hard_brakings", "hard_braking", "Hard braking without need"},
      {"lane_changes", "lane_change", "Lane changes"},
      {"lane_changes_unsignalled", "lane_change_without_signal", "Lane changes without indicator"},
      {"turns", "turn", "Turns at junctions"},
      {"turns_unsignalled", "turn_without_signal", "Turns without indicator"},
      {"turns_wrong_lane", "turn_wrong_lane", "Turns from the wrong lane"},
      {"missed_shoulder_checks", "safety_check_missed", "Left turns and lane changes without a look to the side"},
      {"wrong_side_events", "wrong_side_start", "Times on the side for oncoming traffic"},
      {"off_road_events", "off_road_start", "Times off the road"},
      {"kerb_hits", "kerb", "Kerbs hit"},
      {"crosswalk_violations", "pedestrian_yield_violation", "Crossings not given way at"},
      {"near_misses_people", "pedestrian_near_miss", "People passed closer than 1 m"},
      {"cyclists_too_close", "cyclist_too_close", "Bicycles passed too closely"},
      {"priority_violations", "priority_violation", "Priority roads entered in front of others"},
      {"right_turns_cut", "right_turn_cut", "Right turns in front of oncoming traffic"},
      {"illegal_overtakings", "overtaking_prohibited", "Overtaking across a yellow centre line"},
      {"junction_blockings", "junction_blocked", "Junctions blocked"},
      {"level_crossing_no_stop", "railroad_stop_violation", "Level crossings without a stop"},
      {"level_crossing_stops", "railroad_stop_compliance", "Level crossings with a full stop"},
      {"level_crossing_closed_entries", "railroad_closed_entry", "Level crossings entered while closed"},
      {"crossing_buttons", "button_pressed", "On foot: push buttons pressed at crossings"},
      {"walked_on_red", "walk_on_red", "On foot: crossings started on red"},
      {"walked_on_flashing", "walk_on_flash", "On foot: crossings started while green was flashing"},
  };
  num("fuel_percent", "%", 1, [](N n) { return n.d.needsFuel() ? 100 * n.d.fuel / n.d.tank : NONE; }, "How full the tank is; empty in lessons and on a bicycle");
  num("collisions", "count", 0, [](N n) { return n.d.collisions; }, "Collisions so far");
  num("vehicle_damage", "0-100", 1, [](N n) { return n.d.damage; }, "Damage to the vehicle");
  for (auto &x : COUNT) num(x.name, "count", 0, [e = x.event](N n) { return n.r.n(e); }, x.about);
  num("walked_off_crossing", "count", 0, [](N n) { return n.r.jaywalks; }, "On foot: times on the road outside a crossing");
  num("signals_passed", "count", 0, [](N n) { return n.r.signals; }, "Stop lines with a signal passed");
  num("steering_reversals", "count", 0, [](N n) { return n.r.reversals; }, "Steering reversals of 1 degree or more at the front wheels");
  num("penalty_points", "points", 0, [](N n) { return n.d.points; }, "Licence points");
  num("fines_yen", "yen", 0, [](N n) { return n.d.fines; }, "Fines");
  num("police", "0-3", 0, [](N n) { return (int)n.d.police.state; }, "0 none, 1 called, 2 chasing, 3 arrested");
  num("fatal", "0/1", 0, [](N n) { return n.d.dead(); }, "1 after a fatal accident");
  return c;
}

Research::~Research() {
  f.close();
  std::error_code ec;
  if (!part.empty()) fs::remove(part, ec);
}
void Research::begin(const Drive &d, const Info &i, int perSecond, const fs::path &dir) {
  info = i, rate = perSecond, folder = dir;
  every = 120 / std::max(10, rate), lines = std::max(10, rate) / rate; // looked at ten times a second at least, for the sums
  std::time_t now = std::time(nullptr);
  char b[40];
  std::strftime(b, sizeof b, "%Y-%m-%dT%H:%M:%S", std::localtime(&now)), started = b;
  std::strftime(b, sizeof b, "%Y%m%d-%H%M%S", std::localtime(&now)), session = b;
  odo0 = d.car.odometer;
  // columns.txt: keep what somebody has switched off, and write it again with all columns of this version
  std::error_code ec;
  fs::create_directories(folder, ec);
  std::unordered_set<std::string> off;
  {
    std::ifstream in(folder / "columns.txt");
    for (std::string l; std::getline(in, l);)
      if (l.size() > 1 && l[0] == '#' && l[1] != ' ') off.insert(l.substr(1, l.find_first_of(" \t\r", 1) - 1));
  }
  std::ofstream o(folder / "columns.txt");
  o << "# Columns of the MICHI data files: name, unit, meaning.\n# Put a # right in front of a name to leave that column out of the next drives.\n";
  auto all = table();
  all.push_back({"events", "text", "What happened since the line before, with its details", 0, nullptr, nullptr});
  for (auto &c : all) {
    bool gone = off.count(c.name) > 0;
    char l[220];
    snprintf(l, sizeof l, "%s%-32s %-8s %s\n", gone ? "#" : "", c.name.c_str(), c.unit.c_str(), c.about.c_str());
    o << l;
    if (!gone) columns.push_back(std::move(c));
  }
  part = fs::temp_directory_path(ec) / ("michi-" + session + "-" + std::to_string((uintptr_t)this) + ".part");
  f.open(part, std::ios::binary);
}
void Research::event(const Event &e, const Drive &d) {
  count[e.type]++;
  if (e.type == "collision" && e.t("what") == "pedestrian") count["collision_pedestrian"]++;
  if (e.type == "safety_check" && !e.g("done")) count["safety_check_missed"]++;
  if (e.type == "walk_off_crossing") jaywalks++;
  std::string s = e.type, in;
  std::map<std::string, std::string> all;
  for (auto &[k2, v] : e.n) all[k2] = fixed(v, v == std::floor(v) ? 0 : 2);
  if (auto w = e.t("what"); !w.empty()) all["what"] = w;
  for (auto &[k2, v] : all) in += (in.empty() ? "" : ";") + k2 + "=" + v;
  if (!in.empty()) s += "(" + in + ")";
  events += (events.empty() ? "" : " | ") + s;
  (void)d;
}
Now Research::look(const Drive &d) {
  const bool foot = d.walking;
  const Vehicle &c = d.car;
  Now n{d, *this, foot, {}};
  n.pos = foot ? d.walker.pos : c.pos, n.y = foot ? d.walker.y : c.height, n.yaw = foot ? d.walker.yaw : c.yaw, n.v = foot ? std::abs(d.walker.v) : c.speed();
  n.ax = c.axLong, n.ay = c.ayLat, n.yawRate = c.yawRate, n.jerk = 0;
  n.loc = d.map->locateAny(n.pos, n.y);
  n.limit = n.loc.limit > 0 ? n.loc.limit : NONE;
  n.laneOff = n.headway = n.ttc = n.leadGap = n.leadV = n.behindGap = n.behindV = n.nearCar = n.nearBike = n.nearPed = n.apD = n.change = n.cross = n.rail = n.train = NONE;
  n.lead = n.behind = nullptr, n.cars50 = n.peds30 = 0, n.ap = nullptr, n.crossBusy = n.overLine = n.shut = false, n.railAt = nullptr, n.aspect = Aspect::Red;
  const Vec2 dir = fwd(n.yaw), left = leftOf(dir);
  if (const Road *r = d.map->road(n.loc.road); r && n.loc.lane > 0 && !foot) {
    n.laneOff = std::abs(n.loc.lateral) - r->laneWidth * (r->lanes - n.loc.lane + .5);
    n.overLine = std::abs(n.laneOff) + d.par.width / 2 > r->laneWidth / 2;
  }
  auto less = [](double &a, double b) { if (!(a <= b)) a = b; };
  const Shape me = foot ? Shape{false, n.pos, .25, .25, n.yaw} : d.box();
  for (auto &a : d.traffic.agents) {
    if (std::abs(a.y - n.y) > 4) continue;
    Vec2 q = a.pose.p() - n.pos;
    double far = len(q), al = dot(q, dir);
    if (far < 50) {
      n.cars50++;
      double g = between(me, {false, a.pose.p(), a.length / 2, a.width / 2, a.pose.yaw});
      less(n.nearCar, g);
      if (a.two) less(n.nearBike, g);
    }
    if (foot || far > 90 || std::abs(dot(q, left)) > 1.6 || std::cos(a.pose.yaw - n.yaw) < .7) continue;
    double g = std::max(0.0, std::abs(al - d.par.bodyCentre) - d.par.length / 2 - a.length / 2);
    if (g > 80) continue;
    if (al > 0 && !(n.leadGap <= g)) n.leadGap = g, n.leadV = a.v, n.lead = &a;
    if (al < 0 && !(n.behindGap <= g)) n.behindGap = g, n.behindV = a.v, n.behind = &a;
  }
  if (n.lead && n.v > 5 / 3.6) n.headway = n.leadGap / n.v;
  if (n.lead && n.v - n.leadV > .1) n.ttc = n.leadGap / (n.v - n.leadV);
  for (auto &p : d.people.peds) {
    if (std::abs(p.y - n.y) > 4) continue;
    double far = dist(p.pose.p(), n.pos);
    if (far > 50) continue;
    n.peds30 += far < 30;
    less(n.nearPed, inBox(p.pose.p(), me) ? 0 : std::max(0.0, dist(p.pose.p(), closestOnBox(p.pose.p(), me)) - .25));
  }
  if (!foot && (n.ap = d.upcoming(n.apD, n.aspect)) && n.ap->signal) n.change = d.map->signals.at(n.ap->ix).timeToChange(n.ap->group, d.time);
  for (auto &l : d.people.links) {
    Vec2 q = l.cw.c - n.pos;
    double al = dot(q, dir);
    if (al < 0 || al > 60 || std::abs(dot(q, left)) > 6 || n.cross <= al) continue;
    n.cross = al, n.crossBusy = d.people.crosswalkBusy(l.cw.id);
  }
  for (auto &x : d.railway.crossings) if (double far = dist(x.c, n.pos); far < 100 && !(n.rail <= far)) n.rail = far, n.shut = x.shut(), n.railAt = &x;
  if (d.railway.has) {
    const Train *t = nullptr;
    int i = 0;
    if (double far = d.railway.nearest(n.pos, t, i); t && far < 200) n.train = std::max(0.0, far);
  }
  return n;
}
void Research::add(const Now &n, double dt) {
  const Drive &d = n.d;
  if (n.foot) {
    footTime += dt, maxWalk = std::max(maxWalk, n.v);
    if (had) footDist += std::min(1.0, dist(n.pos, lastWalk));
    lastWalk = n.pos, had = true;
    bool on = d.onCrossing;
    if (on && !wasCrossing) walks++, walksGreen += d.walkSignal == 2;
    wasCrossing = on;
    if ((n.loc.kind == Place::Road || n.loc.kind == Place::Intersection) && !on) roadWalk += dt;
    lastAp = nullptr;
    return;
  }
  had = wasCrossing = false;
  drove += dt, speedSum += n.v * dt, speedSq += n.v * n.v * dt;
  (n.v > .3 ? moving : stopped) += dt;
  maxV = std::max(maxV, n.v), maxAx = std::max(maxAx, n.ax), minAx = std::min(minAx, n.ax), maxAy = std::max(maxAy, std::abs(n.ay));
  if (n.v * 3.6 > n.limit) speeding += dt;
  if (std::isfinite(n.headway)) following += dt, headwaySum += n.headway * dt, minHeadway = std::min(minHeadway, n.headway), closeTime += n.headway < 2 ? dt : 0;
  if (std::isfinite(n.ttc)) minTtc = std::min(minTtc, n.ttc);
  if (std::isfinite(n.nearCar)) minCar = std::min(minCar, n.nearCar);
  if (std::isfinite(n.nearPed)) minPed = std::min(minPed, n.nearPed);
  if (n.loc.kind == Place::Road && n.v > 1 && n.loc.side * dot(fwd(n.yaw), d.map->road(n.loc.road)->dir) < -.3) wrongSide += dt;
  if (n.loc.kind == Place::Offroad || n.loc.kind == Place::Sidewalk) offRoad += dt;
  if (std::isfinite(n.laneOff) && n.v > 3 && !d.indicator) laneN++, laneSum += n.laneOff, laneSq += n.laneOff * n.laneOff;
  if (lastAp && lastAp != n.ap && lastAp->signal && lastD < 1.5 && n.v > .3) signals++;
  lastAp = n.ap, lastD = n.apD;
  const double st = d.car.steerAngle * DEG;
  if (steerWay >= 0 ? st > steerTop : st < steerTop) steerTop = st;
  else if (std::abs(st - steerTop) >= 1) reversals += steerWay != 0, steerWay = st > steerTop ? 1 : -1, steerTop = st;
}
void Research::step(const Drive &d) {
  if (k++ % every) return;
  const double dt = every * Drive::DT;
  if (k > 1) time += dt;
  Now n = look(d);
  n.jerk = k > 1 && !n.foot ? (n.ax - lastAx) / dt : 0, lastAx = n.ax;
  add(n, dt);
  if (path.empty() || time - path.back().t >= .5) path.push_back({(float)time, (float)(n.v * 3.6), (float)n.limit, (float)n.pos.x, (float)n.pos.z, n.foot});
  for (; penalties < d.penalties.size(); penalties++) marks.push_back({(float)time, (float)(n.v * 3.6)});
  if (lineAt++ % lines) return;
  std::string s;
  for (auto &c : columns) s += "," + (c.num ? fixed(c.num(n), c.digits) : quoted(c.txt ? c.txt(n) : events));
  f << s << '\n';
  events.clear();
}
std::string Research::name(const std::string &who) const {
  std::string w;
  for (char c : who) w += (unsigned char)c < 32 || std::strchr("/\\:*?\"<>|.", c) ? '-' : c;
  return "MICHI_" + session + (w.empty() ? "" : "_" + w);
}
static fs::path named(const fs::path &dir, const std::string &s) { return dir / fs::path(std::u8string(s.begin(), s.end())); }
fs::path Research::csv(const Drive &d, const std::string &who) {
  f.flush();
  std::error_code ec;
  fs::create_directories(folder, ec);
  fs::path to = named(folder, name(who) + ".csv");
  std::ifstream in(part, std::ios::binary);
  std::ofstream o(to, std::ios::binary);
  o << "\xef\xbb\xbfparticipant,session,started"; // the mark that lets Excel read Japanese names
  for (auto &c : columns) o << ',' << c.name;
  o << '\n';
  const std::string head = quoted(who) + "," + session + "," + started;
  for (std::string l; std::getline(in, l);) o << head << l << '\n';
  o.close();
  if (!in.is_open() || o.fail()) return {};
  sessionLine(d, who);
  return to;
}
/** One line for each drive, in a file that all participants share. */
void Research::sessionLine(const Drive &d, const std::string &who) {
  std::vector<std::pair<std::string, std::string>> v;
  auto add = [&](const char *k2, double x, int digits) { v.push_back({k2, fixed(x, digits)}); };
  Now n = look(d);
  v = {{"participant", quoted(who)}, {"session", session}, {"started", started}};
  for (auto &c : table()) {
    if (c.name == "time_s") break;
    v.push_back({c.name, quoted(c.txt(n))});
  }
  v.push_back({"time_of_day", TIME[d.set.time % 5]}), v.push_back({"weather", WEATHER[d.set.weather % 6]});
  add("traffic_seed", d.set.seed, 0), add("duration_s", time, 1), add("driving_s", drove, 1), add("moving_s", moving, 1), add("stopped_s", stopped, 1), add("on_foot_s", footTime, 1);
  add("distance_m", metres(d), 1), add("distance_on_foot_m", footDist, 1);
  const double mean = drove > 0 ? speedSum / drove : NONE;
  add("mean_speed_kmh", mean * 3.6, 2), add("sd_speed_kmh", drove > 0 ? std::sqrt(std::max(0.0, speedSq / drove - mean * mean)) * 3.6 : NONE, 2), add("max_speed_kmh", maxV * 3.6, 2), add("max_walking_speed_kmh", maxWalk * 3.6, 2);
  add("time_over_limit_s", speeding, 1), add("max_accel_ms2", maxAx, 2), add("max_braking_ms2", -minAx, 2), add("max_lateral_ms2", maxAy, 2);
  add("following_s", following, 1), add("mean_headway_s", following > 0 ? headwaySum / following : NONE, 2), add("min_headway_s", minHeadway, 2), add("time_headway_under_2s_s", closeTime, 1), add("min_ttc_s", minTtc, 2);
  add("min_distance_vehicle_m", minCar, 2), add("min_distance_person_m", minPed, 2), add("sd_lane_position_m", laneN > 1 ? laneSd() : NONE, 3), add("wrong_side_s", wrongSide, 1), add("off_road_s", offRoad, 1);
  add("crossings_walked", walks, 0), add("crossings_on_green", walksGreen, 0), add("walked_on_road_s", roadWalk, 1);
  bool from = false;
  for (auto &c : table()) if ((from |= c.name == "collisions")) add(c.name.c_str(), c.num(n), c.digits);
  std::string head, line;
  for (auto &[a, b] : v) head += (head.empty() ? "" : ",") + a, line += (line.empty() && &a == &v[0].first ? "" : ",") + b;
  for (int i = 1; i < 100; i++) { // another version of the game may have had other columns
    fs::path p = folder / (i == 1 ? "sessions.csv" : "sessions-" + std::to_string(i) + ".csv");
    std::string old;
    { std::ifstream in(p, std::ios::binary); std::getline(in, old); }
    if (!old.empty() && old != "\xef\xbb\xbf" + head) continue;
    std::ofstream o(p, std::ios::binary | std::ios::app);
    if (old.empty()) o << "\xef\xbb\xbf" << head << '\n';
    o << line << '\n';
    return;
  }
}

/** The report for the player: what was driven, what went wrong, and how to do better. */
fs::path Research::pdf(const Drive &d, const std::string &who, bool ja) {
  constexpr uint32_t INK = 0x16203a, SOFT = 0x5b6478, FAINT = 0xe3e7ef, BLUE = 0x2a63c9, RED = 0xc8322b, PALE = 0xf4f6fa;
  constexpr double L = 48, R = Pdf::W - 48, ROOM = R - L;
  auto t = [&](const Say &s) -> const std::string & { return ja ? s.ja : s.en; };
  auto clock = [&](double s) { char b[24]; snprintf(b, sizeof b, "%d:%02d", (int)s / 60, (int)s % 60); return std::string(b); };
  auto km = [&](double m) { return m < 1000 ? fixed(m, 0) + " m" : fixed(m / 1000, 2) + " km"; };
  Pdf p;
  double y = 0;
  auto fresh = [&] { p.page(), y = 60; };
  auto need = [&](double h) { if (y + h > Pdf::H - 56) fresh(); };
  auto title = [&](const Say &s) { need(64), y += 26, p.text(L, y, 13.5, t(s), INK, true), y += 8, p.line({{L, y}, {R, y}}, .7, FAINT), y += 16; };
  fresh();
  y = 0;
  p.rect(0, 0, Pdf::W, 84, 0x111b4d);
  p.text(L, 40, 21, t({"MICHI 運転レポート", "MICHI driving report"}), 0xffffff, true);
  std::string date = started.substr(0, 10) + "  " + started.substr(11, 5);
  p.text(L, 62, 11, (who.empty() ? t({"名前なし", "No name"}) : who) + "   ·   " + date, 0xcfd9f7);
  y = 112;
  // What was driven
  static const Say TIMES[] = {{"朝", "Morning"}, {"昼", "Midday"}, {"午後", "Afternoon"}, {"夕暮れ", "Dusk"}, {"夜", "Night"}}, SKY[] = {{"晴れ", "clear"}, {"雨", "rain"}, {"霧", "fog"}, {"雪", "snow"}, {"くもり", "cloudy"}, {"嵐", "storm"}}, MANY[] = {{"なし", "none"}, {"少ない", "few"}, {"普通", "normal"}, {"多い", "many"}};
  Say result{"運転終了", "Finished"};
  if (d.dead()) result = {"死亡事故", "Fatal accident"};
  else if (d.police.state == Police::Arrested) result = {"逮捕", "Arrested"};
  else if (d.dry) result = {"燃料切れ", "Out of fuel"};
  else if (d.wrecked) result = {"車が大破", "Vehicle wrecked"};
  else if (d.set.lesson) {
    Say pts{I(d.course.score) + " 点", I(d.course.score) + " points"};
    result = d.course.status == 1 ? Say{"合格 " + pts.ja, "Passed, " + pts.en} : d.course.status == 2 ? Say{"不合格 " + pts.ja, "Not passed, " + pts.en} : Say{"途中で終了", "Stopped before the end"};
  }
  const std::pair<Say, std::string> facts[] = {
      {{"場所", "Map"}, t(info.place)}, {{"内容", "Drive"}, d.set.lesson ? t(info.lesson) : t({"自由走行", "Free drive"})}, {{"乗り物", "Vehicle"}, t(info.car)},
      {{"時刻・天気", "Time, weather"}, t(TIMES[d.set.time % 5]) + (ja ? "・" : ", ") + t(SKY[d.set.weather % 6])},
      {{"車・歩行者", "Traffic, people"}, t(MANY[d.set.traffic & 3]) + (ja ? "・" : ", ") + t(MANY[d.set.people & 3])}, {{"結果", "Result"}, t(result)}};
  for (int i = 0; i < 6; i++) {
    double x = L + (i % 2) * ROOM / 2, yy = y + (i / 2) * 19;
    p.text(x, yy, 10, t(facts[i].first), SOFT), p.text(x + 88, yy, 10.5, facts[i].second, INK, true);
  }
  y += 50;
  const std::pair<Say, std::string> tiles[] = {
      {{"プレイ時間", "Time played"}, clock(time)}, {{"走行距離", "Distance driven"}, km(metres(d))}, {{"平均速度（走行中）", "Average while moving"}, (moving > 0 ? fixed(metres(d) / moving * 3.6, 0) : "0") + " km/h"}, {{"最高速度", "Top speed"}, fixed(maxV * 3.6, 0) + " km/h"},
      {{"衝突", "Collisions"}, I(d.collisions)}, {{"違反", "Rules broken"}, I(d.penalties.size())}, {{"違反点数", "Licence points"}, I(d.points)}, {{"反則金", "Fines"}, yen(d.fines, ja)}};
  for (int i = 0; i < 8; i++) {
    double w = (ROOM - 30) / 4, x = L + (i % 4) * (w + 10), yy = y + (i / 4) * 58;
    p.rect(x, yy, w, 48, PALE);
    p.text(x + 10, yy + 17, 9, t(tiles[i].first), SOFT), p.text(x + 10, yy + 37, 15, tiles[i].second, INK, true);
  }
  y += 112;
  // Speed over time: one line for the speed, a dashed one for the limit, dots where a rule was broken
  if (path.size() > 4) {
    title({"速度の記録", "Your speed"});
    const double x0 = L + 26, w = R - x0 - 58, h = 108, top = std::max(40.0, std::ceil(std::max(maxV * 3.6, 10.0) / 20 + .2) * 20), t0 = path.front().t, t1 = path.back().t;
    auto X = [&](double s) { return x0 + (s - t0) / std::max(1e-3, t1 - t0) * w; };
    auto Y = [&](double v) { return y + h - std::min(v, top) / top * h; };
    const double each = top > 120 ? 40 : 20;
    for (double v = 0; v <= top; v += each) p.line({{x0, Y(v)}, {x0 + w, Y(v)}}, .5, FAINT), p.text(x0 - 6, Y(v) + 3, 8, I(v), SOFT, false, 1);
    static const int STEP[] = {1, 2, 5, 10, 30, 60, 120, 300, 600, 1200, 3600, 14400};
    int st = STEP[0];
    for (int q : STEP) if (st = q; (t1 - t0) / q <= 7) break;
    for (double s = 0; s <= t1 - t0; s += st) p.text(X(t0 + s), y + h + 13, 8, clock(s), SOFT, false, .5);
    std::vector<std::pair<double, double>> v, lim;
    size_t each2 = path.size() / 700 + 1; // no more points than one can see: the highest of each group
    double endV = 0, endL = -1;
    for (size_t i = 0; i < path.size(); i += each2) {
      float m = 0;
      for (size_t j = i; j < std::min(path.size(), i + each2); j++) m = std::max(m, path[j].v);
      v.push_back({X(path[i].t), Y(endV = m)});
      if (std::isfinite(path[i].limit) && !path[i].foot) {
        double yy = Y(path[i].limit);
        if (!lim.empty() && lim.back().second != yy) lim.push_back({X(path[i].t), lim.back().second});
        lim.push_back({X(path[i].t), yy}), endL = path[i].limit;
      } else p.line(lim, 1, SOFT, true), lim.clear();
    }
    p.line(lim, 1, SOFT, true), p.line(v, 1.6, BLUE);
    for (auto &[s, q] : marks) p.dot(X(s), Y(q), 3, RED);
    double a = Y(endV) + 3, b = Y(endL) + 3;
    if (endL >= 0 && std::abs(a - b) < 11) b = a + (b <= a && a - 11 > y ? -11 : 11);
    p.text(x0 + w + 6, a, 8.5, t({"速度", "Speed"}), INK, true);
    if (endL >= 0) p.text(x0 + w + 6, b, 8.5, t({"制限速度", "Limit"}), SOFT);
    y += h + 28;
    p.text(x0, y, 8.5, t({"縦：km/h　横：分:秒", "km/h over minutes:seconds"}), SOFT);
    if (!marks.empty()) p.dot(x0 + 150, y - 3, 3, RED), p.text(x0 + 158, y, 8.5, t({"違反した時点", "a rule was broken here"}), SOFT);
    y += 4;
  }
  // Rules broken, each kind once
  title({"守れなかったルール", "Rules you broke"});
  struct Kind { const Penalty *p; int n = 0, points = 0, fines = 0; double first = 0; };
  std::vector<Kind> kinds;
  for (auto &q : d.penalties) {
    auto it = std::find_if(kinds.begin(), kinds.end(), [&](auto &x) { return x.p->code == q.code; });
    if (it == kinds.end()) kinds.push_back({&q}), it = kinds.end() - 1, it->first = q.t;
    it->n++, it->points += q.points, it->fines += std::max(0, q.fine);
  }
  std::stable_sort(kinds.begin(), kinds.end(), [](auto &a, auto &b) { return a.points > b.points; });
  if (kinds.empty()) p.text(L, y, 10.5, t({"違反はありませんでした。", "None. Well done."}), INK), y += 16;
  for (auto &q : kinds) {
    need(34);
    p.dot(L + 4, y - 3.5, 3, RED);
    p.text(L + 16, y, 10.5, t(q.p->name) + (q.n > 1 ? "  × " + I(q.n) : ""), INK, true);
    std::string right = q.points ? I(q.points) + t({" 点", q.points == 1 ? " point" : " points"}) : "";
    if (q.fines) right += (right.empty() ? "" : "  ·  ") + yen(q.fines, ja);
    p.text(R, y, 10, right, SOFT, false, 1);
    std::string more = t({"最初は ", "First at "}) + clock(q.first) + (t(q.p->detail).empty() ? "" : (ja ? "：" : ": ") + t(q.p->detail));
    for (auto &l : Pdf::wrap(more, 9, ROOM - 16)) need(14), y += 13, p.text(L + 16, y, 9, l, SOFT);
    y += 19;
  }
  // On foot
  if (footTime > 3) {
    title({"歩行中の記録", "On foot"});
    std::vector<Say> w = {{"歩いた時間 " + clock(footTime) + "、距離 " + km(footDist), "Walked for " + clock(footTime) + ", " + km(footDist)},
                          {"横断歩道を渡った回数 " + I(walks) + "（青信号 " + I(walksGreen) + "、赤信号 " + I(n("walk_on_red")) + "、点滅中 " + I(n("walk_on_flash")) + "）", "Pedestrian crossings used: " + I(walks) + " (" + I(walksGreen) + " on green, " + I(n("walk_on_red")) + " on red, " + I(n("walk_on_flash")) + " while flashing)"},
                          {"横断歩道の外で車道に出た時間 " + fixed(roadWalk, 0) + " 秒", "On the road outside a crossing: " + fixed(roadWalk, 0) + " s"}};
    for (auto &x : w) need(16), p.text(L, y, 10.5, t(x), INK), y += 16;
  }
  // Suggestions: the advice for the rules broken, then what the figures say
  title({"うまくなるためのアドバイス", "How to drive better"});
  std::vector<Say> tips;
  for (auto &q : kinds) if (!q.p->advice.en.empty() && tips.size() < 6) tips.push_back(q.p->advice);
  if (d.dead() || d.collisions) tips.push_back({"衝突の多くは速度と車間で防げます。先をよく見て、早めに減速しましょう。", "Most crashes are avoided by speed and distance. Look far ahead and slow down early."});
  if (following > 10 && closeTime / following > .3) tips.push_back({"前の車との車間が2秒より短い時間が " + fixed(closeTime / following * 100, 0) + "% ありました。前の車が通った場所を2秒以上あとに通りましょう。", "You were less than 2 seconds behind the vehicle ahead for " + fixed(closeTime / following * 100, 0) + "% of the time you followed one. Pass the same spot at least 2 seconds after it."});
  if (speeding > 3 && !n("speeding_end")) tips.push_back({"制限速度を超えて走った時間が " + I(speeding) + " 秒ありました。速度計を時々見ましょう。", "You were over the speed limit for " + I(speeding) + " seconds. Glance at the speedometer now and then."});
  if (int m = n("safety_check_missed"); m > 1) tips.push_back({"左折や車線変更の前の目視が " + I(m) + " 回ありませんでした。Z・X キーで左右を確認しましょう。", "You did not look to the side before " + I(m) + " turns or lane changes. Look with Z (left) and X (right)."});
  if (n("hard_braking") > 1) tips.push_back({"急ブレーキが多めです。信号や前の車を早く見て、やさしく減速しましょう。", "You braked hard several times. Watch signals and the vehicle ahead, and slow down gently."});
  if (laneN > 200 && laneSd() > .45) tips.push_back({"車線の中で左右にふらついています。遠くを見ると、まっすぐ走りやすくなります。", "Your position in the lane varied a lot. Looking further ahead helps you to stay in the middle."});
  if (n("kerb") > 1) tips.push_back({"縁石に " + I(n("kerb")) + " 回当たりました。曲がる前に十分減速しましょう。", "You hit the kerb " + I(n("kerb")) + " times. Slow down more before you turn."});
  if (jaywalks) tips.push_back({"歩くときは、近くの横断歩道を渡りましょう。", "On foot, use the nearest pedestrian crossing."});
  if (tips.empty()) tips.push_back({"このまま安全運転を続けましょう。次は交通量や天気を変えて練習してみてください。", "Keep driving like this. Next, practise with more traffic or in the rain."});
  int no = 1;
  for (auto &x : tips) {
    auto ls = Pdf::wrap(t(x), 10.5, ROOM - 20);
    need(15. * (double)ls.size() + 4);
    p.text(L, y, 10.5, I(no++) + ".", SOFT, true);
    for (auto &l : ls) p.text(L + 20, y, 10.5, l, INK), y += 15;
    y += 4;
  }
  need(40);
  y += 14;
  for (auto &l : Pdf::wrap(t({"このレポートはゲームでの運転の記録です。運転免許や実際の運転能力を示すものではありません。", "This report describes driving in a game. It says nothing about a driving licence or about real driving ability."}), 8.5, ROOM)) p.text(L, y, 8.5, l, SOFT), y += 12;
  std::error_code ec;
  fs::create_directories(folder, ec);
  fs::path to = named(folder, name(who) + ".pdf");
  return p.save(to, "MICHI " + date) ? to : fs::path{};
}
} // namespace sim
