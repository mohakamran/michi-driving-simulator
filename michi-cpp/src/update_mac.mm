// Updating on the Mac: the new MICHI.app is made ready beside the old one; when the game has closed, a small script swaps the two.
#include "update.h"
#import <CommonCrypto/CommonDigest.h>
#import <Foundation/Foundation.h>
#import <AppKit/AppKit.h>
#include <fstream>
#include <unistd.h>
namespace fs = std::filesystem;

@interface Fetch : NSObject <NSURLSessionDataDelegate> {
@public
  std::ofstream out;
  std::atomic<int64_t> *got;
  const std::atomic<bool> *stop;
  int64_t limit;
  bool ok;
  dispatch_semaphore_t done;
}
@end
@implementation Fetch
- (void)URLSession:(NSURLSession *)s dataTask:(NSURLSessionDataTask *)t didReceiveResponse:(NSURLResponse *)r completionHandler:(void (^)(NSURLSessionResponseDisposition))go {
  go([r isKindOfClass:NSHTTPURLResponse.class] && ((NSHTTPURLResponse *)r).statusCode == 200 ? NSURLSessionResponseAllow : NSURLSessionResponseCancel);
}
- (void)URLSession:(NSURLSession *)s dataTask:(NSURLSessionDataTask *)t didReceiveData:(NSData *)d {
  [d enumerateByteRangesUsingBlock:^(const void *p, NSRange r, BOOL *) { self->out.write((const char *)p, (std::streamsize)r.length); }];
  *got += (int64_t)d.length;
  if (*stop || *got > limit || !out) [t cancel];
}
- (void)URLSession:(NSURLSession *)s task:(NSURLSessionTask *)t didCompleteWithError:(NSError *)e {
  ok = !e && !*stop;
  dispatch_semaphore_signal(done);
}
@end

namespace sys {
const char *const PACKAGE = "MICHI-Mac.dmg", *const NOTE = "update-mac.txt";

bool fetch(const std::string &url, const fs::path &file, int64_t limit, std::atomic<int64_t> &got, const std::atomic<bool> &stop) {
  @autoreleasepool {
    Fetch *f = [Fetch new];
    f->out.open(file, std::ios::binary | std::ios::trunc), f->got = &got, f->stop = &stop, f->limit = limit, f->ok = false, f->done = dispatch_semaphore_create(0);
    if (!f->out) return false;
    NSURLSessionConfiguration *c = NSURLSessionConfiguration.ephemeralSessionConfiguration; // no cookies, nothing kept
    c.requestCachePolicy = NSURLRequestReloadIgnoringLocalCacheData, c.timeoutIntervalForRequest = 25;
    NSURLSession *s = [NSURLSession sessionWithConfiguration:c delegate:f delegateQueue:nil];
    NSURLSessionDataTask *t = [s dataTaskWithURL:[NSURL URLWithString:@(url.c_str())]];
    [t resume];
    while (dispatch_semaphore_wait(f->done, dispatch_time(DISPATCH_TIME_NOW, NSEC_PER_SEC / 5))) if (stop) [t cancel];
    [s finishTasksAndInvalidate];
    f->out.close();
    return f->ok && f->out.good();
  }
}
std::string sha256(const fs::path &file) {
  std::ifstream f(file, std::ios::binary);
  if (!f) return "";
  CC_SHA256_CTX c;
  CC_SHA256_Init(&c);
  std::vector<char> b(1 << 20);
  while (f.read(b.data(), (std::streamsize)b.size()), f.gcount() > 0) CC_SHA256_Update(&c, b.data(), (CC_LONG)f.gcount());
  unsigned char h[CC_SHA256_DIGEST_LENGTH];
  CC_SHA256_Final(h, &c);
  std::string s;
  char x[3];
  for (unsigned char v : h) snprintf(x, sizeof x, "%02x", v), s += x;
  return s;
}
static bool run(NSString *tool, NSArray<NSString *> *args) {
  NSTask *t = [NSTask new];
  t.executableURL = [NSURL fileURLWithPath:tool], t.arguments = args;
  t.standardOutput = t.standardError = NSFileHandle.fileHandleWithNullDevice;
  if (![t launchAndReturnError:nil]) return false;
  [t waitUntilExit];
  return t.terminationStatus == 0;
}
static fs::path here() { return fs::path(NSBundle.mainBundle.bundlePath.fileSystemRepresentation); }
static fs::path fresh() { return here().parent_path() / ".MICHI-new.app"; }
static fs::path old() { return here().parent_path() / ".MICHI-old.app"; }
/** Can this game be replaced where it is? Not when it runs from the disk image or from the hidden place macOS uses for games not yet moved. */
static bool replaceable() {
  const std::string p = here().string();
  return here().extension() == ".app" && p.find("/AppTranslocation/") == std::string::npos && p.rfind("/Volumes/MICHI", 0) != 0 && access(here().parent_path().c_str(), W_OK) == 0 && access(p.c_str(), W_OK) == 0;
}
void tidy() {
  std::error_code ec;
  if (!replaceable()) return;
  sleep(20); // the helper script may still be at work
  if (updater.state == Updater::Idle || updater.state == Updater::Newest) fs::remove_all(fresh(), ec);
  if (fs::exists(here(), ec)) fs::remove_all(old(), ec);
}
Prepared prepare(const fs::path &file) {
  @autoreleasepool {
    if (!replaceable()) return Prepared::ByHand;
    std::error_code ec;
    const fs::path disk = file.parent_path() / "disk";
    run(@"/usr/bin/hdiutil", @[ @"detach", @(disk.c_str()), @"-force" ]); // left from last time
    fs::create_directories(disk, ec), fs::remove_all(fresh(), ec);
    if (!run(@"/usr/bin/hdiutil", @[ @"attach", @(file.c_str()), @"-nobrowse", @"-readonly", @"-noautoopen", @"-mountpoint", @(disk.c_str()) ])) return Prepared::Broken;
    const fs::path app = disk / "MICHI.app";
    bool ok = [[NSBundle bundleWithPath:@(app.c_str())].bundleIdentifier isEqualToString:NSBundle.mainBundle.bundleIdentifier];
    ok = ok && run(@"/usr/bin/ditto", @[ @(app.c_str()), @(fresh().c_str()) ]) && run(@"/usr/bin/codesign", @[ @"--verify", @"--deep", @(fresh().c_str()) ]);
    run(@"/usr/bin/hdiutil", @[ @"detach", @(disk.c_str()), @"-force" ]);
    if (!ok) fs::remove_all(fresh(), ec);
    return ok ? Prepared::Yes : Prepared::Broken;
  }
}
bool replace(const fs::path &file, bool) {
  if (updater.state == Updater::ByHand) return [NSWorkspace.sharedWorkspace openURL:[NSURL fileURLWithPath:@(file.c_str())]]; // the player drags it into Applications
  static NSString *const SWAP = @"i=0\n"
    "while kill -0 \"$1\" 2>/dev/null && [ $i -lt 300 ]; do sleep .2; i=$((i+1)); done\n"
    "rm -rf \"$4\"\n"
    "if mv \"$2\" \"$4\"; then\n"
    "  if mv \"$3\" \"$2\"; then rm -rf \"$4\" \"$5\"; open \"$2\"; exit; fi\n"
    "  mv \"$4\" \"$2\"\n" // back to the old game
    "fi\n"
    "open \"$2\"; open \"$5\"\n"; // not allowed here: show the disk image, to drag the game by hand
  NSTask *t = [NSTask new];
  t.executableURL = [NSURL fileURLWithPath:@"/bin/sh"];
  t.arguments = @[ @"-c", SWAP, @"michi-update", [NSString stringWithFormat:@"%d", getpid()], @(here().c_str()), @(fresh().c_str()), @(old().c_str()), @(file.c_str()) ];
  t.standardInput = t.standardOutput = t.standardError = NSFileHandle.fileHandleWithNullDevice;
  t.currentDirectoryURL = [NSURL fileURLWithPath:@"/"];
  return [t launchAndReturnError:nil];
}
} // namespace sys
