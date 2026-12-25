# The trailer's sound, all made here from sums and noise: music.py film.txt SHOTS VOICES out.wav
# 120 beats a minute, D minor. Mixed with the game's own sound (SHOTS/*.f32) and the instructor's voice, then levelled to -14 LUFS.
import os, sys, struct, numpy as np
SR = 48000; LEN = 60; N = SR * LEN; rng = np.random.default_rng(11)
film, shots, voices, out = sys.argv[1:5]
def hz(m): return 440 * 2 ** ((m - 69) / 12)
def T(d): return np.arange(int(d * SR)) / SR
def env(n, a, r):  # attack and release, in seconds
    e = np.ones(n); a, r = max(1, int(a * SR)), max(1, int(r * SR)); a = min(a, n); r = min(r, n)
    e[:a] *= np.linspace(0, 1, a); e[-r:] *= np.linspace(1, 0, r) ** 1.5; return e
def filt(x, lo=0, hi=0, o=2):  # smooth low cut and high cut
    n = len(x); m = 1 << (n - 1).bit_length(); f = np.fft.rfftfreq(m, 1 / SR) + 1e-9; g = np.ones(len(f))
    if lo: g /= np.sqrt(1 + (lo / f) ** (2 * o))
    if hi: g /= np.sqrt(1 + (f / hi) ** (2 * o))
    return np.fft.irfft(np.fft.rfft(x, m) * g, m)[:n]
def sweep(x, f0, f1, k=8):  # a filter that opens: blend of k fixed ones
    n = len(x); p = np.linspace(0, k - 1, n); y = np.zeros(n)
    for i in range(k): y += filt(x, 0, f0 * (f1 / f0) ** (i / (k - 1))) * np.clip(1 - abs(p - i), 0, 1)
    return y
def saw(f, d, ph=0.):  # soft-edged saw
    t = T(d); p = (t * f + ph) % 1; dt = f / SR; y = 2 * p - 1
    a = p < dt; b = p > 1 - dt; q = p[a] / dt; y[a] -= q + q - q * q - 1; q = (p[b] - 1) / dt; y[b] -= q * q + q + q + 1; return y
class Bus:
    def __init__(s): s.x = np.zeros((2, N + SR * 8))
    def add(s, t, y, g=1., pan=0.):
        i = int(round(t * SR)); y = y if y.ndim == 2 else np.stack([y * min(1, 1 - pan), y * min(1, 1 + pan)]); j = 0
        if i < 0: j = -i; i = 0
        n = min(y.shape[1] - j, s.x.shape[1] - i); s.x[:, i:i + n] += g * y[:, j:j + n]
drum, low, tune, wash, fx, game, talk = (Bus() for _ in range(7))
# ── instruments ──
def kick(d=.42): t = T(d); return np.sin(2 * np.pi * (46 * t + 11 * (1 - np.exp(-t * 28)))) * np.exp(-t * 8.5) + .25 * filt(rng.standard_normal(len(t)), 1500, 7000) * np.exp(-t * 260)
def taiko(f=62, d=1.3, hard=1.): t = T(d); return np.sin(2 * np.pi * (f * t + 2.4 * (1 - np.exp(-t * 22)))) * np.exp(-t * 4.4) + .5 * np.sin(2 * np.pi * f * 1.59 * t) * np.exp(-t * 9) + .3 * np.sin(2 * np.pi * f * 2.14 * t) * np.exp(-t * 14) + hard * .5 * filt(rng.standard_normal(len(t)), 300, 3500) * np.exp(-t * 60)
def rim(): t = T(.12); return (np.sin(2 * np.pi * 820 * t) + np.sin(2 * np.pi * 1310 * t)) * np.exp(-t * 60) * .5 + .3 * filt(rng.standard_normal(len(t)), 2000, 9000) * np.exp(-t * 90)
def snare(): t = T(.4); return .5 * np.sin(2 * np.pi * (185 * t + 1.5 * (1 - np.exp(-t * 40)))) * np.exp(-t * 18) + .6 * filt(rng.standard_normal(len(t)), 900, 9500) * np.exp(-t * 15)
def hat(d=.06): t = T(d + .05); return filt(rng.standard_normal(len(t)), 7500, 15000) * np.exp(-t / d * 3) * env(len(t), .0005, .02)
def crash(d=3.): t = T(d); return np.stack([filt(rng.standard_normal(len(t)), 3500, 13000) * (np.exp(-t * 1.9) * .6 + np.exp(-t * 12) * .5) for _ in range(2)]) * env(len(t), .001, .5)
def boom(d=3.): t = T(d); return np.tanh(2.2 * np.sin(2 * np.pi * (31 * t + 9 * (1 - np.exp(-t * 7)))) * np.exp(-t * 1.7)) * env(len(t), .001, .3) + .5 * filt(rng.standard_normal(len(t)), 60, 900) * np.exp(-t * 10)
def braam(notes, d=2.6, bright=1500):
    y = np.zeros((2, int(d * SR)))
    for m in notes:
        for k in range(6): s = saw(hz(m) * (1 + .004 * (k - 2.5) / 2.5), d, rng.random()); y[k % 2] += s; y[1 - k % 2] += .35 * s
    t = T(d); y = np.tanh(y / (2.2 * len(notes))) * np.exp(-t * .55)
    y = np.stack([.55 * filt(c, 45, 420) + filt(c, 45, bright, 1) * np.exp(-t * 1.6) for c in y]); return np.tanh(1.6 * y) * env(len(t), .018, .7)
def strings(notes, d, hi=2200, a=.25, r=.5):
    y = np.zeros((2, int(d * SR)))
    for m in notes:
        for k in range(4): s = saw(hz(m) * (1 + .0045 * (k - 1.5)), d, rng.random()); y[k % 2] += s; y[1 - k % 2] += .3 * s
    return np.stack([filt(c, 160, hi) for c in y]) / (1.6 * len(notes) ** .8) * env(y.shape[1], a, r)
def koto(m, d=1.6, g=1.):  # a plucked string: noise going round a loop that dulls it
    f = hz(m); n = int(d * SR); L = SR / f; k = np.arange(1, int(min(40, 9000 / f)) + 1); t = T(d)
    y = np.zeros(n)
    for i in k: y += np.sin(np.pi * i * .13) / i * np.sin(2 * np.pi * f * i * np.sqrt(1 + .00012 * i * i) * t * (1 + .004 * np.exp(-t * 30))) * np.exp(-t * (1.7 + .42 * i))
    return g * (1.5 * y + .15 * filt(rng.standard_normal(n), 1500, 6000) * np.exp(-t * 180)) * env(n, .001, .05)
def lead(m, d): t = T(d); v = 1 + .0055 * np.sin(2 * np.pi * 5.3 * t) * np.clip(t * 4 - .6, 0, 1); p = np.cumsum(hz(m) * v) / SR; y = sum(np.sin(2 * np.pi * p * i + i) / i ** 1.15 for i in range(1, 9)); return filt(y, 200, 3800) * env(len(t), .03, .12) * .5
def bass(m, d, hi=700): y = saw(hz(m), d) + saw(hz(m) * 1.006, d, .3) + 1.2 * np.sin(2 * np.pi * hz(m) * T(d)); t = T(d); return np.tanh(1.3 * (filt(y, 30, hi) * .55 + .35 * filt(y, 200, 2400) * np.exp(-t * 16))) * env(len(t), .004, .05)
def riser(d, f0=250, f1=9000): t = T(d); u = t / d; y = np.stack([sweep(rng.standard_normal(len(t)), f0, f1) for _ in range(2)]) * .5; y += .16 * np.sin(2 * np.pi * np.cumsum(110 * 2 ** (3 * u ** 1.6)) / SR); return y * u ** 2.2 * env(len(t), .01, .012)
def whoosh(d=.5): t = T(d); return filt(rng.standard_normal(len(t)), 350, 3800) * np.sin(np.pi * np.clip(t / d, 0, 1)) ** 3
def tick(): t = T(.05); return np.sin(2 * np.pi * 1900 * t) * np.exp(-t * 130)
def hit(t, g=1., notes=None): drum.add(t, taiko(55), .75 * g); drum.add(t, taiko(74, 1), .4 * g, .3); fx.add(t, boom(), .55 * g); fx.add(t, crash(), .3 * g); (notes and wash.add(t, braam(notes), .62 * g))
# ── the tune: D minor, B flat, F, C; one bar (2 s) each ──
CH = [(38, [50, 57, 62, 65]), (34, [50, 58, 62, 65]), (41, [53, 57, 60, 65]), (36, [52, 55, 60, 67])]
MEL = [[(0, 74, 1.5), (1.5, 72, .5), (2, 69, 1), (3, 72, 1)], [(0, 70, 1.5), (1.5, 69, .5), (2, 65, 2)], [(0, 69, 1.5), (1.5, 72, .5), (2, 77, 1), (3, 76, 1)], [(0, 72, 1), (1, 74, .5), (1.5, 76, .5), (2, 79, 1), (3, 76, 1)]]
B = .5
# opening: a low note, two heartbeats, blows on the pictures
wash.add(0, np.stack([filt(saw(hz(26), 7.5, p) + saw(hz(38) * 1.003, 7.5, p) * .5, 25, 260) for p in (0, .4)]) * env(int(7.5 * SR), 2.5, .03) * .34)
wash.add(3.5, strings([62, 65, 69], 4., 3000, 3.2, .02), .5)
for t, g in ((.5, .35), (.72, .2), (1.5, .4), (1.72, .25), (2.5, .6)): drum.add(t, taiko(48, 1.4, .3), g)
for i, m in enumerate((74, 75, 69, 70, 62)): tune.add(.9 + i * .3 + (.2 if i > 2 else 0), koto(m, 2), .3, -.2)
hit(4 + 1/6 - 1/6, .7); drum.add(4.5, taiko(70), .4); hit(5, .55); drum.add(5.5, taiko(70), .4); drum.add(5.75, taiko(80), .35); hit(6, .7); fx.add(5.5, riser(2.), .75)
for i in range(12): drum.add(6 + i * .125, taiko(66 + i, .5), .18 + .035 * i, (-1) ** i * .3)
CUT = [(7.5, 7.985), (49.5, 49.985)]  # silences: everything stops
# the name
hit(8, 1.15, [26, 38, 45, 50]); fx.add(8, whoosh(.7), .5)
for i, m in enumerate((74, 77, 81, 86)): tune.add(8.5 + i * .125, koto(m, 2.4), .42, -.3 + .2 * i)
drum.add(9.5, taiko(70), .4); drum.add(9.75, taiko(80), .5); fx.add(9, riser(1.), .35)
# menu: light and quick
for b in range(12):
    t = 10 + b * B; c = CH[b // 4 % 4]; drum.add(t, kick(), .55); drum.add(t + .25, hat(.07), .22, .2); drum.add(t + .125, hat(.03), .1, -.2); drum.add(t + .375, hat(.03), .1, -.2)
    if b % 2: drum.add(t, rim(), .3, .1)
    for k in range(2): low.add(t + k * .25, bass(c[0], .2, 420), .4)
    for k, q in enumerate((0, 2, 1, 3)): tune.add(t + k * .125, koto(c[1][q] + 12, .9), .22 + .1 * (k == 0), -.35 + .23 * k)
wash.add(10, strings(CH[0][1], 2.1, 1200), .3); wash.add(12, strings(CH[1][1], 2.1, 1500), .34); wash.add(14, strings(CH[2][1], 2.02, 2200, .25, .02), .4)
for t in (11.05, 12, 12.5, 13, 13.5, 14, 15.75): fx.add(t, tick(), .35)
for t in (11.5, 14.5): drum.add(t, taiko(58), .5); fx.add(t - .25, whoosh(), .4)
fx.add(14, riser(2.), .8)
for i in range(8): drum.add(15 + i * .125, snare(), .12 + .04 * i)
# the drive
def drive(t0, bars, hot, top=0):
    for b in range(bars * 4):
        t = t0 + b * B; c = CH[b // 4 % 4]; drum.add(t, kick(), .85); drum.add(t + .25, hat(.09), .26, .25)
        for k in (1, 3): drum.add(t + k * .125, hat(.03), .12, -.25)
        if b % 2: drum.add(t, snare(), .5)
        for k in range(4): low.add(t + k * .125, bass(c[0] + (12 if k == 3 and b % 2 else 0), .115, 600 + 500 * hot), .52)
        for k, q in enumerate((0, 2, 3, 1)): tune.add(t + k * .125, koto(c[1][q] + 12 + top, .7), .2, -.4 + .27 * k)
        if b % 4 == 0: wash.add(t, strings([n + top for n in c[1]] + [c[0] + 12], 2.08, 2600 + 1500 * hot, .06, .12), .5 + .1 * hot); drum.add(t, taiko(56), .6); wash.add(t, braam([c[0], c[0] + 12], 1.4, 1100), .3 + .12 * hot)
        if b % 4 == 3:
            for k, g in ((0, .4), (.25, .45), (.375, .55)): drum.add(t + k, taiko(72 + 40 * k, .7), g, .3)
        if b % 8 == 0: fx.add(t, crash(), .3)
    for r in range(bars):
        for s, m, d in MEL[r % 4]: y = lead(m, d * B * .96); tune.add(t0 + r * 2 + s * B, y, .24 + .05 * hot, .08); hot and tune.add(t0 + r * 2 + s * B, lead(m - 12, d * B * .96), .16, -.15)
hit(16, .95); drive(16, 4, 0); hit(24, .95); drive(24, 4, 1)
for t in (18, 20, 22): fx.add(t, boom(1.4), .3); fx.add(t - .3, whoosh(.45), .4)
for t in (25, 25.5, 26.5, 27, 28.5, 29, 30, 31): fx.add(t - .12, whoosh(.3), .3); drum.add(t, taiko(60, .9), .35)
fx.add(23, riser(1.), .4); fx.add(31, riser(1.), .35)
# what you can do: room for the voice
hit(32, .7)
for b in range(20):
    t = 32 + b * B; c = CH[(b // 4) % 4]; up = b / 20
    if b % 2 == 0 or b >= 12: drum.add(t, kick(), .5 + .2 * up)
    drum.add(t + .25, hat(.05), .1 + .12 * up, .2)
    if b >= 8 and b % 2: drum.add(t, rim(), .35)
    for k in range(2 if b < 12 else 4): low.add(t + k * (.25 if b < 12 else .125), bass(c[0], .2 if b < 12 else .11, 350 + 500 * up), .34 + .12 * up)
    for k, q in enumerate((0, 2, 1, 3)): (b >= 5 or k % 2 == 0) and tune.add(t + k * .125, koto(c[1][q] + 12, 1.1), .17 + .06 * up, -.35 + .23 * k)
    if b % 4 == 0: wash.add(t, strings(c[1], 2.2, 1100 + 1600 * up, .3, .25), .34 + .12 * up)
for t in (34, 35, 36.5, 37.5, 39, 40, 41): drum.add(t, taiko(58), .55); fx.add(t - .25, whoosh(.45), .38); fx.add(t, boom(1.2), .22)
fx.add(40, riser(2.), .95)
for i in range(16): drum.add(40 + i * .125 if i < 8 else 41 + (i - 8) * .125, snare(), .08 + .03 * i)
for i in range(8): drum.add(41.0625 + i * .125, snare(), .2 + .03 * i)
# everything at once
hit(42, 1.1); drive(42, 3, 1, 0)
for x in (drum, low, tune, wash):  # that wrote to 48: from 47.5 only the blow and the riser are left
    a = int(47.5 * SR); x.x[:, a:] = 0
for i in range(11): t = 42 + i * B; drum.add(t, taiko(54 + 3 * (i % 4), 1.1), .7); fx.add(t, boom(.9), .28)
for i in range(44): drum.add(42 + i * .125, taiko(88 + 9 * (i % 3), .3), .2 + .15 * (i % 4 == 0), (-1) ** i * .45)
for i in range(6): drum.add(46 + i * .25, snare(), .45); fx.add(46 + i * .25, whoosh(.2), .3)
hit(47.5, 1., [26, 38, 45]); fx.add(47.5, riser(2.), 1.); drum.add(48, taiko(50), .8)
for i in range(6): drum.add(48.25 + i * .25, taiko(60 + 4 * i, .6), .4 + .05 * i, (-1) ** i * .3)
# how to get it: wide, then the last blow
hit(50, 1.2, [26, 38, 50, 57, 62])
for r, (t, d) in enumerate(((50, 2.), (52, 2.), (54, 2.), (56, 1.5))):
    c = CH[r]; wash.add(t, strings(c[1] + [c[0] + 12], d + .1, 3200, .08, .2), .5)
    for b in range(int(d / B)):
        u = t + b * B; b % 2 == 0 and drum.add(u, kick(), .75); b % 2 and drum.add(u, snare(), .4); drum.add(u + .25, hat(.08), .2, .2)
        for k in range(2): low.add(u + k * .25, bass(c[0], .22, 520), .45)
        for k, q in enumerate((0, 2, 3, 1)): tune.add(u + k * .125, koto(c[1][q] + 12, 1), .22, -.4 + .27 * k)
    for s, m, l in MEL[r]:
        if s * B < d: tune.add(t + s * B, lead(m, l * B * .96), .22)
for t in (52.5, 54, 55.5): drum.add(t, taiko(58), .7); fx.add(t, boom(1.3), .3); fx.add(t - .25, whoosh(.45), .4)
fx.add(54.47, tick(), .8); fx.add(56.5, riser(1.), .6)
for i in range(4): drum.add(57 + i * .125, taiko(66 + 6 * i, .5), .4 + .08 * i)
hit(57.5, 1.15, [26, 38, 45, 50, 57, 62]); wash.add(57.5, strings([50, 57, 62, 65, 69, 74], 2.5, 3600, .02, 2.), .55)
for i, m in enumerate((74, 77, 81, 86, 89)): tune.add(57.75 + i * .125, koto(m, 2.2), .4, -.4 + .2 * i)
# ── the game's own sound, shot by shot ──
for l in open(film):
    w = l.split()
    if not w or w[0] != 'clip': continue
    if not os.path.exists(f"{shots}/{w[3]}.f32"): print("no sound for", w[3]); continue
    a, b, s, i, v = float(w[1]), float(w[2]), w[3], float(w[4]), float(w[9]); x = np.fromfile(f'{shots}/{s}.f32', np.float32).reshape(-1, 2).T.astype(float)
    x = x[:, int(i * SR):int((i + b - a) * SR)]; game.add(a, x * env(x.shape[1], .012, .012), v)
def wav(f):
    d = open(f, 'rb').read(); i = d.index(b'data'); return np.frombuffer(d[i + 8:i + 8 + (len(d) - i - 8) // 4 * 4], '<f4').astype(float)
for t, f in ((32.1, '48c423f7'), (33.05, '17762ac6')): x = wav(f'{voices}/{f}.wav'); talk.add(t, x / (np.sqrt(np.mean(x[abs(x) > .02] ** 2)) + 1e-9) * .16)
# ── the mix ──
def room(x, sec, wet):
    n = int(sec * SR); t = np.arange(n) / SR; m = 1 << (x.shape[1] + n).bit_length(); y = []
    for c in range(2): h = filt(rng.standard_normal(n), 220, 5200) * np.exp(-t * 6.9 / sec); h /= np.sqrt(np.sum(h * h)); y.append(np.fft.irfft(np.fft.rfft(x[c], m) * np.fft.rfft(h, m), m)[:x.shape[1]])
    return wet * np.stack(y)
def follow(x, a, r):  # loudness follower, in 1 ms steps
    k = SR // 1000; e = np.sqrt(np.mean(x[:, :x.shape[1] // k * k].reshape(2, -1, k) ** 2, (0, 2))); y = np.zeros_like(e); v = 0.; a, r = np.exp(-1 / a), np.exp(-1 / r)
    for i, q in enumerate(e): c = a if q > v else r; v = c * v + (1 - c) * q; y[i] = v
    return np.repeat(y, k)
def pad(g, n): return np.concatenate([g, np.full(n - len(g), g[-1])])
M = drum.x.shape[1]; duck = 1 / (1 + 4.5 * pad(follow(drum.x, 2, 130), M))
soft = 1 - .5 * np.clip(pad(follow(talk.x, 8, 220), M) / .05, 0, 1)
def level(x): g = pad(follow(x, 15, 250), M); return x * .16 / np.maximum(g, .05)  # the game: quiet shots brought up a little
G = level(game.x)
parts = {'drums': drum.x * 1.0 + room(drum.x, 1.5, .16), 'bass': low.x * duck * 1.15, 'tune': (tune.x + room(tune.x, 2.2, .35)) * soft * .72, 'wash': (wash.x + room(wash.x, 2.8, .25)) * duck * soft * 1.6, 'fx': fx.x + room(fx.x, 2.4, .2), 'game': G * soft * 1.2, 'voice': talk.x * 1.9 + room(talk.x, .6, .06)}
gate = np.ones(M)
for a, b in CUT: i, j = int(a * SR), int(b * SR); gate[i:j] = 0; gate[i - 720:i] = np.linspace(1, 0, 720)
x = sum(parts.values()); x = np.stack([.82 * filt(c, 32, 17500) + .18 * filt(c, 160, 17500) + .5 * filt(c, 2600, 17500, 1) for c in x]) * gate; x = x[:, :N]
f = np.ones(N); a = int(58.6 * SR); f[a:] = np.cos(np.linspace(0, np.pi / 2, N - a)) ** 2; x *= f; x[:, :2400] *= np.linspace(0, 1, 2400)
def lufs(x):  # ITU-R BS.1770, with both gates
    n = 1 << N.bit_length(); w = np.exp(-2j * np.pi * np.fft.rfftfreq(n)); H = 1
    for b, a in (((1.53512485958697, -2.69169618940638, 1.19839281085285), (1, -1.69065929318241, .73248077421585)), ((1, -2, 1), (1, -1.99004745483398, .99007225036621))): H = H * (b[0] + b[1] * w + b[2] * w * w) / (a[0] + a[1] * w + a[2] * w * w)
    p = sum(np.fft.irfft(np.fft.rfft(c, n) * H, n)[:x.shape[1]] ** 2 for c in x); c = np.concatenate([[0], np.cumsum(p)]); k = int(.4 * SR); s = np.arange(0, x.shape[1] - k, int(.1 * SR)); z = (c[s + k] - c[s]) / k + 1e-12; L = -.691 + 10 * np.log10(z); q = z[L > -70]; g = -.691 + 10 * np.log10(q.mean()) - 10; return -.691 + 10 * np.log10(z[(L > -70) & (L > g)].mean()), L
def limit(x, top=.84):  # looks 4 ms ahead, lets go in 90 ms
    k = 48; n = x.shape[1] // k; p = abs(x).max(0)[:n * k].reshape(n, k).max(1); g = np.minimum(1, top / np.maximum(p, 1e-9)); y = np.array([g[max(0, i - 1):i + 6].min() for i in range(n)]); v = 1.; r = 1 - np.exp(-1 / 90)
    for i in range(n): v = min(y[i], v + (1 - v) * r); y[i] = v
    y = np.convolve(np.pad(y, 2, 'edge'), np.ones(5) / 5, 'valid'); return np.clip(x * np.interp(np.arange(x.shape[1]), np.arange(n) * k + k / 2, y), -top, top)
g = 10 ** ((-14 - lufs(x)[0]) / 20)
for _ in range(5): y = limit(np.tanh(x * g * .7) / .7); d = -14 - lufs(y)[0]; g *= 10 ** (d / 20 * 1.1)
I, L = lufs(y); n4 = np.fft.irfft(np.fft.rfft(y, axis=1), N * 4, axis=1) * 4  # true peak
print(f'loudness {I:.1f} LUFS  peak {20*np.log10(abs(y).max()):.2f} dBFS  true peak {20*np.log10(abs(n4).max()):.2f} dBTP  samples at the limit {(abs(y) >= .8399).sum()}')
print('momentary loudness, each second:', ' '.join(f'{L[int(s*10):int(s*10)+10].max():.0f}' for s in range(59)))
for k, p in parts.items(): print(f'  {k:6}', ' '.join(f'{20*np.log10(np.sqrt(np.mean(p[:, s*SR:(s+2)*SR]**2))+1e-6):4.0f}' for s in range(0, 60, 2)))
# are the blows on the cuts?
e = filt(y.mean(0), 0, 0); k = 240; p = np.sqrt(np.mean(e[:N // k * k].reshape(-1, k) ** 2, 1))
for t in (4, 5, 6, 8, 16, 24, 32, 42, 47.5, 50, 52.5, 54, 57.5): i = int(t * SR / k); w = p[i - 12:i + 13]; r = np.diff(w); print(f'  cut {t:5}: loudest rise {((np.argmax(r) + 1 - 12) * 5):+d} ms', end='')
print()
d = y.T.astype('<f4').tobytes(); open(out, 'wb').write(b'RIFF' + struct.pack('<I', 36 + len(d)) + b'WAVEfmt ' + struct.pack('<IHHIIHH', 16, 3, 2, SR, SR * 8, 8, 32) + b'data' + struct.pack('<I', len(d)) + d)
