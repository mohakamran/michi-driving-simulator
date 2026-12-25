// The browser side: canvas, keyboard, mouse, game controller.
#include "game.h"
#include "hid.h"
#include "platform.h"
#include <emscripten.h>
#include <emscripten/html5.h>
#include <utils/Panic.h>

static Game game;
static uint32_t w = 0, h = 0;
static float s = 1;
static const std::unordered_map<std::string, Key> KEYS = {
    {"KeyW", Key::Up}, {"ArrowUp", Key::Up}, {"KeyS", Key::Down}, {"ArrowDown", Key::Down}, {"KeyA", Key::Left}, {"ArrowLeft", Key::Left}, {"KeyD", Key::Right}, {"ArrowRight", Key::Right}, {"Space", Key::Hand}, {"KeyZ", Key::LookL}, {"KeyX", Key::LookR}, {"KeyG", Key::LookB}, {"KeyU", Key::Horn},
    {"KeyQ", Key::IndL}, {"KeyE", Key::IndR}, {"KeyL", Key::Lights}, {"KeyK", Key::High}, {"KeyC", Key::Camera}, {"KeyR", Key::Reset}, {"Backspace", Key::Reverse}, {"Period", Key::GearUp}, {"Comma", Key::GearDown}, {"KeyF", Key::Leave}, {"KeyI", Key::Ignition}, {"KeyM", Key::Map},
    {"KeyT", Key::Time}, {"KeyY", Key::Weather}, {"Escape", Key::Pause}, {"KeyP", Key::Pause}, {"Enter", Key::Enter}, {"KeyN", Key::Mute}, {"KeyH", Key::Help}, {"F12", Key::Shot}, {"KeyO", Key::BackCam}, {"KeyJ", Key::Job}, {"ShiftLeft", Key::Shift}, {"ShiftRight", Key::Shift}};

std::vector<sim::RawPad> rawPads() { return {}; } // a steering wheel's pedals and buttons need the desktop game
void wheelSpring(const std::string &, float) {}

static void controller() {
  EmscriptenGamepadEvent g;
  if (emscripten_sample_gamepad_data() != EMSCRIPTEN_RESULT_SUCCESS || emscripten_get_num_gamepads() < 1 || emscripten_get_gamepad_status(0, &g) != EMSCRIPTEN_RESULT_SUCCESS || !g.connected || strcmp(g.mapping, "standard")) return game.padInput(false, 0, 0, 0);
  auto stick = [](double v) { return std::abs(v) < .12 ? 0.f : (float)((v - std::copysign(.12, v)) / .88); };
  float sx = stick(g.axis[0]), sy = -stick(g.axis[1]);
  game.padInput(true, sx, (float)g.analogButton[7], (float)g.analogButton[6]);
  static bool was[16];
  int i = 0;
  auto on = [&](bool down, Key drive, Key menu) {
    bool &o = was[i++];
    if (down != o) game.key(game.playing() ? drive : menu, down), o = down;
  };
  auto B = [&](int b) { return b < g.numButtons && g.digitalButton[b]; };
  bool m = !game.playing();
  on(B(12) || (m && sy > .6f), Key::Lights, Key::Up), on(B(13) || (m && sy < -.6f), Key::Lights, Key::Down);
  on(B(14) || (m && sx < -.6f), Key::LookL, Key::Left), on(B(15) || (m && sx > .6f), Key::LookR, Key::Right);
  on(B(0), Key::Hand, Key::Enter), on(B(1), Key::Reverse, Key::Back), on(B(2), Key::Camera, Key::Camera), on(B(3), Key::Leave, Key::Help);
  on(B(11), Key::BackCam, Key::Count), on(B(4), Key::IndL, Key::Prev), on(B(5), Key::IndR, Key::Next), on(B(9), Key::Pause, Key::Back);
}
static void fit(bool first) {
  double cw = 0, ch = 0;
  emscripten_get_element_css_size("#game", &cw, &ch);
  // Fast: one point for each screen point; otherwise up to the screen's real ones
  s = (float)std::min(emscripten_get_device_pixel_ratio(), game.set.quality == 2 ? 2. : game.set.quality == 1 ? 1.25 : 1.);
  uint32_t a = (uint32_t)std::max(320., cw * s), b = (uint32_t)std::max(200., ch * s);
  if (a == w && b == h) return;
  w = a, h = b;
  emscripten_set_canvas_element_size("#game", (int)w, (int)h);
  if (!first) G.resize(w, h);
}
EM_JS(void, keep, (), { Module.keepSettings(); });
EM_JS(void, tell, (double fps, double mb, int playing, int ready), { Module.state = {fps, mb, playing: !!playing, ready: !!ready}; });
static void frame() {
  static double last = nowSeconds(), kept = 0;
  double now = nowSeconds();
  fit(false);
  controller();
  game.hardware({}, (float)(now - last));
  game.frame((float)(now - last), (float)w / s, (float)h / s, s);
  G.engine->execute();
  last = now;
  if (now - kept > 2) kept = now, keep(), tell(game.fps, memoryMB(), game.playing(), !game.loading());
  if (game.quit) game.quit = false, game.set.save(), sound.hush(), keep(), emscripten_run_script("location.href='/'");
}
int main() {
  utils::Panic::setPanicHandler([](void *, utils::Panic const &p) { fprintf(stderr, "PANIC %s in %s:%d\n", p.getReason(), p.getFunction(), p.getLine()); }, nullptr);
  EmscriptenWebGLContextAttributes a;
  emscripten_webgl_init_context_attributes(&a);
  a.majorVersion = 2, a.alpha = false, a.depth = true, a.antialias = false, a.powerPreference = EM_WEBGL_POWER_PREFERENCE_HIGH_PERFORMANCE;
  EMSCRIPTEN_WEBGL_CONTEXT_HANDLE gl = emscripten_webgl_create_context("#game", &a);
  if (gl <= 0) return emscripten_run_script("Module.sorry('webgl')"), 1;
  emscripten_webgl_make_context_current(gl);
  IMGUI_CHECKVERSION();
  ImGui::CreateContext();
  ImGui::GetIO().IniFilename = nullptr;
  game.set.quality = 0;
  fit(true);
  G.init((void *)1, w, h, "/assets");
  G.uiInit();
  game.init("/assets");
  sound.init("/assets");
  game.onFullscreen = [](bool on) { emscripten_run_script(on ? "document.documentElement.requestFullscreen?.().catch(() => {})" : "document.fullscreenElement && document.exitFullscreen()"); };
  auto key = [](int type, const EmscriptenKeyboardEvent *e, void *) -> bool {
    if (e->ctrlKey || e->metaKey) return false;
    auto i = KEYS.find(e->code);
    if (i == KEYS.end()) return false;
    if (type == EMSCRIPTEN_EVENT_KEYUP) game.key(i->second, false);
    else if (!e->repeat || !game.playing()) game.key(i->second, true);
    return true;
  };
  emscripten_set_keydown_callback(EMSCRIPTEN_EVENT_TARGET_WINDOW, nullptr, true, key);
  emscripten_set_keyup_callback(EMSCRIPTEN_EVENT_TARGET_WINDOW, nullptr, true, key);
  auto away = [](int, const EmscriptenFocusEvent *, void *) -> bool { for (int k = 0; k <= (int)Key::Horn; k++) game.key((Key)k, false); return false; };
  emscripten_set_blur_callback(EMSCRIPTEN_EVENT_TARGET_WINDOW, nullptr, true, away);
  auto mouse = [](int type, const EmscriptenMouseEvent *e, void *) -> bool {
    auto &io = ImGui::GetIO();
    if (type == EMSCRIPTEN_EVENT_MOUSEMOVE && e->buttons) game.look((float)e->movementX, (float)e->movementY);
    io.AddMousePosEvent((float)e->targetX, (float)e->targetY);
    if (type != EMSCRIPTEN_EVENT_MOUSEMOVE && e->button == 0) io.AddMouseButtonEvent(0, type == EMSCRIPTEN_EVENT_MOUSEDOWN);
    return false;
  };
  emscripten_set_mousemove_callback("#game", nullptr, true, mouse);
  emscripten_set_mousedown_callback("#game", nullptr, true, mouse);
  emscripten_set_mouseup_callback("#game", nullptr, true, mouse);
  auto roll = [](int, const EmscriptenWheelEvent *e, void *) -> bool { ImGui::GetIO().MouseWheel -= (float)(e->deltaMode ? e->deltaY : e->deltaY / 60); return true; };
  emscripten_set_wheel_callback("#game", nullptr, true, roll);
  auto touch = [](int type, const EmscriptenTouchEvent *e, void *) -> bool {
    auto &io = ImGui::GetIO();
    if (e->numTouches) io.AddMousePosEvent((float)e->touches[0].targetX, (float)e->touches[0].targetY);
    io.AddMouseButtonEvent(0, type == EMSCRIPTEN_EVENT_TOUCHSTART);
    return true;
  };
  emscripten_set_touchstart_callback("#game", nullptr, true, touch);
  emscripten_set_touchend_callback("#game", nullptr, true, touch);
  emscripten_set_main_loop(frame, 0, false);
  return 0;
}
