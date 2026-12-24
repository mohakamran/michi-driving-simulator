// The Mac side: window, keyboard, mouse, game controller. With --play it runs a written script instead, for tests.
#import <Cocoa/Cocoa.h>
#import <GameController/GameController.h>
#include <mach/mach.h>
#import <CoreVideo/CoreVideo.h>
#import <QuartzCore/CAMetalLayer.h>
#include "game.h"
#include "hid.h"
#include <sstream>
#include <utils/Panic.h>

static Game game;
static const std::unordered_map<int, Key> KEYS = {
    {13, Key::Up}, {126, Key::Up}, {1, Key::Down}, {125, Key::Down}, {0, Key::Left}, {123, Key::Left}, {2, Key::Right}, {124, Key::Right}, {49, Key::Hand}, {6, Key::LookL}, {7, Key::LookR}, {5, Key::LookB}, {32, Key::Horn},
    {12, Key::IndL}, {14, Key::IndR}, {37, Key::Lights}, {40, Key::High}, {8, Key::Camera}, {15, Key::Reset}, {51, Key::Reverse}, {47, Key::GearUp}, {43, Key::GearDown}, {3, Key::Leave}, {34, Key::Ignition}, {46, Key::Map},
    {17, Key::Time}, {16, Key::Weather}, {53, Key::Pause}, {35, Key::Pause}, {36, Key::Enter}, {76, Key::Enter}, {45, Key::Mute}, {4, Key::Help}, {111, Key::Shot}, {31, Key::BackCam}, {38, Key::Job}};

@interface GameView : NSView
@end
@implementation GameView
- (BOOL)acceptsFirstResponder { return YES; }
- (BOOL)wantsUpdateLayer { return YES; }
- (CALayer *)makeBackingLayer { return [CAMetalLayer layer]; }
- (void)keyDown:(NSEvent *)e {
  if (e.modifierFlags & NSEventModifierFlagCommand) return;
  auto i = KEYS.find(e.keyCode);
  if (i != KEYS.end() && (!e.isARepeat || !game.playing())) game.key(i->second, true);
}
- (void)keyUp:(NSEvent *)e {
  auto i = KEYS.find(e.keyCode);
  if (i != KEYS.end()) game.key(i->second, false);
}
- (void)flagsChanged:(NSEvent *)e { game.key(Key::Shift, (e.modifierFlags & NSEventModifierFlagShift) != 0); }
- (void)place:(NSEvent *)e { NSPoint p = [self convertPoint:e.locationInWindow fromView:nil]; ImGui::GetIO().AddMousePosEvent((float)p.x, (float)(self.bounds.size.height - p.y)); }
- (void)mouseMoved:(NSEvent *)e { [self place:e]; }
- (void)mouseDragged:(NSEvent *)e { [self place:e]; game.look((float)e.deltaX, (float)e.deltaY); }
- (void)rightMouseDragged:(NSEvent *)e { game.look((float)e.deltaX, (float)e.deltaY); }
- (void)mouseDown:(NSEvent *)e { [self place:e]; ImGui::GetIO().AddMouseButtonEvent(0, true); }
- (void)mouseUp:(NSEvent *)e { ImGui::GetIO().AddMouseButtonEvent(0, false); }
- (void)scrollWheel:(NSEvent *)e { ImGui::GetIO().MouseWheel += (float)e.scrollingDeltaY * (e.hasPreciseScrollingDeltas ? .05f : 1); }
@end
@interface Delegate : NSObject <NSApplicationDelegate, NSWindowDelegate>
@end
@implementation Delegate
- (NSApplicationTerminateReply)applicationShouldTerminate:(NSApplication *)a { game.quit = true; return NSTerminateCancel; }
- (BOOL)windowShouldClose:(NSWindow *)w { game.quit = true; return NO; }
- (void)windowDidResignKey:(NSNotification *)n { for (int k = 0; k <= (int)Key::Horn; k++) game.key((Key)k, false); }
@end

static void controller() {
  GCExtendedGamepad *g = GCController.current.extendedGamepad;
  if (!g) return game.padInput(false, 0, 0, 0);
  game.padInput(true, g.leftThumbstick.xAxis.value, g.rightTrigger.value, g.leftTrigger.value);
  static bool was[16];
  int i = 0;
  auto on = [&](bool down, Key drive, Key menu) {
    bool &w = was[i++];
    if (down != w) game.key(game.playing() ? drive : menu, down), w = down;
  };
  float y = g.leftThumbstick.yAxis.value, x = g.leftThumbstick.xAxis.value;
  bool m = !game.playing();
  on(g.dpad.up.pressed || (m && y > .6f), Key::Lights, Key::Up), on(g.dpad.down.pressed || (m && y < -.6f), Key::Lights, Key::Down);
  on(g.dpad.left.pressed || (m && x < -.6f), Key::LookL, Key::Left), on(g.dpad.right.pressed || (m && x > .6f), Key::LookR, Key::Right);
  on(g.buttonA.pressed, Key::Hand, Key::Enter), on(g.buttonB.pressed, Key::Reverse, Key::Back), on(g.buttonX.pressed, Key::Camera, Key::Camera), on(g.buttonY.pressed, Key::Leave, Key::Help);
  on(g.rightThumbstickButton.pressed, Key::BackCam, Key::Count), on(g.leftShoulder.pressed, Key::IndL, Key::Prev), on(g.rightShoulder.pressed, Key::IndR, Key::Next), on(g.buttonMenu.pressed, Key::Pause, Key::Back);
}

/** key words of a test script */
static Key word(const std::string &s) {
  static const std::unordered_map<std::string, Key> M = {{"up", Key::Up}, {"down", Key::Down}, {"left", Key::Left}, {"right", Key::Right}, {"hand", Key::Hand}, {"lookl", Key::LookL}, {"lookr", Key::LookR}, {"lookb", Key::LookB}, {"horn", Key::Horn}, {"shift", Key::Shift}, {"q", Key::IndL}, {"e", Key::IndR}, {"lights", Key::Lights}, {"high", Key::High}, {"c", Key::Camera}, {"r", Key::Reset}, {"f", Key::Leave}, {"i", Key::Ignition}, {"esc", Key::Pause}, {"enter", Key::Enter}, {"t", Key::Time}, {"y", Key::Weather}, {"h", Key::Help}, {"rev", Key::Reverse}, {"o", Key::BackCam}, {"j", Key::Job}, {"next", Key::Next}, {"prev", Key::Prev}};
  auto i = M.find(s);
  if (i == M.end()) fprintf(stderr, "unknown key %s\n", s.c_str()), exit(2);
  return i->second;
}
static int play(const std::string &script, const std::string &assets, uint32_t w, uint32_t h, float scale) {
  G.init(nullptr, w, h, assets);
  G.uiInit();
  game.init(assets);
  float dt = 1 / 60.f;
  auto run = [&](double sec) {
    for (double t = 0; t < sec; t += dt) {
      game.frame(dt, w / scale, h / scale, scale);
      G.engine->flushAndWait();
    }
  };
  while (game.loading()) run(dt);
  std::stringstream s(script);
  std::string c;
  while (std::getline(s, c, ';')) {
    std::stringstream q(c);
    std::string a, b, v;
    q >> a >> b >> v;
    if (a == "wait") run(atof(b.c_str()));
    else if (a == "tap") game.key(word(b), true), run(dt), game.key(word(b), false), run(dt);
    else if (a == "hold") game.key(word(b), true);
    else if (a == "free") game.key(word(b), false);
    else if (a == "mouse") ImGui::GetIO().AddMousePosEvent((float)atof(b.c_str()), (float)atof(v.c_str())), run(.3);
    else if (a == "click") ImGui::GetIO().AddMouseButtonEvent(0, true), run(dt), ImGui::GetIO().AddMouseButtonEvent(0, false), run(dt);
    else if (a == "shot") game.shot = b, run(dt);
    else if (a == "cam") game.setCamera(atoi(b.c_str())), run(.6);
    else if (a == "lesson") game.startDrive(atoi(b.c_str()));
    else if (a == "page") game.openPage(atoi(b.c_str()));
    else if (a == "set") {
      auto &S = game.set;
      int x = atoi(v.c_str());
      if (b == "vehicle") S.vehicle = x, S.colour = 0;
      else if (b == "colour") S.colour = x;
      else if (b == "lhd") S.lhd = x;
      else if (b == "time") S.time = x;
      else if (b == "weather") S.weather = x;
      else if (b == "traffic") S.traffic = x;
      else if (b == "people") S.people = x;
      else if (b == "quality") S.quality = x, G.setQuality(x);
      else if (b == "ja") S.ja = ui::ja = x;
      else if (b == "manual") S.manual = x;
      else if (b == "place") S.place = x;
      else if (b == "bare") game.bare = x;
    } else if (a == "at") { // put the car: x z yaw
      std::string yw;
      q >> yw;
      auto &car = game.drive()->car;
      car.pos = {atof(b.c_str()), atof(v.c_str())}, car.yaw = atof(yw.c_str()), car.vx = car.vy = 0;
      game.drive()->prev = {car.pos.x, car.pos.z, car.yaw};
      game.setCamera(game.set.camera);
    } else if (a == "foot") { // stand here on foot: x z yaw
      std::string yw;
      q >> yw;
      auto &d = *game.drive();
      d.walking = true, d.walker.pos = {atof(b.c_str()), atof(v.c_str())}, d.walker.yaw = atof(yw.c_str());
    } else if (a == "meet") { // on foot, face to face with somebody, this far apart
      auto &d = *game.drive();
      for (auto &p : d.people.peds)
        if (p.mode == sim::PedMode::Walk && p.kind == sim::PedKind::Adult && !p.distracted) {
          d.walking = true, d.walker.pos = p.pose.p() + sim::fwd(p.pose.yaw) * atof(b.c_str()), d.walker.yaw = p.pose.yaw + sim::PI;
          break;
        }
    } else if (a == "works") { // drive up to the first roadworks
      auto &d = *game.drive();
      auto &c = d.cones[0], &e = d.cones[1];
      double y = sim::yawOf(e.pos - c.pos);
      d.car.pos = c.pos - sim::fwd(y) * atof(b.c_str()) + sim::leftOfYaw(y) * -1.3, d.car.yaw = y, d.car.vx = d.car.vy = 0, d.prev = {d.car.pos.x, d.car.pos.z, y};
      game.setCamera(game.set.camera);
    } else if (a == "rig") { // a pretend wheel: rig new 046d:c24f · rig axis 0 -0.5 · rig button 4 1
      static std::vector<sim::RawPad> rigs;
      std::string x;
      if (b == "new") rigs.push_back({v, "Test wheel"});
      else q >> x;
      if (b == "axis") rigs.back().axis[atoi(v.c_str())] = (float)atof(x.c_str()), rigs.back().has[atoi(v.c_str())] = true;
      if (b == "button") rigs.back().button[atoi(v.c_str())] = atoi(x.c_str());
      game.hardware(rigs, dt), run(dt);
    } else if (a == "signal") { // wait until the crossing beside you shows 0 red, 1 flashing, 2 green
      for (int i = 0; i < 60 * 90 && game.drive()->walkSignal != atoi(b.c_str()); i++) game.drive()->step(), game.drive()->step();
    } else if (a == "speed") game.drive()->car.vx = atof(b.c_str());
    else if (a == "info") {
      auto &d = *game.drive();
      printf("pos %.1f %.1f yaw %.2f  %.1f km/h gear %s  points %d fines %d hits %d  score %d status %d step %d\n", d.car.pos.x, d.car.pos.z, d.car.yaw, d.car.speed() * 3.6, d.gear().c_str(), d.points, d.fines, d.collisions, d.course.score, d.course.status, d.course.step);
      fflush(stdout);
    } else if (a == "pass") game.drive()->course.status = 1;
    else if (a == "memory") {
      task_vm_info_data_t ti;
      mach_msg_type_number_t c = TASK_VM_INFO_COUNT;
      task_info(mach_task_self(), TASK_VM_INFO, (task_info_t)&ti, &c);
      printf("memory %.0f MB\n", ti.phys_footprint / 1e6), fflush(stdout);
    } else if (!a.empty()) fprintf(stderr, "unknown word %s\n", a.c_str()), exit(2);
  }
  fflush(stdout);
  _exit(0);
}

int main(int argc, char **argv) {
  utils::Panic::setPanicHandler([](void *, utils::Panic const &p) { fprintf(stderr, "PANIC %s in %s:%d\n", p.getReason(), p.getFunction(), p.getLine()); }, nullptr);
  @autoreleasepool {
    double autoRun = 0; // --auto 20: drive by itself for 20 s, tell the speed, close (a check of the real window)
    std::string assets = [NSBundle.mainBundle.resourcePath stringByAppendingPathComponent:@"assets"].UTF8String, script;
    uint32_t w = 1600, h = 900;
    float scale = 1;
    for (int i = 1; i + 1 < argc; i++) {
      std::string a = argv[i];
      if (a == "--assets") assets = argv[++i];
      else if (a == "--play") script = argv[++i];
      else if (a == "--auto") autoRun = atof(argv[++i]);
      else if (a == "--size") sscanf(argv[++i], "%ux%u@%f", &w, &h, &scale);
    }
    IMGUI_CHECKVERSION();
    ImGui::CreateContext();
    ImGui::GetIO().IniFilename = nullptr;
    if (!script.empty()) return play(script, assets, w, h, scale);

    [NSApplication sharedApplication];
    [NSApp setActivationPolicy:NSApplicationActivationPolicyRegular];
    Delegate *del = [Delegate new];
    NSApp.delegate = del;
    NSMenu *bar = [NSMenu new], *m = [NSMenu new];
    NSMenuItem *it = [NSMenuItem new];
    [m addItemWithTitle:@"Hide MICHI" action:@selector(hide:) keyEquivalent:@"h"];
    [m addItemWithTitle:@"Full Screen" action:@selector(toggleFullScreen:) keyEquivalent:@"f"];
    [m addItemWithTitle:@"Quit MICHI" action:@selector(terminate:) keyEquivalent:@"q"];
    it.submenu = m;
    [bar addItem:it];
    NSApp.mainMenu = bar;
    NSRect sc = NSScreen.mainScreen.visibleFrame;
    double ww = std::min(1440.0, sc.size.width * .92), hh = std::min(ww * .625, sc.size.height * .92);
    NSWindow *win = [[NSWindow alloc] initWithContentRect:NSMakeRect(0, 0, ww, hh) styleMask:NSWindowStyleMaskTitled | NSWindowStyleMaskClosable | NSWindowStyleMaskMiniaturizable | NSWindowStyleMaskResizable backing:NSBackingStoreBuffered defer:NO];
    win.title = @"MICHI 道";
    win.releasedWhenClosed = NO;
    win.delegate = del;
    win.minSize = NSMakeSize(960, 600);
    win.collectionBehavior = NSWindowCollectionBehaviorFullScreenPrimary;
    win.acceptsMouseMovedEvents = YES;
    win.backgroundColor = NSColor.blackColor;
    GameView *view = [[GameView alloc] initWithFrame:NSMakeRect(0, 0, ww, hh)];
    view.wantsLayer = YES;
    win.contentView = view;
    [win makeFirstResponder:view];
    [win center];
    [win makeKeyAndOrderFront:nil];
    [NSApp finishLaunching];
    [NSApp activateIgnoringOtherApps:YES];
    CAMetalLayer *layer = (CAMetalLayer *)view.layer;
    layer.opaque = YES;
    auto fit = [&] {
      float s = (float)win.backingScaleFactor;
      NSSize z = view.bounds.size;
      uint32_t a = (uint32_t)std::max(320.0, z.width * s), b = (uint32_t)std::max(200.0, z.height * s);
      if (a != w || b != h || layer.contentsScale != s) layer.contentsScale = s, layer.drawableSize = CGSizeMake(w = a, h = b), G.resize(w, h);
      return s;
    };
    w = (uint32_t)(ww * win.backingScaleFactor), h = (uint32_t)(hh * win.backingScaleFactor);
    layer.contentsScale = win.backingScaleFactor, layer.drawableSize = CGSizeMake(w, h);
    G.init((__bridge void *)layer, w, h, assets);
    G.uiInit();
    game.init(assets);
    sound.init(assets);
    game.onFullscreen = [win](bool on) { if (on != ((win.styleMask & NSWindowStyleMaskFullScreen) != 0)) [win toggleFullScreen:nil]; };
    if (game.set.fullscreen) [win toggleFullScreen:nil];
    // One frame per refresh of the screen
    dispatch_semaphore_t beat = dispatch_semaphore_create(0);
#pragma clang diagnostic push
#pragma clang diagnostic ignored "-Wdeprecated-declarations"
    CVDisplayLinkRef link;
    CVDisplayLinkCreateWithActiveCGDisplays(&link);
    CVDisplayLinkSetOutputCallback(link, [](CVDisplayLinkRef, const CVTimeStamp *, const CVTimeStamp *, CVOptionFlags, CVOptionFlags *, void *p) -> CVReturn { dispatch_semaphore_signal((__bridge dispatch_semaphore_t)p); return kCVReturnSuccess; }, (__bridge void *)beat);
    CVDisplayLinkStart(link);
#pragma clang diagnostic pop
    double last = nowSeconds(), began = 0, told = 0;
    // The menus draw their own pointer and driving needs none, so the Mac's is hidden while it is over the game
    bool hidden = false;
    auto pointer = [&] {
      NSPoint p = [win convertPointFromScreen:NSEvent.mouseLocation];
      bool want = NSApp.active && win.keyWindow && NSPointInRect([view convertPoint:p fromView:nil], view.bounds);
      if (want != hidden) (hidden = want) ? [NSCursor hide] : [NSCursor unhide];
      if (!want) ImGui::GetIO().AddMousePosEvent(-99, -99);
    };
    while (!game.quit) {
      @autoreleasepool {
        while (NSEvent *e = [NSApp nextEventMatchingMask:NSEventMaskAny untilDate:nil inMode:NSDefaultRunLoopMode dequeue:YES]) {
          [NSApp sendEvent:e];
          if (e.type == NSEventTypeKeyDown || e.type == NSEventTypeKeyUp) [NSApp updateWindows];
        }
        pointer();
        if (win.isMiniaturized || !(win.occlusionState & NSWindowOcclusionStateVisible)) { // nobody is looking: rest
          [NSThread sleepForTimeInterval:.1];
          last = nowSeconds();
          continue;
        }
        dispatch_semaphore_wait(beat, dispatch_time(DISPATCH_TIME_NOW, 60 * NSEC_PER_MSEC));
        while (dispatch_semaphore_wait(beat, DISPATCH_TIME_NOW) == 0) {}
        controller();
        float s = fit();
        double now = nowSeconds();
        game.hardware(rawPads(), (float)(now - last));
        if (game.wheel.on) wheelSpring(game.wheel.device, game.wheelForce());
        game.frame((float)(now - last), w / s, h / s, s);
        last = now;
        if (autoRun > 0 && !game.loading()) {
          if (!began) began = told = now, logLine("ready"), game.startDrive(-1), game.key(Key::Up, true);
          if (now - told > .5) told = now, logLine("%.1f s: %.0f fps at %u x %u", now - began, game.fps, w, h);
          if (now - began > autoRun / 2) game.setCamera(0);
          if (now - began > autoRun) game.quit = true;
        }
      }
    }
    if (hidden) [NSCursor unhide];
    if (autoRun <= 0) game.set.save(); // a check leaves the player’s settings alone
    sound.hush();
    _exit(0); // the system frees the rest at once
  }
}
