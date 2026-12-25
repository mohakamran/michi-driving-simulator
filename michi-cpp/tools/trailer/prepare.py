#!/usr/bin/env python3
"""prepare.py WORK: turns a copy of the game's source in WORK into the film program (the game itself is not touched)."""
import os, sys

W = sys.argv[1]
def edit(name, *pairs):
    p = os.path.join(W, name); s = open(p, encoding='utf-8').read()
    for a, b in pairs:
        if a not in s: sys.exit(f'{name}: this line has changed, please look at prepare.py: {a.strip()[:70]}')
        s = s.replace(a, b, 1)
    open(p, 'w', encoding='utf-8').write(s)

# the player and the sound file take the place of the window, the loudspeaker and the plugged-in wheels
for f in os.listdir(W + '/src'):
    if f.endswith(('_win.cpp', '_web.cpp')) or f in ('main_mac.mm', 'audio_mac.mm', 'hid_mac.mm', 'script.cpp'): os.remove(f'{W}/src/{f}')
edit('src/game.h',
     ('private:\n', "  std::function<void(const mat4f &body, float3 at, float yaw, float dt)> film; // the trailer's own camera\n"),
     ('  float fps = 60;\n', '  float fps = 60;\n  bool engineOff = false; // the trailer: waiting for the key\n'))
edit('src/game.cpp',
     ('  camTime += dt;\n  G.backOn = false;\n', '  camTime += dt;\n  G.backOn = false;\n  if (film && screen == Screen::Drive) { if (snap) smoothYaw = yaw, smoothY = y; snap = false; eye = {x, y, z}; film(mine.bodyMatrix(), {x, y, z}, yaw, dt); return; }\n'),
     ('f.engineOn = q.engineOn() &&', 'f.engineOn = !engineOff && q.engineOn() &&'),
     ('s.rpm = q.engineOn() ?', 's.rpm = !engineOff && q.engineOn() ?'))
edit('src/gfx.h',
     ('  bool frame(double time', '  std::function<void(const uint8_t *)> grab; // takes the picture when shot is "@"\n  bool frame(double time'),
     ('  int quality = 1;', '  bool hold = false; // time passes, nothing is drawn\n  int quality = 1;'))
edit('src/gfx.cpp',
     ('savePixels(q->path, px, q->w, q->h);', 'if (q->path == "@") G.grab(px); else savePixels(q->path, px, q->w, q->h);'),
     ('  if (!renderer->beginFrame(swap)) return false;', '  if (hold) return false;\n  while (!renderer->beginFrame(swap)) engine->flushAndWait();'),
     ('  dr.enabled = true;', '  dr.enabled = false;'))
edit('CMakeLists.txt', ('add_custom_target(materials ALL', 'add_custom_target(materials'), ('foreach(w Cocoa', 'foreach(w CoreMedia Cocoa'))
