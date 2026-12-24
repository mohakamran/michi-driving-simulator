// Sound on Windows: the loudspeaker (WASAPI), the recorded voice (Media Foundation) and the system's own voice (SAPI).
#include "mixer.h"
#include <windows.h>
#include <audioclient.h>
#include <condition_variable>
#include <deque>
#include <mfapi.h>
#include <mfidl.h>
#include <mfreadwrite.h>
#include <mmdeviceapi.h>
#include <sapi.h>
#include <thread>
#include <wrl/client.h>
using Microsoft::WRL::ComPtr;

static std::wstring wide(const std::string &s) {
  int n = MultiByteToWideChar(CP_UTF8, 0, s.data(), (int)s.size(), nullptr, 0);
  std::wstring w((size_t)n, 0);
  MultiByteToWideChar(CP_UTF8, 0, s.data(), (int)s.size(), w.data(), n);
  return w;
}
struct Clip { std::vector<float> v; float rate = 24000; }; // one channel
struct Playing { Clip clip; double at = 0; bool on = false; };
static std::mutex talk;
static std::condition_variable work;
static std::deque<std::string> files, people;
static Playing now[2]; // the instructor, a passer-by
static double pause = 0;
static int turn = 0;
static std::string said; // for the system's voice
static bool saidJa = false, hushed = false, speaking = false;

static bool decode(const std::string &file, Clip &c) {
  ComPtr<IMFSourceReader> r;
  ComPtr<IMFMediaType> want, is;
  if (FAILED(MFCreateSourceReaderFromURL(wide(file).c_str(), nullptr, &r))) return false;
  MFCreateMediaType(&want);
  want->SetGUID(MF_MT_MAJOR_TYPE, MFMediaType_Audio), want->SetGUID(MF_MT_SUBTYPE, MFAudioFormat_Float);
  const DWORD S = (DWORD)MF_SOURCE_READER_FIRST_AUDIO_STREAM;
  if (FAILED(r->SetCurrentMediaType(S, nullptr, want.Get())) || FAILED(r->GetCurrentMediaType(S, &is))) return false;
  UINT32 ch = 1, rate = 24000;
  is->GetUINT32(MF_MT_AUDIO_NUM_CHANNELS, &ch), is->GetUINT32(MF_MT_AUDIO_SAMPLES_PER_SECOND, &rate);
  c.rate = (float)rate, c.v.clear();
  for (;;) {
    DWORD flags = 0;
    ComPtr<IMFSample> s;
    if (FAILED(r->ReadSample(S, 0, nullptr, &flags, nullptr, &s)) || flags & MF_SOURCE_READERF_ENDOFSTREAM) break;
    ComPtr<IMFMediaBuffer> b;
    BYTE *p;
    DWORD n;
    if (!s || FAILED(s->ConvertToContiguousBuffer(&b)) || FAILED(b->Lock(&p, nullptr, &n))) continue;
    auto *f = (const float *)p;
    for (size_t i = 0; i + ch <= n / 4; i += ch) {
      float m = 0;
      for (UINT32 k = 0; k < ch; k++) m += f[i + k];
      c.v.push_back(m / (float)ch);
    }
    b->Unlock();
  }
  return !c.v.empty();
}
/** Reads recordings and speaks sentences, off the main thread. */
static void talker() {
  CoInitializeEx(nullptr, COINIT_MULTITHREADED);
  bool mf = LoadLibraryA("mfplat.dll") && LoadLibraryA("mfreadwrite.dll") && SUCCEEDED(MFStartup(MF_VERSION)); // "N" editions of Windows come without it
  if (!mf) fprintf(stderr, "sound: no Media Foundation, so no recorded voice\n");
  ComPtr<ISpVoice> sp;
  CoCreateInstance(CLSID_SpVoice, nullptr, CLSCTX_ALL, IID_PPV_ARGS(&sp));
  std::unique_lock<std::mutex> l(talk);
  for (;;) {
    work.wait_for(l, std::chrono::milliseconds(speaking ? 50 : 1000), [] { return hushed || !said.empty() || !people.empty() || (!files.empty() && !now[0].on); });
    if (hushed) {
      hushed = false;
      if (sp) sp->Speak(nullptr, SPF_ASYNC | SPF_PURGEBEFORESPEAK, nullptr);
    }
    if (sp) { SPVOICESTATUS st{}; sp->GetStatus(&st, nullptr); speaking = st.dwRunningState == SPRS_IS_SPEAKING; }
    if (!said.empty()) {
      std::string x;
      for (char c : said) c == '&' ? x += "&amp;" : c == '<' ? x += "&lt;" : x += c;
      std::wstring w = wide(std::string("<lang langid=\"") + (saidJa ? "411" : "809;409") + "\">" + x + "</lang>");
      said.clear();
      if (sp) sp->SetVolume((USHORT)(std::min(1.f, sound.voiceVolume) * 100)), sp->Speak(w.c_str(), SPF_ASYNC | SPF_IS_XML, nullptr), speaking = true;
    }
    auto load = [&](std::deque<std::string> &q, Playing &p) {
      std::string f = q.front();
      int t = turn;
      l.unlock();
      Clip c;
      bool ok = mf && decode(f, c);
      l.lock();
      if (t != turn && &p == &now[0]) return; // told to be quiet meanwhile
      if (!q.empty()) q.pop_front();
      if (ok) p.clip = std::move(c), p.at = 0, p.on = true;
      else if (getenv("MICHI_LOG")) fprintf(stderr, "cannot play %s\n", f.c_str());
    };
    if (!people.empty()) load(people, now[1]);
    if (!files.empty() && !now[0].on) load(files, now[0]);
  }
}
static void voices(float *L, float *R, uint32_t n) {
  std::unique_lock<std::mutex> l(talk, std::try_to_lock);
  if (!l) return;
  for (auto &p : now) {
    if (!p.on) continue;
    uint32_t i = 0;
    if (&p == &now[0] && pause > 0) { // a breath between two sentences
      i = (uint32_t)std::min<double>(n, pause * mix.rate), pause -= i / mix.rate;
      if (pause < 1e-3) pause = 0;
    }
    for (; i < n; i++) {
      size_t k = (size_t)p.at;
      if (k + 1 >= p.clip.v.size()) { p.on = false; if (&p == &now[0]) pause = files.empty() ? 0 : .18, work.notify_one(); break; }
      float f = (float)(p.at - (double)k), y = (p.clip.v[k] * (1 - f) + p.clip.v[k + 1] * f) * sound.voiceVolume;
      L[i] += y, R[i] += y, p.at += p.clip.rate / mix.rate;
    }
  }
}
static bool speaker() { // plays until the device goes away
  ComPtr<IMMDeviceEnumerator> e;
  ComPtr<IMMDevice> d;
  ComPtr<IAudioClient> c;
  ComPtr<IAudioRenderClient> r;
  WAVEFORMATEX f{WAVE_FORMAT_IEEE_FLOAT, 2, 48000, 48000 * 8, 8, 32, 0};
  HANDLE beat = CreateEventA(nullptr, FALSE, FALSE, nullptr);
  UINT32 size = 0;
  bool ok = SUCCEEDED(CoCreateInstance(__uuidof(MMDeviceEnumerator), nullptr, CLSCTX_ALL, IID_PPV_ARGS(&e))) && SUCCEEDED(e->GetDefaultAudioEndpoint(eRender, eConsole, &d)) && SUCCEEDED(d->Activate(__uuidof(IAudioClient), CLSCTX_ALL, nullptr, (void **)c.GetAddressOf())) &&
            SUCCEEDED(c->Initialize(AUDCLNT_SHAREMODE_SHARED, AUDCLNT_STREAMFLAGS_EVENTCALLBACK | AUDCLNT_STREAMFLAGS_AUTOCONVERTPCM | AUDCLNT_STREAMFLAGS_SRC_DEFAULT_QUALITY, 300000, 0, &f, nullptr)) && SUCCEEDED(c->SetEventHandle(beat)) && SUCCEEDED(c->GetBufferSize(&size)) && SUCCEEDED(c->GetService(IID_PPV_ARGS(&r))) && SUCCEEDED(c->Start());
  std::vector<float> L(size), R(size);
  while (ok) {
    WaitForSingleObject(beat, 200);
    UINT32 busy = 0;
    BYTE *out;
    if (FAILED(c->GetCurrentPadding(&busy))) break;
    UINT32 n = size - busy;
    if (!n) continue;
    if (FAILED(r->GetBuffer(n, &out))) break;
    mix.render(L.data(), R.data(), n), voices(L.data(), R.data(), n);
    auto *o = (float *)out;
    for (UINT32 i = 0; i < n; i++) o[i * 2] = std::max(-1.f, std::min(1.f, L[i])), o[i * 2 + 1] = std::max(-1.f, std::min(1.f, R[i]));
    r->ReleaseBuffer(n, 0);
  }
  CloseHandle(beat);
  return ok;
}
void audioStart() {
  mix.rate = 48000;
  std::thread(talker).detach();
  std::thread([] {
    CoInitializeEx(nullptr, COINIT_MULTITHREADED);
    SetThreadPriority(GetCurrentThread(), THREAD_PRIORITY_HIGHEST);
    for (bool told = false;; Sleep(1000)) // headphones in or out: start again with the new device
      if (!speaker() && !told) told = true, fprintf(stderr, "sound: no loudspeaker\n");
  }).detach();
}
void voiceStop() {
  std::lock_guard<std::mutex> l(talk);
  files.clear(), said.clear(), now[0].on = false, pause = 0, turn++, hushed = true;
  work.notify_one();
}
size_t voiceWaiting() { std::lock_guard<std::mutex> l(talk); return files.size(); }
void voiceQueue(const std::vector<std::string> &f) {
  std::lock_guard<std::mutex> l(talk);
  if (files.size() > 3) files.clear(), turn++;
  files.insert(files.end(), f.begin(), f.end());
  work.notify_one();
}
void voiceSpeak(const std::string &text, bool ja) {
  std::lock_guard<std::mutex> l(talk);
  said = text, saidJa = ja;
  work.notify_one();
}
void personPlay(const std::string &file) {
  std::lock_guard<std::mutex> l(talk);
  people.assign(1, file);
  work.notify_one();
}
