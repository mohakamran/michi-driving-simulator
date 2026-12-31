// The Windows side: window, keyboard, mouse, game controller. With --play it runs a written script instead, for tests.
#include "game.h"
#include "hid.h"
#include "script.h"
#include <windows.h>
#include <dbghelp.h>
#include <windowsx.h>
#include <objbase.h>
#include <shellapi.h>
#include <xinput.h>
#include <utils/Panic.h>
void hidStart(HWND w);
void hidInput(HRAWINPUT in);
void hidChange(bool came, HANDLE h);

static Game game;
static const std::unordered_map<int, Key> KEYS = {
    {'W', Key::Up}, {VK_UP, Key::Up}, {'S', Key::Down}, {VK_DOWN, Key::Down}, {'A', Key::Left}, {VK_LEFT, Key::Left}, {'D', Key::Right}, {VK_RIGHT, Key::Right}, {VK_SPACE, Key::Hand}, {'Z', Key::LookL}, {'X', Key::LookR}, {'G', Key::LookB}, {'U', Key::Horn},
    {'Q', Key::IndL}, {'E', Key::IndR}, {'L', Key::Lights}, {'K', Key::High}, {'C', Key::Camera}, {'R', Key::Reset}, {VK_BACK, Key::Reverse}, {VK_OEM_PERIOD, Key::GearUp}, {VK_OEM_COMMA, Key::GearDown}, {'F', Key::Leave}, {'I', Key::Ignition}, {'M', Key::Map},
    {'T', Key::Time}, {'Y', Key::Weather}, {VK_ESCAPE, Key::Pause}, {'P', Key::BackCam}, {VK_RETURN, Key::Enter}, {'N', Key::Mute}, {'H', Key::Help}, {VK_F12, Key::Shot}, {'O', Key::BackCam}, {'J', Key::Job}, {VK_SHIFT, Key::Shift}};
static bool minimised = false, full = false;
static POINT held;
static WINDOWPLACEMENT place{sizeof place};

static void fullscreen(HWND w, bool on) {
  if (on == full) return;
  full = on;
  LONG_PTR st = GetWindowLongPtrA(w, GWL_STYLE);
  if (on) {
    MONITORINFO m{};
    m.cbSize = sizeof m;
    GetWindowPlacement(w, &place), GetMonitorInfoA(MonitorFromWindow(w, MONITOR_DEFAULTTONEAREST), &m);
    SetWindowLongPtrA(w, GWL_STYLE, st & ~WS_OVERLAPPEDWINDOW);
    SetWindowPos(w, HWND_TOP, m.rcMonitor.left, m.rcMonitor.top, m.rcMonitor.right - m.rcMonitor.left, m.rcMonitor.bottom - m.rcMonitor.top, SWP_FRAMECHANGED | SWP_NOOWNERZORDER);
  } else {
    SetWindowLongPtrA(w, GWL_STYLE, st | WS_OVERLAPPEDWINDOW), SetWindowPlacement(w, &place);
    SetWindowPos(w, nullptr, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOZORDER | SWP_FRAMECHANGED);
  }
}
static LRESULT CALLBACK proc(HWND w, UINT m, WPARAM a, LPARAM b) {
  if (!ImGui::GetCurrentContext()) return DefWindowProcW(w, m, a, b);
  auto &io = ImGui::GetIO();
  float s = (float)GetDpiForWindow(w) / 96;
  switch (m) {
  case WM_KEYDOWN: {
    if (a == VK_F11) return fullscreen(w, !full), game.set.fullscreen = full, 0;
    if (game.typing() && a != VK_RETURN && a != VK_ESCAPE && (a < VK_LEFT || a > VK_DOWN)) return 0; // letters arrive as WM_CHAR
    auto i = KEYS.find((int)a);
    if (i != KEYS.end() && (!(b & 1 << 30) || !game.playing())) game.key(i->second, true);
    return 0;
  }
  case WM_CHAR: {
    static wchar_t high = 0;
    if (!game.typing()) return 0;
    if (a == 8) return game.type("\b"), 0;
    if (a >= 0xd800 && a < 0xdc00) return high = (wchar_t)a, 0;
    if (a < 32) return 0;
    wchar_t u[2] = {high ? high : (wchar_t)a, (wchar_t)a};
    char o[8] = {};
    WideCharToMultiByte(CP_UTF8, 0, u, high ? 2 : 1, o, 7, nullptr, nullptr), high = 0;
    game.type(o);
    return 0;
  }
  case WM_KEYUP: {
    auto i = KEYS.find((int)a);
    if (i != KEYS.end()) game.key(i->second, false);
    return 0;
  }
  case WM_SYSKEYDOWN:
    if (a == VK_RETURN) return fullscreen(w, !full), game.set.fullscreen = full, 0;
    break;
  case WM_SYSCOMMAND:
    if ((a & 0xfff0) == SC_KEYMENU) return 0; // Alt must not stop the game
    break;
  case WM_KILLFOCUS:
    for (int k = 0; k <= (int)Key::Shift; k++) game.key((Key)k, false);
    return 0;
  case WM_MOUSEMOVE: {
    POINT p{GET_X_LPARAM(b), GET_Y_LPARAM(b)};
    if (a & (MK_LBUTTON | MK_RBUTTON)) game.look((float)(p.x - held.x) / s, (float)(p.y - held.y) / s);
    held = p;
    io.AddMousePosEvent((float)p.x / s, (float)p.y / s);
    TRACKMOUSEEVENT t{sizeof t, TME_LEAVE, w, 0};
    TrackMouseEvent(&t);
    return 0;
  }
  case WM_MOUSELEAVE: io.AddMousePosEvent(-99, -99); return 0;
  case WM_LBUTTONDOWN: SetCapture(w), held = {GET_X_LPARAM(b), GET_Y_LPARAM(b)}, io.AddMouseButtonEvent(0, true); return 0;
  case WM_LBUTTONUP: ReleaseCapture(), io.AddMouseButtonEvent(0, false); return 0;
  case WM_RBUTTONDOWN: SetCapture(w), held = {GET_X_LPARAM(b), GET_Y_LPARAM(b)}; return 0;
  case WM_RBUTTONUP: ReleaseCapture(); return 0;
  case WM_MOUSEWHEEL: io.MouseWheel += (float)GET_WHEEL_DELTA_WPARAM(a) / WHEEL_DELTA; return 0;
  case WM_SETCURSOR: // the menus draw their own hand, and driving needs none
    if (LOWORD(b) == HTCLIENT) return SetCursor(nullptr), TRUE;
    break;
  case WM_INPUT: hidInput((HRAWINPUT)b); break;
  case WM_INPUT_DEVICE_CHANGE: hidChange(a == GIDC_ARRIVAL, (HANDLE)b); return 0;
  case WM_SIZE: minimised = a == SIZE_MINIMIZED; return 0;
  case WM_GETMINMAXINFO: ((MINMAXINFO *)b)->ptMinTrackSize = {(LONG)(960 * s), (LONG)(600 * s)}; return 0;
  case WM_DPICHANGED: {
    auto *r = (RECT *)b;
    SetWindowPos(w, nullptr, r->left, r->top, r->right - r->left, r->bottom - r->top, SWP_NOZORDER | SWP_NOACTIVATE);
    return 0;
  }
  case WM_ERASEBKGND: return 1;
  case WM_CLOSE: game.askQuit(); return 0;
  }
  return DefWindowProcW(w, m, a, b);
}

static void rumble() {
  static WORD was[2] = {};
  const WORD now[2] = {(WORD)(std::min(1.f, game.rumbleLow) * 65535), (WORD)(std::min(1.f, game.rumbleHigh) * 65535)};
  if (now[0] / 2048 == was[0] / 2048 && now[1] / 2048 == was[1] / 2048) return;
  XINPUT_VIBRATION v{now[0], now[1]};
  XInputSetState(0, &v), was[0] = now[0], was[1] = now[1];
}
static void controller() {
  static int empty = 0;
  XINPUT_STATE x{};
  if (empty > 0) return (void)empty--; // asking for a missing one is slow
  if (XInputGetState(0, &x) != ERROR_SUCCESS) return empty = 90, game.padInput(false, 0, 0, 0);
  auto &g = x.Gamepad;
  auto stick = [](SHORT v) { float f = (float)v / 32767; return std::abs(f) < .12f ? 0.f : (f - std::copysign(.12f, f)) / .88f; };
  float sx = stick(g.sThumbLX), sy = stick(g.sThumbLY);
  game.padInput(true, sx, g.bRightTrigger / 255.f, g.bLeftTrigger / 255.f);
  static bool was[16];
  int i = 0;
  auto on = [&](bool down, Key drive, Key menu) {
    bool &o = was[i++];
    if (down != o) game.fromPad = true, game.key(game.playing() ? drive : menu, down), game.fromPad = false, o = down;
  };
  auto B = [&](int b) { return (g.wButtons & b) != 0; };
  bool m = !game.playing();
  on(B(XINPUT_GAMEPAD_DPAD_UP) || (m && sy > .6f), Key::Lights, Key::Up), on(B(XINPUT_GAMEPAD_DPAD_DOWN) || (m && sy < -.6f), Key::Lights, Key::Down);
  on(B(XINPUT_GAMEPAD_DPAD_LEFT) || (m && sx < -.6f), Key::LookL, Key::Left), on(B(XINPUT_GAMEPAD_DPAD_RIGHT) || (m && sx > .6f), Key::LookR, Key::Right);
  on(B(XINPUT_GAMEPAD_A), Key::Hand, Key::Enter), on(B(XINPUT_GAMEPAD_B), Key::Reverse, Key::Back), on(B(XINPUT_GAMEPAD_X), Key::Camera, Key::Camera), on(B(XINPUT_GAMEPAD_Y), Key::Leave, Key::Help);
  on(B(XINPUT_GAMEPAD_RIGHT_THUMB), Key::BackCam, Key::Count), on(B(XINPUT_GAMEPAD_LEFT_SHOULDER), Key::IndL, Key::Prev), on(B(XINPUT_GAMEPAD_RIGHT_SHOULDER), Key::IndR, Key::Next), on(B(XINPUT_GAMEPAD_START), Key::Pause, Key::Back);
}

/** If the game ever stops by a fault: where in the code, on the error output (names need MICHI.pdb beside the game). */
static LONG WINAPI crashed(EXCEPTION_POINTERS *e) {
  const DWORD code = e->ExceptionRecord->ExceptionCode;
  if (code != EXCEPTION_ACCESS_VIOLATION && code != EXCEPTION_STACK_OVERFLOW && code != EXCEPTION_ILLEGAL_INSTRUCTION && code != EXCEPTION_INT_DIVIDE_BY_ZERO && code != 0xC0000374 /* heap */ && code != 0xC0000409) return EXCEPTION_CONTINUE_SEARCH;
  static LONG once = 0;
  if (InterlockedExchange(&once, 1)) return EXCEPTION_CONTINUE_SEARCH;
  fprintf(stderr, "CRASH %08lx at %p, game at %p, stack %p, touching %p\n", code, e->ExceptionRecord->ExceptionAddress, (void *)GetModuleHandleA(nullptr), (void *)e->ContextRecord->Rsp, (void *)(e->ExceptionRecord->NumberParameters > 1 ? e->ExceptionRecord->ExceptionInformation[1] : 0));
  HMODULE in = nullptr; // code that belongs to no file is made while running: shaders, by a graphics driver that draws in software
  if (!GetModuleHandleExA(GET_MODULE_HANDLE_EX_FLAG_FROM_ADDRESS | GET_MODULE_HANDLE_EX_FLAG_UNCHANGED_REFCOUNT, (LPCSTR)e->ExceptionRecord->ExceptionAddress, &in)) fprintf(stderr, "IN GENERATED SHADER CODE\n");
  fflush(stderr);
  HANDLE p = GetCurrentProcess();
  SymSetOptions(SYMOPT_LOAD_LINES | SYMOPT_UNDNAME), SymInitialize(p, nullptr, TRUE);
  CONTEXT c = *e->ContextRecord;
  STACKFRAME64 f{};
  f.AddrPC = {c.Rip, 0, AddrModeFlat}, f.AddrFrame = {c.Rbp, 0, AddrModeFlat}, f.AddrStack = {c.Rsp, 0, AddrModeFlat};
  for (int i = 0; i < 32 && StackWalk64(IMAGE_FILE_MACHINE_AMD64, p, GetCurrentThread(), &f, &c, nullptr, SymFunctionTableAccess64, SymGetModuleBase64, nullptr) && f.AddrPC.Offset; i++) {
    alignas(SYMBOL_INFO) char room[sizeof(SYMBOL_INFO) + 300] = {};
    auto *n = (SYMBOL_INFO *)room;
    n->SizeOfStruct = sizeof(SYMBOL_INFO), n->MaxNameLen = 299;
    DWORD64 off = 0;
    DWORD col = 0;
    IMAGEHLP_LINE64 l{};
    l.SizeOfStruct = sizeof l;
    const bool named = SymFromAddr(p, f.AddrPC.Offset, &off, n), line = SymGetLineFromAddr64(p, f.AddrPC.Offset, &col, &l);
    fprintf(stderr, "  %llx %s %s:%lu\n", (unsigned long long)(f.AddrPC.Offset - SymGetModuleBase64(p, f.AddrPC.Offset)), named ? n->Name : "?", line ? l.FileName : "", line ? l.LineNumber : 0);
  }
  fflush(stderr);
  return EXCEPTION_CONTINUE_SEARCH;
}
int main(int argc, char **argv) {
  ULONG spare = 65536;
  SetThreadStackGuarantee(&spare), AddVectoredExceptionHandler(1, crashed);
  utils::Panic::setPanicHandler([](void *, utils::Panic const &p) { fprintf(stderr, "PANIC %s in %s:%d\n", p.getReason(), p.getFunction(), p.getLine()); }, nullptr);
  CoInitializeEx(nullptr, COINIT_APARTMENTTHREADED);
  CreateMutexW(nullptr, FALSE, L"MICHI-game"); // an update waits until this is gone
  char exe[MAX_PATH * 4] = {};
  GetModuleFileNameA(nullptr, exe, sizeof exe - 1);
  std::string dir = exe, assets, script;
  dir = dir.substr(0, dir.find_last_of("\\/")), assets = dir + "/assets";
  double autoRun = 0; // --auto 20: drive by itself for 20 s, tell the speed, close (a check of the real window)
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

  // Laptops with two graphics chips: see NvOptimusEnablement below
  WNDCLASSW wc{};
  HINSTANCE me = GetModuleHandleW(nullptr);
  wc.style = CS_OWNDC, wc.lpfnWndProc = proc, wc.hInstance = me, wc.hIcon = LoadIconW(me, MAKEINTRESOURCEW(1)), wc.lpszClassName = L"MICHI", wc.hbrBackground = (HBRUSH)GetStockObject(BLACK_BRUSH);
  RegisterClassW(&wc);
  RECT area{};
  SystemParametersInfoW(SPI_GETWORKAREA, 0, &area, 0);
  int aw = area.right - area.left, ah = area.bottom - area.top;
  float s = (float)GetDpiForSystem() / 96;
  int ww = (int)std::min(1440.f * s, (float)aw * .92f), hh = (int)std::min((float)ww * .625f, (float)ah * .92f);
  HWND win = CreateWindowExW(0, L"MICHI", L"MICHI 道", WS_OVERLAPPEDWINDOW, area.left + (aw - ww) / 2, area.top + (ah - hh) / 2, ww, hh, nullptr, nullptr, me, nullptr);
  if (!win) return 1;
  auto fit = [&](bool first) {
    RECT r{};
    GetClientRect(win, &r);
    uint32_t a = (uint32_t)std::max<LONG>(320, r.right), b = (uint32_t)std::max<LONG>(200, r.bottom);
    s = (float)GetDpiForWindow(win) / 96;
    if (first) w = a, h = b;
    else if (a != w || b != h) w = a, h = b, G.resize(w, h);
  };
  ShowWindow(win, SW_SHOW);
  fit(true);
  G.init(win, w, h, assets);
  G.uiInit();
  game.init(assets);
  sound.init(assets);
  hidStart(win);
  game.onFullscreen = [win](bool on) { fullscreen(win, on); };
  if (game.set.fullscreen && autoRun <= 0) fullscreen(win, true);
  SetForegroundWindow(win);
  double last = nowSeconds(), began = 0, told = 0;
  while (!game.quit) {
    MSG m;
    while (PeekMessageW(&m, nullptr, 0, 0, PM_REMOVE)) TranslateMessage(&m), DispatchMessageW(&m);
    if (minimised) { Sleep(100), last = nowSeconds(); continue; } // nobody is looking: rest
    controller();
    fit(false);
    double now = nowSeconds();
    if (now - last < 1 / 240.) { Sleep(1); continue; }
    game.hardware(rawPads(), (float)(now - last));
    if (game.wheel.on) wheelSpring(game.wheel.device, game.wheelForce());
    game.frame((float)(now - last), (float)w / s, (float)h / s, s);
    rumble();
    last = now;
    if (autoRun > 0 && !game.loading()) {
      if (!began) began = told = now, logLine("ready"), game.set.prepare = 0, game.startDrive(-1), game.key(Key::Up, true);
      if (now - told > .5) told = now, logLine("%.1f s: %.0f fps at %u x %u", now - began, game.fps, w, h);
      if (now - began > autoRun / 2) game.setCamera(0);
      if (now - began > autoRun) game.quit = true;
    }
  }
  if (autoRun <= 0) game.set.save(); // a check leaves the player's settings alone
  sound.hush();
  fflush(stderr);
  std::_Exit(0); // the system frees the rest at once
}
// Use the fast graphics chip of a laptop that has two
extern "C" {
__declspec(dllexport) unsigned long NvOptimusEnablement = 1;
__declspec(dllexport) int AmdPowerXpressRequestHighPerformance = 1;
}
