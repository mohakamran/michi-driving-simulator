// "Check for updates": asks the website for the newest game, downloads it, checks it, and puts it in place of this one.
#pragma once
#include "sim/core.h"
#include <atomic>
#include <cstdint>
#include <filesystem>
#include <string>

struct Updater {
  enum State { Idle, Checking, Newest, Loading, Preparing, Ready, ByHand, Failed };
  std::atomic<State> state{Idle};
  std::atomic<int64_t> got{0};
  std::atomic<bool> stop{false};
  // Written before the state changes, read afterwards
  int64_t mine = 0, build = 0, size = 0; // when a game was made: seconds since 1970; mine is 0 when built from the source code
  std::string mineName, name, sum;
  sim::Say news, error;

  void init(const std::string &assets);
  void start();   // look, and download at once if there is something newer
  void cancel() { stop = true; }
  bool install(bool ja); // when Ready: true = now close the game, the new one opens by itself
  bool busy() const { auto s = state.load(); return s == Checking || s == Loading || s == Preparing; }
  bool read(const std::string &text); // what the website says about the newest game

private:
  std::filesystem::path file;
  void work();
  void fail(const char *ja, const char *en) { error = {ja, en}, state = Failed; }
};
extern Updater updater;

// What each system does its own way: update_mac.mm, update_win.cpp
namespace sys {
extern const char *const PACKAGE, *const NOTE; // the file with the game, and the one that describes it
/** Downloads url into file; got counts the bytes. False: no connection, not found, stopped, or more than limit bytes. */
bool fetch(const std::string &url, const std::filesystem::path &file, int64_t limit, std::atomic<int64_t> &got, const std::atomic<bool> &stop);
std::string sha256(const std::filesystem::path &file);
enum class Prepared { Yes, ByHand, Broken };
Prepared prepare(const std::filesystem::path &file); // everything that can be done while the game still runs
bool replace(const std::filesystem::path &file, bool ja); // starts the helper that waits for the game to close
void tidy(); // what an earlier update left behind
} // namespace sys
