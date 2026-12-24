#include "hid.h"
#import <IOKit/hid/IOHIDManager.h>
#import <Foundation/Foundation.h>
#include <map>
#include <set>

static IOHIDManagerRef manager;
static std::map<IOHIDDeviceRef, sim::RawPad> pads;
static std::map<IOHIDDeviceRef, int> springs;

static void set(sim::RawPad &p, IOHIDElementRef e, CFIndex raw) { sim::padInput(p, (int)IOHIDElementGetUsagePage(e), (int)IOHIDElementGetUsage(e), raw, IOHIDElementGetLogicalMin(e), IOHIDElementGetLogicalMax(e)); }
static void add(void *, IOReturn, void *, IOHIDDeviceRef d) {
  auto num = [&](CFStringRef k) { NSNumber *n = (__bridge NSNumber *)IOHIDDeviceGetProperty(d, k); return n.intValue; };
  sim::RawPad p;
  char key[16];
  snprintf(key, sizeof key, "%04x:%04x", num(CFSTR(kIOHIDVendorIDKey)), num(CFSTR(kIOHIDProductIDKey)));
  p.key = key;
  NSString *name = (__bridge NSString *)IOHIDDeviceGetProperty(d, CFSTR(kIOHIDProductKey));
  p.name = name.length ? name.UTF8String : "USB wheel";
  // Where everything stands now, so that a pedal at rest is known before it moves
  NSArray *all = CFBridgingRelease(IOHIDDeviceCopyMatchingElements(d, nullptr, kIOHIDOptionsTypeNone));
  for (id x in all) {
    IOHIDElementRef e = (__bridge IOHIDElementRef)x;
    IOHIDElementType t = IOHIDElementGetType(e);
    if (t != kIOHIDElementTypeInput_Misc && t != kIOHIDElementTypeInput_Axis && t != kIOHIDElementTypeInput_Button) continue;
    IOHIDValueRef v = nullptr;
    if (IOHIDDeviceGetValue(d, e, &v) == kIOReturnSuccess && v) set(p, e, IOHIDValueGetIntegerValue(v));
  }
  pads[d] = p;
}
static void gone(void *, IOReturn, void *, IOHIDDeviceRef d) { pads.erase(d), springs.erase(d); }
static void input(void *, IOReturn, void *, IOHIDValueRef v) {
  IOHIDElementRef e = IOHIDValueGetElement(v);
  auto it = pads.find(IOHIDElementGetDevice(e));
  if (it != pads.end()) set(it->second, e, IOHIDValueGetIntegerValue(v));
}
std::vector<sim::RawPad> rawPads() {
  if (!manager) { // joysticks, wheels and pedals of the makers of racing wheels; game controllers have their own way in
    manager = IOHIDManagerCreate(kCFAllocatorDefault, kIOHIDOptionsTypeNone);
    NSMutableArray *match = [NSMutableArray new];
    for (int use : {kHIDUsage_GD_Joystick, kHIDUsage_GD_MultiAxisController}) [match addObject:@{@kIOHIDDeviceUsagePageKey : @(kHIDPage_GenericDesktop), @kIOHIDDeviceUsageKey : @(use)}];
    std::set<int> makers;
    for (auto &m : sim::wheelModels()) makers.insert(m.makers.begin(), m.makers.end());
    for (int m : makers) [match addObject:@{@kIOHIDVendorIDKey : @(m), @kIOHIDDeviceUsagePageKey : @(kHIDPage_GenericDesktop), @kIOHIDDeviceUsageKey : @(kHIDUsage_GD_GamePad)}];
    IOHIDManagerSetDeviceMatchingMultiple(manager, (__bridge CFArrayRef)match);
    IOHIDManagerRegisterDeviceMatchingCallback(manager, add, nullptr);
    IOHIDManagerRegisterDeviceRemovalCallback(manager, gone, nullptr);
    IOHIDManagerRegisterInputValueCallback(manager, input, nullptr);
    IOHIDManagerScheduleWithRunLoop(manager, CFRunLoopGetMain(), kCFRunLoopCommonModes);
    IOHIDManagerOpen(manager, kIOHIDOptionsTypeNone);
  }
  std::vector<sim::RawPad> out;
  for (auto &[d, p] : pads) out.push_back(p);
  return out;
}
void wheelSpring(const std::string &key, float strength) {
  static const std::set<std::string> KNOWN = {"046d:c24f", "046d:c266", "046d:c29b", "046d:c299", "046d:c29a"};
  if (!KNOWN.count(key)) return;
  int s = (int)(std::min(1.f, std::max(0.f, strength)) * 32) * 7;
  for (auto &[d, p] : pads) {
    if (p.key != key) continue;
    bool first = !springs.count(d);
    if (!first && springs[d] == s) continue;
    auto send = [&](std::initializer_list<uint8_t> b) { IOHIDDeviceSetReport(d, kIOHIDReportTypeOutput, 0, b.begin(), (CFIndex)b.size()); };
    if (first) send({0xf8, 0x81, 0x84, 0x03, 0, 0, 0}); // 900 degrees from lock to lock
    springs[d] = s;
    uint8_t k = (uint8_t)(s / 28);
    if (s) send({0xfe, 0x0d, k, k, (uint8_t)s, 0, 0}), send({0x14, 0, 0, 0, 0, 0, 0});
    else send({0xf5, 0, 0, 0, 0, 0, 0});
  }
}
