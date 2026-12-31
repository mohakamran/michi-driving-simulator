// The Mac side: window, keyboard, mouse, game controller. With --play it runs a written script instead, for tests.
#import <Cocoa/Cocoa.h>
#import <CoreHaptics/CoreHaptics.h>
#import <GameController/GameController.h>
#import <CoreVideo/CoreVideo.h>
#import <QuartzCore/CAMetalLayer.h>
#include "game.h"
#include "hid.h"
#include "script.h"
#include <utils/Panic.h>

static Game game;
static const std::unordered_map<int, Key> KEYS = {
    {13, Key::Up}, {126, Key::Up}, {1, Key::Down}, {125, Key::Down}, {0, Key::Left}, {123, Key::Left}, {2, Key::Right}, {124, Key::Right}, {49, Key::Hand}, {6, Key::LookL}, {7, Key::LookR}, {5, Key::LookB}, {32, Key::Horn},
    {12, Key::IndL}, {14, Key::IndR}, {37, Key::Lights}, {40, Key::High}, {8, Key::Camera}, {15, Key::Reset}, {51, Key::Reverse}, {47, Key::GearUp}, {43, Key::GearDown}, {3, Key::Leave}, {34, Key::Ignition}, {46, Key::Map},
    {17, Key::Time}, {16, Key::Weather}, {53, Key::Pause}, {35, Key::BackCam}, {36, Key::Enter}, {76, Key::Enter}, {45, Key::Mute}, {4, Key::Help}, {111, Key::Shot}, {31, Key::BackCam}, {38, Key::Job}};

@interface GameView : NSView <NSTextInputClient>
@end
@implementation GameView
- (BOOL)acceptsFirstResponder { return YES; }
- (BOOL)wantsUpdateLayer { return YES; }
- (CALayer *)makeBackingLayer { return [CAMetalLayer layer]; }
- (void)keyDown:(NSEvent *)e {
  if (e.modifierFlags & NSEventModifierFlagCommand) return;
  if (game.typing()) { // a name: letters go to the input method, so Japanese works as well
    const unsigned short k = e.keyCode;
    const bool move = k == 36 || k == 76 || k == 53 || (k >= 123 && k <= 126);
    if (!game.composing.empty() || !move) return [self interpretKeyEvents:@[ e ]];
  }
  auto i = KEYS.find(e.keyCode);
  if (i != KEYS.end() && (!e.isARepeat || !game.playing())) game.key(i->second, true);
}
- (void)keyUp:(NSEvent *)e {
  auto i = KEYS.find(e.keyCode);
  if (i != KEYS.end()) game.key(i->second, false);
}
- (void)insertText:(id)s replacementRange:(NSRange)r { game.composing.clear(), game.type([s isKindOfClass:NSAttributedString.class] ? [s string].UTF8String : [s UTF8String]); }
- (void)setMarkedText:(id)s selectedRange:(NSRange)a replacementRange:(NSRange)r { game.composing = [s isKindOfClass:NSAttributedString.class] ? [s string].UTF8String : [s UTF8String]; }
- (void)unmarkText { if (!game.composing.empty()) { std::string s = game.composing; game.composing.clear(), game.type(s); } }
- (BOOL)hasMarkedText { return !game.composing.empty(); }
- (NSRange)markedRange { return game.composing.empty() ? NSMakeRange(NSNotFound, 0) : NSMakeRange(0, @(game.composing.c_str()).length); }
- (NSRange)selectedRange { return NSMakeRange(0, 0); }
- (NSArray<NSAttributedStringKey> *)validAttributesForMarkedText { return @[]; }
- (NSAttributedString *)attributedSubstringForProposedRange:(NSRange)r actualRange:(NSRangePointer)a { return nil; }
- (NSUInteger)characterIndexForPoint:(NSPoint)p { return NSNotFound; }
- (NSRect)firstRectForCharacterRange:(NSRange)r actualRange:(NSRangePointer)a { NSSize z = self.bounds.size; return [self.window convertRectToScreen:[self convertRect:NSMakeRect(z.width / 2 - 200, z.height / 2, 200, 30) toView:nil]]; }
- (void)doCommandBySelector:(SEL)c { if (c == @selector(deleteBackward:)) game.type("\b"); }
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
- (NSApplicationTerminateReply)applicationShouldTerminate:(NSApplication *)a { game.askQuit(); return NSTerminateCancel; }
- (BOOL)windowShouldClose:(NSWindow *)w { game.askQuit(); return NO; }
- (void)windowDidResignKey:(NSNotification *)n { for (int k = 0; k <= (int)Key::Shift; k++) game.key((Key)k, false); }
@end

/** The motors of a controller: one long vibration, made stronger and weaker. */
static void rumble() {
  static CHHapticEngine *engine;
  static id<CHHapticPatternPlayer> player;
  static GCController *whose;
  static float was = 0;
  static double tried = 0;
  const float now = std::min(1.f, std::max(game.rumbleLow, game.rumbleHigh * .7f));
  GCController *c = GCController.current;
  if (c != whose) whose = c, engine = nil, player = nil, was = 0, tried = 0;
  if (!c.haptics || (now < .03f && was < .03f)) return;
  if (!player) {
    if (nowSeconds() - tried < 3) return;
    tried = nowSeconds();
    engine = [c.haptics createEngineWithLocality:GCHapticsLocalityDefault];
    if (!engine || ![engine startAndReturnError:nil]) return void(engine = nil);
    CHHapticEvent *e = [[CHHapticEvent alloc] initWithEventType:CHHapticEventTypeHapticContinuous parameters:@[[[CHHapticEventParameter alloc] initWithParameterID:CHHapticEventParameterIDHapticIntensity value:1]] relativeTime:0 duration:GCHapticDurationInfinite];
    CHHapticPattern *p = [[CHHapticPattern alloc] initWithEvents:@[e] parameters:@[] error:nil];
    player = p ? [engine createPlayerWithPattern:p error:nil] : nil;
    if (!player) return;
    was = 0;
  }
  if (now >= .03f && was < .03f) [player startAtTime:0 error:nil];
  if (now < .03f) [player stopAtTime:0 error:nil];
  else if (std::abs(now - was) > .03f) [player sendParameters:@[[[CHHapticDynamicParameter alloc] initWithParameterID:CHHapticDynamicParameterIDHapticIntensityControl value:now relativeTime:0]] atTime:0 error:nil];
  else return;
  was = now;
}
static void controller() {
  GCExtendedGamepad *g = GCController.current.extendedGamepad;
  if (!g) return game.padInput(false, 0, 0, 0);
  game.padInput(true, g.leftThumbstick.xAxis.value, g.rightTrigger.value, g.leftTrigger.value);
  static bool was[16];
  int i = 0;
  auto on = [&](bool down, Key drive, Key menu) {
    bool &w = was[i++];
    if (down != w) game.fromPad = true, game.key(game.playing() ? drive : menu, down), game.fromPad = false, w = down;
  };
  float y = g.leftThumbstick.yAxis.value, x = g.leftThumbstick.xAxis.value;
  bool m = !game.playing();
  on(g.dpad.up.pressed || (m && y > .6f), Key::Lights, Key::Up), on(g.dpad.down.pressed || (m && y < -.6f), Key::Lights, Key::Down);
  on(g.dpad.left.pressed || (m && x < -.6f), Key::LookL, Key::Left), on(g.dpad.right.pressed || (m && x > .6f), Key::LookR, Key::Right);
  on(g.buttonA.pressed, Key::Hand, Key::Enter), on(g.buttonB.pressed, Key::Reverse, Key::Back), on(g.buttonX.pressed, Key::Camera, Key::Camera), on(g.buttonY.pressed, Key::Leave, Key::Help);
  on(g.rightThumbstickButton.pressed, Key::BackCam, Key::Count), on(g.leftShoulder.pressed, Key::IndL, Key::Prev), on(g.rightShoulder.pressed, Key::IndR, Key::Next), on(g.buttonMenu.pressed, Key::Pause, Key::Back);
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
    if (!script.empty()) return play(game, script, assets, w, h, scale);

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
        rumble();
        last = now;
        if (autoRun > 0 && !game.loading()) {
          if (!began) began = told = now, logLine("ready"), game.set.prepare = 0, game.startDrive(-1), game.key(Key::Up, true);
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
