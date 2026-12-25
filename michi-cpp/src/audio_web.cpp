// Sound in the browser: the mixer feeds the page's audio; recordings and the browser's own voice are played by the page.
#include "mixer.h"
#include <emscripten.h>

extern "C" EMSCRIPTEN_KEEPALIVE void webMix(float *L, float *R, int n) { mix.render(L, R, (uint32_t)n); }
EM_JS(int, audioOpen, (), {
  const A = Module.audio = {queue: [], turn: 0};
  try { A.ctx = new AudioContext({latencyHint: 'interactive'}); } catch (e) { return 0; }
  const n = 1024, p = _malloc(n * 8), s = A.ctx.createScriptProcessor(n, 0, 2);
  s.onaudioprocess = (e) => {
    _webMix(p, p + n * 4, n);
    e.outputBuffer.copyToChannel(HEAPF32.subarray(p >> 2, (p >> 2) + n), 0), e.outputBuffer.copyToChannel(HEAPF32.subarray((p >> 2) + n, (p >> 2) + 2 * n), 1);
  };
  s.connect(A.ctx.destination), A.node = s;
  const wake = () => A.ctx.state === 'suspended' && A.ctx.resume(); // browsers allow sound after the first key or click
  for (const k of ['keydown', 'pointerdown']) addEventListener(k, wake);
  document.addEventListener('visibilitychange', () => (document.hidden ? A.ctx.suspend() : A.ctx.resume()));
  A.play = async (f, vol, then) => {
    let b;
    try { b = await A.ctx.decodeAudioData(FS.readFile(f).slice().buffer); } catch (e) { return then && then(); }
    const x = A.ctx.createBufferSource(), g = A.ctx.createGain();
    x.buffer = b, g.gain.value = vol, x.connect(g).connect(A.ctx.destination), x.onended = then, x.start();
    return x;
  };
  A.next = async () => {
    if (A.busy || !A.queue.length) return;
    const t = A.turn, q = A.queue.shift();
    A.busy = true;
    const x = await A.play(q.f, q.v, () => t === A.turn && setTimeout(() => t === A.turn && (A.busy = false, A.next()), 180));
    t === A.turn ? A.now = x : x && x.stop();
  };
  return A.ctx.sampleRate;
});
void audioStart() { if (int r = audioOpen()) mix.rate = (float)r; }
EM_JS(void, vStop, (), { const A = Module.audio; A.turn++, A.queue = [], A.busy = false; if (A.now) try { A.now.stop(); } catch (e) {} A.now = null; window.speechSynthesis && speechSynthesis.cancel(); });
EM_JS(int, vWait, (), { return Module.audio.queue.length; });
EM_JS(void, vPush, (const char *f, float v), { const A = Module.audio; A.ctx && (A.queue.push({f: UTF8ToString(f), v}), A.next()); });
EM_JS(void, vOnce, (const char *f, float v), { const A = Module.audio; A.ctx && A.play(UTF8ToString(f), v); });
EM_JS(void, vSay, (const char *t, int ja, float v), {
  if (!window.speechSynthesis) return;
  const u = new SpeechSynthesisUtterance(UTF8ToString(t));
  u.lang = ja ? 'ja-JP' : 'en-GB', u.volume = Math.min(1, v), speechSynthesis.cancel(), speechSynthesis.speak(u);
});
void voiceStop() { vStop(); }
size_t voiceWaiting() { return (size_t)vWait(); }
void voiceQueue(const std::vector<std::string> &files) {
  if (voiceWaiting() > 3) vStop();
  for (auto &f : files) vPush(f.c_str(), sound.voiceVolume);
}
void voiceSpeak(const std::string &text, bool ja) { vSay(text.c_str(), ja, sound.voiceVolume); }
void personPlay(const std::string &file) { vOnce(file.c_str(), sound.voiceVolume); }
