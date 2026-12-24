// Wheels and pedals straight from USB on Windows (raw input), read with the same usages as on the Mac.
#include "hid.h"
#include <windows.h>
#include <hidsdi.h>
#include <map>
#include <set>
#include <vector>

struct Device {
  sim::RawPad pad;
  std::vector<BYTE> pre;
  std::vector<HIDP_VALUE_CAPS> values;
  HIDP_CAPS caps{};
  HANDLE out = INVALID_HANDLE_VALUE;
  int spring = -1;
  PHIDP_PREPARSED_DATA data() { return (PHIDP_PREPARSED_DATA)pre.data(); }
};
static std::map<HANDLE, Device> devices;
static std::set<HANDLE> ignored;

static void report(Device &d, const BYTE *r, DWORD n) {
  auto *rep = (PCHAR)r;
  USAGE on[128];
  ULONG k = 128;
  if (d.caps.NumberInputButtonCaps && HidP_GetUsages(HidP_Input, HID_USAGE_PAGE_BUTTON, 0, on, &k, d.data(), rep, n) == HIDP_STATUS_SUCCESS) {
    for (int i = 0; i < sim::HAT; i++) d.pad.button[i] = false;
    for (ULONG i = 0; i < k; i++) sim::padInput(d.pad, 9, on[i], 1, 0, 1);
  }
  for (auto &v : d.values)
    for (USAGE u = v.IsRange ? v.Range.UsageMin : v.NotRange.Usage, last = v.IsRange ? v.Range.UsageMax : v.NotRange.Usage; u <= last; u++) {
      ULONG x = 0;
      if (HidP_GetUsageValue(HidP_Input, v.UsagePage, 0, u, &x, d.data(), rep, n) != HIDP_STATUS_SUCCESS) continue;
      long lo = v.LogicalMin, hi = v.LogicalMax, raw = (long)x;
      if (hi < lo && v.BitSize < 31) hi = (1L << v.BitSize) - 1; // "-1" means all bits
      if (lo < 0 && v.BitSize < 32 && x >> (v.BitSize - 1) & 1) raw = (long)(x | ~0u << v.BitSize);
      if (v.UsagePage == 1 && u == 0x39 && (raw < lo || raw > hi)) raw = hi + 1;
      sim::padInput(d.pad, v.UsagePage, u, raw, lo, hi);
    }
}
static Device *device(HANDLE h) {
  auto it = devices.find(h);
  if (it != devices.end()) return &it->second;
  if (!h || ignored.count(h)) return nullptr;
  RID_DEVICE_INFO info{};
  UINT n = info.cbSize = sizeof info;
  static const std::set<int> makers = [] { std::set<int> s; for (auto &m : sim::wheelModels()) s.insert(m.makers.begin(), m.makers.end()); return s; }();
  bool ok = GetRawInputDeviceInfoA(h, RIDI_DEVICEINFO, &info, &n) != (UINT)-1 && info.dwType == RIM_TYPEHID && info.hid.usUsagePage == 1;
  ok = ok && (info.hid.usUsage == 4 || info.hid.usUsage == 8 || (info.hid.usUsage == 5 && makers.count((int)info.hid.dwVendorId)));
  Device d;
  UINT size = 0;
  if (ok) GetRawInputDeviceInfoA(h, RIDI_PREPARSEDDATA, nullptr, &size), d.pre.resize(size);
  if (!ok || !size || GetRawInputDeviceInfoA(h, RIDI_PREPARSEDDATA, d.pre.data(), &size) == (UINT)-1 || HidP_GetCaps(d.data(), &d.caps) != HIDP_STATUS_SUCCESS) { ignored.insert(h); return nullptr; }
  USHORT c = d.caps.NumberInputValueCaps;
  d.values.resize(c);
  if (c) HidP_GetValueCaps(HidP_Input, d.values.data(), &c, d.data());
  char key[16], path[512] = {};
  snprintf(key, sizeof key, "%04x:%04x", (unsigned)info.hid.dwVendorId, (unsigned)info.hid.dwProductId);
  d.pad.key = key, d.pad.name = "USB wheel";
  UINT pn = sizeof path - 1;
  GetRawInputDeviceInfoA(h, RIDI_DEVICENAME, path, &pn);
  d.out = CreateFileA(path, GENERIC_READ | GENERIC_WRITE, FILE_SHARE_READ | FILE_SHARE_WRITE, nullptr, OPEN_EXISTING, 0, nullptr);
  if (d.out != INVALID_HANDLE_VALUE) {
    wchar_t name[128] = {};
    char u8[384] = {};
    if (HidD_GetProductString(d.out, name, sizeof name) && name[0]) WideCharToMultiByte(CP_UTF8, 0, name, -1, u8, sizeof u8 - 1, nullptr, nullptr), d.pad.name = u8;
    // Where everything stands now, so that a pedal at rest is known before it moves
    std::vector<BYTE> now(d.caps.InputReportByteLength);
    if (!now.empty() && HidD_GetInputReport(d.out, now.data(), (ULONG)now.size())) report(d, now.data(), (DWORD)now.size());
  }
  return &(devices[h] = std::move(d));
}
void hidStart(HWND w) {
  RAWINPUTDEVICE r[3];
  USHORT use[3] = {4, 5, 8};
  for (int i = 0; i < 3; i++) r[i] = {1, use[i], RIDEV_INPUTSINK | RIDEV_DEVNOTIFY, w};
  RegisterRawInputDevices(r, 3, sizeof r[0]);
  UINT n = 0;
  GetRawInputDeviceList(nullptr, &n, sizeof(RAWINPUTDEVICELIST));
  std::vector<RAWINPUTDEVICELIST> all(n);
  if (n && GetRawInputDeviceList(all.data(), &n, sizeof(RAWINPUTDEVICELIST)) != (UINT)-1)
    for (auto &d : all) device(d.hDevice);
}
void hidInput(HRAWINPUT in) {
  static std::vector<BYTE> b;
  UINT n = 0;
  GetRawInputData(in, RID_INPUT, nullptr, &n, sizeof(RAWINPUTHEADER));
  b.resize(n);
  if (!n || GetRawInputData(in, RID_INPUT, b.data(), &n, sizeof(RAWINPUTHEADER)) != n) return;
  auto *r = (RAWINPUT *)b.data();
  if (r->header.dwType != RIM_TYPEHID) return;
  if (Device *d = device(r->header.hDevice))
    for (DWORD i = 0; i < r->data.hid.dwCount; i++) report(*d, r->data.hid.bRawData + i * r->data.hid.dwSizeHid, r->data.hid.dwSizeHid);
}
void hidChange(bool came, HANDLE h) {
  ignored.erase(h);
  if (came) return (void)device(h);
  auto it = devices.find(h);
  if (it == devices.end()) return;
  if (it->second.out != INVALID_HANDLE_VALUE) CloseHandle(it->second.out);
  devices.erase(it);
}
std::vector<sim::RawPad> rawPads() {
  std::vector<sim::RawPad> out;
  for (auto &[h, d] : devices) out.push_back(d.pad);
  return out;
}
void wheelSpring(const std::string &key, float strength) {
  static const std::set<std::string> KNOWN = {"046d:c24f", "046d:c266", "046d:c29b", "046d:c299", "046d:c29a"};
  if (!KNOWN.count(key)) return;
  int s = (int)(std::min(1.f, std::max(0.f, strength)) * 32) * 7;
  for (auto &[h, d] : devices) {
    if (d.pad.key != key || d.out == INVALID_HANDLE_VALUE || d.spring == s) continue;
    auto send = [&](std::initializer_list<uint8_t> b) {
      std::vector<BYTE> r(std::max<size_t>(8, d.caps.OutputReportByteLength)); // report number 0, then the command
      std::copy(b.begin(), b.end(), r.begin() + 1);
      HidD_SetOutputReport(d.out, r.data(), (ULONG)r.size());
    };
    if (d.spring < 0) send({0xf8, 0x81, 0x84, 0x03, 0, 0, 0}); // 900 degrees from lock to lock
    d.spring = s;
    uint8_t k = (uint8_t)(s / 28);
    if (s) send({0xfe, 0x0d, k, k, (uint8_t)s, 0, 0}), send({0x14, 0, 0, 0, 0, 0, 0});
    else send({0xf5, 0, 0, 0, 0, 0, 0});
  }
}
